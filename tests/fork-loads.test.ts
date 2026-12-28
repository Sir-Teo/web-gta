import {expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {VehicleLoads} from '../src/simulation/VehicleLoads';
import {ScmObjects} from '../src/engine/ScmObjects';

test('a single full lowering step releases at the new height and restores material and gravity',async()=>{
 await RAPIER.init();
 const sim=new Simulation(),{world}=sim;
 try{
  const truck=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,10,0));
  const crate=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,12,-1.8).setGravityScale(.75));
  const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(.45,.5,.45).setRestitution(.35),crate);
  const loads=new VehicleLoads(530,sim),release=vi.fn();
  loads.attach(truck,crate,1.5,{active:()=>true,onRemove:()=>{},release});
  expect(collider.restitution()).toBeCloseTo(.2);
  expect(crate.gravityScale()).toBe(0);
  truck.setTranslation({x:3,y:10,z:0},true);
  loads.step(truck,{offset:0,angle:0,previous:2500});
  expect(loads.has(crate.handle)).toBe(false);
  expect(crate.translation()).toMatchObject({x:3,y:10.5});
  expect(crate.gravityScale()).toBeCloseTo(.75);
  expect(collider.restitution()).toBeCloseTo(.35);
  expect(crate.linvel().y).toBe(0);
  expect(crate.linvel().x).toBeCloseTo(-crate.linvel().z);
  expect(release).toHaveBeenCalledTimes(1);
 }finally{sim.dispose();}
});

test('the dumper uses the chassis frame and releases on the first tipping step, even for a new attachment',async()=>{
 await RAPIER.init();
 const sim=new Simulation(),{world}=sim;
 try{
  const truck=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,8,0));
  const rock=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,10,2));
  const loads=new VehicleLoads(406,sim),release=vi.fn(),bind={active:()=>true,onRemove:()=>{},release};
  loads.attach(truck,rock,.4,bind);
  truck.setTranslation({x:5,y:9,z:2},true);
  truck.setRotation({x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  truck.setLinvel({x:2,y:1,z:3},true);
  truck.setAngvel({x:0,y:1,z:0},true);
  loads.step(truck,{offset:0,angle:0,previous:2000});
  expect(rock.translation().x).toBeCloseTo(7);
  expect(rock.translation().y).toBeCloseTo(11);
  expect(rock.translation().z).toBeCloseTo(2);
  expect(rock.linvel().z).toBeCloseTo(1);
  expect(rock.gravityScale()).toBe(0);
  loads.clear();
  loads.attach(truck,rock,.01,bind);
  loads.step(truck,{offset:.01,angle:50,previous:0});
  expect(release).toHaveBeenCalledTimes(2);
  expect(loads.size).toBe(0);
  expect(rock.gravityScale()).toBe(1);
  expect(rock.linvel().y).toBeCloseTo(2);
  expect(rock.angvel().y).toBeCloseTo(1);
 }finally{sim.dispose();}
});

test.each(['immediate','later'])('dumper rock restitution after %s release on tipping',async timing=>{
 await RAPIER.init();
 const sim=new Simulation(),{world}=sim;
 try{
  const truck=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,8,0));
  const rock=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,11,0));
  const collider=world.createCollider(RAPIER.ColliderDesc.ball(.5).setRestitution(.35),rock);
  const loads=new VehicleLoads(406,sim),release=vi.fn();
  loads.attach(truck,rock,timing==='immediate'?0.01:0,{active:()=>true,onRemove:()=>{},release});
  if(timing==='later'){
   loads.step(truck,{offset:0,angle:0,previous:0});
   expect(loads.has(rock.handle)).toBe(true);
   expect(collider.restitution()).toBeCloseTo(.2);
  }
  loads.step(truck,{offset:.01,angle:50,previous:0});
  expect(loads.has(rock.handle)).toBe(false);
  expect(release).toHaveBeenCalledTimes(1);
  expect(rock.gravityScale()).toBe(1);
  // ProcessControl writes .2 *after* AttachEntityToEntity's first PositionAttachedEntity.
  expect(collider.restitution()).toBeCloseTo(timing==='immediate'?0.2:0.35);
  if(timing==='immediate'){
   // The original material belongs to the object, even on a different carrier.
   const nextTruck=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,8,0));
   const nextLoads=new VehicleLoads(406,sim);
   nextLoads.attach(nextTruck,rock,0,{active:()=>true,onRemove:()=>{},release});
   nextLoads.step(nextTruck,{offset:0,angle:0,previous:0});
   expect(nextLoads.has(rock.handle)).toBe(true);
   nextLoads.step(nextTruck,{offset:.01,angle:50,previous:0});
   expect(nextLoads.has(rock.handle)).toBe(false);
   expect(release).toHaveBeenCalledTimes(2);
   expect(collider.restitution()).toBeCloseTo(.35);
  }
 }finally{sim.dispose();}
});

test.each(['building','object','dummy'] as const)('a dumper only drops cargo on building impacts, fixed %s',async entityKind=>{
 await RAPIER.init();
 const sim=new Simulation(),{world}=sim;
 try{
  const truck=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,8,0));
  const rock=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,11,0));
  const col=world.createCollider(RAPIER.ColliderDesc.ball(.5),rock);
  const obstacle=world.createCollider(RAPIER.ColliderDesc.cuboid(.5,1,1).setTranslation(.97,11,0));
  const loads=new VehicleLoads(406,sim);
  loads.attach(truck,rock,0,{active:()=>true,onRemove:()=>{},release:()=>{}});
  rock.setLinvel({x:1,y:0,z:0},true);
  sim.stepWorld();
  let impulse=0;
  world.contactPair(col,obstacle,m=>{impulse+=m.contactImpulse(0);});
  expect(impulse).toBeGreaterThan(0);
  loads.step(truck,{offset:0,angle:0,previous:0,sources:new Map([[obstacle.handle,{entityKind}]])});
  expect(loads.has(rock.handle)).toBe(entityKind!=='building');
  loads.clear();
 }finally{sim.dispose();}
});

