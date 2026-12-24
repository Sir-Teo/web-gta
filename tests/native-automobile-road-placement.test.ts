import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {placeAutomobileOnRoad} from '../src/simulation/nativeAutomobileRoadPlacement';

beforeAll(async()=>{await RAPIER.init();});

const pose={frontY:2,rearY:1,frontHeight:.8,rearHeight:1};

test('the nearest road at each axle sets pitch and the wheelbase-weighted height',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,2,0));
  for(const [z,y] of [[-2,2.4],[-2,-1],[1,1]]){
   // The upward ray hits the lower face. The downward ray hits the upper face.
   const centre=y+(y>2?.05:-.05);
   world.createCollider(RAPIER.ColliderDesc.cuboid(2,.05,.5).setTranslation(0,centre,z));
  }
  world.step();
  placeAutomobileOnRoad(world,body,pose);
  expect(body.translation().y).toBeCloseTo((3.2+2*2)/3,5);
  expect(2*Math.asin(body.rotation().x)).toBeCloseTo(Math.atan2(1.2,3),5);
 }finally{world.free();}
});

test('a car outside the five metre road probes keeps its authored airborne pose',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,6,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(4,.1,4));
  world.step();
  const rotation=body.rotation();
  placeAutomobileOnRoad(world,body,pose);
  expect(body.translation().y).toBe(6);
  expect(body.rotation()).toEqual(rotation);
 }finally{world.free();}
});
