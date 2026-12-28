import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const position={x:2517,y:-1680,z:13},goal={...position,x:2472};
const drive={kind:'carDriveToCoord',vehicle:-1,...goal,speed:10,driveStyle:0,model:-1,drivingStyle:2} as const;

async function scene(sequence=false){
 const bike={},entry=vi.fn(),start=vi.fn(()=>({running:()=>true,cancel:vi.fn()}));
 let recovering=false;
 const host={
  scriptVehicleAlive:()=>true,scriptVehicleIsBike:()=>true,scriptVehicleIsDead:()=>false,
  scriptVehiclePosition:()=>position,scriptVehicleHeading:()=>90,
  scriptPedDriverVehicle:()=>({entity:bike,model:481}),
  spawnScriptPed:async()=>({}),spawnScriptPedInCar:async()=>({}),
  scriptPedAlive:()=>true,scriptPedHealth:()=>100,scriptPedArea:()=>0,scriptPedPosition:()=>position,
  setScriptPedHealth:()=>{},setScriptPedArea:()=>{},removeScriptPed:()=>{},clearScriptPedTasks:()=>{},
  giveScriptPedOrder:entry,scriptPedHasOrder:()=>false,scriptPedRecoveringFromCrash:()=>recovering,
  startScriptVehicleCoordinateTask:start,stopScriptVehicle:()=>{},
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any),w=m.runtime.world!;
 const vehicle=m.vehicles.handleFor(bike,481),ped=m.peds.create(24,'SMOKE',position);
 const settled=()=>vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
 const tick=()=>{m['processRunners'](1/30);m['processTaskRecords']();};
 await settled();
 const opcode=sequence?0x0618:0x05d1;
 if(sequence)w.givePedSequence!(ped,[drive,{...drive,x:2400}],false,opcode);
 else w.givePedScriptedTask!(ped,drive,opcode);
 expect(entry).toHaveBeenCalledWith(m.peds.entity(ped),expect.objectContaining({kind:'enterCar',vehicle,seat:'driver',automatic:true}));
 // The walking controller reserves the seat before the next script frame.
 // A physics step can already see and eject the newly published driver.
 const board=async(car=vehicle,seat:'driver'|number='driver')=>{
  m.peds.warpIntoCar(ped,car,seat);
  await settled();
  expect(m.peds.rideOf(ped)).toEqual({vehicle:car,seat});
 };
 const crash=async()=>{
  m.knockOffBikeRider(ped,position,()=>{recovering=true;});
  await settled();
  expect(recovering).toBe(true);
  expect(m.peds.rideOf(ped)).toBeUndefined();
  tick();
 };
 return {m,w,ped,vehicle,bike,board,crash,tick,entry,start,recover:()=>{recovering=false;tick();},
  status:()=>w.scriptTaskStatus!(ped,opcode)};
}

test.each([false,true])('a crash before the first drive update preserves the destination (sequence %s)',async sequence=>{
 const s=await scene(sequence);
 await s.board();
 await s.crash();
 expect(s.status()).toBe(1);
 expect(s.entry).toHaveBeenCalledTimes(1);
 expect(s.start).not.toHaveBeenCalled();
 if(sequence)expect(s.w.pedSequenceProgress!(s.ped)).toBe(0);
 s.recover();
 expect(s.entry).toHaveBeenLastCalledWith(s.m.peds.entity(s.ped),expect.objectContaining({kind:'enterCar',vehicle:s.vehicle,seat:'driver'}));
 await s.board();
 s.tick();
 expect(s.start).toHaveBeenCalledExactlyOnceWith(s.bike,goal,expect.objectContaining({cruise:10,style:2}),expect.any(Function));
});

test.each(['clear','warp','pillion','different bike'] as const)('%s cannot resume the original drive after a fall',async reason=>{
 const s=await scene();
 if(reason==='warp')s.w.warpPedIntoCar!(s.ped,s.vehicle);
 else await s.board(reason==='different bike'?s.m.vehicles.handleFor({},481):s.vehicle,reason==='pillion'?0:'driver');
 if(reason==='warp')await vi.waitFor(()=>expect(s.m.peds.settledFor(s.ped)).toBe(true),{interval:1});
 await s.crash();
 if(reason==='clear')s.w.clearPedTasks!(s.ped);
 s.recover();
 expect(s.status()).toBe(7);
 expect(s.entry).toHaveBeenCalledTimes(1);
 expect(s.start).not.toHaveBeenCalled();
});
