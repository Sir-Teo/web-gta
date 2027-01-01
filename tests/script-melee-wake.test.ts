import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readCol} from '../src/assets/col';
import {readDff} from '../src/assets/dff';
import {readIdeAssociations} from '../src/assets/ide';
import {indexObjectData,readObjectData} from '../src/assets/objectData';
import {ScmObjects} from '../src/engine/ScmObjects';
import {ScriptObjectViews} from '../src/simulation/ScriptObjectViews';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});

async function box(modelMass?:number){
 const files='public/play/world/files/';
 const ide=readIdeAssociations(readFileSync(files+'ide/generic/dynamic.ide','latin1'));
 const info=indexObjectData(readObjectData(readFileSync(files+'object.dat','latin1'))).get('cardboardbox')!.values;
 const model=readDff(await publishedArchiveEntry('cardboardbox.dff'));
 const col=readCol(await publishedArchiveEntry('dynamic.col')).find(c=>c.id===1230)!;
 const world=new RAPIER.World({x:0,y:-20,z:0}),objects=new ScmObjects();
 const views=new ScriptObjectViews(new Scene(),'fixture',ide,world);
 onTestFinished(()=>{views.dispose();world.free();});
 views.worldModel=()=>({model,textures:[]});
 views['collisions'].set('cardboardbox',Promise.resolve(col));
 objects.objectInfo=()=>({mass:modelMass??info.mass!,colDamageEffect:info.collisionDamageEffect!,
  colDamageMultiplier:info.collisionDamageMultiplier!,smashMultiplier:info.smashMultiplier??1});
 views.physicsOf=()=>({turnMass:info.turnMass,elasticity:info.elasticity!,damping:-50*Math.log(info.airResistance!)});
 const object=objects.create(1230,{x:14,y:-6,z:8},{external:false,missionCleanup:true});
 views.update(objects.all);
 await new Promise(resolve=>setImmediate(resolve));
 const body=views.bodyOf(object.handle)!;
 expect(body.isKinematic()).toBe(true);
 expect(object.isStatic).toBe(true);
 return {world,objects,views,object,body,info};
}

test('a first strike uses the box inertia immediately and a following strike adds to its motion',async()=>{
 const {views,object,body,world,objects}=await box();
 expect(views.wakeForImpact(object,'melee')).toBe(body);
 expect(body.isDynamic()).toBe(true);
 expect(body.mass()).toBeCloseTo(10);
 expect(object.isStatic).toBe(false);
 const hit={x:14,y:8.2,z:6},push={x:0,y:0,z:25};
 body.applyImpulseAtPoint(push,hit,true);
 expect(body.linvel().z).toBeCloseTo(2.5);
 expect(body.angvel().x).toBeCloseTo(.5);
 expect(views.wakeForImpact(object,'melee')).toBe(body);
 body.applyImpulseAtPoint(push,hit,true);
 expect(body.linvel().z).toBeCloseTo(5);
 expect(body.angvel().x).toBeCloseTo(1);
 views.beforePhysics(objects.all,1/60);
 expect(views.incomingMotion(object)?.move.z).toBeCloseTo(5);
 world.step();
 views.update(objects.all,1/60);
 expect(object.position.y).toBeLessThan(-6);
 expect(object.velocity.y).toBeLessThan(0);
 expect(object.turnSpeed.x).toBeGreaterThan(0);
});

test('a script-activated body also takes a strike before the next physics step',async()=>{
 const {views,objects,object,body}=await box();
 objects.setDynamic(object.handle,true);
 views.update(objects.all);
 objects.setVelocity(object.handle,{x:3,y:0,z:0});
 expect(views.wakeForImpact(object,'melee')).toBe(body);
 body.applyImpulseAtPoint({x:25,y:0,z:0},body.translation(),true);
 expect(body.linvel().x).toBeCloseTo(5.5);
});

test('a stale record or existing motion owner prevents activation',async()=>{
 const {views,object,body}=await box();
 expect(views.wakeForImpact({...object},'melee')).toBeUndefined();
 for(const change of [{dontApplySpeed:true},{attachedToEntity:true},{carriedByRope:true},{usesCollision:false},
  {doorLocked:true},{heldBy:{}},{attachedTo:{}},{broken:true},{interiorFixture:true},{poolBall:{}},{door:{}}]){
  const prior={...object};
  Object.assign(object,change);
  expect(views.wakeForImpact(object,'melee')).toBeUndefined();
  expect(body.isKinematic()).toBe(true);
  expect(object.isStatic).toBe(true);
  Object.assign(object,Object.fromEntries(Object.keys(change).map(k=>[k,prior[k as keyof typeof prior]])));
 }
 expect(views.wakeForImpact(object,'melee')).toBe(body);
});

test('pending terrain blocks force without erasing the static-to-moving transition',async()=>{
 const {views,object,objects,body}=await box();
 views.collisionLoaded=()=>false;
 expect(views.wakeForImpact(object,'melee')).toBeUndefined();
 expect(body.isEnabled()).toBe(false);
 expect(object.isStatic).toBe(false);
 views.collisionLoaded=()=>true;
 views.update(objects.all);
 expect(body.isEnabled()).toBe(true);
 expect(body.isDynamic()).toBe(true);
 expect(Math.hypot(...Object.values(body.linvel()))).toBe(0);
});

