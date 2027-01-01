import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});

function fixture(quad:boolean,secondsSinceImpact:number){
 const world=new RAPIER.World({x:0,y:0,z:0});
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setRotation({x:0,y:0,z:1,w:0}));
 const vehicle:WorldBike|WorldCar=quad
  ?Object.assign(Object.create(WorldBike.prototype),{body,assets:{vehicle:{type:'quad'}},modelId:471,lastCollisionSeconds:secondsSinceImpact})
  :Object.assign(Object.create(WorldCar.prototype),{car:{body},collisionAge:secondsSinceImpact});
 return {world,body,vehicle};
}

for(const quad of [false,true]){
 const name=quad?'quad':'car';
 test.each([1/60,1/25])(`a tipped ${name} slows by one tenth per rejected jump at %f seconds`,dt=>{
  const {world,body,vehicle}=fixture(quad,.999);
  try{
   body.setLinvel({x:8,y:6,z:-2},true);
   body.setAngvel({x:2,y:-3,z:1},true);
   expect(vehicle.canJumpOut(dt)).toBe(false);
   expect(body.linvel()).toMatchObject({x:expect.closeTo(7.2),y:expect.closeTo(5.4),z:expect.closeTo(-1.8)});
   expect(body.angvel()).toMatchObject({x:expect.closeTo(1.8),y:expect.closeTo(-2.7),z:expect.closeTo(.9)});
   body.setLinvel({x:1,y:0,z:0},true);
   expect(vehicle.canJumpOut(dt)).toBe(false);
   expect(body.linvel().x).toBeCloseTo(Math.max(0,1-40*dt),5);
   expect(body.angvel().x).toBeCloseTo(1.62);
   body.setLinvel({x:0,y:0,z:0},true);
   expect(vehicle.canJumpOut(dt)).toBe(false);
   expect(body.linvel().x).toBe(0);
  }finally{world.free();}
 });
 test(`a tipped ${name} loses its high-speed exception exactly one second after impact`,()=>{
  const {world,body,vehicle}=fixture(quad,1);
  try{
   body.setLinvel({x:40,y:0,z:0},true);
   expect(vehicle.canJumpOut()).toBe(false);
   body.setLinvel({x:6,y:0,z:0},true);
   expect(vehicle.canJumpOut()).toBe(false);
   expect(body.linvel().x).toBe(6);
  }finally{world.free();}
 });
}
