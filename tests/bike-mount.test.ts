import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {BikeMount,bikeFrontAngle,bikeCanJumpOut,bikeCanStepOut,bikeDoorApproachPoint} from '../src/simulation/BikeMount';
import {Simulation} from '../src/simulation/Simulation';
import type {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {WorldBike} from '../src/simulation/WorldBike';
beforeAll(async()=>RAPIER.init());
const still={x:0,y:0,z:0};
test('a leaning bike moves the mount approach sideways without swinging it down with the saddle',()=>{
 const roll=Math.PI/6,rotation={x:0,y:0,z:Math.sin(roll/2),w:Math.cos(roll/2)};
 const at=bikeDoorApproachPoint({x:10,y:20,z:30},rotation,{x:.8,y:.2,z:.6},{x:.3,y:1,z:.8});
 expect(at.x).toBeCloseTo(10.55);
 expect(at.y).toBeCloseTo(20.6);
 expect(at.z).toBeCloseTo(29.8);
});
test('a scripted rider takes the farther side when the nearest side has a vehicle in the mount space',()=>{
 const sim=new Simulation(),{world}=sim,seat={x:0,y:0,z:0};
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.8,0));
 const bike={body,seat:()=>seat,assets:{},nativeBody:{boundsMax:{x:.3,y:1,z:.8}}} as WorldBike;
 const mount=new BikeMount(sim,{} as VehicleAnimationLibrary);
 const obstacle=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-1,1.35,0));
 const vehicle=world.createCollider(RAPIER.ColliderDesc.ball(.25),obstacle);
 const pick=()=>mount.scriptDoor(bike,seat,{x:-3,z:0},c=>c.parent()?.isFixed()??true,c=>c.handle===vehicle.handle);
 try{
  world.createCollider(RAPIER.ColliderDesc.cuboid(5,.2,5).setTranslation(0,-.2,0));
  world.step();
  expect(pick()?.x).toBeCloseTo(1);
  vehicle.setEnabled(false);
  world.step();
  expect(pick()?.x).toBeCloseTo(-1);
 }finally{sim.dispose();}
});
test('bikes step off only when still, by the base CanPedStepOutCar limits in units per frame',()=>{
 expect(bikeCanStepOut(still,still)).toBe(true);
 expect(bikeCanStepOut({x:.49,y:0,z:0},still)).toBe(true);   // |v2D| 0.0098 units/frame
 expect(bikeCanStepOut({x:.6,y:0,z:0},still)).toBe(false);
 expect(bikeCanStepOut({x:0,y:2.6,z:0},still)).toBe(false);  // |vz| over 0.05
 expect(bikeCanStepOut(still,{x:1.1,y:0,z:0})).toBe(false);  // |ω|² over 0.0004
});
test('bikes are jumped off from v2D² ≥ 0.07 units/frame, and never by a rider carrying a pillion',()=>{
 const edge=Math.sqrt(.07)*50;
 expect(bikeCanJumpOut({x:edge+.01,y:0,z:0},false)).toBe(true);
 expect(bikeCanJumpOut({x:edge-.05,y:0,z:0},false)).toBe(false);
 expect(bikeCanJumpOut({x:20,y:0,z:0},true)).toBe(false);
});
test('the quad (a CAutomobile) is jumped off only between v2D² 0.1 and 0.5 units/frame, pillion or not',()=>{
 const low=Math.sqrt(.1)*50,high=Math.sqrt(.5)*50;
 expect(bikeCanJumpOut({x:14,y:0,z:0},false,true)).toBe(false);   // a bike's jump-out speed, below the car band
 expect(bikeCanJumpOut({x:low+.01,y:0,z:0},true,true)).toBe(true);
 expect(bikeCanJumpOut({x:high+.1,y:0,z:0},false,true)).toBe(false);
});

