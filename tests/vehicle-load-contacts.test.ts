import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {ScmObjects} from '../src/engine/ScmObjects';
import {WorldCar} from '../src/simulation/WorldCar';
import {scriptVehicleProp} from '../src/simulation/scriptVehicleProp';

beforeAll(async()=>{await RAPIER.init();});

// A single solver step gives real contact normals, lever arms and impulses.
// Only run the moving-component pass, independently of ordinary prop damage.
function contact({vertical=0,closing=0,side=false,lift=0,health=1000,occupied=true,missionCar=false}={},competing?:'wall'|'chassis'){
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  const modelId=lift?530:406;
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinvel(0,vertical,0).lockRotations());
  const bed=world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5).setMass(10000),body);
  // The crate lands on the bed while striking a vertical face at three times the speed.
  const wall=competing&&world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.4,.4).setTranslation(-1,1,0)
   .setFriction(0).setMass(0),competing==='chassis'?body:world.createRigidBody(RAPIER.RigidBodyDesc.fixed()));
  const load=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(side?1:0,side?0:1,0)
   .setLinvel(competing?-3*closing:side?-closing:0,side?vertical:vertical-closing,0).lockRotations());
  const crate=world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5).setMass(1000),load);
  world.step();
  const impulses:number[]=[];
  world.contactPair(bed,crate,m=>{
   expect(m.numSolverContacts()).toBeGreaterThan(0);
   for(let i=0;i<m.numContacts();i++)impulses.push(m.contactImpulse(i)/50);
  });
  expect(impulses.length).toBeGreaterThan(1);
  let horizontal=0;
  if(wall)world.contactPair(wall,crate,m=>{
   expect(m.normal().y).toBeCloseTo(0);
   for(let i=0;i<m.numContacts();i++)horizontal=Math.max(horizontal,m.contactImpulse(i)/50);
  });
  const pool=new ScmObjects();
  pool.objectInfo=()=>({mass:1000,colDamageEffect:200,colDamageMultiplier:1,smashMultiplier:1});
  const object=pool.create(1558,load.translation(),{external:false,missionCleanup:false});
  pool.setDynamic(object.handle,true);
  pool.setHealth(object.handle,health);
  const prop=scriptVehicleProp(pool,object.handle,{turnMass:1000},'load')!;
  const damage=vi.spyOn(prop,'damageLoad'),support=vi.fn();
  const stepPairs=[[bed,crate]],sources=new Map([[bed.handle,{kind:'box',surface:{material:65}}]]);
  if(wall&&competing==='chassis'){
   stepPairs.push([wall,crate]);
   sources.set(wall.handle,{kind:'box',surface:{material:0}});
  }
  const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
   sim:{world},modelId,mass:10000,turnMass:10000,occupied,missionCar,stepPairs,
   car:{body,sources},
   movingComponent:{angle:lift},movingCollisionAngle:lift,lastComponentAngle:0,loadObjectFor:()=>prop,supportVehicleLoad:support,
  });
  const before=load.linvel().y;
  car['activateVehicleLoads'](1/60);
  return {object,damage,support,impulses,horizontal,deltaY:load.linvel().y-before,handle:crate.handle};
 }finally{world.free();}
}

test('a load descending in sync with its bed has no impact and cannot bind on a zero solver impulse',()=>{
 const result=contact({vertical:-1});
 expect(Math.max(...result.impulses)).toBe(0);
 expect(result.object.health).toBe(1000);
 expect(result.damage).not.toHaveBeenCalled();
 expect(result.support).not.toHaveBeenCalled();
 expect(result.deltaY).toBe(0);
});

test.each([-1,1])('a rising fork adds the same contact speed at rest and with %i m/s shared vertical speed',vertical=>{
 const still=contact({lift:10}),moving=contact({lift:10,vertical});
 expect(still.object.health).toBeLessThan(995);
 expect(still.deltaY).toBeGreaterThan(0);
 expect(moving.object.health).toBeCloseTo(still.object.health,4);
 expect(moving.deltaY).toBeCloseTo(still.deltaY,5);
 for(const result of [still,moving])expect(result.support).toHaveBeenCalledWith(expect.anything(),result.handle,true);
});

test('a side-only dumper hit damages once with the strongest contact before checking support',()=>{
 const {object,damage,support,impulses}=contact({side:true,closing:1});
 const strongest=Math.max(...impulses);
 expect(strongest).toBeGreaterThan(5);
 expect(damage).toHaveBeenCalledTimes(1);
 expect(damage).toHaveBeenCalledWith(strongest,406,true);
 expect(object.health).toBeCloseTo(1000-strongest,4);
 expect(object.lastWeaponDamage).toBe(49);
 expect(support).not.toHaveBeenCalled();
});

test('a dumper bed cannot attach a load destroyed by its own upward contact',()=>{
 const live=contact({closing:1}),broken=contact({closing:1,health:1});
 expect(live.support).toHaveBeenCalledWith(expect.anything(),live.handle,true);
 expect(broken.object).toMatchObject({health:0,broken:true,lastWeaponDamage:49});
 expect(broken.support).not.toHaveBeenCalled();
});

test('a stronger collision with another body rules out both bed damage and support',()=>{
 const {impulses,horizontal,damage,support,object}=contact({closing:1},'wall');
 expect(Math.max(...impulses)).toBeGreaterThan(0);
 expect(horizontal).toBeGreaterThan(Math.max(5,...impulses));
 expect(damage).not.toHaveBeenCalled();
 expect(support).not.toHaveBeenCalled();
 expect(object.health).toBe(1000);
});

test('a positive bed contact uses the stronger chassis hit for both damage and direction',()=>{
 const {impulses,horizontal,damage,support,object}=contact({closing:1},'chassis');
 expect(Math.max(...impulses)).toBeGreaterThan(0);
 expect(horizontal).toBeGreaterThan(Math.max(5,...impulses));
 expect(damage).toHaveBeenCalledTimes(1);
 expect(damage).toHaveBeenCalledWith(horizontal,406,true);
 expect(object.health).toBeCloseTo(1000-horizontal,4);
 expect(support).not.toHaveBeenCalled();
});

test('a released forklift loses its last lift impulse but a mission forklift can still raise a load',()=>{
 const parked=contact({lift:10,occupied:false});
 expect(parked.deltaY).toBeCloseTo(0,5);
 expect(parked.damage).not.toHaveBeenCalled();
 expect(contact({lift:10,occupied:false,missionCar:true}).deltaY).toBeGreaterThan(0);
});
