import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCol} from '../src/assets/col';
import {readDff} from '../src/assets/dff';
import {readIdeAssociations} from '../src/assets/ide';
import {indexObjectData,readObjectData} from '../src/assets/objectData';
import {ScmObjects} from '../src/engine/ScmObjects';
import {ScriptObjectViews} from '../src/simulation/ScriptObjectViews';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});

async function box(){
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
 objects.objectInfo=()=>({mass:info.mass!,colDamageEffect:info.collisionDamageEffect!,
  colDamageMultiplier:info.collisionDamageMultiplier!,smashMultiplier:info.smashMultiplier??1});
 views.physicsOf=()=>({turnMass:info.turnMass,elasticity:info.elasticity!,damping:-50*Math.log(info.airResistance!)});
 const object=objects.create(1230,{x:14,y:-6,z:8},{external:false,missionCleanup:true});
 views.update(objects.all);
 await new Promise(resolve=>setImmediate(resolve));
 const body=views.bodyOf(object.handle)!;
 expect(body.isKinematic()).toBe(true);
 expect(object.isStatic).toBe(true);
 return {world,objects,views,object,body};
}

test('a first strike uses the box inertia immediately and a following strike adds to its motion',async()=>{
 const {views,object,body,world,objects}=await box();
 expect(views.wakeForMelee(object)).toBe(body);
 expect(body.isDynamic()).toBe(true);
 expect(body.mass()).toBeCloseTo(10);
 expect(object.isStatic).toBe(false);
 const hit={x:14,y:8.2,z:6},push={x:0,y:0,z:25};
 body.applyImpulseAtPoint(push,hit,true);
 expect(body.linvel().z).toBeCloseTo(2.5);
 expect(body.angvel().x).toBeCloseTo(.5);
 expect(views.wakeForMelee(object)).toBe(body);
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
 expect(views.wakeForMelee(object)).toBe(body);
 body.applyImpulseAtPoint({x:25,y:0,z:0},body.translation(),true);
 expect(body.linvel().x).toBeCloseTo(5.5);
});

test('a stale record or existing motion owner prevents activation',async()=>{
 const {views,object,body}=await box();
 expect(views.wakeForMelee({...object})).toBeUndefined();
 for(const change of [{dontApplySpeed:true},{attachedToEntity:true},{carriedByRope:true},{usesCollision:false},
  {doorLocked:true},{heldBy:{}},{attachedTo:{}},{broken:true},{interiorFixture:true},{poolBall:{}},{door:{}}]){
  const prior={...object};
  Object.assign(object,change);
  expect(views.wakeForMelee(object)).toBeUndefined();
  expect(body.isKinematic()).toBe(true);
  expect(object.isStatic).toBe(true);
  Object.assign(object,Object.fromEntries(Object.keys(change).map(k=>[k,prior[k as keyof typeof prior]])));
 }
 expect(views.wakeForMelee(object)).toBe(body);
});

test('pending terrain blocks force without erasing the static-to-moving transition',async()=>{
 const {views,object,objects,body}=await box();
 views.collisionLoaded=()=>false;
 expect(views.wakeForMelee(object)).toBeUndefined();
 expect(body.isEnabled()).toBe(false);
 expect(object.isStatic).toBe(false);
 views.collisionLoaded=()=>true;
 views.update(objects.all);
 expect(body.isEnabled()).toBe(true);
 expect(body.isDynamic()).toBe(true);
 expect(Math.hypot(...Object.values(body.linvel()))).toBe(0);
});
