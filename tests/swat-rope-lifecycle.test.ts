import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {ScmMission} from '../src/simulation/ScmMission';
import {ScmRopes} from '../src/simulation/ScmRopes';
import {PoliceRappelLine} from '../src/simulation/nativePoliceRappel';
import type {ScriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const at={x:20,y:-50,z:30};
function mission(){
 const actor={health:100,order:undefined as ScriptedPedOrder|undefined};
 let finish!:(p:typeof actor|undefined)=>void;
 const loading=new Promise<typeof actor|undefined>(resolve=>{finish=resolve;});
 const give=vi.fn((_p:unknown,order:ScriptedPedOrder)=>{actor.order=order;});
 const host={spawnScriptPed:()=>loading,scriptPedPosition:()=>at,scriptPedHeading:()=>0,scriptPedHealth:()=>actor.health,
  scriptPedAlive:()=>true,scriptPedHasOrder:()=>!!actor.order,scriptPedAbseiling:()=>actor.order?.kind==='abseil',
  giveScriptPedOrder:give,removeScriptPed(){},
  clearScriptPedTasks(){actor.order=undefined;},cameraSource:()=>at,groundLevel:()=>0};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as never,host as never);
 m['clockMs']=3500.75;
 const world=m.runtime.world!,handle=world.createSwatRope!(27,285,at.x,at.y,at.z);
 const step=()=>{m['settleSwatRopeRiders']();m['processTaskRecords']();};
 const status=()=>world.scriptTaskStatus!(handle,0x0503);
 const settle=async(ok=true)=>{
  finish(ok?actor:undefined);
  await vi.waitFor(()=>expect(m.peds.settledFor(handle)).toBe(true),{interval:1});
  step();
 };
 return {m,actor,handle,world,give,step,status,settle};
}

test('CREATE_SWAT_ROPE reserves its slot at the opcode, keeps task status while streaming and uses the already moving rope',async()=>{
 const {m,actor,give,step,settle,status}=mission();
 const rope=m.ropes.findSwatRope(100)!;
 expect(rope.expires).toBe(7500);
 expect(status()).toBe(1);
 step();
 expect(status()).not.toBe(7);expect(give).not.toHaveBeenCalled();
 for(let frame=1;frame<=30;frame++){
  m['clockMs']=3500+frame*1000/30;
  m.stepRopes(1/30);
 }
 expect(rope.segments[5].z).toBeLessThan(at.z);
 await settle();
 expect(actor.order?.kind).toBe('abseil');
 if(actor.order?.kind!=='abseil')throw Error('Rope order lost');
 expect(actor.order.line?.active).toBe(true);
 const node=rope.segments[5];
 const point=actor.order.line!.point(5/31);
 expect(point.x).toBeCloseTo(node.x,5);
 expect(point.y).toBeCloseTo(node.z,5);
 expect(point.z).toBeCloseTo(-node.y,5);
 step();
 expect(give).toHaveBeenCalledTimes(1);
 expect(status()).not.toBe(7);
 actor.order=undefined;step();
 expect(status()).toBe(7);
 expect(m.ropes.findSwatRope(100)).toBe(rope);
});

test('GET_SCRIPT_TASK_STATUS still finds the active descent when a command queues behind it',async()=>{
 const {m,actor,handle,world,step,status,settle}=mission();
 await settle();
 m['recordTask'](handle,0x05f5,true);
 expect(world.scriptTaskStatus!(handle,0x05f5)).toBe(0);
 expect(world.scriptTaskStatus!(handle,-1)).toBe(1);
 step();
 expect(status()).toBe(1);
 actor.order=undefined;step();
 expect(status()).toBe(7);
 expect(world.scriptTaskStatus!(handle,0x05f5)).toBe(1);
});

test('a task replaced while the SWAT model loads cannot overwrite the new order',async()=>{
 const {m,actor,handle,give,status,settle}=mission();
 m['recordTask'](handle,0x05f5,true);
 await settle();
 expect(status()).toBe(7);
 expect(m.hasActiveScriptTask(handle)).toBe(true);
 expect(actor.order).toBeUndefined();
 expect(give).not.toHaveBeenCalled();
});

