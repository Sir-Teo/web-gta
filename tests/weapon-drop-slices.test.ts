import {beforeAll,expect,onTestFinished,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import type {ScmPickup} from '../src/assets/scmPickups';
import {Simulation} from '../src/simulation/Simulation';
import {PICKUP_SLOTS,WorldPickups} from '../src/simulation/WorldPickups';
import {WeaponDrops,type DropAsset} from '../src/simulation/WeaponDrops';

beforeAll(async()=>{await RAPIER.init();});
const origin={x:0,y:0,z:0};
const asset:DropAsset={model:{frames:[],geometries:[],atomics:[],warnings:[]},textures:[]};
function setup(occupied=0,load:(weapon:number)=>Promise<{asset?:DropAsset}>=async()=>({asset})){
 const sim=new Simulation(),scene=new Scene(),pickups=new WorldPickups(sim,scene,'drop-slices:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{},
 });
 const drops=new WeaponDrops(scene,{load},()=>0,(...args)=>pickups.scheduleDrop(...args));
 onTestFinished(()=>{drops.dispose();pickups.dispose();sim.dispose();});
 pickups.setPickups(Array.from({length:occupied},(_,i):ScmPickup=>({
  id:'money:'+i,command:'CREATE_PICKUP',section:'INITIAL',offset:i,modelId:1212,model:'money',dictionary:'money',
  type:3,category:'money',ammo:10,position:[2000+i,2000,0],
 })));
 sim.player.position={...origin};
 pickups.render(origin,0);
 const collected:number[]=[];
 let frame=0;
 function step(dt=1/60,canUpdate=true){
  pickups.step(dt,undefined,++frame,canUpdate);
  drops.step(dt,{position:sim.player.position,alive:true,onFoot:true},weapon=>{collected.push(weapon);return 'taken';});
 }
 const visible=()=>scene.children.filter(o=>o.visible).map(o=>o.position.x);
 return {pickups,drops,step,visible,collected};
}

test('initial visibility uses horizontal camera distance strictly below 100, then streams every 32 frames',async()=>{
 const {pickups,drops,step,visible}=setup();
 pickups.render({x:0,y:500,z:0},0);
 await drops.report({x:59.9,y:0,z:80},22,7);
 await drops.report({x:60,y:0,z:80},31,12);
 expect(visible()).toEqual([59.875]);
 // The visible weapon expires on frame 6. The hidden one is already overdue
 // when the camera reaches it, but gets its first visible update on frame 36.
 step(21);
 for(let frame=2;frame<=6;frame++)step();
 expect(visible()).toEqual([]);
 pickups.render({x:60,y:1,z:80},0);
 for(let frame=7;frame<32;frame++)step();
 expect(visible()).toEqual([]);
 step();
 expect(visible()).toEqual([60]);
 for(let frame=33;frame<36;frame++)step();
 expect(visible()).toEqual([60]);
 step();
 expect(visible()).toEqual([]);
});

test('visibility checks use pickup coordinates truncated to eighths',async()=>{
 const {drops,step,visible}=setup();
 // The raw point is outside 100 units. The stored (60, 79.875) is inside.
 await drops.report({x:60.1,y:0,z:79.99},22,7);
 expect(visible()).toHaveLength(1);
 for(let frame=1;frame<=32;frame++)step();
 expect(visible()).toHaveLength(1);
});

test('the parachute mesh, script bubble and reach use the same signed eighths',async()=>{
 const {pickups,drops,step,visible,collected}=setup();
 await drops.report({x:1.349,y:2.999,z:-.124},46,0,true,true);
 expect(visible()).toEqual([1.25]);
 expect(drops.snapshot()[0].position).toEqual({x:1.25,y:2.875,z:0});
 expect(pickups.anyInBubble({x:1.25,y:0,z:2.875},.001)).toBe(true);
 for(let frame=1;frame<=6;frame++)step();
 expect(collected).toEqual([46]);
 expect(pickups.anyInBubble({x:1.25,y:0,z:2.875},.001)).toBe(false);
});

