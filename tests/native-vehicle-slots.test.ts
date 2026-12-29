import {expect,test} from 'vitest';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {GENERATOR_TAKEN_WAIT_MS} from '../src/assets/worldCarGenerators';
import {NativeVehicleSlots} from '../src/simulation/nativeVehicleSlots';

test('vehicle classes share one cursor and duplicate registration does not advance it',()=>{
 const pool=new NativeVehicleSlots<object>();
 const car={kind:'car'},boat={kind:'boat'},train={kind:'train'};
 expect(pool.indexOf(car)).toBeUndefined();
 expect(pool.allocate(car)).toBe(0);
 expect(pool.allocate(boat)).toBe(1);
 expect(pool.allocate(car)).toBe(0);
 pool.release({});
 expect(pool.allocate(train)).toBe(2);
 expect(pool.indexOf(boat)).toBe(1);
});

test('deletion moves the cursor onto the gap and the next scan starts one slot later',()=>{
 const pool=new NativeVehicleSlots<object>();
 const vehicles=[{},{},{},{}];
 expect(vehicles.map(v=>pool.allocate(v))).toEqual([0,1,2,3]);
 pool.release(vehicles[1]);
 expect(pool.indexOf(vehicles[1])).toBeUndefined();
 expect(pool.allocate({})).toBe(4);
 pool.release(vehicles[0]);
 pool.release(vehicles[3]);
 // The second deletion cannot advance the cursor from 0 to 3.
 expect(pool.allocate(vehicles[3])).toBe(1);
 pool.release(vehicles[1]); // stale owner of 1
 expect(pool.allocate({})).toBe(3);
 expect(pool.indexOf(vehicles[3])).toBe(1);
});

test('the first wrap can recover the only gap, including the cursor slot',()=>{
 const pool=new NativeVehicleSlots<object>();
 const vehicles=Array.from({length:110},()=>({}));
 vehicles.forEach((v,i)=>expect(pool.allocate(v)).toBe(i));
 pool.release(vehicles[64]);
 expect(pool.allocate({})).toBe(64);
 pool.release(vehicles[0]);
 expect(pool.allocate({})).toBe(0);
});

test('exhausting 110 slots leaves cursor zero without evicting a vehicle',()=>{
 const pool=new NativeVehicleSlots<object>();
 const vehicles=Array.from({length:110},()=>({}));
 vehicles.forEach(v=>pool.allocate(v));
 const overflow={};
 expect(pool.allocate(overflow)).toBeUndefined();
 expect(pool.indexOf(overflow)).toBeUndefined();
 vehicles.forEach((v,i)=>expect(pool.indexOf(v)).toBe(i));
 pool.release(overflow);
 pool.release(vehicles[20]);
 pool.release(vehicles[60]);
 // If the failed request had left the cursor at 109, the first scan
 // would skip the hole at 20 and pick 60.
 expect(pool.allocate(overflow)).toBe(20);
 expect(pool.allocate({})).toBe(60);
});

test('indexed restore reserves slots before model streaming and resets the cursor to the lowest free index',()=>{
 const pool=new NativeVehicleSlots<object>(),car={},plane={};
 const slow=pool.reserve(2)!,fast=pool.reserve(0)!;
 expect(pool.reserve(2)).toBeUndefined();
 expect(pool.count).toBe(2);
 // Slots 0 and 2 are both pending. The next scan starts after index 1.
 expect(pool.allocate({})).toBe(3);
 fast.claim(car);fast.cancel();
 slow.claim(plane);slow.cancel();
 expect(pool.indexOf(car)).toBe(0);
 expect(pool.indexOf(plane)).toBe(2);
 expect(pool.allocate(plane)).toBe(2);
 expect(pool.count).toBe(3);
 expect(pool.reserve(0)).toBeUndefined();
 expect(pool.allocate({})).toBe(4);
});

test('a failed model load frees only its own reservation, once',()=>{
 const pool=new NativeVehicleSlots<object>(),car={};
 for(const invalid of [NaN,-1,1.5,110])expect(pool.reserve(invalid)).toBeUndefined();
 const missing=pool.reserve(4)!;
 missing.cancel();
 expect(pool.count).toBe(0);
 const retry=pool.reserve(4)!;
 missing.claim({});missing.cancel();
 retry.claim(car);
 expect(pool.indexOf(car)).toBe(4);
 expect(pool.reserve(4)).toBeUndefined();
 const conflict=pool.reserve(6)!;
 conflict.claim(car);conflict.cancel();
 expect(pool.indexOf(car)).toBe(4);
 expect(pool.reserve(6)).toBeDefined();
});

test('clearing a generator while its model loads still holds the site when the vehicle pool fills',()=>{
 const slots=new NativeVehicleSlots<object>(),id='driveway';
 const pending={cleared:false},timing={nextGenTime:0,waitUntilFarFromPlayer:false};
 const record={id,position:[0,0,10],timing};
 const fleet=Object.assign(Object.create(WorldFleet.prototype),{
  slots,outside:()=>true,pendingGenerators:new Map([[id,pending]]),generatorState:new Map([[id,timing]]),
 });
 const last={};
 for(let i=0;i<109;i++)slots.allocate({});
 expect(fleet.canPublishGenerator(record,500)).toBe(true);
 slots.allocate(last);
 expect(fleet.canPublishGenerator(record,500)).toBe(false);
 expect(timing.waitUntilFarFromPlayer).toBe(false);
 pending.cleared=true;
 expect(fleet.canPublishGenerator(record,500)).toBe(false);
 slots.release(last);
 expect(timing).toEqual({nextGenTime:500+GENERATOR_TAKEN_WAIT_MS,waitUntilFarFromPlayer:true});
});

test('checkpoint slots stay available while the starter, traffic and generators arrive',()=>{
 const pool=new NativeVehicleSlots<object>();
 pool.holdForLoad([0,4,4,12,-1,110,1.5]);
 expect(pool.count).toBe(3);
 expect(Array.from({length:6},()=>pool.allocate({}))).toEqual([1,2,3,5,6,7]);
 const bike={},train={};
 const request=pool.reserve(4)!;
 expect(pool.count).toBe(9);
 expect(pool.reserve(4)).toBeUndefined();
 pool.reserve(0)!.claim(train);
 pool.releaseLoadHolds(); // invalidated checkpoint row at 12, bike still streaming
 expect(pool.count).toBe(8);
 request.claim(bike);
 expect(pool.indexOf(train)).toBe(0);
 expect(pool.indexOf(bike)).toBe(4);
 expect(pool.reserve(12)).toBeDefined();
});

test('an abandoned load cannot leave claims or evict a live car',()=>{
 const pool=new NativeVehicleSlots<object>(),car={};
 expect(pool.allocate(car)).toBe(0);
 pool.holdForLoad([0,1,2]);
 expect(pool.count).toBe(3);
 const incoming=pool.reserve(1)!;
 pool.releaseLoadHolds();
 incoming.cancel();
 pool.releaseLoadHolds();
 expect(pool.count).toBe(1);
 expect(pool.indexOf(car)).toBe(0);
 expect(pool.reserve(1)).toBeDefined();
 expect(pool.reserve(2)).toBeDefined();
});
