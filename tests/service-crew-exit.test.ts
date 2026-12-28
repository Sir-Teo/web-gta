import {expect,test,vi} from 'vitest';
import {VEHICLE_ANIM_SPECIAL} from '../src/assets/vehicleAnimGroups';
import {WorldEmergency} from '../src/simulation/WorldEmergency';
import {WorldPolice} from '../src/simulation/WorldPolice';

const crews=['officer','medic','firefighter'] as const;
function fixture(role:typeof crews[number]){
 const seat=role==='medic'?2:1,door=seat+2;
 const position={x:1,y:2,z:3},doors=Array.from({length:6},()=>({closed:true}));
 const car={
  car:{body:{},nativeFramePosition:()=>undefined},modelId:596,animGroup:{special:0},doors,
  seat:()=>undefined,assets:{collision:{bounds:{}}},canStepOut:()=>true,worldPoint:()=>({...position}),heading:()=>position.x,
  doorMissing:()=>false,setDoorOpen:vi.fn(),wakeForOutsideClose:vi.fn(),disposed:false,
  animatePedDoor:vi.fn((index:number,phase:string,time:number,group:number,emit:(level:number)=>void)=>{
   const closing=phase==='closeOutside';
   doors[index].closed=closing;emit(closing?120:60);
  }),
 };
 const crew:any=role==='medic'?{car,model:'laemt1',medics:[{seat,state:'seated',time:0}]}:
  role==='firefighter'?{car,model:'lafd1'}:
  {car,member:{model:'lapd1',weapon:22},seats:[false,true],seatHealth:[100,100],deadSeats:[],leaving:[],entering:[]};
 const host:any=Object.assign(Object.create(role==='officer'?WorldPolice.prototype:WorldEmergency.prototype),{
  sim:{world:{castRay:()=>null}},units:role==='firefighter'?[]:[crew],trucks:role==='firefighter'?[crew]:[],
  clips:{slot:(_group:unknown,slot:number)=>({key:String(slot),clip:{duration:1},group:slot+100})},
  onDoorSound:vi.fn(),doorPoint:()=>({x:0,y:0,z:0}),spawnOfficer:vi.fn(),crowd:{spawnCrew:vi.fn(async()=>false)},
 });
 const lookup=(scanOnly=true)=>host.scriptPassengerInSeat(car,seat-1,scanOnly);
 const ref=lookup();
 const begin=()=>role==='officer'?host.beginExit(crew,seat):role==='medic'?host.beginExit(crew,crew.medics[0]):host.beginTruckExit(crew,1,false);
 const step=(dt:number)=>role==='officer'?host.stepLeaving(crew,dt):role==='medic'?host.stepMedic(crew,crew.medics[0],dt):host.stepTruckExit(crew,1,dt);
 const spawn=role==='officer'?host.spawnOfficer:host.crowd.spawnCrew;
 return {host,car,crew,position,seat,door,ref,begin,step,spawn,lookup};
}

test.each(crews)('%s holds the seat through the correct outside close at the original world location',role=>{
 const {host,car,crew,position,ref,begin,step,spawn,seat,door,lookup}=fixture(role);
 begin();
 expect(host.exitDoorInUse(car,door)).toBe(true);
 expect(host.exitDoorInUse(car,2)).toBe(false);
 step(1);
 expect(host.exitDoorInUse(car,door)).toBe(true);
 expect(car.animatePedDoor).toHaveBeenCalledWith(door,'getOut',1,122+seat,expect.any(Function));
 expect(car.wakeForOutsideClose).toHaveBeenCalledOnce();
 expect(crew.scriptSeats?.size??0).toBe(0);
 expect(crew.scriptPassenger).toBeUndefined();
 expect(ref.exiting).toBe(true);
 expect(lookup(false)).toBe(ref);
 position.x+=8;
 step(.99);
 const feet={x:1,y:1.03,z:3};
 expect(host.poses()).toMatchObject([{seat,clip:String(29+seat),crawl:{position:feet,heading:1},insideVehicle:true}]);
 expect(car.animatePedDoor).toHaveBeenLastCalledWith(door,'closeOutside',.99,129+seat,expect.any(Function));
 expect(host.onDoorSound).toHaveBeenLastCalledWith(ref,120,feet);
 expect(spawn).not.toHaveBeenCalled();
 expect(ref.exists()).toBe(true);
 step(.01);
 expect(host.exitDoorInUse(car,door)).toBe(false);
 expect(ref.exists()).toBe(false);
 expect(lookup()).toBeUndefined();
 expect(spawn).toHaveBeenCalledOnce();
 const args=spawn.mock.calls[0],offset=role==='officer'?2:1;
 expect(args[offset]).toEqual(feet);
 expect(args[offset+1]).toBe(1);
 expect(args[role==='officer'?8:5]).toBe(ref);
});

