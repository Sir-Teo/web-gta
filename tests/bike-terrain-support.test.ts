import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import type {ColModel} from '../src/assets/col';
import {WorldBike} from '../src/simulation/WorldBike';
import {assertInstalledVehicleClearance} from '../src/simulation/nativeSceneDestination';
import {bikeWheelSuspensionRays} from '../src/vehicle/nativeBikeWheels';

beforeAll(async()=>{await RAPIER.init();});

test('the airborne clearance check accepts a gap but rejects a bridge beam intersecting the bike',()=>{
 const world=new RAPIER.World({x:0,y:-9.81,z:0});
 try{
  const bike=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,38,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.4,1),bike);
  const bounds:Pick<ColModel['bounds'],'min'|'max'>={min:[-.25,-1,-.4],max:[.25,1,.4]};
  const slope=world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10).setTranslation(0,31,0));
  const beam=world.createCollider(RAPIER.ColliderDesc.cuboid(2,.3,.2).setTranslation(0,38,.8));
  const check=(handles:number[])=>assertInstalledVehicleClearance(world,handles,bike,bounds);
  expect(()=>check([slope.handle])).not.toThrow();
  expect(()=>check([slope.handle,beam.handle])).toThrow('obstructs the occupied vehicle');
 }finally{world.free();}
});

// With the axle above the edge of a step, only one of CBike's paired
// suspension lines reaches the new terrain. Query before the first world step.
for(const type of ['bike','bmx','quad'] as const){
 test(`${type} checks the contacts used by its wheels during a terrain replacement`,()=>{
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try{
   const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.48,0));
   const wheelSupports=[1,-1].map(y=>({center:{x:0,y,z:0},radius:.4}));
   const pairs=wheelSupports.map(wheel=>bikeWheelSuspensionRays(wheel,.12,-.14));
   const suspensionLines=type==='bike'?pairs.flatMap(({x,z,forward,backward,length})=>
    [forward,backward].map(y=>({x,y,z,length}))):[];
   const bike=Object.assign(Object.create(WorldBike.prototype),{body,sim:{world},wheelSupports,
    suspensionLines,bicycleRays:type==='bmx'?pairs:[]}) as WorldBike;
   const ledge=(z:number)=>world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.1,.04).setTranslation(0,-.1,z)).handle;
   for(const z of [-1.2,-.8,.8,1.2]){
    const handles=[ledge(z)];
    if(type==='quad')expect(()=>bike.assertTerrainSupport(handles)).toThrow('does not support');
    else expect(bike.assertTerrainSupport(handles).y).toBeCloseTo(0);
   }
   const center=[ledge(-1)];
   if(type==='bike')expect(()=>bike.assertTerrainSupport(center)).toThrow('does not support');
   else expect(bike.assertTerrainSupport(center).y).toBeCloseTo(0);
   expect(()=>bike.assertTerrainSupport([ledge(5)])).toThrow('does not support');
  }finally{world.free();}
 });
}
