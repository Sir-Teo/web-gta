import {describe,expect,test,vi} from 'vitest';
import {Quaternion,Vector3} from 'three';
import {CarEntry} from '../src/simulation/CarEntry';
import {DOOR} from '../src/simulation/nativeDoor';
import {ANIM_GROUP} from '../src/assets/vehicleAnimGroups';
import {exitHeightWeight,lineUpExit} from '../src/vehicle/nativeExitLineUp';

describe('passenger get-out line-up',()=>{
 test.each([
  [-.5, [1,1,1,.5,0]],
  [0,   [1,.75,.5,.25,0]],
  [.5,  [1,.5,0,0,0]],
  [-1,  [1,1,1,1,0]],
 ] as const)('height uses critical time %s separately from the clip clock',(critical,weights)=>{
  expect([0,.25,.5,.75,1].map(t=>exitHeightWeight(t,critical))).toEqual(weights);
 });
 test.each([0,.6,-.3])('a roll of %s radians affects orientation but cannot move the foot sideways',roll=>{
  const local={x:1.2,y:-.7,z:.25},heading=-2.4;
  const upright=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),heading+Math.PI);
  const rotation=upright.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),roll));
  const world=(p:typeof local)=>new Vector3(p.x,p.z,-p.y).applyQuaternion(rotation);
  const start=world(local);
  for(const [t,drop] of [[0,0],[.5,0],[.75,.35],[1,.7]]){
   const frame=lineUpExit(local,rotation,heading,t,-.5,10.7,10);
   const point=world(frame.local);
   expect(point.x).toBeCloseTo(start.x,8);
   expect(point.z).toBeCloseTo(start.z,8);
   expect(point.y).toBeCloseTo(start.y-drop,8);
   expect(rotation.clone().multiply(frame.localRotation).angleTo(upright)).toBeCloseTo(Math.abs(roll)*(1-t),6);
  }
 });
});

function fixture(pending?:Promise<void>){
 const slot=vi.fn((_:unknown,id:number)=>({key:String(id),group:0,clip:{duration:1}}));
 const entry=new CarEntry({} as any,{slot,loaded:()=>!pending,load:()=>pending} as any);
 const local={x:.45,y:.2,z:.3};
 const car={animGroup:{id:ANIM_GROUP.bus},maximumPassengers:8,disposed:false,wrecked:false,
  seatPose:vi.fn(()=>({local})),seatPosition:vi.fn(()=>local),
  doorMissing:()=>false,setDoorOpen:vi.fn(),animatePedDoor:vi.fn()} as any;
 return {entry,car,local,slot,step:(dt:number)=>entry.step(dt,{pedal:false,moving:false})};
}

describe('scripted automobile jump',()=>{
 test('a high passenger slot owns the shared right door until the caller transfers the rider',()=>{
  const {entry,car,local,step}=fixture(),who={model:7};
  const jump=entry.beginScriptJump(car,7,who)!;
  expect(entry.beginScriptJump(car,0,{model:8})).toBeUndefined();
  expect(entry.isSeatDoorInUse(car,'driver')).toBe(false);
  expect(entry.passengerSeat(car,8)).toEqual(local);
  expect(car.seatPosition).toHaveBeenCalledWith(7);
  expect(entry.passengerSeat(car,9)).toBeUndefined();
  step(.07);
  expect(jump.ready()).toBe(false);
  expect(entry.isAnimatingSeatExit(car,8)).toBe(true);
  expect(entry.npcPose()).toMatchObject({seat:8,local,clip:'34',seconds:.07,who,insideVehicle:true});
  expect(car.seatPose).toHaveBeenCalledWith(7);
  expect(car.setDoorOpen).not.toHaveBeenCalled();
  step(.001);step(.1);
  expect(jump.ready()).toBe(true);
  expect(jump.elapsed()).toBeCloseTo(.071);
  expect(car.setDoorOpen).toHaveBeenCalledExactlyOnceWith(DOOR.rightFront);
  expect(entry.isSeatDoorInUse(car,0)).toBe(true);
  jump.cancel();
  expect(jump.running()).toBe(false);
  expect(entry.npcPoses()).toEqual([]);
  expect(entry.isSeatDoorInUse(car,0)).toBe(false);
 });
 test('a forced abort closes only the matching shared door at time one',()=>{
  const {entry,car,step}=fixture();
  const jump=entry.beginScriptJump(car,6,{model:7})!;
  step(.05);
  entry.abortExitDoor(car,5);
  expect(car.animatePedDoor).toHaveBeenCalledTimes(1);
  entry.abortExitDoor(car,6);
  expect(car.animatePedDoor).toHaveBeenLastCalledWith(DOOR.rightFront,'closeOutside',1,car.animGroup.first);
  jump.cancel();step(.1);
  expect(car.setDoorOpen).not.toHaveBeenCalled();
 });
 test('a cancelled load cannot overwrite a new driver reservation',async()=>{
  let finish!:()=>void;
  const pending=new Promise<void>(resolve=>{finish=resolve;});
  const {entry,car,step,slot}=fixture(pending);
  const old=entry.beginScriptJump(car,'driver',{model:7})!;
  step(.2);
  expect(old.elapsed()).toBe(0);
  expect(entry.isAnimatingDriverExit(car)).toBe(false);
  old.cancel();
  const next=entry.beginScriptJump(car,'driver',{model:8})!;
  finish();await pending;
  expect(slot).toHaveBeenCalledTimes(1);
  expect(entry.npcPose()).toMatchObject({who:{model:8},seat:0,clip:'33',seconds:0});
  expect(entry.isAnimatingDriverExit(car)).toBe(true);
  step(.08);
  expect(old.ready()).toBe(false);
  expect(next.ready()).toBe(true);
 });
 test.each(['disposed','wrecked'])('a %s vehicle drops the pose and reservations',key=>{
  const {entry,car,step}=fixture();
  const jump=entry.beginScriptJump(car,1,{model:7})!;
  car[key]=true;step(.08);
  expect(jump.running()).toBe(false);
  expect(entry.npcPoses()).toEqual([]);
  expect(entry.isSeatDoorInUse(car,1)).toBe(false);
  expect(entry.beginScriptJump(car,1,{model:7})).toBeUndefined();
  expect(car.setDoorOpen).not.toHaveBeenCalled();
 });
});
