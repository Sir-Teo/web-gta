import {expect,test,vi} from 'vitest';
import {NativeVehicleSlots} from '../src/simulation/nativeVehicleSlots';
import {WorldFleet} from '../src/simulation/WorldFleet';

function setup(){
 const slots=new NativeVehicleSlots<object>();
 for(let i=0;i<50;i++)slots.allocate({});
 const load=vi.fn(async()=>({collision:{bounds:{radius:7}}}));
 const installPlane=vi.fn(()=>{
  const plane={};
  slots.allocate(plane);
  return plane;
 });
 const clearSpaceFor=vi.fn(),failures=new Map();
 const fleet:WorldFleet=Object.assign(Object.create(WorldFleet.prototype),{
  slots,failures,catalogReady:Promise.resolve({load}),installPlane,clearSpaceFor,
 });
 const spawn=(model:number)=>fleet.spawnCheatVehicle(model,{x:0,y:10,z:0},0);
 return {slots,load,installPlane,clearSpaceFor,failures,spawn};
}

test('VehicleCheat refuses any model above 50 occupied slots before streaming or clearing space',async()=>{
 const {slots,load,installPlane,clearSpaceFor,failures,spawn}=setup();
 const restore=slots.reserve(109)!;
 expect(slots.count).toBe(51);
 const refused=[432,471,520].map(spawn);
 // A slot becoming free after the request must not revive these cheats.
 restore.cancel();
 expect(await Promise.all(refused)).toEqual([undefined,undefined,undefined]);
 expect(failures.size).toBe(0);
 expect(load).not.toHaveBeenCalled();
 expect(installPlane).not.toHaveBeenCalled();
 expect(clearSpaceFor).not.toHaveBeenCalled();
 expect(slots.count).toBe(50);
 expect(await spawn(520)).toBeDefined();
 expect(slots.count).toBe(51);
 expect(load).toHaveBeenCalledExactlyOnceWith(520);
 expect(clearSpaceFor).toHaveBeenCalledOnce();
});

test('two simultaneous cheats at 50 vehicles can install only the first model to arrive',async()=>{
 const {slots,installPlane,clearSpaceFor,failures,spawn}=setup();
 const results=await Promise.all([spawn(520),spawn(425)]);
 expect(results.filter(Boolean)).toHaveLength(1);
 expect(slots.count).toBe(51);
 expect(installPlane).toHaveBeenCalledOnce();
 expect(clearSpaceFor).toHaveBeenCalledOnce();
 expect(failures.size).toBe(0);
});