test.each([
 {obstacle:'fixed object',winner:'building'},
 {obstacle:'fixed object',winner:'obstacle'},
 {obstacle:'dynamic body',winner:'building'},
 {obstacle:'dynamic body',winner:'obstacle'},
])('a dumper rock hits a wall and a $obstacle together, strongest hit is the $winner',async({obstacle,winner})=>{
 await RAPIER.init();
 const sim=new Simulation(),{world}=sim;
 try{
  const truck=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,8,0));
  const rock=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,11,0));
  const col=world.createCollider(RAPIER.ColliderDesc.ball(.5).setFriction(0),rock);
  const loads=new VehicleLoads(406,sim),release=vi.fn();
  loads.attach(truck,rock,0,{active:()=>true,onRemove:()=>{},release});
  loads.step(truck,{offset:0,angle:0,previous:0});
  expect(loads.has(rock.handle)).toBe(true);
  // Orthogonal, frictionless contacts give two independently measurable impulses.
  const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(.5,1,1).setFriction(0).setTranslation(.99,11,0));
  const fixed=obstacle==='fixed object';
  const other=world.createRigidBody((fixed?RAPIER.RigidBodyDesc.fixed():RAPIER.RigidBodyDesc.dynamic()).setTranslation(0,11,.99));
  const prop=world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.5).setMass(50).setFriction(0),other);
  const buildingWins=winner==='building';
  rock.setLinvel({x:buildingWins?5:1,y:0,z:buildingWins?1:5},true);
  sim.stepWorld();
  const strongest=(target:RAPIER.Collider)=>{
   let impulse=0;
   world.contactPair(col,target,m=>{
    if(m.numSolverContacts())for(let i=0;i<m.numContacts();i++)impulse=Math.max(impulse,m.contactImpulse(i));
   });
   return impulse;
  };
  const wallImpulse=strongest(wall),propImpulse=strongest(prop);
  expect(Math.min(wallImpulse,propImpulse)).toBeGreaterThan(0);
  if(buildingWins)expect(wallImpulse).toBeGreaterThan(propImpulse);
  else expect(propImpulse).toBeGreaterThan(wallImpulse);
  const sources=new Map<number,{entityKind:'building'|'object'}>([[wall.handle,{entityKind:'building'}]]);
  if(fixed)sources.set(prop.handle,{entityKind:'object'});
  loads.step(truck,{offset:0,angle:0,previous:0,sources});
  expect(loads.has(rock.handle)).toBe(!buildingWins);
  expect(release).toHaveBeenCalledTimes(buildingWins?1:0);
  loads.clear();
 }finally{sim.dispose();}
});

test('the solver excludes a load from its carrier and siblings only during attachment',async()=>{
 await RAPIER.init();
 const sim=new Simulation(),{world}=sim;
 try{
  const part=(x:number)=>{
   const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,12,0));
   const col=world.createCollider(RAPIER.ColliderDesc.ball(.5),body);
   return {body,col};
  };
  const truck=part(0),left=part(-.4),right=part(.4),other=part(1.25);
  const loads=new VehicleLoads(406,sim);
  const binding=()=>({active:()=>true,onRemove:()=>{},release:()=>{}});
  const touching=(a:typeof left,b:typeof left)=>{
   let points=0;
   world.contactPair(a.col,b.col,m=>{points+=m.numSolverContacts();});
   return points>0;
  };
  loads.attach(truck.body,left.body,0,binding());
  loads.attach(truck.body,right.body,0,binding());
  sim.stepWorld();
  expect(touching(truck,left)).toBe(false);
  expect(touching(right,left)).toBe(false);
  expect(touching(right,other)).toBe(true);
  loads.clear();
  sim.stepWorld();
  expect(touching(truck,left)).toBe(true);
  expect(touching(right,left)).toBe(true);
  expect(left.col.activeHooks()).toBe(RAPIER.ActiveHooks.NONE);
 }finally{sim.dispose();}
});

test.each(['detach','replace','delete','restore'] as const)('a transient fork parent is released once on %s',action=>{
 const objects=new ScmObjects(),v={x:0,y:0,z:0};
 const object=objects.create(1,v,{external:false,missionCleanup:true});
 object.attachedToEntity=true;
 expect(objects.isAttached(object.handle)).toBe(false); // A rope also sets this flag.
 const release=vi.fn(()=>{unbind();object.attachedToEntity=false;});
 const unbind=objects.holdOnVehicle(object,19,release);
 expect(objects.isAttached(object.handle)).toBe(true);
 expect(objects.attachment(object.handle)).toMatchObject({kind:'vehicle',handle:19});
 switch(action){
  case 'detach':
   objects.detach(object.handle);
   expect(objects.at(object.handle).ignoredAttachment).toEqual({kind:'vehicle',handle:19});
   expect(objects.isAttached(object.handle)).toBe(false);
   break;
  case 'replace':
   objects.attach(object.handle,'vehicle',20,v,v);
   expect(objects.attachment(object.handle)).toMatchObject({kind:'vehicle',handle:20});
   break;
  case 'delete':
   objects.remove(object.handle);
   expect(objects.exists(object.handle)).toBe(false);
   break;
  case 'restore':
   objects.prepareRestore(objects.checkpoint())();
   expect(objects.isAttached(object.handle)).toBe(false);
   break;
 }
 expect(release).toHaveBeenCalledTimes(1);
});
