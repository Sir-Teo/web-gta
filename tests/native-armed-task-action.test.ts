import {expect,test,vi} from 'vitest';
import {armedTaskAction,armedTaskDistanceSq} from '../src/simulation/nativeArmedTaskAction';

// TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING as issued to the MANSIO2 guard.
const guard={flags:4,actionDelay:3000,actionChance:60};

test('the 3D boundary follows native Y, X, height order and rounds only after each FMADD',()=>{
 const origin={x:0,y:0,z:0};
 expect(armedTaskDistanceSq({x:7,y:10,z:4},{x:7,y:22,z:-12})).toBe(400);
 // All three are exactly 20 m in decimal arithmetic. Swapping the horizontal axes
 // or rounding the height product separately changes which side the game sees.
 const inside=400-2**-15;
 expect(armedTaskDistanceSq(origin,{x:8.48,y:15.36,z:9.60})).toBe(inside);
 expect(armedTaskDistanceSq(origin,{x:9.60,y:15.36,z:8.48})).toBe(400);
 expect(armedTaskDistanceSq(origin,{x:7.04,y:18.72,z:0})).toBe(inside);
});

test('the first attempt uses the game clock, and subsequent attempts require strictly more than delay + 2 seconds',()=>{
 const roll=vi.fn(()=>0);
 const step=(now:number,last=0,ducking=false)=>armedTaskAction(guard,now,last,25,ducking,false,roll);
 expect(step(5000)).toEqual({lastAttemptMs:0});
 expect(step(81000)).toEqual({lastAttemptMs:81000,duckMs:3000});
 expect(step(86000,81000)).toEqual({lastAttemptMs:81000});
 expect(step(86001,81000,true)).toEqual({lastAttemptMs:81000});
 expect(step(86100,81000)).toEqual({lastAttemptMs:86100,duckMs:3000});
 expect(roll).toHaveBeenCalledTimes(2);
});

test('an out-of-range check consumes its interval without drawing or falling through to a parent pulse',()=>{
 const roll=vi.fn(()=>0),action={...guard,flags:5};
 const result=armedTaskAction(action,5001,0,400,false,true,roll);
 expect(result).toEqual({lastAttemptMs:5001});
 expect(armedTaskAction(action,5002,result.lastAttemptMs,399,false,false,roll)).toEqual(result);
 expect(roll).not.toHaveBeenCalled();
 expect(armedTaskAction(action,10002,result.lastAttemptMs,399.99,false,true,roll)).toEqual({lastAttemptMs:10002,duckMs:3000});
 expect(roll).toHaveBeenCalledTimes(1);
});

test('a failed chance consumes exactly one draw and advances the clock at the 16-bit roll boundary',()=>{
 const step=(value:number)=>armedTaskAction(guard,5001,0,81,false,false,()=>value);
 // 39321/65536 is the last sample below 60%, so a uniform .60 still produces 59.
 expect(step(.60)).toEqual({lastAttemptMs:5001,duckMs:3000});
 expect(step(39322/65536)).toEqual({lastAttemptMs:5001});
 const roll=vi.fn(()=>.99);
 expect(armedTaskAction({...guard,flags:5},5001,0,81,false,true,roll)).toEqual({lastAttemptMs:5001});
 expect(roll).toHaveBeenCalledTimes(1);
});

test('bit zero needs the separate parent pulse, and can refresh even outside the timed branch',()=>{
 const roll=vi.fn(()=>0),step=(flags:number,pulse:boolean,ducking=false)=>
  armedTaskAction({...guard,flags},9900,123,625,ducking,pulse,roll);
 for(const flags of [0,2,8])expect(step(flags,true)).toEqual({lastAttemptMs:123});
 expect(step(1,false)).toEqual({lastAttemptMs:123});
 expect(roll).not.toHaveBeenCalled();
 expect(step(1,true)).toEqual({lastAttemptMs:123,duckMs:3000,refresh:true});
 expect(step(5,true,true)).toEqual({lastAttemptMs:123,duckMs:3000,refresh:true});
 expect(roll).toHaveBeenCalledTimes(2);
});

test('the timer comparison wraps as u32 and the secondary duck receives the low halfword',()=>{
 const action={...guard,actionDelay:65536,actionChance:0xffffffff};
 const step=(now:number,last:number)=>armedTaskAction(action,now,last,4,false,false,()=>.99999);
 expect(step(67536,0)).toEqual({lastAttemptMs:0});
 expect(step(67537,0)).toEqual({lastAttemptMs:67537,duckMs:0});
 expect(step(2001,0xffff0000)).toEqual({lastAttemptMs:2001,duckMs:0});
});