const shot={point:{x:14.2,y:8.1,z:6.3},normal:{x:0,y:0,z:1},sniper:false,incremental:false};

test('a second shot uses mass and turn mass written by 0906 and 0908 without losing existing momentum',async()=>{
 const {objects,views,object,body,info}=await box();
 const fire=()=>views.shoot(object,shot,info,damage=>objects.damage(object.handle,damage,22,'player'));
 fire();
 expect(body.linvel().z).toBeCloseTo(-10);
 expect(body.angvel().y).toBeCloseTo(2);
 objects.setMass(object.handle,20);
 objects.setTurnMass(object.handle,40);
 fire();
 expect(object.health).toBe(750);
 expect(body.mass()).toBeCloseTo(20);
 expect(body.linvel().z).toBeCloseTo(-15);
 expect(body.angvel().y).toBeCloseTo(2.5);
 expect(objects.getVelocity(object.handle).y).toBeCloseTo(15);
 expect(object.turnSpeed.z*50).toBeCloseTo(2.5);
});

test('a damage-only hit preserves pending script writes to both speeds',async()=>{
 const {objects,views,object,body,info}=await box();
 objects.setDynamic(object.handle,true);
 views.update(objects.all);
 object.colDamageEffect=200;
 objects.setVelocity(object.handle,{x:3,y:0,z:0});
 objects.setTurnSpeed(object.handle,{x:0,y:0,z:.4});
 views.shoot(object,shot,info,damage=>objects.damage(object.handle,damage,22,'player'));
 expect(object.health).toBe(875);
 expect(objects.getVelocity(object.handle).x).toBe(3);
 expect(object.turnSpeed.z*50).toBe(.4);
 views.update(objects.all);
 expect(body.linvel().x).toBeCloseTo(3);
 expect(body.angvel().y).toBeCloseTo(.4);
});

test('0550 overrides the collision-force flag even after a mass change',async()=>{
 const {objects,views,object,body,info}=await box(99999);
 const data={...info,mass:99999};
 const fire=()=>views.shoot(object,shot,data,damage=>objects.damage(object.handle,damage,22,'player'));
 objects.setMass(object.handle,5);
 fire();
 expect(body.isKinematic()).toBe(true);
 objects.freezePosition(object.handle,true);
 fire();
 expect(body.isKinematic()).toBe(true);
 objects.freezePosition(object.handle,false);
 fire();
 expect(body.linvel().z).toBeCloseTo(-20);
 expect(body.gravityScale()).toBe(0);
 objects.setUsesCollision(object.handle,false);
 views.update(objects.all);
 objects.setUsesCollision(object.handle,true);
 views.update(objects.all);
 expect(body.gravityScale()).toBe(0);
 expect(object.health).toBe(625);
});

test('a surviving explosive prop can disappear while retaining its handle, spin and health',async()=>{
 const {objects,views,object,body}=await box();
 objects.objectInfo=()=>({mass:10,colDamageEffect:20,colDamageMultiplier:1,smashMultiplier:1,causesExplosion:1});
 objects.setTurnSpeed(object.handle,{x:0,y:0,z:.6});
 expect(objects.tryToExplode(object)).toBe(true);
 views.update(objects.all);
 const roll=vi.spyOn(Math,'random').mockReturnValue(9/32);
 try{
  views.update(objects.all,1/30);
  expect(object.visible).toBe(true);
  expect(body.linvel().y).toBe(25);
  roll.mockReturnValue(10/32);
  views.update(objects.all,1/30);
 }finally{roll.mockRestore();}
 expect(objects.at(object.handle)).toBe(object);
 expect(object).toMatchObject({visible:false,usesCollision:false,health:1000,isStatic:false,broken:false,proofs:{explosion:true}});
 expect(object.turnSpeed.z*50).toBeCloseTo(.6);
 expect(body.gravityScale()).toBe(0);
 expect(body.linvel()).toEqual({x:0,y:0,z:0});
 for(let i=0;i<body.numColliders();i++)expect(body.collider(i).isEnabled()).toBe(false);
});

test('a held box follows its carrier and launches from the release pose before the next contacts',async()=>{
 const {views,objects,object,body,world}=await box();
 object.heldBy={ped:1025,offset:{x:0,y:0,z:0},node:6,flags:16,rotation:0};
 object.usesCollision=false;
 views.update(objects.all);
 object.position.x+=4;
 views.placeHeldObject(object);
 views.update(objects.all);
 world.step();
 expect(body.translation().x).toBeCloseTo(18);
 expect(body.collider(0).isEnabled()).toBe(false);
 // The hand moved since the last tick. Run the script's release sequence
 // with no render/update in between the commands and the physics step.
 object.heldBy=undefined;
 object.position.x+=2;
 objects.setDynamic(object.handle,true);
 object.usesCollision=true;
 objects.setVelocity(object.handle,{x:0,y:-10,z:0});
 views.beforePhysics(objects.all,world.timestep);
 expect(body.translation().x).toBeCloseTo(20);
 expect(body.collider(0).isEnabled()).toBe(true);
 expect(views.incomingMotion(object)?.move.z).toBeCloseTo(10);
 world.step();
 views.update(objects.all,world.timestep);
 expect(object.position.y).toBeLessThan(-6.1);
 expect(object.position.z).toBeLessThan(8);
});
