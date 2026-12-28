import {beforeAll,expect,onTestFinished,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {PICKUP_SLOTS,PICKUP_TYPE,type ScmPickup} from '../src/assets/pickupTypes';
import {MoneyDrops} from '../src/simulation/MoneyDrops';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPickups} from '../src/simulation/WorldPickups';

beforeAll(async()=>{await RAPIER.init();});
const origin={x:0,y:0,z:0};
function setup(occupied=0){
 const sim=new Simulation(),scene=new Scene(),pickups=new WorldPickups(sim,scene,'cash-slices:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{},
 });
 const cash=new MoneyDrops(scene,'cash-slices:',()=>0,()=>0,(...args)=>pickups.scheduleDrop(...args));
 // Resolve the model on the next microtask so a second drop can evict one still loading.
 cash['asset']=Promise.resolve({model:{frames:[],geometries:[],atomics:[],warnings:[]},textures:[]});
 onTestFinished(()=>{cash.dispose();pickups.dispose();sim.dispose();});
 pickups.setPickups(Array.from({length:occupied},(_,i):ScmPickup=>({
  id:'permanent:'+i,command:'CREATE_PICKUP',section:'INITIAL',offset:i,modelId:1212,model:'money',dictionary:'money',
  type:PICKUP_TYPE.moneyDoesntDisappear,category:'money',ammo:10,position:[2000+i,2000,0],
 })));
 sim.player.position={...origin};
 pickups.render(origin,0);
 // Zero random draws place the single wad 1.5 units along native Y.
 const drop=(x:number,value=15)=>cash.drop({x,y:0,z:1.5},value);
 function step(frame:number,dt=0,canUpdate=true){
  pickups.step(dt,undefined,frame,canUpdate);
  return cash.step(dt,{position:sim.player.position,alive:true,onFoot:true});
 }
 const visible=()=>scene.children.filter(o=>o.visible).map(o=>o.position.x);
 return {cash,pickups,drop,step,visible,scene};
}

test('cash shares the collection slices and can still be taken after a busy frame delays expiry',()=>{
 const {cash,drop,step}=setup(102);
 drop(0,11);drop(0,17);
 // Slots 102 and 103 fall in the first and second sixths respectively.
 expect(step(1)).toBe(17);
 expect(step(6,31,false)).toBe(0);
 expect(cash.snapshot()).toHaveLength(1);
 expect(step(11)).toBe(0);
 expect(step(12)).toBe(11);
 expect(cash.snapshot()).toEqual([]);
 drop(0);
 expect(step(13)).toBe(0);
 expect(step(18)).toBe(15);
});

test('cash checks its 30,000 ms deadline only on a visible update and streams on the 32-frame schedule',async()=>{
 const {cash,pickups,drop,step,visible}=setup();
 drop(99.99);drop(100);
 await Promise.resolve();
 expect(visible()).toEqual([99.875]);
 step(6,30.0005);
 expect(cash.snapshot()).toHaveLength(2);
 step(12,.001);
 expect(visible()).toEqual([]);
 expect(cash.anyInSphere({x:100,y:.5,z:0},.01)).toBe(true);
 pickups.render({x:100,y:500,z:0},0);
 step(31);
 expect(visible()).toEqual([]);
 step(32);
 expect(visible()).toEqual([100]);
 step(36);
 expect(cash.snapshot()).toEqual([]);
 expect(visible()).toEqual([]);
});

test('a full pool of permanent pickups rejects cash without creating a mesh or a collectible',async()=>{
 const {cash,scene,drop,step}=setup(PICKUP_SLOTS);
 drop(0);
 await Promise.resolve();
 expect(cash.snapshot()).toEqual([]);
 expect(scene.children).toHaveLength(0);
 expect(step(6)).toBe(0);
});

