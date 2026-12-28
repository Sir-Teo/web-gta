import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,expect,test} from 'vitest';
import {rotorContacts,rotorSparks} from '../src/simulation/nativeRotorContacts';
import type {RotorDisk} from '../src/simulation/nativeRotorDisk';

beforeAll(async()=>{await RAPIER.init();});
let world:RAPIER.World;
afterEach(()=>world.free());
const disk:RotorDisk={center:{x:0,y:0,z:0},normal:{x:0,y:1,z:0},radius:3};
function setup(){
 world=new RAPIER.World({x:0,y:0,z:0});
 const body=()=>world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),aircraft=body();
 const shape=(desc:RAPIER.ColliderDesc,owner=body())=>world.createCollider(desc,owner);
 const box=(x:number,y=0,owner?:RAPIER.RigidBody)=>shape(RAPIER.ColliderDesc.cuboid(.25,1,1).setTranslation(x,y,0),owner);
 const ball=(x:number,y=0,owner?:RAPIER.RigidBody)=>shape(RAPIER.ColliderDesc.ball(.25).setTranslation(x,y,0),owner);
 const scan=(d=disk,eligible:(c:RAPIER.Collider)=>boolean=()=>true)=>{
  world.step();
  return rotorContacts(world,d,aircraft,eligible);
 };
 return {aircraft,body,shape,box,ball,scan};
}

test('each wall or vehicle contributes a single contact across its COL shapes',()=>{
 const {shape,box,ball,scan}=setup();
 const vehicle=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
 ball(2,0,vehicle);
 const closer=box(1.5,0,vehicle);
 const wall=shape(RAPIER.ColliderDesc.trimesh(new Float32Array([-2,-4,-4,-2,4,-4,-2,0,4]),new Uint32Array([0,1,2])));
 const hits=scan();
 expect(hits).toHaveLength(2);
 const carHit=hits.find(h=>h.collider===closer)!;
 expect(carHit.point.x).toBeCloseTo(1.25);
 expect(carHit.normal.x).toBeCloseTo(-1);
 expect(carHit.depth).toBeCloseTo(1.75);
 expect(carHit.tangent.z).toBeCloseTo(.25);
 const wallHit=hits.find(h=>h.collider===wall)!;
 expect(wallHit.point.x).toBeCloseTo(-2);
 expect(wallHit.normal.x).toBeCloseTo(1);
 expect(wallHit.depth).toBeCloseTo(1);
 expect(wallHit.tangent.z).toBeCloseTo(-.4);
});

test('a closer roof on the same entity suppresses a wall hit before projection',()=>{
 const {body,box,scan}=setup(),building=body();
 box(2,0,building);
 const roof=box(0,1.5,building);
 expect(scan()).toHaveLength(0);
 expect(scan(disk,c=>c!==roof)).toHaveLength(1);
});

test('guarding the physics query excludes our own hull, disabled shapes, sensors and ineligible targets',()=>{
 const {aircraft,box,ball,shape,scan}=setup();
 box(1,0,aircraft);
 ball(2).setSensor(true);
 box(2).setEnabled(false);
 ball(-2).parent()!.setEnabled(false);
 const rejected=box(-1.5);
 const accepted=ball(1.5);
 shape(RAPIER.ColliderDesc.capsule(.5,.5).setTranslation(1,0,0));
 const hits=scan(disk,c=>{
  // A nested query from the eligibility callback would trap inside a Rapier broad-phase borrow.
  return world.getCollider(c.handle)!==rejected;
 });
 expect(hits.map(h=>h.collider.handle)).toEqual([accepted.handle]);
 expect(hits[0].point.x).toBeCloseTo(1.25);
 expect(hits[0].normal.x).toBeCloseTo(-1);
});

test('only sphere candidates receive the 0.05 rotor box check before the surface filter',()=>{
 const {ball,box,scan}=setup();
 ball(2,.31);
 const slope=box(2.25,1.5);
 const hits=scan();
 expect(hits.map(h=>h.collider.handle)).toEqual([slope.handle]);
 const hit=hits[0];
 expect(hit.point.y).toBeCloseTo(.5);
 expect(hit.projected.y).toBeCloseTo(0);
 expect(hit.projected.x).toBeCloseTo(2);
 expect(hit.tangent.z).toBeCloseTo(.4);
 const spark=rotorSparks(hit,{x:15,y:0,z:0});
 expect(spark.position).toEqual(hit.projected);
 expect(spark.direction.x).toBeCloseTo(.6);
 expect(spark.direction.z).toBeCloseTo(.8);
 expect(spark.force).toBeCloseTo(7.5);
});

test('distance to the plane and angle each independently permit contact',()=>{
 const {box,scan}=setup();
 const thin=box(0,1.09);
 box(0,-1.11);
 box(2.25,1.7);
 const hits=scan();
 expect(hits.map(h=>h.collider.handle)).toEqual([thin.handle]);
 expect(rotorSparks(hits[0],{x:0,y:0,z:0})).toMatchObject({direction:{x:1,y:0,z:0},force:15});
});

test('banking the aircraft rotates both the plane filter and the sense of blade spin',()=>{
 const {box,scan}=setup();
 const roof=box(0,3);
 expect(scan()).toHaveLength(0);
 const hits=scan({...disk,normal:{x:1,y:0,z:0}});
 expect(hits.map(h=>h.collider.handle)).toEqual([roof.handle]);
 expect(hits[0].projected.y).toBeCloseTo(2);
 expect(hits[0].tangent.z).toBeCloseTo(-.4);
});

test('inside a solid box the contact moves to the opposite point on the rotor sphere',()=>{
 const {box,scan}=setup();
 box(.125);
 const [hit]=scan();
 expect(hit.point.x).toBeCloseTo(3);
 expect(hit.normal.x).toBeCloseTo(-1);
 expect(hit.depth).toBeCloseTo(3.125);
});

test('box tangency is inclusive while spheres and triangle contacts require penetration',()=>{
 const {box,ball,shape,scan}=setup();
 const touching=box(3.25);
 ball(-3.25);
 shape(RAPIER.ColliderDesc.trimesh(new Float32Array([-3,-4,-4,-3,4,-4,-3,0,4]),new Uint32Array([0,1,2])));
 expect(scan().map(h=>h.collider.handle)).toEqual([touching.handle]);
});

test('ties follow COL order with spheres first, then the first equal sphere or last containing box',()=>{
 const {ball,box,body,scan}=setup(),vehicle=body();
 box(2,0,vehicle);
 const first=ball(-2,0,vehicle);
 ball(2,0,vehicle);
 expect(scan().map(h=>h.collider.handle)).toEqual([first.handle]);
 const containing=ball(.2,0,vehicle);
 ball(.1,0,vehicle);
 expect(scan().map(h=>h.collider.handle)).toEqual([containing.handle]);
 box(.1,0,vehicle);
 const last=box(-.2,0,vehicle);
 expect(scan().map(h=>h.collider.handle)).toEqual([last.handle]);
});
