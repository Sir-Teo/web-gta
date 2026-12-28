import {beforeAll,expect,onTestFinished,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {assetRevenueKey,PICKUP_SLOTS,PICKUP_TYPE} from '../src/assets/pickupTypes';
import {PickupSlots} from '../src/engine/PickupSlots';
import {ScmPickups} from '../src/engine/ScmPickups';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPickups} from '../src/simulation/WorldPickups';

const at={x:10,y:20,z:3};
const keep=()=>{throw new Error('Unexpected pickup eviction');};

beforeAll(async()=>{await RAPIER.init();});
function makeWorld(takings=new Map<string,number>(),elapsed=new Map<string,number>()){
 const sim=new Simulation();
 const world=new WorldPickups(sim,new Scene(),'pickup-slots:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{},
 },new Set(),new Map(),takings,elapsed);
 onTestFinished(()=>{world.dispose();sim.dispose();});
 return world;
}

test('GenerateNewOne searches from the low end except for types 11, 13 and the reverse flag',()=>{
 const slots=new PickupSlots();
 const a=slots.reserve(12,keep)!,b=slots.reserve(11,keep)!;
 expect([a.slot,b.slot,slots.reserve(13,keep)?.slot,slots.reserve(3,keep,undefined,true)?.slot]).toEqual([0,619,618,617]);
 expect(slots.reserve(19,keep)?.slot).toBe(1);
 a.release();b.release();
 expect(slots.reserve(22,keep)?.handle).toBe(0x30000);
 expect(slots.reserve(11,keep)?.handle).toBe(0x30000|619);
});

// Android 0x404d88–0x404ddc searches from slot zero for cash first,
// then makes one pass for either timed pickup type, even for reverse requests.
test.each([[4,5],[5,4]])('a full pool reclaims cash before timed types %i and %i in slot order', (first,second)=>{
 const pool=new ScmPickups(),create=(type:number)=>pool.createPickup(1240,type,at);
 const permanent=pool.createMoneyPickup(at,100,true),mission=create(PICKUP_TYPE.onceForMission);
 const timedLow=create(first),cashLow=pool.createMoneyPickup(at,80);
 const timedHigh=create(second),cashHigh=pool.createMoneyPickup(at,60);
 for(let i=6;i<PICKUP_SLOTS;i++)create(PICKUP_TYPE.once);
 expect(pool.count).toBe(620);
 expect(new Set(pool.all.map(row=>row.handle&0xffff)).size).toBe(620);
 for(const victim of [cashLow,cashHigh,timedLow,timedHigh]){
  const replacement=create(13);
  expect(replacement).toBe(victim+0x10000);
  expect(pool.validReference(victim)).toBe(false);
  expect(pool.hasBeenCollected(victim)).toBe(false);
  expect(pool.at(replacement)?.type).toBe(13);
 }
 const revision=pool.liveRevision;
 expect(create(11)).toBe(-1);
 expect(create(PICKUP_TYPE.once)).toBe(-1);
 expect(pool.liveRevision).toBe(revision);
 expect(pool.hasBeenCollected(-1)).toBe(false);
 expect(pool.at(permanent)?.type).toBe(19);
 expect(pool.at(mission)?.type).toBe(22);
 expect(pool.count).toBe(620);
 expect(pool.uncollectedCount).toBe(620);
});

test('the old owner cannot free a replacement during eviction or after a delayed load',()=>{
 const slots=new PickupSlots(),evicted:number[]=[];
 const old=slots.reserve(PICKUP_TYPE.money,()=>{
  evicted.push(old.slot);
  old.release();
 })!;
 for(let i=1;i<PICKUP_SLOTS;i++)slots.reserve(PICKUP_TYPE.once,keep);
 const next=slots.reserve(PICKUP_TYPE.onceForMission,keep)!;
 expect(evicted).toEqual([0]);
 expect(next.handle).toBe(0x30000);
 expect(old.current()).toBe(false);
 old.release();
 expect(slots.reserve(PICKUP_TYPE.once,keep)).toBeUndefined();
 expect(next.current()).toBe(true);
 next.release();
 expect(slots.reserve(PICKUP_TYPE.once,keep)?.handle).toBe(0x40000);
});

test('a signed saved reference at generation 0xfffe wraps to 1 on reuse',()=>{
 const slots=new PickupSlots(),saved=slots.reserve(3,keep,0xfffe0000|0)!;
 expect(saved.handle>>>16).toBe(0xfffe);
 saved.release();
 expect(saved.current()).toBe(true);
 expect(slots.reserve(3,keep)?.handle).toBe(0x10000);
 expect(saved.current()).toBe(false);
});

test('a restored pickup retains its script reference when another owner occupies its original slot',()=>{
 const pool=new ScmPickups(),slots=new PickupSlots();
 pool.remove(pool.createPickup(123,3,at));
 const saved=pool.createPickup(124,3,at);
 const occupied=slots.reserve(3,keep)!;
 pool.bindWorld((row,evict)=>slots.reserve(row.type,evict,row.handle||undefined),slots);
 expect(pool.at(saved)?.model).toBe(124);
 occupied.release();
 const next=pool.createPickup(125,3,at);
 expect(next).not.toBe(saved);
 expect(pool.at(saved)?.model).toBe(124);
 expect(pool.at(next)?.model).toBe(125);
 expect(pool.count).toBe(2);
 expect(pool.uncollectedCount).toBe(2);
});

