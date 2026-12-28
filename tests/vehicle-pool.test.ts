import {expect,test,vi} from 'vitest';
import {NativeVehicleSlots} from '../src/simulation/nativeVehicleSlots';
import {DrivableVehicle,VehicleMembers,VehiclePool} from '../src/simulation/VehiclePool';

class Ride extends DrivableVehicle {}

test('the player can board, leave, and transfer within one step without rescanning unrelated traffic',()=>{
 const pool=new VehiclePool<Ride>(),car=new Ride(),other=new Ride();
 pool.add(car).add(other);
 const scan=vi.spyOn(pool,Symbol.iterator);
 for(let i=0;i<200;i++)expect(pool.occupied).toBeUndefined();
 expect(scan).not.toHaveBeenCalled();
 other.occupied=true;
 for(let i=0;i<200;i++)expect(pool.occupied).toBe(other);
 expect(scan).toHaveBeenCalledTimes(1);
 const passing=new Ride();
 pool.add(passing);
 other.occupied=true;
 pool.delete(passing);
 expect(pool.occupied).toBe(other);
 expect(scan).toHaveBeenCalledTimes(1);
 car.occupied=true;
 // Even a transient double assignment preserves the original Set order.
 expect(pool.occupied).toBe(car);
 car.occupied=false;
 expect(pool.occupied).toBe(other);
 other.occupied=false;
 expect(pool.occupied).toBeUndefined();
});

test('removing and reusing an occupied vehicle detaches it from the former fleet',()=>{
 const first=new VehiclePool<Ride>(),next=new VehiclePool<Ride>(),bike=new Ride();
 bike.occupied=true;
 first.add(bike);
 expect(first.occupied).toBe(bike);
 expect(first.delete(bike)).toBe(true);
 expect(first.occupied).toBeUndefined();
 next.add(bike);
 expect(next.occupied).toBe(bike);
 expect(first.delete(bike)).toBe(false);
 bike.occupied=false;
 expect(next.occupied).toBeUndefined();
 bike.occupied=true;
 expect(next.occupied).toBe(bike);
 next.clear();
 expect(next.occupied).toBeUndefined();
 expect(bike.onDriverChange).toBeUndefined();
});

test('a newly available ride signals once after joining the pool, including on return',()=>{
 const car=new Ride(),events:Ride[]=[];
 const pool:VehiclePool<Ride>=new VehiclePool<Ride>(ride=>{
  expect(pool.has(ride)).toBe(true);
  events.push(ride);
 });
 pool.add(car).add(car);
 expect(events).toEqual([car]);
 pool.delete(car);
 pool.add(car);
 expect(events).toEqual([car,car]);
});

test('the first player entry claims an unowned vehicle before any reentrant seat changes',()=>{
 const car=new Ride(),pool=new VehiclePool<Ride>();
 pool.add(car);
 const report=vi.fn(()=>{
  expect(pool.occupied).toBe(car);
  car.occupied=false;
  car.occupied=true;
 });
 car.onFirstPlayerEntry=report;
 car.occupied=false;
 expect(report).not.toHaveBeenCalled();
 car.occupied=true;
 car.occupied=false;
 car.occupied=true;
 expect(report).toHaveBeenCalledOnce();
});

test('all vehicle sets report slots before callbacks, including a new ride reserved before clearing space',()=>{
 const slots=new NativeVehicleSlots<object>(),arrivals:(number|undefined)[]=[];
 const cars=new VehiclePool<Ride>(v=>arrivals.push(slots.indexOf(v)),slots);
 const trains=new VehicleMembers<object>(slots);
 const a=new Ride(),b=new Ride(),c=new Ride(),train={};
 cars.add(a).add(a);trains.add(train);cars.add(b);
 expect(slots.indexOf(train)).toBe(1);
 // CreateCarForScript constructs c before ClearSpaceForMissionEntity removes a and the train.
 expect(slots.allocate(c)).toBe(3);
 cars.delete(a);trains.clear();cars.add(c);
 expect(arrivals).toEqual([0,2,3]);
 expect(slots.indexOf(a)).toBeUndefined();
 expect(slots.indexOf(train)).toBeUndefined();
 trains.add(train);
 expect(slots.indexOf(train)).toBe(1);
 b.occupied=true;
 expect(cars.occupied).toBe(b);
 cars.clear();
 expect(cars.occupied).toBeUndefined();
 expect(b.onDriverChange).toBeUndefined();
 expect([slots.indexOf(b),slots.indexOf(c)]).toEqual([undefined,undefined]);
 expect(slots.indexOf(train)).toBe(1);
});