test.each(crews)('a script-owned %s exit prevents a second controller clip claiming the same seat',role=>{
 const {host,car,seat,door,ref,begin,lookup}=fixture(role);
 host.scriptExitActive=(vehicle:object,index:number)=>car===vehicle&&seat===index;
 begin();
 expect(ref.exiting).toBe(false);
 expect(lookup()).toBe(ref);
 expect(host.exitDoorInUse(car,door)).toBe(false);
 host.scriptExitActive=()=>false;
 begin();
 expect(ref.exiting).toBe(true);
});

test.each(crews)('removing the %s from a closing door cannot spawn another pedestrian',role=>{
 const {host,ref,begin,step,spawn,lookup}=fixture(role);
 begin();step(1);expect(lookup(false)).toBe(ref);
 ref.remove();step(1);
 expect(host.poses()).toEqual([]);
 expect(lookup()).toBeUndefined();
 expect(spawn).not.toHaveBeenCalled();
});

test.each([0,1,2])('a firefighter leaving a hijacked cab skips closing only for CARLOCK_UNLOCKED (lock %i)',lock=>{
 const {car,host,crew,ref,begin,step,door,spawn}=fixture('firefighter');
 crew.taken=true;host.doorLock=()=>lock;
 begin();step(1);
 expect(ref.exists()).toBe(lock!==1);
 expect(car.setDoorOpen).toHaveBeenCalledTimes(lock===1?1:0);
 if(lock===1)expect(car.setDoorOpen).toHaveBeenCalledWith(door);
 else step(1);
 expect(spawn).toHaveBeenCalledOnce();
});

test.each(['missing','closed','height','animation flag'])('a medic skips outside close for %s',reason=>{
 const {car,host,ref,begin,step,spawn}=fixture('medic');
 if(reason==='missing')car.doorMissing=()=>true;
 if(reason==='closed')car.animatePedDoor.mockImplementation(()=>{});
 if(reason==='height')host.sim.world.castRay=()=>({timeOfImpact:3.01});
 if(reason==='animation flag')car.animGroup.special=VEHICLE_ANIM_SPECIAL.noCloseAfterOut;
 begin();step(1);
 expect(car.wakeForOutsideClose).not.toHaveBeenCalled();
 expect(ref.exists()).toBe(false);
 expect(spawn).toHaveBeenCalledOnce();
});

test("a passenger-door takeover preserves the fire engine driver's existing exit through the final close",()=>{
 const {host,car,crew,ref,spawn}=fixture('firefighter');
 Object.assign(car.car.body,{translation:()=>({x:0,y:0,z:0})});
 host.sim.player={position:{x:1,y:0,z:0}};
 host.driving={forget:vi.fn()};
 host.doorLock=()=>0;
 const driver=host.scriptDriverInSeat(car);
 ref.remove();
 host.beginTruckExit(crew,0,true);
 host.stepTruck(crew,1);
 expect(host.exitDoorInUse(car,2)).toBe(true);
 host.crewLeave(car);
 Object.assign(car,{occupied:true});
 host.stepTruck(crew,.25);
 host.cull();
 expect([...host.scanSeats()]).toEqual([driver]);
 expect(host.poses()).toMatchObject([{seat:0,clip:'29',seconds:.25}]);
 expect(spawn).not.toHaveBeenCalled();
 host.stepTruck(crew,.75);
 host.cull();
 expect(spawn).toHaveBeenCalledOnce();
 expect(spawn.mock.calls[0][5]).toBe(driver);
 expect(host.trucks).toEqual([]);
 expect(driver.exists()).toBe(false);
 expect(car).toMatchObject({occupied:true});
});