test('restoring a collected pickup cannot transfer its pending report to a new pickup',()=>{
 const pool=new ScmPickups(),restored=new ScmPickups();
 const taken=pool.createPickup(123,3,at);
 pool.collect(taken);
 restored.restoreCheckpoint(structuredClone(pool.checkpoint()));
 const next=restored.createPickup(124,3,at);
 expect(next).not.toBe(taken);
 expect(restored.hasBeenCollected(next)).toBe(false);
 expect(restored.hasBeenCollected(taken)).toBe(true);
 expect(restored.validReference(taken)).toBe(false);
});

test.each(['released','still present'])('a weapon drop %s at save time keeps a collected script reference stale after reload',status=>{
 const scripts=new ScmPickups(),slots=new PickupSlots();
 scripts.bindWorld((row,evict)=>slots.reserve(row.type,evict,row.handle||undefined),slots);
 const taken=scripts.createPickup(1242,PICKUP_TYPE.once,at);
 scripts.collect(taken);
 const drop=slots.reserve(PICKUP_TYPE.onceTimeout,keep)!;
 expect(drop.handle).toBe(taken+0x10000);
 if(status==='released')drop.release();
 expect(scripts.validReference(taken)).toBe(false);

 // The temporary weapon has no script row. Its generation must still survive a cold load.
 const restored=new ScmPickups();
 restored.restoreCheckpoint(structuredClone(scripts.checkpoint()));
 const next=restored.createPickup(1240,PICKUP_TYPE.once,{x:30,y:20,z:3});
 expect(next).toBe(drop.handle+0x10000);
 expect(restored.coordinates(taken)).toBeUndefined();
 expect(restored.hasBeenCollected(next)).toBe(false);
 expect(restored.hasBeenCollected(taken)).toBe(true);
 expect(restored.hasBeenCollected(taken)).toBe(false);
});

test('explicit removal before saving preserves the old coordinates and pending report independently',()=>{
 const pool=new ScmPickups(),restored=new ScmPickups();
 const old=pool.createPickup(1240,PICKUP_TYPE.once,at);
 pool.collect(old);
 pool.remove(old);
 restored.restoreCheckpoint(structuredClone(pool.checkpoint()));
 expect(restored.count).toBe(0);
 expect(restored.exists(old)).toBe(false);
 expect(restored.coordinates(old)).toEqual(at);
 const other={x:21,y:22,z:23};
 const next=restored.createPickup(1242,PICKUP_TYPE.once,other);
 expect(next).toBe(old+0x10000);
 restored.remove(old);
 expect(restored.coordinates(old)).toBeUndefined();
 expect(restored.coordinates(next)).toEqual(other);
 expect(restored.exists(next)).toBe(true);
 expect(restored.hasBeenCollected(next)).toBe(false);
 expect(restored.hasBeenCollected(old)).toBe(true);
 expect(restored.hasBeenCollected(old)).toBe(false);
});

test('linking an authored pickup cannot overwrite a restored script handle with the same number',()=>{
 const scripts=new ScmPickups(),world=makeWorld();
 const saved=scripts.createPickup(1240,PICKUP_TYPE.once,{x:0,y:0,z:0});
 world.setPickups([{id:'gun',command:'CREATE_PICKUP',section:'INITIAL',offset:0,modelId:346,model:'colt45',
  dictionary:'colt45',type:PICKUP_TYPE.onStreet,category:'weapon',ammo:10,position:[at.x,at.y,at.z]}]);
 world.bindScripts(scripts,id=>id===1240?{id,model:'health',dictionary:'icons5',section:'objs'}:
  {id:346,model:'colt45',dictionary:'colt45',section:'weap'});
 const linked=scripts.createPickup(346,PICKUP_TYPE.onStreet,at,10);
 expect(linked).not.toBe(saved);
 expect(scripts.at(saved)?.model).toBe(1240);
 expect(scripts.at(linked)?.model).toBe(346);
 scripts.remove(linked);
 expect(scripts.validReference(saved)).toBe(true);
 expect(scripts.count).toBe(1);
});

test('restoring a property pickup preserves earnings and elapsed time until explicit removal',()=>{
 const scripts=new ScmPickups();
 const key=assetRevenueKey([at.x,at.y,at.z]),takings=new Map([[key,175]]),elapsed=new Map([[key,1200]]);
 const world=makeWorld(takings,elapsed);
 world.bindScripts(scripts,()=>({id:1274,model:'bigdollar',dictionary:'icons2',section:'objs'}));
 const handle=scripts.createProtectionPickup(at,10000,500);
 expect(takings.get(key)).toBe(175);
 expect(world.pendingAssetRevenue().get(key)).toBe(1200);
 scripts.restoreCheckpoint(structuredClone(scripts.checkpoint()));
 expect(scripts.exists(handle)).toBe(true);
 expect(takings.get(key)).toBe(175);
 expect(world.pendingAssetRevenue().get(key)).toBe(1200);
 scripts.remove(handle);
 expect(takings.has(key)).toBe(false);
 expect(world.pendingAssetRevenue().has(key)).toBe(false);
});
