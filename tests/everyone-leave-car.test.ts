import {expect,test,vi} from 'vitest';
import {everyoneLeaveCarDelay} from '../src/simulation/ScmMission';
import {scriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';
import {PlayerScriptTasks} from '../src/simulation/playerScriptTasks';

test('TASK_EVERYONE_LEAVE_CAR staggers the passengers: 250 + 500 a seat and up to 500 more (iOS 0x1001ef31c)',()=>{
 expect(everyoneLeaveCarDelay('driver',()=>0xffff)).toBe(0);
 expect(everyoneLeaveCarDelay(0,()=>0)).toBe(250);
 expect(everyoneLeaveCarDelay(1,()=>0x8000)).toBe(1000);
 expect(everyoneLeaveCarDelay(2,()=>0xffff)).toBe(250+1000+499);
});

test('CJ stays aboard through CarDriveTimed and starts a sensible leave at the deadline',()=>{
 const position={x:0,y:0,z:0},body={position,heading:0,speed:0,onFoot:false};
 const leaveCar=vi.fn(()=> 'started' as const);
 const tasks=new PlayerScriptTasks({leaveCar,animation:async()=>undefined,placeOnGround:()=>{}});
 const order=scriptedPedOrder({kind:'leaveCar',vehicle:7,delay:500},{self:()=>position,ped:()=>undefined,isPlayer:true})!;
 tasks.give(order,body);
 expect(tasks.leavingCar).toBe(true);
 tasks.step(1/30,body); // CarDriveTimed starts on the first process call.
 tasks.step(.499,body);
 expect(leaveCar).not.toHaveBeenCalled();
 tasks.step(.001,body);
 expect(leaveCar).toHaveBeenCalledExactlyOnceWith(7,false);
 tasks.give(order,body);
 tasks.step(1/30,body);
 tasks.clear(body);
 tasks.step(1,body);
 expect(leaveCar).toHaveBeenCalledTimes(1);
 expect(tasks.leavingCar).toBe(false);
});

test('05CF waits for the whole exit before sprinting from the scripted point and the dismount origin',()=>{
 const position={x:0,y:1,z:0},body={position,heading:0,speed:0,onFoot:false};
 const leaveCar=vi.fn(()=> 'started' as const);
 let state:'seated'|'entering'|'none'='seated';
 const tasks=new PlayerScriptTasks({carState:()=>state,leaveCar,animation:async()=>undefined,placeOnGround:()=>{}});
 const order=scriptedPedOrder({kind:'leaveCarAndFlee',vehicle:7,x:200,y:0,z:2},{self:()=>position,ped:()=>undefined,isPlayer:true})!;
 tasks.give(order,body);
 tasks.step(1/60,body);
 expect(leaveCar).toHaveBeenCalledExactlyOnceWith(7,true,true);
 // A jump releases the seat before the animation ends.
 body.onFoot=true;state='entering';position.x=201;
 expect(tasks.step(1/60,body)).toBeUndefined();
 expect(tasks.leavingCar).toBe(true);
 state='none';tasks.step(1/60,body);
 expect(tasks.leavingCar).toBe(false);
 const control=tasks.step(1/60,body);
 expect(control).toMatchObject({kind:'move',walk:false,sprint:true});
 if(control?.kind==='move')expect(control.yaw).toBeCloseTo(Math.PI/2);
 position.x=261;tasks.step(1/60,body);
 expect(tasks.active).toBe(true); // Still exactly 60 from the start.
 position.x=140;tasks.step(1/60,body);
 expect(tasks.active).toBe(true); // Still exactly 60 from the threat.
 position.y+=1;tasks.step(1/60,body);
 expect(tasks.active).toBe(false); // Both 3D distances now exceed 60.
});

test('05CF on foot flees immediately, times out without warping, and advances its sequence',()=>{
 const position={x:0,y:0,z:0},body={position,heading:0,speed:0,onFoot:true};
 const leaveCar=vi.fn(),placeOnGround=vi.fn();
 const tasks=new PlayerScriptTasks({leaveCar,placeOnGround,animation:async()=>undefined});
 const order=scriptedPedOrder({kind:'leaveCarAndFlee',vehicle:7,x:0,y:-1,z:1},{self:()=>position,ped:()=>undefined,isPlayer:true})!;
 tasks.giveSequence([order,{kind:'standStill',seconds:1}],false,body);
 const control=tasks.step(999.9,body);
 expect(control?.kind).toBe('move');
 if(control?.kind==='move')expect(Math.cos(control.yaw)).toBeCloseTo(-1);
 expect(tasks.progress).toBe(0);
 tasks.step(.101,body);
 expect(tasks.progress).toBe(1);
 expect(leaveCar).not.toHaveBeenCalled();
 expect(placeOnGround).not.toHaveBeenCalled();
});
