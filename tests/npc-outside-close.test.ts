import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test,vi} from 'vitest';
import {CarEntry} from '../src/simulation/CarEntry';
import {WorldCar} from '../src/simulation/WorldCar';
import {DOOR} from '../src/simulation/nativeDoor';
import {VEHICLE_ANIM_SPECIAL} from '../src/assets/vehicleAnimGroups';

type Seat='driver'|number;
beforeAll(async()=>{await RAPIER.init();});

function fixture(seat:Seat,options:{door?:number;skip?:boolean;lock?:number;dead?:boolean;missing?:boolean;closed?:boolean;special?:number;noClip?:boolean;ground?:number}={}){
 const entry=new CarEntry({} as any,{loaded:()=>true} as any);
 const state={x:2,heading:1},slot=vi.fn((_:unknown,id:number)=>{
  if(options.noClip&&id>=29)return;
  return {key:String(id),group:7,clip:{duration:1,tracks:[]}};
 });
 const doors=Array.from({length:6},()=>({closed:true}));
 const car={maximumPassengers:3,animGroup:{id:0,first:0,special:options.special??0},
  doorMissing:()=>!!options.missing,doors,setDoorOpen:vi.fn(),upsideDownForCheck:()=>false,wakeForOutsideClose:vi.fn(),
  heading:()=>state.heading,worldPoint:()=>({x:state.x,y:5,z:6}),
  animatePedDoor:vi.fn((door:number,kind:string,time:number,_group:number,sound?:(level:number)=>void)=>{
   const closed=options.closed||kind==='closeOutside'&&time>=.5;
   if(doors[door].closed!==closed)sound?.(closed?120:60);
   doors[door].closed=closed;
  })} as any;
 Object.assign(entry,{exitDoorFor:(_:unknown,door:number)=>options.door??door,slotFor:slot,
  physicalDoorPoint:()=>({x:0,y:0,z:0}),exitGround:()=>options.ground??4,correctedFoot:(_c:unknown,_d:number,_s:Seat,p:unknown)=>p});
 const source={},place=vi.fn(()=>true),cancel=vi.fn(),sound=vi.fn();
 entry.onNpcDoorSound=sound;entry.npcDoorLock=()=>options.lock??1;
 const task=entry.exitScriptOccupant(car,seat,{model:7,soundSource:source,damageSource:source,dead:options.dead,
  skipClose:options.skip,scriptExit:{begin(){},place}},{stillSeated:()=>true,cancel})!;
 const step=(dt:number)=>entry.step(dt,{moving:false,pedal:false});
 return {entry,car,state,task,slot,step,place,cancel,sound,source};
}

for(const [seat,side,getOut,close] of [
 ['driver',DOOR.leftFront,22,29],[0,DOOR.rightFront,23,30],[1,DOOR.leftRear,24,31],[2,DOOR.rightRear,25,32],
] as const)test('NPC outside close holds seat '+seat+' and keeps its world anchor across vehicle movement',()=>{
 const {entry,car,state,step,task,place,slot,sound,source}=fixture(seat);
 const original=seat==='driver'?0:seat+1,foot={x:2,y:4.03,z:6};
 step(1);
 expect(slot.mock.calls.map(([,index])=>index)).toEqual([getOut,close]);
 expect(task.running()).toBe(true);
 expect(entry.isSeatDoorInUse(car,seat)).toBe(true);
 expect(entry.isAnimatingSeatExit(car,original)).toBe(true);
 expect(!!car.driverLeaving).toBe(seat==='driver');
 expect(!!car.holdForEntry).toBe(seat==='driver');
 expect(place).not.toHaveBeenCalled();
 state.x=9;state.heading=2;step(.6);
 expect(entry.npcPose()).toMatchObject({clip:String(close),seat:original,seconds:.6,crawl:{position:foot,heading:1}});
 expect(entry.exitingOccupantPosition(source)).toEqual(foot);
 expect(car.animatePedDoor).toHaveBeenLastCalledWith(side,'closeOutside',.6,7,expect.any(Function));
 expect(sound.mock.calls.map(([who,level])=>[who,level])).toEqual([[source,60],[source,120]]);
 expect(task.running()).toBe(true);
 expect(entry.isSeatDoorInUse(car,seat)).toBe(true);
 step(.4);step(.5);
 expect(task.running()).toBe(false);
 expect(entry.isSeatDoorInUse(car,seat)).toBe(false);
 expect(!!car.driverLeaving).toBe(false);
 expect(!!car.holdForEntry).toBe(false);
 expect(car.wakeForOutsideClose).toHaveBeenCalledTimes(1);
 expect(place).toHaveBeenCalledExactlyOnceWith(foot,1,undefined,expect.any(Function));
});

