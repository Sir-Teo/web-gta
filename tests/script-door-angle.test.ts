import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmMission} from '../src/simulation/ScmMission';
const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

test('the SCM door-angle query forwards index six and returns the raw signed angle',async()=>{
 const car={},angle=vi.fn(()=>-.125),host={spawnScriptVehicle:async()=>car,scriptVehiclePosition:()=>({x:0,y:0,z:0}),scriptVehicleHeading:()=>0,scriptVehicleDoorAngle:angle};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any),h=m.vehicles.create(544,{x:0,y:0,z:0});await m.vehicles.whenSettled(h);
 expect(m.runtime.world!.getDoorAngleRatio!(h,6)).toBe(-.125);expect(angle).toHaveBeenCalledExactlyOnceWith(car,6);
});

test('Fender Ketchup tests the bonnet status byte, including open and uncrumpled',async()=>{
 const doors=[0,0,0,0,0,0],car={damageState:{doors}};
 const host={spawnScriptVehicle:async()=>car,scriptCarComponents:(vehicle:unknown)=>vehicle===car?car:undefined};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const h=m.vehicles.create(533,{x:0,y:0,z:0});await m.vehicles.whenSettled(h);
 // CASINO1's IF and IS_CAR_DOOR_DAMAGED on mission local 322, door 0.
 const space=Uint8Array.of(...script.subarray(2076378,2076389),0x4e,0);
 const ask=(status:number)=>{
  doors[0]=status;
  const {thread}=m.runtime.start(0,[],{space,mission:true});
  thread.locals.setInt32(322*4,h,true);
  thread.run(0,3,1);
  return thread.condition;
 };
 expect([0,1,2,3,4].map(ask)).toEqual([false,true,true,true,true]);
 expect(m.runtime.world!.isCarDoorDamaged!(h,1)).toBe(false);
 for(const door of [-1,6])expect(m.runtime.world!.isCarDoorDamaged!(h,door)).toBe(true);
});

test('08A7 only queries side doors and Highjack negates the driver door check',async()=>{
 const car={doorFullyOpen:vi.fn((door:number)=>door!==3)};
 const host={spawnScriptVehicle:async()=>car,scriptCarComponents:(vehicle:unknown)=>vehicle===car?car:undefined};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const h=m.vehicles.create(533,{x:0,y:0,z:0});await m.vehicles.whenSettled(h);
 const ask=(door:number)=>m.runtime.world!.isCarDoorFullyOpen!(h,door);
 expect([-1,0,1,2,3,4,5,6].map(ask)).toEqual([false,false,false,true,false,true,true,false]);
 expect(car.doorFullyOpen.mock.calls).toEqual([[2],[3],[4],[5]]);
 // TORENO2's IF and NOT IS_CAR_DOOR_FULLY_OPEN on local 34, door 2.
 const space=Uint8Array.of(...script.subarray(1934210,1934221),0x4e,0);
 for(const open of [false,true]){
  car.doorFullyOpen.mockReturnValueOnce(open);
  const {thread}=m.runtime.start(0,[],{space,mission:true});
  thread.locals.setInt32(34*4,h,true);
  thread.run(0,3,1);
  expect(car.doorFullyOpen).toHaveBeenLastCalledWith(2);
  expect(thread.condition).toBe(!open);
 }
});