test('a failed model releases its script task and a deleted line cannot be rebound to a new serial owner',async()=>{
 const failed=mission();await failed.settle(false);
 expect(failed.status()).toBe(7);
 expect(failed.give).not.toHaveBeenCalled();
 const {m,actor,settle}=mission(),pool=m.ropes;
 pool.findSwatRope(100)!.type=0;
 // Cycle the serial back to 100 with the original officer still loading.
 for(let i=0;i<255;i++)pool.findSwatRope(pool.createRopeForSwatPed(at,4500))!.type=0;
 expect(pool.createRopeForSwatPed({...at,z:100},5500)).toBe(100);
 await settle();
 expect(actor.order).toMatchObject({kind:'abseil',line:{active:false}});
 expect(pool.findSwatRope(100)?.segments[0].z).toBe(100);
});

function saturated(){
 const pool=new ScmRopes(new ScmObjects(),{});
 for(let i=0;i<8;i++)pool.createRopeForSwatPed(at,0);
 const p={x:10,y:40,z:-10},zero={x:0,y:0,z:0};
 const heli={disposed:false,occupied:false,health:1000,inWater:false,heliPilot:{mission:40},
  body:{translation:()=>p,linvel:()=>zero,isValid:()=>true},worldPoint:()=>({...p})};
 const line=PoliceRappelLine.create(pool,{heli,slot:2,top:p,ground:0});
 return {pool,line,heli,p};
}

test('a full pool can admit the moving seat later without restarting its 170-frame lifetime',()=>{
 const {pool,line,p}=saturated();
 expect(line.pending).toBe(true);expect(line.active).toBe(false);
 expect(line.point(0)).toEqual(p);
 for(let i=0;i<169;i++)line.update(true,1/30);
 pool.ropes[3]!.type=0;p.x=15;
 line.update(false,1/60);expect(line.pending).toBe(true);
 line.update(true,1/60);
 expect(line.pending).toBe(false);expect(line.ownsRope).toBe(true);
 expect(pool.ropes[3]).toBe(line.rope);
 expect(line.point(0)).toEqual({x:15,y:40,z:-10});
 p.x=20;line.update(true,1/30);
 expect(line.point(0).x).toBe(15);
});

test('the final release rotates the local impulse before clearing its vertical component',()=>{
 const {line,heli,p}=saturated();
 line.remove();
 const pool=new ScmRopes(new ScmObjects(),{});
 const banked={...heli,worldPoint:({x,y,z}:{x:number;y:number;z:number})=>({x:p.x+z,y:p.y-x,z:p.z-y})};
 const live=PoliceRappelLine.create(pool,{heli:banked,slot:0,top:p,ground:0});
 for(let i=0;i<170;i++)live.update(true,1/30);
 expect(live.rope!.speeds[0]).toEqual({x:expect.closeTo(-.025),y:expect.closeTo(-.05),z:0});
});

test('a released line still in camera range follows capped node physics on slow redraws',()=>{
 const {heli,p}=saturated(),pool=new ScmRopes(new ScmObjects(),{cameraPosition:()=>at});
 const line=PoliceRappelLine.create(pool,{heli,slot:1,top:p,ground:0});
 const idle={playerControlsCrane:0,release:0,raise:0,lower:0};
 for(let i=0;i<170;i++)line.update(true,1/30);
 pool.step(1/30,0,idle);
 const redraw=(i:number)=>{
  for(let tick=0;tick<6;tick++)line.update(tick%2===1,1/60);
  pool.step(.1,i*100,idle);
 };
 for(let i=1;i<=75;i++)redraw(i);
 expect(line.rope!.segments[0].z).toBeGreaterThan(0);
 expect(line.ownsRope).toBe(true);
 for(let i=76;i<=125;i++)redraw(i);
 expect(line.rope!.segments[0].z).toBeLessThan(-50);
 expect(line.ownsRope).toBe(false);
});

test.each(['timeout','dispose','crash','cancel'])('a pending helicopter registration ends on %s',reason=>{
 const {pool,line,heli}=saturated();
 if(reason==='timeout')for(let i=0;i<170;i++)line.update(true,1/30);
 if(reason==='dispose')heli.disposed=true;
 if(reason==='crash')heli.heliPilot.mission=58;
 if(reason==='cancel')line.remove();
 pool.ropes[6]!.type=0;
 line.update(true,1/30);
 expect(line.pending).toBe(false);
 expect(line.ownsRope).toBe(false);
 expect(pool.ropes[6]!.type).toBe(0);
});