test.each([
 {missing:true},{closed:true},{noClip:true},{dead:true},{skip:true,lock:1},
 {special:VEHICLE_ANIM_SPECIAL.noCloseAfterOut},{ground:2.99},
])('a get-out without a valid outside close goes straight to set-out %j',options=>{
 const {place,step,task,entry,car}=fixture(1,options);
 step(1);
 expect(task.running()).toBe(false);
 expect(place).toHaveBeenCalledTimes(1);
 expect(entry.isSeatDoorInUse(car,1)).toBe(false);
 expect(car.setDoorOpen).toHaveBeenCalledTimes('skip' in options||'dead' in options?1:0);
 // StartAnim wakes before requesting the actual animation.
 expect(car.wakeForOutsideClose).toHaveBeenCalledTimes('noClip' in options?1:0);
});

test.each([0,2,6])('a leave-and-flee still closes at lock %i and exactly 1 metre above standing height',lock=>{
 const {step,entry,task}=fixture(0,{skip:true,lock,ground:3});
 step(1);
 expect(task.running()).toBe(true);
 expect(entry.npcPose()?.clip).toBe('30');
});

test('aborting an outside close uses the crossover door and never completes the old set-out callback',()=>{
 const {step,entry,task,place,car,cancel}=fixture(1,{door:3});
 step(1);step(.15);
 expect(entry.npcPose()).toMatchObject({seat:2,clip:'32'});
 expect(entry.isSeatDoorInUse(car,1)).toBe(false);
 expect(entry.isSeatDoorInUse(car,2)).toBe(true);
 entry.abortExitDoor(car,1);
 expect(car.animatePedDoor).toHaveBeenLastCalledWith(DOOR.rightRear,'closeOutside',1,0);
 expect(car.wakeForOutsideClose).toHaveBeenCalledTimes(1);
 task.cancel();step(2);
 expect(entry.isSeatDoorInUse(car,2)).toBe(false);
 expect(entry.npcPoses()).toEqual([]);
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(place).not.toHaveBeenCalled();
});

test('deletion between the simulation and render drops the outside pose before the next step cancels its task',()=>{
 const {entry,car,task,step,cancel,place}=fixture('driver');
 step(1);
 expect(entry.npcPose()?.clip).toBe('29');
 car.disposed=true;
 expect(entry.npcPoses()).toEqual([]);
 step(.1);step(1);
 expect(task.running()).toBe(false);
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(place).not.toHaveBeenCalled();
 expect(entry.isSeatDoorInUse(car,'driver')).toBe(false);
 expect(car.driverLeaving).toBe(false);
 expect(car.holdForEntry).toBe(false);
});

test.each(['sleeping','moving','disabled','frozen','recorded','kinematic','invalid','disposed','wrecked'] as const)(
 'outside close applies the native world velocity deltas once to a %s vehicle when physics permits',mode=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const {car,step}=fixture(1);
  const body=world.createRigidBody(mode==='kinematic'?RAPIER.RigidBodyDesc.kinematicVelocityBased():RAPIER.RigidBodyDesc.dynamic());
  Object.assign(car,{car:{body},wakeForOutsideClose:WorldCar.prototype.wakeForOutsideClose,
   fakeFrames:10,fakeForce:{x:1,y:2,z:3},fakeTorque:{x:4,y:5,z:6},
   frozen:mode==='frozen',recordingSlot:mode==='recorded'?0:-1,disposed:false,wrecked:false});
  // A flagged dynamic body may be awaiting its next freeze/recording sync.
  if(mode==='disabled')body.setEnabled(false);
  if(mode==='sleeping')body.sleep();
  else{
   body.setLinvel({x:4,y:-1,z:2},false);
   body.setAngvel({x:-2,y:3,z:1},false);
  }
  const beforeMove=body.linvel(),beforeTurn=body.angvel();
  if(mode==='invalid')world.removeRigidBody(body);
  if(mode==='disposed'||mode==='wrecked'){
   car[mode]=true;
   car.wakeForOutsideClose();
  }else{
   step(1);step(.2);step(.8);
  }
  const wake=mode==='sleeping'||mode==='moving';
  expect(car.fakeFrames).toBe(wake?0:10);
  expect(car.fakeForce).toEqual({x:1,y:2,z:3});
  expect(car.fakeTorque).toEqual({x:4,y:5,z:6});
  if(!body.isValid())return;
  if(wake)expect(body.isSleeping()).toBe(false);
  const delta=wake?Math.fround(.05):0;
  const expected=(v:{x:number;y:number;z:number})=>({
   x:Math.fround(v.x+delta),y:Math.fround(v.y+delta),z:Math.fround(v.z-delta),
  });
  expect(body.linvel()).toMatchObject(expected(beforeMove));
  expect(body.angvel()).toMatchObject(expected(beforeTurn));
 }finally{world.free();}
});