// CVehicle::CanPedJumpOutCar's automobile branch for the quad: the 0.1..0.5 window, unless it is tipped past up.z 0.3
// and was hit within the last second, when any 0.1 or more lets the rider roll off.
test('a tipped, just-crashed quad lets the rider roll off at any speed from 0.1 units a frame',()=>{
 const v=(unitsPerFrame:number)=>({x:0,y:0,z:unitsPerFrame*50});
 expect(bikeCanJumpOut(v(Math.sqrt(.3)),false,true)).toBe(true);
 expect(bikeCanJumpOut(v(Math.sqrt(.6)),false,true)).toBe(false);
 expect(bikeCanJumpOut(v(Math.sqrt(.6)),false,true,true)).toBe(true);
 expect(bikeCanJumpOut(v(Math.sqrt(.05)),false,true,true)).toBe(false);
});
// CTaskSimpleBikeJacked: the ride group's BIKE_HIT plays on the saddle first; FinishAnimBikeHitCB then hands over to
// the fall-off clip and the forced knock-off.
test('a rider pulled off a bike takes the hit clip on the saddle before he falls',()=>{
 const hit={duration:.8,tracks:[]} as any;let pulled=0;
 const bike:any={occupied:true,disposed:false,wrecked:false,brake:false,throttle:1,assets:{vehicle:{animation:'BIKEs'}},seat:()=>({x:0,y:0,z:.5}),pulledOff(){pulled++;return true;}};
 const mount=new BikeMount({player:{position:{x:0,y:0,z:0}}} as any,{peek:(file:string,name:string)=>file==='BIKEs'&&name==='bikes_hit'?hit:undefined} as any);
 expect(mount.jacked(bike)).toBe(true);expect(mount.phase).toBe('jacked');expect(mount.pinned).toBe(false);
 expect(mount.pose()).toMatchObject({clip:'bikes_hit',seconds:0,local:{x:0,y:0,z:.5}});
 mount.step(.5);expect(pulled).toBe(0);expect(bike.brake).toBe(true);expect(bike.throttle).toBe(0);
 mount.step(.4);expect(pulled).toBe(1);expect(mount.active).toBe(false);
 // Without the clip loaded the pull-off is immediate (the caller's fallback).
 const bare=new BikeMount({player:{position:{x:0,y:0,z:0}}} as any,{peek:()=>undefined} as any);
 expect(bare.jacked(bike)).toBe(false);
});

function jackFixture(block='bikes'){
 const front={x:.01,y:.2,z:.6},rear={x:0,y:-.3,z:.7};
 const bike={
  occupied:false,playerPassengerSeat:1,brake:false,throttle:.6,seat:()=>front,backSeat:()=>rear,
  assets:{vehicle:{animation:block},animGroup:{},handling:{values:{seatOffset:.15}}}
 } as unknown as WorldBike;
 const clips={
  peek:()=>({duration:2/60}),
  ped:(key:string)=>({duration:58/60,name:key}),
  slot:(_:unknown,id:number)=>id===8?{key:'mount',clip:{tracks:[{boneId:0,times:[0],translations:[.6,.1,.4]}]}}:undefined,
 } as unknown as VehicleAnimationLibrary;
 return {bike,mount:new BikeMount({} as Simulation,clips),front,rear};
}
test('a pillion holds its own saddle through the opener marker and leaves with bike velocity and its own fall timer',()=>{
 const {bike,mount,rear}=jackFixture();
 const velocity={x:4,y:1,z:-2},landing={x:1,y:2,z:3},events:unknown[]=[];
 Object.assign(bike,{
  body:{linvel:()=>velocity},pulledOff:WorldBike.prototype.pulledOff,
  sim:{player:{}},jackedPosition:(rear:boolean)=>rear?{foot:landing,heading:0}:undefined,
  leave:(at:unknown)=>{events.push(at);bike.playerPassengerSeat=0;},
  launchRider:(v:unknown)=>events.push(v)
 });
 const saved=WorldBike.onKnockedOff;
 try{
  WorldBike.onKnockedOff=(clip,ms)=>events.push([clip,ms]);
  let time=Math.fround(.3);
  expect(mount.jacked(bike,()=>time,true,true,100200)).toBe(true);
  expect(mount.passengerExiting).toBe(true);
  mount.step(1/60);
  expect(mount.pose()).toBeUndefined();
  expect(mount.time).toBe(0);
  time=19/60;mount.step(1/60);
  expect(mount.pose()).toMatchObject({local:rear,clip:'bikes_hit',seconds:1/60});
  expect(events).toEqual([]);
  time=0;mount.step(1/60);
  expect(events).toEqual([landing,velocity,['bike_fallr',100200]]);
  expect(mount.active||mount.passengerExiting).toBe(false);
  expect([bike.brake,bike.throttle]).toEqual([false,.6]);
 }finally{WorldBike.onKnockedOff=saved;}
});
test.each([['wayfarer','wf_hit'],['quad','quad_ride'],['bmx','bmx_still'],['mtb','mtb_still'],['choppa','choppa_still']])(
 'scripted %s uses ride slot 201 when the opener disappears and drops only the original occupant',(block,key)=>{
  const {bike,mount,front}=jackFixture(block);
  let seated=true;
  const events:string[]=[];
  const start=(rear:boolean)=>mount.jackedScripted(bike,()=>undefined,{
   rear,stillSeated:()=>seated,release:clip=>events.push(clip),finish:()=>events.push('finish')
  });
  expect(mount.pulloutClip(bike,'left')?.key).toBe('bike_elbowl');
  expect(mount.pulloutClip(bike,'right')?.key).toBe('bike_elbowr');
  expect(start(false)).toBe(true);
  mount.step(1/60);
  expect(mount.pose()).toMatchObject({local:front,clip:key});
  mount.step(1/60);
  expect(events).toEqual(['bike_fall_off','finish']);
  expect(start(true)).toBe(true);
  mount.step(1/60);
  seated=false;mount.step(1/60);
  expect(events).toEqual(['bike_fall_off','finish','finish']);
  seated=true;expect(start(true)).toBe(true);
  mount.step(2/60);
  expect(events.slice(-2)).toEqual(['bike_fallr','finish']);
  expect([bike.brake,bike.throttle]).toEqual([false,.6]);
 });