test('Android saturates drop coordinates on native axes before converting back to the world',async()=>{
 const {drops}=setup();
 await drops.report({x:4300,y:-5000,z:-5000},22,5,true,true);
 await drops.report({x:-4200,y:5000,z:5000},31,1,true,true);
 expect(drops.snapshot().map(d=>d.position)).toEqual([
  {x:4095.875,y:-4096,z:-4095.875},{x:-4096,y:4095.875,z:4096},
 ]);
});

test('a busy update skips both expiry and collection, then an eligible player can take the overdue weapon',async()=>{
 const {drops,step,visible,collected}=setup();
 await drops.report(origin,22,7);
 step(21);
 for(let frame=2;frame<6;frame++)step();
 step(1/60,false);
 for(let frame=7;frame<12;frame++)step();
 expect(collected).toEqual([]);
 expect(visible()).toEqual([0]);
 step();
 expect(collected).toEqual([22]);
 expect(visible()).toEqual([]);
});

test('weapon drops share the first free pickup slot and release it on collection',async()=>{
 // Slots 102 and 103 lie on opposite sides of the first sixth of the 620 slots.
 const {drops,step,collected}=setup(102);
 await drops.report(origin,22,7);
 await drops.report(origin,31,12);
 step();
 expect(collected).toEqual([31]);
 for(let frame=2;frame<=6;frame++)step();
 expect(collected).toEqual([31,22]);
 await drops.report(origin,24,3);
 step();
 expect(collected).toEqual([31,22]);
 for(let frame=8;frame<=12;frame++)step();
 expect(collected).toEqual([31,22,24]);
});

test('three handguns on one update are offered in ascending pickup slot order after slot reuse',async()=>{
 const {drops,step,collected}=setup();
 const away={x:10,y:0,z:0};
 await drops.report(origin,24,3);
 await drops.report(away,31,12);
 await drops.report(origin,23,4);
 // Refill the middle slot last, so neither insertion order nor its reverse works.
 drops.removeInSphere(away,1);
 await drops.report(origin,22,7);
 for(let frame=1;frame<=6;frame++)step();
 expect(collected).toEqual([24,22,23]);
});

test('a full shared pool replaces the lowest timed slots, protecting mission weapons and allowing merges',async()=>{
 const {drops,visible}=setup(PICKUP_SLOTS-3);
 await drops.report(origin,24,3,true);
 await drops.report(origin,22,7);
 await drops.report(origin,23,4);
 // At capacity a merge still needs no new slot, even for a persistent request.
 expect(await drops.report(origin,22,5,true)).toBe(true);
 expect(drops.snapshot().map(d=>d.rounds)).toEqual([3,12,4]);
 expect(await drops.report(origin,31,10,true)).toBe(true);
 expect(drops.snapshot().map(d=>d.weapon)).toEqual([24,31,23]);
 expect(await drops.report(origin,32,8,true)).toBe(true);
 expect(await drops.report(origin,22,2)).toBe(false);
 expect(drops.snapshot().map(d=>d.weapon)).toEqual([24,31,32]);
 expect(visible()).toHaveLength(3);
});

test('an evicted weapon finishing its model load cannot reclaim or release the replacement slot',async()=>{
 let finish!:(result:{asset:DropAsset})=>void;
 const pending=new Promise<{asset:DropAsset}>(resolve=>{finish=resolve;});
 const {drops,visible}=setup(PICKUP_SLOTS-1,async weapon=>weapon===22?pending:{asset});
 const first=drops.report(origin,22,7);
 expect(await drops.report(origin,31,12,true)).toBe(true);
 finish({asset});
 expect(await first).toBe(false);
 expect(await drops.report(origin,23,6)).toBe(false);
 expect(drops.snapshot()).toMatchObject([{weapon:31,rounds:12}]);
 expect(visible()).toHaveLength(1);
});

test('a failed weapon load returns even the last protected slot for a retry',async()=>{
 let attempts=0;
 const {drops}=setup(PICKUP_SLOTS-1,async()=>++attempts===1?{}:{asset});
 expect(await drops.report(origin,22,7,true)).toBe(false);
 expect(await drops.report(origin,22,5,true)).toBe(true);
 expect(await drops.report(origin,31,8)).toBe(false);
 expect(attempts).toBe(2);
 expect(drops.snapshot()).toMatchObject([{weapon:22,rounds:5}]);
});
