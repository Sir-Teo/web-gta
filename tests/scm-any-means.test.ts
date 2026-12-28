import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';
import {scmOpcode} from '../src/engine/scmOpcodes';
import type {ScriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';

const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const op=scmOpcode('TASK_GO_TO_COORD_ANY_MEANS');
const order={kind:'goToCoordAnyMeans',x:80,y:0,z:0,speed:4,vehicle:-1} as const;

async function scene(){
 const position={x:0,y:0,z:0},near={},other={};
 let candidate:object|undefined=near,current:ScriptedPedOrder|undefined,stopped=true,running=true,recovering=false;
 const orders:ScriptedPedOrder[]=[];
 const giveOrder=vi.fn((_:unknown,o:ScriptedPedOrder,_continuing?:boolean)=>{orders.push(o);current=o;});
 const search=vi.fn(()=>candidate&&{entity:candidate,model:400});
 const cancel=vi.fn(),drive=vi.fn(()=>({running:()=>running,cancel}));
 const host={
  scriptVehicleAlive:()=>true,scriptVehicleIsDead:()=>false,scriptVehiclePosition:()=>position,
  scriptVehicleHeading:()=>0,scriptVehicleStill:()=>stopped,scriptVehicleSeatDoor:()=>position,
  scriptPedDriverVehicle:search,scriptPedPosition:()=>position,scriptPedHeading:()=>0,scriptPedArea:()=>0,
  spawnScriptPed:async()=>({}),spawnScriptPedInCar:async()=>({}),scriptPedAlive:()=>true,scriptPedHealth:()=>100,
  setScriptPedHealth:()=>{},setScriptPedArea:()=>{},removeScriptPed:()=>{},clearScriptPedTasks:()=>{current=undefined;},
  giveScriptPedOrder:giveOrder,setScriptPedFlag:vi.fn(),
  giveScriptPedSequence:(_:unknown,seq:ScriptedPedOrder[])=>{orders.push(...seq);current=seq[0];},
  scriptPedRecoveringFromCrash:()=>recovering,scriptPedHasOrder:()=>!!current,startScriptVehicleCoordinateTask:drive,
  setScriptVehicleAutopilot:()=>{},stopScriptVehicle:()=>{},
 };
 const m=new ScmMission(bytes,{infoLabels:['TEST'],population:[]} as any,host as any),w=m.runtime.world!;
 const car=m.vehicles.handleFor(near,400),alt=m.vehicles.handleFor(other,400),ped=m.peds.create(4,'MALE01',position);
 const settled=()=>vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
 await settled();
 const tick=()=>{m['processRunners'](1/30);m['processTaskRecords']();};
 const issue=(goal:{x?:number;z?:number;vehicle?:number;speed?:number}={})=>
  w.givePedScriptedTask!(ped,{...order,...goal},op);
 const board=async(vehicle=car,seat:'driver'|number='driver')=>{
  current=undefined;m.peds.warpIntoCar(ped,vehicle,seat);await settled();
 };
 return {m,w,car,alt,ped,position,orders,giveOrder,near,other,drive,cancel,tick,settled,issue,board,search,
  status:()=>w.scriptTaskStatus!(ped,op),finishOrder:()=>{current=undefined;},finishDrive:()=>{running=false;},
  setRecovering:(v:boolean)=>{recovering=v;},setStopped:(v:boolean)=>{stopped=v;},scan:(entity?:object)=>{candidate=entity;}};
}

test.each([-1,-2,999])('negative or stale car operand %i walks a node route and checks only the closest car beyond 50 m',async vehicle=>{
 const s=await scene();
 s.issue({vehicle,x:40,z:30});
 expect(s.orders[0]).toMatchObject({kind:'followNodeRoute',tolerance:.5,moveState:4,keepNodesHeadingAway:false});
 s.tick();
 expect(s.search).not.toHaveBeenCalled();
 s.position.z=-.00000001;s.tick();
 expect(s.search).not.toHaveBeenCalled();
 s.position.z=-.001;s.tick();
 expect(s.search).toHaveBeenCalledWith(s.m.peds.entity(s.ped),true);
 expect(s.orders.at(-1)).toMatchObject({kind:'enterCar',seat:'driver',vehicle:s.car,automatic:true,seconds:Infinity});
 s.finishOrder();s.tick();s.tick();
 expect(s.orders.map(o=>o.kind)).toEqual(['followNodeRoute','enterCar','followNodeRoute']);
 s.scan(s.other);s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'enterCar',vehicle:s.alt});
 expect(s.status()).toBe(1);
});

test('a named seat is tried first even nearby and a failed attempt keeps the original walk speed',async()=>{
 const s=await scene();
 s.issue({x:20,vehicle:s.car,speed:7});
 expect(s.orders[0]).toMatchObject({kind:'enterCar',seat:'driver',vehicle:s.car,seconds:Infinity,automatic:true});
 s.finishOrder();s.tick();
 expect(s.orders[1]).toMatchObject({kind:'followNodeRoute',x:20,moveState:7});
 s.finishOrder();s.tick();expect(s.status()).toBe(7);
});

