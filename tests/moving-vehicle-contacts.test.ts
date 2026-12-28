import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCol} from '../src/assets/col';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {sampleAircraftImpactMotion} from '../src/simulation/recordedAircraftImpact';
import {MovingVehicleContacts} from '../src/simulation/MovingVehicleContacts';
import {AircraftImpactFrame} from '../src/simulation/AircraftImpactFrame';
import type {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});
const handling=prepareHandling(readHandling('TEST 1500 2000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 1 12345 0 0 1 2 3').records[0],0);
const zero={x:0,y:0,z:0},up=(y:number)=>({x:0,y,z:0});

function setup({reverse=false,duplicate=false,material=65,arm=0}={}){
 const world=new RAPIER.World(zero);
 onTestFinished(()=>world.free());
 const col=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 const surface={...col.spheres[0].surface,material,flags:0};
 col.spheres=[{center:[arm,0,0],radius:.5,surface}];
 if(duplicate)col.spheres.push({...col.spheres[0]});
 col.boxes=[];col.mesh.indices=new Uint32Array();
 const hull=(y:number)=>installNativeVehicleBody(world,col,handling,{position:{x:10,y,z:-15},rotation:{...zero,w:1}},{friction:0,restitution:0});
 const one=hull(reverse?21:20),two=hull(reverse?20:21);
 const [lower,upper]=reverse?[two,one]:[one,two];
 const a=lower.body,b=upper.body;
 const ma=sampleAircraftImpactMotion(a,handling.values)!,mb=sampleAircraftImpactMotion(b,handling.values)!;
 const motions=new Map([[a,ma],[b,mb]]);
 const frame=new MovingVehicleContacts();
 frame.parts.set(a,{sources:lower.sources,velocityAt:()=>up(12)});
 const collect=()=>{
  world.step();
  frame.collect(world,motions);
  return {left:frame.impact(a,b),right:frame.impact(b,a),lowerY:a.linvel().y,upperY:b.linvel().y};
 };
 return {world,a,b,ma,mb,frame,lower,upper,collect};
}

test.each([false,true])('contact is measured on the moving hull in either collider order, reverse=%s',reverse=>{
 const {a,b,frame,collect}=setup({reverse,duplicate:true});
 const {left,right,lowerY,upperY}=collect();
 // At 12 m/s closing, equal 1500 kg masses and .05 elasticity,
 // each record is 189. Only the downward reaction is softened.
 expect(left?.intensity).toBeCloseTo(189,4);
 expect(right?.intensity).toBeCloseTo(189,4);
 expect(left?.point).toMatchObject({x:10,y:20.5,z:-15});
 expect(right?.point).toEqual(left?.point);
 expect(left?.normal.y).toBe(-1);expect(right?.normal.y).toBe(1);
 expect(left?.other.parent()).toBe(b);expect(right?.other.parent()).toBe(a);
 expect(lowerY).toBeCloseTo(-1.89,5);expect(upperY).toBeCloseTo(6.3,5);
 frame.clear();
 expect(frame.impact(a,b)).toBeUndefined();
});

test.each([false,true])('two moving surfaces use relative motion once, reverse=%s',reverse=>{
 const {a,b,frame,lower,upper,collect}=setup({reverse});
 if(reverse){frame.parts.clear();frame.parts.set(b,{sources:upper.sources,velocityAt:()=>up(4)});}
 frame.parts.set(a,{sources:lower.sources,velocityAt:()=>up(12)});
 frame.parts.set(b,{sources:upper.sources,velocityAt:()=>up(4)});
 const {left,right,lowerY,upperY}=collect();
 expect(left?.intensity).toBeCloseTo(126,4);expect(right?.intensity).toBeCloseTo(126,4);
 expect(lowerY).toBeCloseTo(-1.26,4);expect(upperY).toBeCloseTo(4.2,4);
});

test('matching motion cancels both records without an artificial impact',()=>{
 const {b,frame,upper,collect}=setup();
 frame.parts.set(b,{sources:upper.sources,velocityAt:()=>up(12)});
 expect(collect()).toEqual({left:null,right:null,lowerY:0,upperY:0});
});

test('heavy vehicles double the mass in both records then divide only their own impulse',()=>{
 const {ma,collect}=setup();
 ma.heavy=true;
 const {left,right,lowerY,upperY}=collect();
 expect(left?.intensity).toBeCloseTo(252,4);expect(right?.intensity).toBeCloseTo(252,4);
 expect(lowerY).toBeCloseTo(-1.26,5);expect(upperY).toBeCloseTo(8.4,5);
});

test('the wall bit suppresses rebound and vertical softening only on its own side',()=>{
 const {ma,collect}=setup();
 ma.hitWall=true;
 const {left,right,lowerY,upperY}=collect();
 expect(left?.intensity).toBeCloseTo(180,4);expect(right?.intensity).toBeCloseTo(189,4);
 expect(lowerY).toBeCloseTo(-6,5);expect(upperY).toBeCloseTo(6.3,5);
});

test('player lever adjustment changes torque without weakening the damage record',()=>{
 const run=(player:boolean)=>{
  const {a,frame,collect}=setup({arm:.5});
  if(player)frame.player(a);
  const {left}=collect();
  return {turn:a.angvel().z,intensity:left?.intensity};
 };
 const ordinary=run(false),player=run(true);
 expect(ordinary.turn).toBeLessThan(0);
 expect(player.turn).toBeCloseTo(.8*ordinary.turn,5);
 expect(player.intensity).toBe(ordinary.intensity);
});

test.each(['unmarked','sensor','disabled','helper'])('ignore an ineligible %s contact',kind=>{
 const {b,world,collect}=setup({material:kind==='unmarked'?0:65});
 const hull=b.collider(0);
 if(kind==='sensor')hull.setSensor(true);
 if(kind==='disabled')hull.setSolverGroups(0);
 if(kind==='helper'){
  hull.setEnabled(false);
  world.createCollider(RAPIER.ColliderDesc.ball(.5).setDensity(0),b);
 }
 expect(collect()).toEqual({left:undefined,right:undefined,lowerY:0,upperY:0});
});

test('a held carrier can push without an aircraft in the fleet and its motion expires next step',()=>{
 const {a,b,world,lower}=setup();
 a.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 const component={sources:lower.sources,velocityAt:()=>up(12)};
 let powered=true;
 const car=(body:RAPIER.RigidBody)=>({body,assets:{handling},recordingSlot:-1,
  movingContactFrame:()=>powered&&body===a?component:undefined}) as unknown as WorldCar;
 const fleet={cars:new Set([car(a),car(b)]),bikes:new Set<never>(),boats:new Set<never>(),planes:new Set<never>(),trains:new Set<never>()};
 const frame=new AircraftImpactFrame();
 frame.capture(fleet,undefined,world);
 world.step();frame.collect();
 expect(frame.motion(a)).toBeUndefined();
 expect(a.linvel().y).toBe(0);expect(b.linvel().y).toBeCloseTo(6.3,4);
 expect(frame.moving.impact(b,a)?.intensity).toBeCloseTo(189,4);
 powered=false;
 frame.capture(fleet,undefined,world);
 world.step();frame.collect();
 expect(frame.moving.impact(b,a)).toBeUndefined();
 expect(frame.active).toBe(false);
});
