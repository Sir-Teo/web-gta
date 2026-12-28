import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test} from 'vitest';
import type {Vec3} from '../src/core/math';
import {fixedCarImpactIntensity} from '../src/simulation/nativeCarDamage';
import {fixedImpactFrame,strongestFixedImpact} from '../src/simulation/vehiclePropContacts';

beforeAll(async()=>{await RAPIER.init();});

const zero={x:0,y:0,z:0};

// A translated vehicle touches a wall at rest. The solver has no rigid
// impulse to contribute, even if the component moves into the wall.
function wallContact(fixedBody:boolean,velocityAt?:(point:Vec3)=>Vec3,pre=zero,minimum=0){
 const world=new RAPIER.World(zero);
 try{
  const desc=RAPIER.ColliderDesc.cuboid(2,2,.5).setTranslation(3,4,6);
  const wall=fixedBody?world.createCollider(desc,world.createRigidBody(RAPIER.RigidBodyDesc.fixed())):undefined;
  const car=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(3,4,5));
  const part=world.createCollider(RAPIER.ColliderDesc.ball(.5).setMass(1500),car);
  const other=wall??world.createCollider(desc);
  world.step();
  const frame=fixedImpactFrame(car,pre,zero,1500,3000,world.timestep,false);
  let contacts=0,intensity:number|undefined;
  world.contactPair(part,other,(manifold,flipped)=>{
   contacts+=manifold.numContacts();
   expect(manifold.contactImpulse(0)).toBe(0);
   const n=manifold.normal(),normal=flipped?n:{x:-n.x,y:-n.y,z:-n.z};
   intensity=strongestFixedImpact(frame,part,other,manifold,flipped,normal,minimum,velocityAt)?.intensity;
  });
  expect(contacts).toBe(1);
  return intensity;
 }finally{world.free();}
}

test.each([true,false])('moving surface hits fixed scenery at the vehicle world point (fixed body %s)',fixedBody=>{
 const velocityAt=(point:Vec3)=>{
  expect(point).toEqual({x:3,y:4,z:5.5});
  return {x:0,y:8,z:1};
 };
 expect(wallContact(fixedBody)).toBeUndefined();
 const impact=wallContact(fixedBody,velocityAt);
 expect(impact).toBeCloseTo(31.5,4);
 expect(wallContact(fixedBody,velocityAt,zero,impact)).toBeUndefined();
});

test('a withdrawing part can cancel or reverse chassis speed against a building',()=>{
 const approaching={x:0,y:0,z:1};
 expect(wallContact(true,undefined,approaching)).toBeCloseTo(31.5,4);
 for(const z of [-1,-2])expect(wallContact(true,()=>({x:0,y:0,z}),approaching)).toBeUndefined();
});

test('component motion adds to spin without changing the lever arm or slow inverted chassis gate',()=>{
 const motion={linear:[0,0,0],angular:[0,0,.02],mass:1500,turnMass:3000,slowLimit:.0112} as const;
 // One metre off centre gives 1000 effective mass. Spin and part motion
 // each close by .02 native units, while the chassis has no linear speed.
 expect(fixedCarImpactIntensity(motion,[0,1,0],[1,0,0],[-.02,0,0])).toBeCloseTo(38,4);
 expect(fixedCarImpactIntensity(motion,[0,1,0],[1,0,0],[.02,0,0])).toBe(0);
 expect(fixedCarImpactIntensity(motion,[0,0,0],[1,0,0],[-.02,0,0])).toBeCloseTo(28.5,4);
});
