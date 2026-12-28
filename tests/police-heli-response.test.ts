import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {FixedClock} from '../src/core/FixedClock';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPolice} from '../src/simulation/WorldPolice';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {heliBuildingHit,policeSearchlightBeam} from '../src/simulation/policeHeli';
import {searchlightBeam} from '../src/render/SearchlightBeams';

beforeAll(async()=>{await RAPIER.init();});

function response(){
 const sim=new Simulation(),clock=new FixedClock();
 sim.timeMinutes=23*60;
 const feet={x:100,y:9,z:-100};
 Object.assign(sim.player.position,feet);Object.assign(sim.player.previous,feet);
 const fleet={planes:new Set<WorldPlane>()},law={level:3,native:{helisRequired:1,backOff:false,useNewsHeli:true}};
 const police=new WorldPolice(sim,fleet as never,law as never,{} as never,'air-test:',()=>.5);
 const install=(modelId:number)=>{
  const airframe={modelId,health:1000,heliPilot:undefined as {mission:number}|undefined,
   body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(100,35,-90)),
   setResponseHeliMission(mission:number){this.heliPilot={mission};}};
  const h=airframe as unknown as WorldPlane;
  fleet.planes.add(h);police.helis.push(h);return h;
 };
 const aircraft=install(497),shots:number[]=[],frames:number[]=[];
 police.onHeliShot=(h,round)=>{
  expect(h).toBe(aircraft);expect(round.intensity).toBe(20);
  shots.push(police['gameTimeMs']);
 };
 let frame=0;
 const until=(ms:number)=>{
  while(clock.tick*1000<ms*60)clock.advance(clock.step,(_,endMs,current)=>{
   police['gameTimeMs']=Math.trunc(endMs);
   const previous=police['heliFrameMs'];
   police['updateHelis'](undefined,current!==frame);
   if(previous!==police['heliFrameMs'])frames.push(police['heliFrameMs']);
   frame=current;
  });
 };
 return {sim,law,police,aircraft,shots,frames,until,install};
}

test('response control consumes the exact fixed-clock game frames, including fractional boundaries',()=>{
 const {sim,frames,until}=response();
 try{
  until(200);
  expect(frames).toEqual([33,66,100,133,166,200]);
 }finally{sim.world.free();}
});

test('a roof catches the searchlight and restarts the firing delay while a sensor is transparent',()=>{
 const {sim,police,aircraft,until,shots}=response();
 try{
  const roof=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(100,20,-100));
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(100,29,-100).setSensor(true));
  sim.world.step();
  until(14000);
  const light=police.searchlights.get(aircraft)!;
  expect(light).toMatchObject({illuminated:true,locked:true,target:{x:100,y:100,z:10}});
  const beam=policeSearchlightBeam(aircraft.body,light,(a,b)=>heliBuildingHit(sim.world,a,b));
  expect(beam.cone.spot.z).toBeCloseTo(20.5,4);
  expect(shots).toHaveLength(0);
  sim.world.removeCollider(roof,true);sim.world.step();
  sim.timeMinutes=12*60;
  until(22000);
  expect(shots).toHaveLength(0);
  until(23500);
  expect(police.searchlights.get(aircraft)).toMatchObject({locked:true,illuminated:false});
  expect(shots.length).toBeGreaterThan(1);
  expect(shots[1]-shots[0]).toBeGreaterThanOrEqual(166);
  expect(shots[1]-shots[0]).toBeLessThanOrEqual(167);
 }finally{sim.world.free();}
});

test('news, airborne targets and departing aircraft never contribute a pursuit beam or fire',()=>{
 const {sim,law,police,aircraft,install,until,shots}=response();
 try{
  law.level=4;law.native.helisRequired=2;law.native.useNewsHeli=true;
  const news=install(488);
  until(4000);
  expect(news.heliPilot?.mission).toBe(41);
  expect([...police.searchlights.keys()]).toEqual([aircraft]);
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(103,13,-99));
  police.heliPlayerVehicle=()=>({body,aircraft:true});
  until(11000);
  expect(police.searchlights.size).toBe(0);
  expect(shots).toHaveLength(0);
  // Returning to a surface vehicle resumes the existing clocks. The aircraft
  // branch in ProcessControl skips tracking without resetting the deadline.
  police.heliPlayerVehicle=()=>({body,aircraft:false});
  until(11500);
  expect(police.searchlights.get(aircraft)?.target).toEqual({x:103,y:99,z:13});
  const beforeWithdrawal=shots.length;
  expect(beforeWithdrawal).toBeGreaterThan(0);
  law.native.helisRequired=0;law.level=0;
  until(18000);
  expect(aircraft.heliPilot?.mission).toBe(42);
  expect(news.heliPilot?.mission).toBe(42);
  expect(police.searchlights.size).toBe(0);
  expect(shots).toHaveLength(beforeWithdrawal);
 }finally{sim.world.free();}
});

test('the brightest beam vertex follows the day/night balance and the ground end stays dark',()=>{
 const origin={x:0,y:0,z:10},camera={x:1,y:0,z:10};
 const near=[camera,{x:0,y:1,z:10}],ground=[{x:1,y:0,z:0},{x:0,y:1,z:0}];
 const colors=(night:number)=>searchlightBeam(origin,near,ground,camera,night).colors.slice(0,8);
 expect(colors(0)).toEqual([20,20,25,255,0,0,0,255]);
 expect(colors(1)).toEqual([50,50,63,255,0,0,0,255]);
});
