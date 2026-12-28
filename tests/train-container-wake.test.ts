import {cargoSphere,trainScanWindow} from '../src/simulation/nativeTrainScan';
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

const files='public/play/world/files/';
const ide=['leveldes/levelxre','generic/dynamic'].flatMap(name=>readIdeAssociations(readFileSync(files+'ide/'+name+'.ide','latin1')));
const definitions=indexObjectData(readObjectData(readFileSync(files+'object.dat','latin1')));
const dt=1/60;
beforeAll(async()=>{await RAPIER.init();});

async function fixture(id:number,named=false){
 const name=ide.find(r=>r.id===id)!.model.toLowerCase();
 const col=readCol(await publishedArchiveEntry(id===1225?'dynamic.col':'levelxre.col')).find(c=>c.id===id)!;
 const model=readDff(await publishedArchiveEntry(name+'.dff'));
 const info=definitions.get(name)!.values;
 const world=new RAPIER.World({x:0,y:-20,z:0}),objects=new ScmObjects();
 const views=new ScriptObjectViews(new Scene(),'fixture',ide,world);
 onTestFinished(()=>{views.dispose();world.free();});
 // Seed the archive reads only. The normal view creates the kinematic body
 // and installs the model's original collision shapes.
 views.worldModel=()=>({model,textures:[]});
 views['collisions'].set(name,Promise.resolve(col));
 objects.objectInfo=()=>({mass:info.mass!,colDamageEffect:info.collisionDamageEffect!,
  colDamageMultiplier:info.collisionDamageMultiplier!,smashMultiplier:info.smashMultiplier??1});
 views.physicsOf=()=>({turnMass:info.turnMass,elasticity:info.elasticity!,damping:-50*Math.log(info.airResistance!)});
 const object=objects.create(named?name:id,{x:14,y:-6,z:8},{external:false,missionCleanup:true});
 views.update(objects.all);
 await new Promise(resolve=>setImmediate(resolve));
 const body=views.bodyOf(object.handle)!;
 expect(body.isKinematic()).toBe(true);
 expect(object.isStatic).toBe(true);
 const step=()=>views.beforePhysics(objects.all,dt);
 return {world,objects,views,object,body,col,step};
}

test.each([2932,2934,2935])('a train window wakes static container %i before the contact step',async id=>{
 const {views,object,objects,world,body,col,step}=await fixture(id,id===2935);
 let active=false;
 expect(cargoSphere(id)).toEqual({center:col.bounds.center,radius:col.bounds.radius});
 views.trainCollisionWindows=()=>active?[trainScanWindow(14,-6,3)!]:[];
 step();
 expect(object.isStatic).toBe(true);
 expect(body.isKinematic()).toBe(true);
 active=true;
 step();
 expect(object.isStatic).toBe(false);
 expect(body.isDynamic()).toBe(true);
 expect(body.isSleeping()).toBe(false);
 const v=body.linvel();
 expect(Math.hypot(v.x,v.y,v.z)).toBe(0);
 world.step();
 expect(body.mass()).toBeCloseTo(5000);
 expect(body.linvel().y).toBeLessThan(0);
 views.update(objects.all,dt);
 expect(object.position.z).toBeLessThan(8);
});

test.each([3043,1225])('a train window leaves the open container or barrel %i static',async id=>{
 const {views,object,body,step}=await fixture(id);
 views.trainCollisionWindows=()=>[trainScanWindow(14,-6,3)!];
 step();
 expect(object.isStatic).toBe(true);
 expect(body.isKinematic()).toBe(true);
});

test('the train clears the static flag without lifting a script freeze',async()=>{
 const {views,objects,object,body,step}=await fixture(2934);
 views.trainCollisionWindows=()=>[trainScanWindow(14,-6,3)!];
 objects.freezePosition(object.handle,true);
 step();
 expect(object.isStatic).toBe(false);
 expect(object.dontApplySpeed).toBe(true);
 expect(body.isKinematic()).toBe(true);
 // After the train leaves, ordinary object control must apply the earlier wake.
 views.trainCollisionWindows=()=>[];
 objects.freezePosition(object.handle,false);
 views.update(objects.all);
 expect(body.isDynamic()).toBe(true);
});

test('a train window preserves the actual pre-contact velocity of a moving container',async()=>{
 const {views,objects,object,body,step}=await fixture(2932);
 objects.setDynamic(object.handle,true);
 views.update(objects.all);
 const move={x:7,y:-1,z:2},turn={x:.5,y:.25,z:-.5};
 body.setLinvel(move,true);
 body.setAngvel(turn,true);
 views.trainCollisionWindows=()=>[trainScanWindow(14,-6,3)!];
 step();
 expect(views.incomingMotion(object)).toEqual({move,turn});
 expect(body.linvel()).toEqual(move);
 expect(body.angvel()).toEqual(turn);
});

test('0815 scans destination sectors by transformed COL sphere, excluding the mover and ignoring height',async()=>{
 const {objects,views,object:moved,col}=await fixture(2934);
 // ±25 around the destination covers [0,100) × [-100,0) in native XY.
 // The mover itself is inside these sectors at (14,-6).
 const to={x:26,y:-27};
 const add=(x:number,y:number,z:number,heading=0)=>{
  const o=objects.create(2934,{x,y,z},{external:false,missionCleanup:true});
  o.heading=heading;
  return o;
 };
 const near=add(to.x,to.y,8),high=add(to.x,to.y,108),far=add(to.x,15,8);
 // The offset of the red container's sphere centre (+.013 m in Y)
 // rotates onto X. Only the first sphere extends left of the sector edge.
 const edge=100+col.bounds.radius;
 const inside=add(edge,to.y,8,Math.PI/2),outside=add(edge,to.y,18,-Math.PI/2);
 views.update(objects.all);
 await new Promise(resolve=>setImmediate(resolve));
 views.wakeCargoNearObject(moved,to,objects.all);
 for(const o of [near,high,inside]){
  expect(o.isStatic).toBe(false);
  expect(views.bodyOf(o.handle)?.isDynamic()).toBe(true);
 }
 for(const o of [moved,far,outside]){
  expect(o.isStatic).toBe(true);
  expect(views.bodyOf(o.handle)?.isKinematic()).toBe(true);
 }
});