test('clearing an area, passing time and disposing cash all return their slots',()=>{
 const {cash,pickups,drop,step}=setup();
 drop(5);drop(10);drop(15);
 cash.removeInSphere({x:5,y:.5,z:0},1);
 const first=pickups.scheduleDrop(origin,PICKUP_TYPE.onceForMission,()=>{});
 expect(first?.slot).toBe(0);
 cash.passTime(60);
 step(6);
 expect(cash.snapshot()).toEqual([]);
 const second=pickups.scheduleDrop(origin,PICKUP_TYPE.onceForMission,()=>{});
 expect(second?.slot).toBe(1);
 drop(20);
 cash.dispose();
 const third=pickups.scheduleDrop(origin,PICKUP_TYPE.onceForMission,()=>{});
 expect(third?.slot).toBe(2);
 for(const schedule of [first,second,third])schedule?.release();
});

test('SCM bubble queries use native axes and compressed coordinates even for hidden cash',()=>{
 const {cash,pickups}=setup(1);
 cash.drop({x:121.24,y:0,z:8.9},15);
 // The wad moves 1.5 along native Y, then the pool stores signed eighths.
 const point={x:121.125,y:-7.375,z:.5};
 expect(pickups.anyInBubble(point,.01)).toBe(true);
 expect(pickups.moneyInBubble(point,.01)).toBe(true);
 const boundary={...point,z:1};
 expect(pickups.anyInBubble(boundary,.5)).toBe(false);
 expect(pickups.moneyInBubble(boundary,.5)).toBe(false);
 expect(pickups.anyInBubble(boundary,.501)).toBe(true);
 expect(pickups.moneyInBubble(boundary,.501)).toBe(true);
 // Type 19 is permanent money. A timed weapon is type 4. Neither counts as type 8.
 const permanent={x:2000,y:2000,z:0};
 expect(pickups.anyInBubble(permanent,.5)).toBe(true);
 expect(pickups.moneyInBubble(permanent,.5)).toBe(false);
 const weapon=pickups.scheduleDrop({x:-15.22,y:3.13,z:-9.28},PICKUP_TYPE.onceTimeout,()=>{});
 const gun={x:-15.125,y:9.25,z:3.125};
 expect(pickups.anyInBubble(gun,.01)).toBe(true);
 expect(pickups.moneyInBubble(gun,.01)).toBe(false);
 weapon?.release();
});

test('area clearing excludes the exact radius and leaves permanent money in place',()=>{
 const {cash,pickups}=setup(1);
 cash.drop({x:12,y:0,z:8.5},15);
 const point={x:12,y:-7,z:.5};
 // RemoveUnnecessaryPickups uses a strict 3D distance check (Android 0x407328).
 const center={x:12,y:1,z:7};
 cash.removeInSphere(center,.5);
 pickups.removeUnnecessary(center,.5);
 expect(cash.snapshot()).toHaveLength(1);
 expect(pickups.moneyInBubble(point,.5)).toBe(true);
 cash.removeInSphere(center,.501);
 pickups.removeUnnecessary(center,.501);
 expect(cash.snapshot()).toEqual([]);
 expect(pickups.moneyInBubble(point,.5)).toBe(false);
 pickups.removeUnnecessary({x:2000,y:0,z:-2000},1);
 expect(pickups.anyInBubble({x:2000,y:2000,z:0},.5)).toBe(true);
});

test('cash eviction cancels a pending mesh and removes a mounted mesh without releasing the replacement',async()=>{
 const {cash,pickups,drop,visible,scene}=setup(PICKUP_SLOTS-1);
 drop(0);drop(4);
 await Promise.resolve();
 expect(visible()).toEqual([4]);
 expect(cash.anyInSphere({x:0,y:.5,z:0},1)).toBe(false);
 drop(8);
 expect(scene.children).toHaveLength(0);
 await Promise.resolve();
 expect(visible()).toEqual([8]);
 expect(cash.snapshot()).toHaveLength(1);
 const replacement=pickups.scheduleDrop(origin,PICKUP_TYPE.onceForMission,()=>{});
 expect(replacement?.slot).toBe(PICKUP_SLOTS-1);
 expect(cash.snapshot()).toEqual([]);
 expect(scene.children).toHaveLength(0);
 drop(0);
 expect(cash.snapshot()).toEqual([]);
 replacement?.release();
});
