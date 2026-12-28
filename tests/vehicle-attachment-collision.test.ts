import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {readCol} from '../src/assets/col';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {Simulation} from '../src/simulation/Simulation';
import type {FleetVehicle} from '../src/simulation/WorldFleet';
import {vehicleHullOverlap,vehicleObjectSpheresTouch,vehicleSpheresTouch} from '../src/simulation/vehicleAttachmentCollision';

let sim:Simulation;
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{sim=new Simulation();});
afterEach(()=>sim.dispose());

function meshBody(){
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
 const mesh=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1),body);
 return {body,mesh,sources:new Map([[mesh.handle,{kind:'mesh'}]])};
}
const {FILTER_CONTACT_PAIRS:contact,FILTER_INTERSECTION_PAIRS:intersection}=RAPIER.ActiveHooks;

test('attachment and sorted-out object share a symmetric ignored pair until both releases',()=>{
 const a=meshBody(),b=meshBody();
 const detach=sim.ignoreBodyPair(a.body.handle,b.body.handle),restore=sim.ignoreBodyPair(b.body.handle,a.body.handle);
 const filter=()=>sim.physicsHooks.filterContactPair(a.mesh.handle,b.mesh.handle,a.body.handle,b.body.handle);
 expect(sim.ignoredBodyPairs.size).toBe(1);
 expect(filter()).toBeNull();
 detach();detach();
 expect(sim.ignoresPair(b.body,a.body)).toBe(true);
 expect(filter()).toBeNull();
 restore();
 expect(filter()).toBe(RAPIER.SolverFlags.COMPUTE_IMPULSE);
 expect(sim.ignoredBodyPairs.size).toBe(0);
 sim.ignoredBodyPairs.add('5:7');
 sim.ignoreBodyPair(7,5)();
 expect(sim.ignoredBodyPairs.has('5:7')).toBe(true);
});

test('a fork mesh and its tow links keep independent contact hooks through an attachment',()=>{
 const a=meshBody(),b=meshBody(),c=meshBody();
 a.mesh.setActiveHooks(intersection);
 const lower=sim.registerLoweredForkFilter(a.mesh.handle,()=>false);
 expect(a.mesh.activeHooks()).toBe(contact|intersection);
 sim.setTowPair(a,b,true);
 sim.setTowPair(a,c,true);
 const detach=sim.filterObjectContacts(a.body);
 lower();
 sim.setTowPair(a,b,false);
 expect(a.mesh.activeHooks()).toBe(contact|intersection);
 expect(b.mesh.activeHooks()).toBe(0);
 detach();detach();
 expect(a.mesh.activeHooks()).toBe(contact|intersection);
 sim.setTowPair(a,c,false);
 expect(a.mesh.activeHooks()).toBe(intersection);
});

test('attachment outlives tow and fork, preserves other hooks, and tolerates disposal',()=>{
 const a=meshBody(),b=meshBody();
 b.mesh.setActiveHooks(contact);
 const detach=sim.filterObjectContacts(a.body),clear=sim.filterObjectContacts(a.body);
 const release=sim.filterObjectContacts(b.body);
 const lower=sim.registerLoweredForkFilter(a.mesh.handle,()=>true);
 sim.setTowPair(a,b,true);
 a.mesh.setActiveHooks(contact|intersection);
 sim.setTowPair(a,b,false);
 lower();clear();clear();
 expect(a.mesh.activeHooks()).toBe(contact|intersection);
 detach();release();
 expect(a.mesh.activeHooks()).toBe(intersection);
 expect(b.mesh.activeHooks()).toBe(contact);
 const dispose=sim.filterObjectContacts(a.body);
 sim.world.removeRigidBody(a.body);
 expect(dispose).not.toThrow();
});

// Keep only a known sphere or box from a COL fixture. Extra Rapier shapes
// are suspension stand-ins, outside the native DettachEntity model test.
function vehicle(x:number,box=false){
 const collision=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 const surface=collision.spheres[0].surface;
 collision.bounds={min:[0,-1,-1],max:[2,1,1],center:[1,0,0],radius:2};
 collision.spheres=box?[]:[{center:[1,0,0],radius:.5,surface}];
 collision.boxes=box?[{min:[.5,-.5,-.5],max:[1.5,.5,.5],surface}]:[];
 collision.mesh.indices=new Uint32Array();
 const handling=prepareHandling(readHandling('TEST 1000 2000 0 .2 .3 -.4 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 .7 12345 0 0 1 2 3').records[0],0);
 const {body}=installNativeVehicleBody(sim.world,collision,handling,{position:{x,y:0,z:0},rotation:{x:0,y:0,z:0,w:1}},{friction:.4,restitution:0});
 return {body,assets:{collision}} as FleetVehicle;
}

test('detach reads both current body poses before a Rapier update and excludes helper wheels',()=>{
 const a=vehicle(10),b=vehicle(30,true);
 sim.world.createCollider(RAPIER.ColliderDesc.ball(10),a.body);
 a.body.setTranslation({x:0,y:0,z:0},true);
 a.body.setRotation({x:0,y:1,z:0,w:0},true);
 b.body.setTranslation({x:-2,y:0,z:0},true);
 expect(vehicleHullOverlap(a,b)).toBe(true);
 expect(vehicleHullOverlap(b,a)).toBe(true);
 b.body.setTranslation({x:0,y:0,z:0},true);
 expect(vehicleHullOverlap(a,b)).toBe(false);
 expect(vehicleSpheresTouch(a,b)).toBe(true);
 expect(vehicleHullOverlap(b,vehicle(0,true))).toBe(false);
});

test('release uses strictly overlapping transformed COL spheres and drops an invalid parent',()=>{
 const a=vehicle(0),b=vehicle(2);
 a.body.setRotation({x:0,y:1,z:0,w:0},true);
 expect(vehicleSpheresTouch(a,b)).toBe(false);
 expect(vehicleObjectSpheresTouch(a,{x:-1,y:3,z:0},1)).toBe(false);
 expect(vehicleObjectSpheresTouch(a,{x:-1,y:2.99,z:0},1)).toBe(true);
 b.body.setTranslation({x:1.99,y:0,z:0},true);
 expect(vehicleSpheresTouch(a,b)).toBe(true);
 sim.world.removeRigidBody(b.body);
 expect(vehicleSpheresTouch(a,b)).toBe(false);
 expect(vehicleHullOverlap(a,b)).toBe(false);
});
