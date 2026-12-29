import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {readWater} from '../src/assets/water';
import {WaterLevelIndex} from '../src/world/waterLevel';
import {hovercraftOverWater} from '../src/simulation/nativeSceneDestination';
import {parkedCarEntry} from './carEntryFixture';

const water=new WaterLevelIndex(readWater(readFileSync('public/play/world/files/water.dat','utf8')).polygons);
const beach={x:560,z:1950};

async function overWater(id=539){
 const {sim,car}=await parkedCarEntry(id,0);
 car.waterLevel=water.level.bind(water);
 // Match the script spawn over Santa Maria Beach before the first physics step.
 car.body.setTranslation({...beach,y:1.5-car.collisionBounds.min[2]},true);
 car.frozen=true;
 return {sim,car,over:(handles:number[]=[])=>hovercraftOverWater(sim.world,handles,car.body,car.hovercraftWaterLevel())};
}

test('a frozen Vortex can settle over open water before any suspension contacts',async()=>{
 const {car,over}=await overWater();
 expect(over()).toBe(true);
 car.frozen=false;
 car.body.setTranslation({...beach,y:car.car.roadPose.frontHeight},true);
 expect(over()).toBe(true);
 car.body.setTranslation({x:2514,y:13.7,z:1680},true);
 expect(over()).toBe(false);
});

test('a bridge deck and water below the height window still require road support',async()=>{
 const {sim,car,over}=await overWater();
 const p=car.body.translation();
 const deck=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(8,.1,8).setTranslation(p.x,1,p.z));
 // A candidate deck matters even before the broad phase sees it.
 expect(over([deck.handle])).toBe(false);
 sim.world.step();
 // A retired deck cannot support the next window.
 expect(over()).toBe(true);
 const seabed=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(8,.1,8).setTranslation(p.x,-3,p.z));
 expect(over([seabed.handle])).toBe(true);
 car.body.setTranslation({...beach,x:p.x+10,y:21},true);
 expect(over()).toBe(false);
});

test('an ordinary car cannot use hovercraft support',async()=>{
 const {over}=await overWater(492);
 expect(over()).toBe(false);
});

test('an overturned, drowning or wrecked Vortex cannot use hovercraft support',async()=>{
 const {car,over}=await overWater();
 car.body.setRotation({x:0,y:0,z:1,w:0},true);
 expect(over()).toBe(false);
 car.body.setRotation({x:0,y:0,z:0,w:1},true);
 car.drowning=true;
 expect(over()).toBe(false);
 car.drowning=false;car.wrecked=true;
 expect(over()).toBe(false);
});

test('the Vortex accelerates on water without the car wheel coast brake',async()=>{
 const {sim,car}=await overWater();
 car.frozen=false;
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.body.setTranslation({x:0,y:.4,z:300},true);
 car.waterLevel=()=>0;
 car.setPedInAsDriver();
 for(let i=0;i<720;i++){
  car.beforeStep(1/60,{x:0,y:1},false);
  sim.world.step();
  car.afterStep(1/60);
 }
 // At full throttle the propeller settles near 27.7 m/s on flat water.
 // Treating its idle wheels as car wheels held the hull under 26 m/s.
 expect(car.wheelGround.map(g=>g?.material)).toEqual([39,39,39,39]);
 expect(-car.body.linvel().z).toBeGreaterThan(27);
 expect(-car.body.linvel().z).toBeLessThan(28);
});
