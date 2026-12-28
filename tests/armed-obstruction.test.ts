import {describe,expect,it,vi} from 'vitest';
import type {Vec3} from '../src/core/math';
import {armedLeftObstruction,armedObstruction,armedObstructionAllows,armedObstructionPedHit,type ObstructionPiece} from '../src/simulation/armedObstruction';

const feet={x:2,y:3,z:-5};
const f=Math.fround;

describe('UseGun collision pieces on foot',()=>{
 it('checks both right-hand spheres above the feet, stopping on the first contact',()=>{
  const probe=vi.fn((_center:Vec3,_radius:number,_piece:ObstructionPiece)=>false);
  expect(armedObstruction(feet,0,false,false,probe)).toBe(false);
  expect(probe.mock.calls).toEqual([
   [{x:f(2-f(.18)),y:4.75,z:f(-4.65)},f(.13),6],
   [{x:f(2-f(.18)),y:4.75,z:-4.5},f(.13),6],
  ]);
  probe.mockClear().mockReturnValueOnce(true);
  expect(armedObstruction(feet,0,false,false,probe)).toBe(true);
  expect(probe).toHaveBeenCalledTimes(1);
 });

 it('rotates both offsets with the actor, without testing the left-hand pair',()=>{
  const blockAt=(x:number,z:number)=>armedObstruction(feet,Math.PI/2,false,false,
   (center,radius)=>Math.hypot(x-center.x,z-center.z)<radius);
  expect(blockAt(2.35,-4.82)).toBe(true);
  expect(blockAt(2.5,-4.82)).toBe(true);
  expect(blockAt(2.5,-5.18)).toBe(false);
  expect(blockAt(2.65,-4.82)).toBe(false);
 });

 it('bypasses standing obstructions for guns aimed with the arm',()=>{
  const probe=vi.fn(()=>true);
  expect(armedObstruction(feet,0,false,true,probe)).toBe(false);
  expect(probe).not.toHaveBeenCalled();
 });

 it.each([true,false])('checks only the lower central sphere when crouched, aimWithArm %s',aimWithArm=>{
  const probe=vi.fn(()=>true);
  expect(armedObstruction({x:0,y:0,z:0},-Math.PI/4,true,aimWithArm,probe)).toBe(true);
  expect(probe.mock.calls).toEqual([
   [{x:f(-Math.SQRT1_2/2),y:1.4500000476837158,z:f(Math.SQRT1_2/2)},f(.2),8],
  ]);
 });

 it('mirrors both upper spheres for the left marker after rotating into the shot direction',()=>{
  const probe=vi.fn((_center:Vec3,_radius:number,_piece:ObstructionPiece)=>false);
  expect(armedLeftObstruction(feet,Math.PI/2,probe)).toBe(false);
  expect(probe.mock.calls).toEqual([
   [{x:f(2.35),y:4.75,z:f(-5.18)},f(.13),5],
   [{x:2.5,y:4.75,z:f(-5.18)},f(.13),5],
  ]);
  probe.mockClear().mockReturnValueOnce(true);
  expect(armedLeftObstruction(feet,0,probe)).toBe(true);
  expect(probe).toHaveBeenCalledTimes(1);
 });

 it.each([5,6,8] as const)('filters physical contacts according to the other ped’s stance for piece %i',piece=>{
  expect(armedObstructionAllows(piece)).toBe(true);
  expect(armedObstructionAllows(piece,{ducking:false,fallen:false})).toBe(true);
  expect(armedObstructionAllows(piece,{ducking:true,fallen:false})).toBe(piece===8);
  expect(armedObstructionAllows(piece,{ducking:false,fallen:true})).toBe(false);
  expect(armedObstructionAllows(piece,{ducking:true,fallen:true})).toBe(false);
 });
});

describe('other pedestrian collision model',()=>{
 const upright={ducking:false,fallen:false};
 const origin={x:0,y:0,z:0};
 it.each([.8,1.2,1.6])('tests the sphere at %i m and excludes tangency',y=>{
  const hit=(x:number)=>armedObstructionPedHit({x,y,z:0},.13,6,origin,upright);
  expect(hit(.47999)).toBe(true);
  expect(hit(.48)).toBe(false);
 });

 it('leaves the indent between adjacent spheres clear',()=>{
  expect(armedObstructionPedHit({x:2,y:4,z:-4.55},.13,6,feet,upright)).toBe(false);
  expect(armedObstructionPedHit({x:2,y:4,z:-4.57},.13,6,feet,upright)).toBe(true);
 });

 it('tests the full standing reach against the head even outside a walking capsule',()=>{
  const blocked=(separation:number)=>armedObstruction(origin,0,false,false,(center,radius,piece)=>
   armedObstructionPedHit(center,radius,piece,{x:-.18-separation,y:0,z:.5},upright));
  expect(blocked(.455)).toBe(true);
  expect(blocked(.457)).toBe(false);
 });

 it('accepts a crouching blocker only at the lower probe and ignores a fallen one at either height',()=>{
  const blocked=(crouched:boolean,fallen:boolean)=>armedObstruction(origin,0,crouched,false,(center,radius,piece)=>
   armedObstructionPedHit(center,radius,piece,{x:0,y:0,z:.55},{ducking:true,fallen}));
  expect(blocked(false,false)).toBe(false);
  expect(blocked(true,false)).toBe(true);
  expect(blocked(false,true)).toBe(false);
  expect(blocked(true,true)).toBe(false);
 });
});
