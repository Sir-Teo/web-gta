import {expect,test,vi} from 'vitest';
import {PlayerScriptTasks,type PlayerTaskBody} from '../src/simulation/playerScriptTasks';
import {scriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';
import {PED_ORIGIN_HEIGHT} from '../src/simulation/nativeSwim';

const order={kind:'goToCoordAnyMeans',x:65,y:0,z:PED_ORIGIN_HEIGHT,speed:4,vehicle:-1} as const;
const pause={kind:'standStill',seconds:5} as const;
function scene(){
 const body:PlayerTaskBody={position:{x:0,y:0,z:0},heading:0,speed:0,onFoot:true};
 let ride:{vehicle:number;driver:boolean}|undefined,candidate:number|undefined,driving:boolean|'superseded'=false,falling=false;
 let approach=false,exiting=false,doorAvailable=true,clip=false;
 const vehicles=new Set([10,20]);
 const seat=(vehicle:number,driver=true)=>{ride={vehicle,driver};body.onFoot=false;approach=false;clip=false;};
 const detach=()=>{ride=undefined;body.onFoot=true;approach=false;exiting=false;driving=false;};
 const start=vi.fn(()=>driving=true),end=vi.fn(()=>{driving=false;});
 const scan=vi.fn(()=>candidate),enter=vi.fn(()=>approach=doorAvailable),cancel=vi.fn(()=>{approach=false;});
 const leave=vi.fn(()=>{if(!ride)return 'none' as const;exiting=true;return 'started' as const;});
 const warp=vi.fn();
 const tasks=new PlayerScriptTasks({
  animation:async()=>undefined,placeOnGround:()=>{},currentRide:()=>ride,
  tripVehicle:h=>vehicles.has(h)?h:undefined,findDriverVehicle:scan,
  currentFall:()=>falling?{active:()=>falling,abort:()=>{falling=false;}}:undefined,
  carState:()=>ride?'seated':approach||exiting?'entering':'none',
  enterCar:enter,entryAnimationActive:()=>clip,cancelVehicleEntry:cancel,leaveCar:leave,warpIntoCar:warp,
  startCarTask:start,carTaskRunning:()=>driving,endCarTask:end,
  planNodeRoute:(_,target)=>({points:[target],nodes:[],lastIsTarget:true,resumeAt:0}),
 });
 const tick=(dt=1/30)=>tasks.step(dt,body);
 return {body,tasks,tick,seat,detach,vehicles,scan,enter,leave,start,end,cancel,warp,
  show:(v?:number)=>{candidate=v;},failEntry:()=>{approach=false;},arrive:()=>{driving=false;},replace:()=>{driving='superseded';},
  denied:()=>{doorAvailable=false;},reserve:()=>{clip=true;},fall:(yes:boolean)=>{falling=yes;}};
}

test('0603 stays a single player order, including recorded steps before a later change of seat',()=>{
 const context={isPlayer:true,self:()=>({x:0,y:0,z:1}),ped:()=>undefined};
 const command=scriptedPedOrder(order,context)!;
 expect(command).toEqual(order);
 expect(PlayerScriptTasks.runs(command)).toBe(true);
 const s=scene();
 s.tasks.giveSequence([{kind:'standStill',seconds:.05},command,pause],false,s.body);
 s.seat(10);s.tick(.1);s.tick();
 expect(s.tasks.progress).toBe(1);
 expect(s.start).toHaveBeenCalledWith({kind:'carDriveToCoord',vehicle:10,x:65,y:0,z:PED_ORIGIN_HEIGHT,cruise:-1,mode:0,style:0},true);
 s.arrive();s.tick();s.tick();
 expect(s.end).toHaveBeenCalledOnce();
 expect(s.leave).toHaveBeenCalledWith(10,false);
 expect(s.tasks.progress).toBe(1);
 s.detach();s.body.position.x=62;s.tick();
 expect(s.tick()).toMatchObject({kind:'move',walk:true});
 s.body.position.x=64.6;s.tick();
 expect(s.tasks.progress).toBe(2);
 expect(s.scan).not.toHaveBeenCalled();
});

test.each([-1,-2,999])('unnamed or missing car %i uses the 3D boundary measured from CJ’s origin',vehicle=>{
 const s=scene();
 s.tasks.give({...order,vehicle,x:40,y:30},s.body);
 s.show(10);
 expect(s.tick()).toMatchObject({kind:'move',walk:true});
 expect(s.scan).not.toHaveBeenCalled();
 s.body.position.y=.25;s.tick();
 expect(s.scan).toHaveBeenLastCalledWith(true);
 expect(s.tasks.entryVehicle).toBe(10);
 s.tick();s.tick(150);
 expect(s.warp).not.toHaveBeenCalled();
 s.failEntry();s.tick();
 expect(s.tick()).toMatchObject({kind:'move',walk:true});
 expect(s.tasks.entryVehicle).toBeUndefined();
 s.show(20);s.tick();s.tick();
 expect(s.enter).toHaveBeenLastCalledWith(20,0);
 s.seat(20);s.tick();s.tick();
 expect(s.start).toHaveBeenCalledOnce();
 expect(s.tasks.progress).toBe(-1);
});

test('the passenger exits an unnamed ride but can direct the named one already occupied',()=>{
 const s=scene();
 s.seat(10,false);s.tasks.give({...order,x:20},s.body);s.tick();
 expect(s.leave).toHaveBeenCalledWith(10,false);
 s.detach();s.tick();
 expect(s.tick()).toMatchObject({kind:'move',walk:true});
 expect(s.start).not.toHaveBeenCalled();
 s.seat(20,false);s.tasks.give({...order,vehicle:20},s.body);s.tick();
 expect(s.start).toHaveBeenCalledWith(expect.objectContaining({vehicle:20}),true);
 expect(s.leave).toHaveBeenCalledOnce();
});

test('a different named vehicle requires an exit, an untimed approach and no transfer by warp',()=>{
 const s=scene();
 s.seat(10);s.tasks.give({...order,vehicle:20,x:8},s.body);
 s.tick();s.tick();
 expect(s.leave).toHaveBeenCalledWith(10,false);
 expect(s.enter).not.toHaveBeenCalled();
 s.detach();s.tick();s.tick();
 expect(s.enter).toHaveBeenCalledWith(20,0);
 s.tick(200);
 expect(s.warp).not.toHaveBeenCalled();
 s.tasks.clear(s.body);
 expect(s.cancel).toHaveBeenLastCalledWith(20,true);
 expect(s.tasks.active).toBe(false);
});

test('a replacement drive advances the sequence without an exit or a remount',()=>{
 const s=scene();
 s.seat(10);s.tasks.giveSequence([order,pause],false,s.body);s.tick();
 s.replace();s.tick();s.tick();
 expect(s.end).toHaveBeenCalledOnce();
 expect(s.tasks.progress).toBe(1);
 expect(s.leave).not.toHaveBeenCalled();
 expect(s.enter).not.toHaveBeenCalled();
 s.tick(6);
 expect(s.tasks.active).toBe(false);
});

test.each([false,true])('a knock-off releases the drive while CJ is down, including the first tick (started=%s)',started=>{
 const s=scene();
 s.seat(10);s.tasks.giveSequence([order,pause],false,s.body);
 if(started)s.tick();
 s.detach();s.fall(true);
 expect(s.tick()).toEqual({kind:'hold'});
 expect(s.end).toHaveBeenCalledTimes(started?1:0);
 s.tick();s.tick();
 expect(s.start).toHaveBeenCalledTimes(started?1:0);
 expect(s.tasks.entryVehicle).toBeUndefined();
 expect(s.tasks.progress).toBe(0);
 s.fall(false);s.tick();s.tick();
 expect(s.enter).toHaveBeenCalledWith(10,0);
 expect(s.end).toHaveBeenCalledTimes(started?1:0);
});

test.each([false,true])('clearing during recovery drops the remount without releasing the drive twice (immediate=%s)',immediate=>{
 const s=scene();
 s.seat(10);s.tasks.give(order,s.body);s.tick();
 s.detach();s.fall(true);s.tick();
 expect(s.end).toHaveBeenCalledOnce();
 s.tasks.clear(s.body,immediate);
 expect(s.tasks.active).toBe(!immediate);
 s.fall(false);s.tick();s.tick();
 expect(s.end).toHaveBeenCalledOnce();
 expect(s.enter).not.toHaveBeenCalled();
 expect(s.tasks.active).toBe(false);
});

test('a lost seat waits through recovery and searches again once if the original entry fails nearby',()=>{
 const s=scene();
 s.seat(10);s.tasks.giveSequence([{...order,x:12},pause],false,s.body);s.tick();
 s.detach();s.fall(true);s.tick();
 expect(s.tasks.entryVehicle).toBeUndefined();
 expect(s.tasks.progress).toBe(0);
 s.fall(false);s.tick();
 expect(s.tasks.entryVehicle).toBe(10);
 s.denied();s.show(20);s.tick();
 expect(s.scan).toHaveBeenCalledWith(false);
 expect(s.tasks.entryVehicle).toBe(20);
 s.tick();
 expect(s.tick()).toMatchObject({kind:'move',walk:true});
 expect(s.scan).toHaveBeenCalledOnce();
 expect(s.tasks.progress).toBe(0);
});

test('a deleted vehicle during a fall starts replacement search without retrying the missing seat',()=>{
 const s=scene();
 s.seat(10);s.tasks.give(order,s.body);s.tick();
 s.detach();s.vehicles.delete(10);s.show(20);s.tick();
 expect(s.scan).toHaveBeenCalledWith(false);
 expect(s.tasks.entryVehicle).toBe(20);
});

test.each(['clear','replacement'] as const)('%s drops the pending final walk and releases the drive once',mode=>{
 const s=scene();
 s.seat(10);s.tasks.giveSequence([order,pause],false,s.body);s.tick();
 if(mode==='clear')s.tasks.clear(s.body);
 else s.tasks.give({kind:'standStill',seconds:.01},s.body);
 s.tick(.1);s.detach();s.tick();
 expect(s.end).toHaveBeenCalledOnce();
 expect(s.leave).not.toHaveBeenCalled();
 expect(s.tasks.active).toBe(false);
});

test('an entry clip resisting cancellation cannot reattach the old trip to its replacement',()=>{
 const s=scene();
 s.tasks.give({...order,vehicle:10},s.body);s.tick();s.reserve();
 s.tasks.give(pause,s.body);
 s.seat(10);s.tick();s.tick();
 expect(s.start).not.toHaveBeenCalled();
 expect(s.tasks.active).toBe(true);
 s.tick(6);
 expect(s.tasks.active).toBe(false);
});
