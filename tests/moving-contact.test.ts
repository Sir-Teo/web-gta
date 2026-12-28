import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test,vi} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import type {NativeCollisionSource} from '../src/simulation/nativeCollision';
import {scriptVehicleProp} from '../src/simulation/scriptVehicleProp';
import {resolveVehicleProps} from '../src/simulation/vehiclePropContacts';

beforeAll(async()=>{await RAPIER.init();});
const zero={x:0,y:0,z:0};

function push({speed=12,material=65,disabled=false,preY=0,dynamic=false,effect=0,shared=0,duplicate=false,uprootLimit=0,incoming=0}={}){
 const world=new RAPIER.World(zero);
 try{
  const car=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
  const sources=new Map<number,NativeCollisionSource>();
  const count=duplicate?2:1;
  for(let index=0;index<count;index++){
   const part=world.createCollider(RAPIER.ColliderDesc.ball(.5).setMass(1500/count),car);
   sources.set(part.handle,{kind:'sphere',index,surface:{material,flags:0,brightness:0,light:0}});
   if(disabled)part.setSolverGroups(0);
  }
  const propBody=world.createRigidBody((dynamic?RAPIER.RigidBodyDesc.dynamic():RAPIER.RigidBodyDesc.kinematicPositionBased()).setTranslation(0,1,0));
  const shape=world.createCollider(RAPIER.ColliderDesc.ball(.5).setMass(100),propBody);
  const objects=new ScmObjects();
  objects.objectInfo=()=>({mass:100,colDamageEffect:effect,colDamageMultiplier:1,smashMultiplier:1});
  const obj=objects.create(1558,zero,{external:false,missionCleanup:false});
  const motion={move:{...zero,y:shared},turn:zero};
  if(dynamic){
   objects.setDynamic(obj.handle,true);
   car.setLinvel(motion.move,true);propBody.setLinvel(motion.move,true);
  }
  const prop=scriptVehicleProp(objects,obj.handle,{turnMass:100,elasticity:.05,uprootLimit},'playerVehicle',{move:{...zero,y:shared+incoming},turn:zero},486)!;
  const uproot=vi.spyOn(prop,'uproot'),damage=vi.spyOn(prop,'damaged');
  world.step();
  let points=0;
  for(const handle of sources.keys())world.contactPair(world.getCollider(handle),shape,m=>points+=m.numContacts());
  expect(points).toBeGreaterThanOrEqual(count);
  const result=resolveVehicleProps({world,body:car,pre:{...zero,y:preY+shared},preTurn:zero,playerColliderHandle:-1,
   mass:1500,turnMass:3000,occupied:true,wrecked:false,propFor:other=>other.handle===shape.handle?prop:undefined,
   componentOnly:true,component:{sources,velocityAt:()=>({...zero,y:speed})}});
  return {obj,result,uproot,damage,carY:car.linvel().y-shared,propY:propBody.linvel().y-shared};
 }finally{world.free();}
}

test('a blade uproots a static script prop once and leaves only recoil in the chassis velocity',()=>{
 const {obj,result,uproot,carY}=push({duplicate:true});
 expect(result.uprooted).toBe(1);
 expect(uproot).toHaveBeenCalledTimes(1);
 expect(uproot.mock.calls[0][0].y).toBeCloseTo(11.8125,4);
 expect(obj.isStatic).toBe(false);
 expect(carY).toBeCloseTo(-.23625,5);
});

test('a retracting part cancels chassis closing speed before the static damage and uproot checks',()=>{
 const {obj,uproot,damage}=push({speed:-12,preY:12,effect:200});
 expect(uproot).not.toHaveBeenCalled();
 expect(damage).not.toHaveBeenCalled();
 expect(obj.health).toBe(1000);
});

test('ordinary collision damage breaks a static prop before it can be uprooted',()=>{
 const {obj,result,damage,uproot}=push({effect:200});
 expect(damage).toHaveBeenCalledTimes(1);
 expect(uproot).not.toHaveBeenCalled();
 expect(result.smashed).toBe(1);
 expect(obj).toMatchObject({broken:true,lastWeaponDamage:50});
});

test('a dynamic prop hit receives ordinary weapon 50 damage once, with no load latch or weapon 49 hit',()=>{
 const {obj,damage,propY}=push({dynamic:true,effect:20,duplicate:true});
 expect(damage).toHaveBeenCalledTimes(1);
 expect(obj.health).toBeCloseTo(1000-23.625,4);
 expect(obj.lastWeaponDamage).toBe(50);
 expect(propY).toBeCloseTo(11.8125,4);
 expect(push({dynamic:true,effect:20,speed:6}).obj.health).toBe(1000);
});

test('shared descent and extra touching colliders do not amplify the push',()=>{
 const single=push({dynamic:true}),double=push({dynamic:true,shared:-3,duplicate:true});
 expect(single.propY).toBeGreaterThan(0);
 expect(double.propY).toBeCloseTo(single.propY,5);
 expect(double.carY).toBeCloseTo(single.carY,5);
});

test.each([{material:0},{disabled:true},{speed:-12},{speed:0}])('no push on inactive or receding contact %j',options=>{
 const {propY,carY,damage}=push({...options,dynamic:true,effect:20});
 expect(propY).toBe(0);expect(carY).toBe(0);
 expect(damage).not.toHaveBeenCalled();
});

test('a stationary chassis cannot repeat the component damage when the object stays anchored',()=>{
 const {obj,uproot,damage}=push({speed:1,effect:20,uprootLimit:500});
 expect(uproot).not.toHaveBeenCalled();
 expect(damage).toHaveBeenCalledTimes(1);
 expect(obj.health).toBeCloseTo(1000-31.5,4);
});

test('a damageable prop records the incoming speed before the solver arrests its fall',()=>{
 const {obj,damage}=push({dynamic:true,effect:20,incoming:-12});
 expect(damage).toHaveBeenCalledTimes(1);
 expect(obj.health).toBeCloseTo(1000-47.25,4);
});

test('an anchored prop retains the combined intensity when the rigid chassis also closes',()=>{
 const {obj,damage,uproot,result}=push({speed:1,preY:.5,effect:20,uprootLimit:500});
 expect(uproot).not.toHaveBeenCalled();
 // The rigid overload rewrites only the car's record (15.75). The
 // object still has the first combined intensity (47.25).
 expect([...result.impactOverrides!.values()][0]?.intensity).toBeCloseTo(15.75,4);
 expect(damage).toHaveBeenCalledTimes(2);
 expect(obj.health).toBeCloseTo(1000-2*47.25,4);
});
