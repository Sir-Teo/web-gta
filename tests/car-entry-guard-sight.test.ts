import {expect,test} from 'vitest';
import {Quaternion,Vector3} from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {nativeSeatedPedMatrix} from '../src/simulation/nativeSeatedPedMatrix';
import {parkedCarEntry} from './carEntryFixture';

test('VCRASH1 checks guard facing while the driver aligns and closes the door',async()=>{
 const {sim,entry,car}=await parkedCarEntry(490,.85);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.5,0));
 // Model 490 l77 at +1357, with patrol l87 turning from +2470 toward +2487.
 const yaw=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),107.4866*Math.PI/180);
 car.body.setRotation(yaw,true);
 const q={x:-1295.20764+1291.94775,y:.03,z:-2506.54834+2497.78174};
 const heading=Math.atan2(-1310.58423+1295.20764,-2517.54297+2506.54834);
 const guard={actor:{player:{position:q}},scriptPedType:24,ranges:{sense:70}};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim,playerSeatOrigin:()=>car.occupied?nativeSeatedPedMatrix(car.body.translation(),car.body.rotation(),car.seatPose('driver').local).position:undefined,
 });
 const check=(phase:string,occupied:boolean)=>{
  expect(entry.phase).toBe(phase);
  expect(car.occupied).toBe(occupied);
  expect(sim.playerCollider.isEnabled()).toBe(false);
  const t=sim.player.position,distance=Math.hypot(t.x-q.x,t.z-q.z);
  expect.soft(crowd.seesForAcquaintance(guard,heading,distance),phase).toBe(occupied);
  expect.soft(crowd.seesForAcquaintance(guard,heading+Math.PI,distance),phase).toBe(true);
 };
 const dt=1/60,advance=(phase:string)=>{
  for(let i=0;i<300&&entry.phase!==phase;i++)entry.step(dt,{moving:false,pedal:false});
 };
 const door=car.worldPoint(entry.doorPoint(car,'left')!);
 sim.placePlayerFeet(door.x,.03,door.z);
 sim.world.step();
 expect(entry.enter(car)).toBe(true);
 entry.approach(dt,{x:0,y:0,jump:false,sprint:false,cameraYaw:0},{x:0,y:0,quit:false});
 check('align',false);
 advance('seated');
 check('seated',true);
 expect(entry.exit()).toBe(true);
 advance('closeOutside');
 check('closeOutside',false);
});