test('on foot, an acquired vehicle drives, waits for a safe exit and finishes on foot without rescanning',async()=>{
 const s=await scene();
 s.issue();s.tick();await s.board();s.tick();
 expect(s.drive).toHaveBeenCalledWith(s.near,{x:80,y:0,z:0},expect.objectContaining({cruise:-1,mode:0,style:0,throughPoint:false}),expect.any(Function));
 s.finishDrive();s.setStopped(false);s.tick();
 expect(s.w.pedVehicle!(s.ped)).toBe(s.car);
 s.setStopped(true);s.tick();await s.settled();s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'goToPoint',x:80,moveState:4,radius:.5,moveStateRadius:2});
 s.tick();expect(s.search).toHaveBeenCalledTimes(1);
 s.finishOrder();s.tick();expect(s.status()).toBe(7);
});

test.each(['boarding','driving','wrecked','overturned'] as const)('0603 resumes after a fall while %s and keeps its sequence and final walk',async phase=>{
 const s=await scene();
 s.w.givePedSequence!(s.ped,[order,{kind:'standStill',time:5000}],false,0x0618);
 s.tick();await s.board();
 if(phase!=='boarding')s.tick();
 s.m.knockOffBikeRider(s.ped,s.position,()=>s.setRecovering(true));
 await s.settled();s.tick();
 expect(s.orders).toHaveLength(2);
 expect(s.w.pedSequenceProgress!(s.ped)).toBe(0);
 if(phase!=='boarding')expect(s.cancel).toHaveBeenCalledOnce();
 s.scan(s.other);
 s.m['world'].scriptVehicleIsDead=car=>phase==='wrecked'&&car===s.near;
 s.m['world'].scriptVehicleUpsideDownForCheck=car=>phase==='overturned'&&car===s.near;
 s.setRecovering(false);s.tick();
 const replacement=phase==='wrecked'||phase==='overturned';
 if(replacement)expect(s.search).toHaveBeenLastCalledWith(s.m.peds.entity(s.ped));
 const vehicle=replacement?s.alt:s.car;
 expect(s.orders.at(-1)).toMatchObject({kind:'enterCar',seat:'driver',vehicle,seconds:Infinity,automatic:true});
 await s.board(vehicle);s.tick();
 expect(s.drive).toHaveBeenLastCalledWith(replacement?s.other:s.near,{x:80,y:0,z:0},expect.objectContaining({cruise:-1,throughPoint:false}),expect.any(Function));
 s.finishDrive();s.tick();await s.settled();s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'goToPoint',x:80,moveState:4});
 expect(s.w.pedSequenceProgress!(s.ped)).toBe(0);
 s.finishOrder();s.tick();
 expect(s.w.pedSequenceProgress!(s.ped)).toBe(1);
});

test('a failed re-entry tries the full scan once even near the goal, then walks after a failed replacement',async()=>{
 const s=await scene();
 await s.board();s.issue({x:20,speed:7});
 s.m.knockOffBikeRider(s.ped,s.position,()=>{});
 await s.settled();s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'enterCar',vehicle:s.car});
 s.scan(s.other);s.finishOrder();s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'enterCar',vehicle:s.alt});
 s.finishOrder();s.tick();s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'followNodeRoute',moveState:7});
 expect(s.search).toHaveBeenCalledOnce();
});

test('a seated driver drives from the current car and cancellation releases the autopilot',async()=>{
 const s=await scene();
 await s.board();s.issue({x:10});s.tick();
 expect(s.drive).toHaveBeenCalledOnce();
 expect(s.search).not.toHaveBeenCalled();
 s.w.clearPedTasksImmediately!(s.ped);
 expect(s.cancel).toHaveBeenCalledOnce();
 expect(s.status()).toBe(7);
});

test('a passenger without a named car waits for the vehicle to stop before starting the walking route',async()=>{
 const s=await scene();
 await s.board(s.car,0);s.setStopped(false);s.issue({x:20});
 expect(s.w.pedVehicle!(s.ped)).toBe(s.car);
 s.setStopped(true);s.tick();await s.settled();s.tick();
 expect(s.orders.at(-1)).toMatchObject({kind:'followNodeRoute',x:20,moveState:4});
 expect(s.drive).not.toHaveBeenCalled();
});

test('the CASINO6 escort continues the same sequence through the duck and turn after 0603',async()=>{
 const s=await scene();
 s.w.givePedSequence!(s.ped,[{...order,x:10},{kind:'toggleDuck',state:true},
  {kind:'stayInSamePlace',state:true},{kind:'achieveHeading',heading:79}],false,0x0618);
 expect(s.orders.at(-1)?.kind).toBe('followNodeRoute');
 s.finishOrder();s.tick();
 expect(s.giveOrder).toHaveBeenLastCalledWith(expect.anything(),{kind:'duck',crouch:true},true);
 s.finishOrder();s.tick();
 expect(s.giveOrder).toHaveBeenLastCalledWith(expect.anything(),{kind:'achieveHeading',degrees:79},true);
});

test('a sequence holds the walking step through a failed entry and resumes once the route finishes',async()=>{
 const s=await scene();
 s.w.givePedSequence!(s.ped,[order,{kind:'standStill',time:5000}],false,0x0618);
 s.tick();s.finishOrder();s.tick();
 expect(s.orders.at(-1)?.kind).toBe('followNodeRoute');
 expect(s.m['runners'].get(s.ped)?.progress).toBe(0);
 s.finishOrder();s.tick();
 expect(s.orders.at(-1)?.kind).toBe('standStill');
 expect(s.m['runners'].get(s.ped)?.progress).toBe(1);
});
