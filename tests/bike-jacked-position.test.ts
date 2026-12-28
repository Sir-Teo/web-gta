import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {beforeAll,expect,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {nativeSeatedPedMatrix} from '../src/simulation/nativeSeatedPedMatrix';
import {nativeSeatPosition} from '../src/vehicle/nativeSeatPosition';

beforeAll(async()=>RAPIER.init());

const front={x:.07,y:.22,z:.61},back={x:.02,y:-.41,z:.73};
for(const [name,rear,inverted,blocked] of [
 ['driver',false,false,false],
 ['pillion',true,false,false],
 ['upside-down driver',false,true,false],
 ['driver over a low obstruction',false,false,true],
] as const)test('BikeJacked places the '+name+' at the unleaned seat before falling',()=>{
 const sim=new Simulation(),{world}=sim;
 try{
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.7);
  if(inverted)rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(12,4,-9).setRotation(rotation));
  const bike=Object.assign(Object.create(WorldBike.prototype),{
   sim,body,occupied:!rear,playerPassengerSeat:rear?1:0,riderForward:0,lean:.35,
   assets:{vehicle:{type:'bike'},collision:{bounds:{min:[-.3,-1,-.5],max:[.3,1,1]}}},
   seat:()=>front,backSeat:()=>back,
  }) as WorldBike;
  sim.seatPlayer(body);
  sim.player.heading=bike.heading();
  // 0x4eb038 clears visible lean before SetPedPositionInCar. The seat
  // locates the ped origin, one metre above the game's foot position.
  const local=nativeSeatPosition({front,back,bike:true},rear?0:'driver');
  const at=nativeSeatedPedMatrix(body.translation(),body.rotation(),local).position;
  const foot={x:at.x,y:at.z-1,z:-at.y};
  if(blocked)world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.1,.5).setTranslation(foot.x,foot.y,foot.z));
  world.step();
  expect(bike.pulledOff(rear)).toBe(true);
  expect(bike.playersVehicle).toBe(false);
  // 0x4eb218 only lifts type 49 by .5 on a clear exit. Type 55
  // can still take the +.6 retry (0x4eb2bc) after a blocked first probe.
  expect(sim.player.position.y).toBeCloseTo(foot.y+(blocked?.6:0),5);
  expect(sim.player.position.x).toBeCloseTo(foot.x,5);
  expect(sim.player.position.z).toBeCloseTo(foot.z,5);
  expect(Math.cos(sim.player.heading-bike.heading())).toBeCloseTo(inverted?-1:1,5);
  expect(bike.lean).toBe(0);
 }finally{sim.dispose();}
});

for(const testCase of ['charge','sweep','node','no room'] as const)test('BikeJacked handles '+testCase+' on a BMX',()=>{
 const sim=new Simulation(),{world}=sim;
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setTranslation(0,1,0));
  const bike=Object.assign(Object.create(WorldBike.prototype),{
   sim,body,car:{body},modelId:481,occupied:true,playerPassengerSeat:0,lean:.4,riderForward:0,controlJump:25,
   assets:{vehicle:{type:'bmx'},collision:{bounds:{min:[-.3,-1,-.5],max:[.3,1,1]}}},
   seat:()=>front,backSeat:()=>back,
  }) as WorldBike;
  sim.seatPlayer(body);
  world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.5,0));
  if(testCase!=='charge'){
   // Obstruct all three vertical probes. The path from the frame to
   // the left edge remains clear except in the nearest-node test.
   const width=testCase==='sweep'?.09:4;
   world.createCollider(RAPIER.ColliderDesc.cuboid(width,3,width).setTranslation(.17,1,-.22));
  }
  if(testCase!=='no room')sim.nearestPedNode=()=>({x:6,y:1,z:0});
  world.step();
  body.setLinvel({x:2,y:.25,z:-1},true);
  body.setAngvel({x:.25,y:.25,z:.25},true);
  if(testCase==='no room'){
   expect(bike.pulledOff()).toBe(false);
   expect(bike.occupied).toBe(true);
   return;
  }
  expect(bike.pulledOff()).toBe(true);
  // The rider keeps the event speed even when the sweep stops the bike.
  expect(sim.player.jumpMomentum).toEqual({x:2,z:-1});
  expect(sim.player.verticalSpeed).toBe(.25);
  const foot=sim.player.position;
  if(testCase==='charge')expect(foot.y).toBeCloseTo(front.z-.025,5);
  if(testCase==='sweep'){
   expect(foot.x).toBeCloseTo(-.655,5);
   expect(foot.z).toBeCloseTo(-front.y,5);
   expect({...body.linvel()}).toEqual({x:0,y:-2.5,z:0});
   expect({...body.angvel()}).toEqual({x:0,y:0,z:0});
  }
  if(testCase==='node')expect(foot.x).toBe(6);
 }finally{sim.dispose();}
});

test('a primary pillion victim keeps the pitched rear seat origin, while a secondary victim retreats',()=>{
 const sim=new Simulation(),{world}=sim;
 try{
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI/3);
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(2,3,4).setRotation(rotation));
  const bike=Object.assign(Object.create(WorldBike.prototype),{
   sim,body,occupied:false,playerPassengerSeat:1,lean:.25,assets:{vehicle:{type:'bike'}},
   seat:()=>front,backSeat:()=>back,probeKnockOffSpot:(p:Vector3)=>p,
  }) as WorldBike;
  const local=nativeSeatPosition({front,back,bike:true},0);
  const seat=bike.worldPoint(local),first=bike.jackedPosition(true,false)!,second=bike.jackedPosition(true,true)!;
  expect(first.foot.z).toBeCloseTo(seat.z,6);
  expect(first.foot.y).toBeCloseTo(seat.y-1,6);
  expect(second.foot.z-first.foot.z).toBeCloseTo(.4,6);
 }finally{sim.dispose();}
});
