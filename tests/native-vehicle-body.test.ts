import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {readCol} from '../src/assets/col';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {shotgunBodyContacts} from '../src/weapons/shotgunObject';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {suspensionClearance} from '../src/simulation/nativeSuspensionRestPose';
let world:RAPIER.World;
beforeAll(async()=>{await RAPIER.init();});afterEach(()=>world?.free());
const model=()=>readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
const handling=()=>prepareHandling(readHandling('TEST 1000 2000 0 .2 .3 -.4 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 .7 12345 0 0 1 2 3').records[0],0);
const pose={position:{x:10,y:3,z:-20},rotation:{x:0,y:0,z:0,w:1}},response={friction:.4,restitution:0};
test('forced ground clearance adjusts low spheres without changing the source COL',()=>{
 const source=model(),surface=source.spheres[0].surface;
 source.spheres=[
  {center:[1,2,.097],radius:.4,surface},
  {center:[0,0,.25],radius:.8,surface},
  {center:[0,0,.7],radius:.4,surface},
 ];
 const original=structuredClone(source.spheres),flag=0x40000000;
 expect(suspensionClearance(source,0,571,.284)).toBe(source);
 const kart=suspensionClearance(source,flag,571,.284);
 expect(kart.spheres[0].center[2]-kart.spheres[0].radius+.284).toBeCloseTo(.12,6);
 expect(kart.spheres[0].center.slice(0,2)).toEqual([1,2]);
 expect(kart.spheres[1].radius).toBeCloseTo(.414,6);
 expect(kart.spheres[2]).toEqual(original[2]);
 const car=suspensionClearance(source,flag,411,.284);
 expect(car.spheres[1].radius).toBeCloseTo(.4,6);
 expect(car.spheres[1].center[2]-car.spheres[1].radius+.284).toBeCloseTo(.25,6);
 expect(source.spheres).toEqual(original);
});
test('dynamic COL preserves source shapes while handling owns mass and converted COM',()=>{
  world=new RAPIER.World({x:0,y:-9.81,z:0});const source=model(),installed=installNativeVehicleBody(world,source,handling(),pose,response);world.step();
  expect(installed.body.isDynamic()).toBe(true);expect(installed.body.mass()).toBeCloseTo(1000,3);const com=installed.body.localCom();expect(com.x).toBeCloseTo(.2,7);expect(com.y).toBeCloseTo(-.4,7);expect(com.z).toBeCloseTo(-.3,7);
  for(const inertia of Object.values(installed.body.principalInertia()))expect(inertia).toBeCloseTo(2000,3);expect(installed.body.gravityScale()).toBe(0);expect(installed.body.linearDamping()).toBe(0);expect(installed.sources.size).toBe(3);
  const hit=world.castRay(new RAPIER.Ray({x:10,y:8,z:-20},{x:0,y:-1,z:0}),10,true)!;expect(hit.timeOfImpact).toBeCloseTo(3.5,4);
  expect(installed.sources.get(hit.collider.handle)).toMatchObject({kind:'sphere',surface:{material:7}});
  const plane=world.castRay(new RAPIER.Ray({x:11.5,y:8,z:-20},{x:0,y:-1,z:0}),10,true)!;expect(plane.timeOfImpact).toBeCloseTo(5,4);expect(installed.sources.get(plane.collider.handle)?.kind).toBe('mesh');
  const box=world.castRay(new RAPIER.Ray({x:8,y:2.75,z:-20},{x:1,y:0,z:0}),5,true)!;expect(box.timeOfImpact).toBeCloseTo(1,4);expect(installed.sources.get(box.collider.handle)?.kind).toBe('box');
  source.spheres[0].surface.material=99;expect(installed.sources.get(hit.collider.handle)).toMatchObject({surface:{material:7}});
  installed.dispose();installed.dispose();expect(world.bodies.len()).toBe(0);expect(world.colliders.len()).toBe(0);
});
test('partial invalid COL installation removes its body and colliders',()=>{
  world=new RAPIER.World({x:0,y:0,z:0});const source=model();source.boxes[0].max=[-100,-100,-100];
  expect(()=>installNativeVehicleBody(world,source,handling(),pose,response)).toThrow(/box/);expect(world.bodies.len()).toBe(0);expect(world.colliders.len()).toBe(0);
});

test.each([true,false])('shotgun lines count sibling vehicle shapes (present %s) and ignore suspension helpers',panel=>{
 world=new RAPIER.World({x:0,y:0,z:0});
 const source=model(),surface=source.spheres[0].surface;
 source.mesh.indices=new Uint32Array();
 source.spheres=[{center:[0,-.06,0],radius:.04,surface}];
 source.boxes=panel?[{min:[-1,-.05,-1],max:[1,.05,1],surface}]:[];
 const installed=installNativeVehicleBody(world,source,handling(),pose,response);
 // A non-COL support intersects every spread line before the panel.
 world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.01).setTranslation(0,0,.07),installed.body);
 world.step();
 const ray=new RAPIER.Ray({x:10,y:3,z:-16},{x:0,y:0,z:-1});
 const hit=world.castRayAndGetNormal(ray,6,true)!;
 expect(installed.sources.get(hit.collider.handle)?.kind).toBe('sphere');
 const contacts=shotgunBodyContacts(hit,ray.pointAt(hit.timeOfImpact),ray.dir,0,{type:25,accuracy:1.2},undefined,()=>.8)!;
 expect(contacts.map(c=>installed.sources.get(c.collider)?.kind)).toEqual(['sphere',...Array(panel?14:0).fill('box')]);
});