test('bike arrest approaches both sides with the same front-left entry offset',()=>{
 const {bike,mount}=jackFixture();
 expect(mount.dragPoint(bike,'left')?.x).toBeCloseTo(.01-.6);
 expect(mount.dragPoint(bike,'right')?.x).toBeCloseTo(.01+.6);
 Object.assign(bike,{quad:true});
 expect(mount.dragPoint(bike,'left')?.x).toBeCloseTo(-.01-.75);
 expect(mount.dragPoint(bike,'right')?.x).toBeCloseTo(.01+.75);
});

test('bike dismount clears a sloping street and ignores trigger volumes but respects solid obstacles',()=>{
 const sim=new Simulation(),{world}=sim;
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.6,0));
 const bike=Object.assign(Object.create(WorldBike.prototype),{body,sim});
 try{
  const angle=Math.PI/5;
  world.createCollider(RAPIER.ColliderDesc.cuboid(6,.1,6).setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)}));
  world.createCollider(RAPIER.ColliderDesc.cuboid(4,4,4).setSensor(true));
  world.step();
  expect(bike.exitFoot()?.x).toBeCloseTo(-1.2);
  for(const x of [-1.2,1.2])world.createCollider(RAPIER.ColliderDesc.cuboid(.4,3,.4).setTranslation(x,0,0));
  world.step();
  expect(bike.exitFoot()?.z).toBeCloseTo(2);
  world.createCollider(RAPIER.ColliderDesc.cuboid(.4,3,.1).setTranslation(0,0,1.4));
  world.step();
  expect(bike.exitFoot()).toBeNull();
 }finally{sim.dispose();}
});

test('door 18 uses an open 30 degree cone and strict roll threshold in both directions',()=>{
 const north={x:0,z:-1};
 for(const sign of [1,-1]){
  expect(bikeFrontAngle(sign*.49999,-Math.sqrt(.75),north,sign*.09999)).toBe(true);
  expect(bikeFrontAngle(sign*.5,-Math.sqrt(.75),north,0)).toBe(false);
  expect(bikeFrontAngle(0,-3,north,sign*.1)).toBe(false);
  expect(bikeFrontAngle(sign,0,{x:sign,z:0},0)).toBe(true);
 }
 expect(bikeFrontAngle(0,1,north,0)).toBe(false);
});
