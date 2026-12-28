import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {decodeScmInstruction} from '../src/assets/scm';
import {ScmMission,PLAYER_PED_HANDLE} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const position={x:0,y:0,z:10};
const armedAction={flags:4,actionDelay:3000,actionChance:60};

function fixture(){
 const give=vi.fn(),sequence=vi.fn();
 const host={
  playerPed:()=>({position}),playerVehicleEntity:()=>undefined,scriptPedAlive:()=>true,scriptPedPosition:()=>position,
  giveScriptPedOrder:give,giveScriptPedSequence:sequence,scriptPedHasOrder:()=>true,
  spawnScriptVehicle:async()=>({}),scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>position,
  scriptVehicleMaximumPassengers:()=>3,scriptVehicleSeatDoor:()=>position,spawnScriptPedInCar:async()=>({}),
  scriptPedHeading:()=>0,scriptPedHealth:()=>100,scriptPedArea:()=>0,removeScriptPed:()=>{},
  spawnScriptPed:async()=>({}),setScriptPedHealth:()=>{},setScriptPedArea:()=>{},setScriptPedHeading:()=>{},
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 // MANSIO2's original 0634 takes the attacker from local 131[52] and the target from global 12.
 function attack(offset:number,actor:number,target:number){
  const site=decodeScmInstruction(script,offset);
  expect(site.opcode).toBe(0x634);
  const code=new Uint8Array(site.end-offset+2);
  code.set(script.subarray(offset,site.end));code.set([0x4e,0],site.end-offset);
  const {thread}=m.runtime.start(0,[],{space:code,mission:true});
  thread.usesMissionCleanup=false;
  thread.locals.setInt32(52*4,4,true);
  thread.locals.setInt32(135*4,actor,true);
  thread.writeInt({type:2,value:12},target);
  thread.run(0,100,1);
 }
 return {m,w:m.runtime.world!,give,sequence,attack};
}

test('both MANSIO2 attacks pass the armed parameters to the actor for player and NPC targets',()=>{
 const {m,give,attack}=fixture(),actor={};
 const h=m.peds.adopt(actor,4,7,position,0),other=m.peds.adopt({},4,7,position,0);
 attack(2503673,h,PLAYER_PED_HANDLE);
 attack(2504435,h,other);
 expect(give.mock.calls).toEqual([PLAYER_PED_HANDLE,other].map(target=>[actor,{kind:'killPed',target,seconds:Infinity,armedAction}]));
});

test('a seat exit keeps the armed parameters on the replacement body',async()=>{
 const {m,w,give,attack}=fixture();
 const car=m.vehicles.create(492,position);
 await m.vehicles.whenSettled(car);
 const h=w.createCharInsideCar!(car,4,7,0);
 const ready=()=>vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 await ready();
 const seated=m.peds.entity(h);
 attack(2503673,h,PLAYER_PED_HANDLE);
 expect(give).not.toHaveBeenCalled();
 await ready();
 (m as any).processRunners(.02);
 expect(m.peds.entity(h)).not.toBe(seated);
 expect(give).toHaveBeenCalledWith(m.peds.entity(h),{kind:'killPed',target:PLAYER_PED_HANDLE,seconds:Infinity,armedAction});
});

test('a sequence copies unsigned action words and keeps ordinary and timed orders unconfigured',()=>{
 const {m,w,sequence}=fixture(),actor={},target=PLAYER_PED_HANDLE;
 const h=m.peds.adopt(actor,4,7,position,0);
 const ordinary={kind:'killPedOnFoot' as const,target,time:-1,mustBeOnFoot:true,flags:0,actionDelay:0,actionChance:0};
 w.givePedSequence!(h,[{...ordinary,actionDelay:-1},ordinary,{kind:'killPedOnFootTimed',target,time:2500}],false,0x618);
 expect(sequence).toHaveBeenCalledWith(actor,[
  {kind:'killPed',target,seconds:Infinity,armedAction:{flags:0,actionDelay:0xffffffff,actionChance:0}},
  {kind:'killPed',target,seconds:Infinity},
  {kind:'killPed',target,seconds:2.5},
 ],false,0);
});
