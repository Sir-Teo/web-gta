import {expect,test,vi} from 'vitest';
import {armedFootArrived,armedFootAttack,armedFootMovement,type ArmedFootAttack,type ArmedFootOptions} from '../src/simulation/npcAttack';

const range=45; // MANSIO2 guard's standard M4
function guard(roll=0){
 const state:ArmedFootAttack={},random=vi.fn(()=>roll);
 const step=(now:number,metres:number,visible=true)=>armedFootAttack(state,now,metres**2,range,visible,random);
 return {state,random,step};
}

test('a clear target exactly at half range starts immediately, a farther one waits 100 ms',()=>{
 const near=guard(),far=guard();
 expect(near.step(0,22.5)).toBe(true);
 expect(near.state.startedMs).toBe(0);
 expect(far.step(5000,30)).toBe(false);
 expect(far.step(5099,30)).toBe(false);
 expect(far.random).not.toHaveBeenCalled();
 expect(far.step(5100,30)).toBe(true);
 expect(far.state.startedMs).toBe(5100);
 expect(far.random).toHaveBeenCalledTimes(1);
});

test('blocked or out-of-range targets renew a pause, which moving closer cannot skip',()=>{
 const {step,random}=guard();
 expect(step(0,5,false)).toBe(false);
 expect(step(99,5)).toBe(false);
 expect(step(100,76)).toBe(false);
 expect(step(200,45)).toBe(false);
 expect(step(299,44.99)).toBe(false);
 expect(random).not.toHaveBeenCalled();
 expect(step(300,44.99)).toBe(true);
 expect(step(310,45)).toBe(true); // Active control accepts equality.
 expect(step(320,45.01)).toBe(false);
 expect(step(420,5)).toBe(true);
 expect(step(430,5,false)).toBe(false);
 expect(step(529,5)).toBe(false);
 expect(step(530,5)).toBe(true);
});

test('the outer half expires only after 2500 ms of gun control and can re-acquire at the same distance',()=>{
 const {step,random}=guard();
 expect(step(0,30)).toBe(false);
 expect(step(100,30)).toBe(true);
 expect(step(2600,30)).toBe(true);
 expect(step(2601,30)).toBe(false);
 expect(step(2700,30)).toBe(false);
 expect(step(2701,30)).toBe(true);
 expect(random).toHaveBeenCalledTimes(2);
});

test.each([[0,4000],[.5,6000],[65535/65536,7999]])('control duration uses a 16-bit draw of %f and checks the four-metre exception',(roll,ms)=>{
 const {step,state,random}=guard(roll);
 expect(step(1000,22.5)).toBe(true);
 expect(state.attackUntilMs).toBe(1000+ms);
 expect(step(1000+ms,22.5)).toBe(true);
 expect(step(1001+ms,4)).toBe(true);
 expect(random).toHaveBeenCalledTimes(1);
 expect(step(1002+ms,4.01)).toBe(true);
 expect(state.startedMs).toBe(1002+ms);
 expect(random).toHaveBeenCalledTimes(2);
});

function movingGuard(draws:number[],settings:Partial<ArmedFootOptions>={}){
 const state:ArmedFootAttack={},duck=vi.fn(),sideClear=vi.fn(()=>true),findCover=vi.fn(()=>false);
 const options:ArmedFootOptions={targetMelee:true,duck,sideClear,findCover,...settings};
 const random=vi.fn(()=>{
  const sample=draws.shift();
  if(sample===undefined)throw new Error('unexpected post-attack random draw');
  return sample/65536;
 });
 const step=(now:number,distance:number,visible=true,r=range)=>armedFootAttack(state,now,distance**2,r,visible,random,options);
 return {state,duck,sideClear,findCover,random,step};
}

test.each([[-1,0],[1,1]] as const)('probes side %i once after the attack and reverses a blocked choice for exactly two seconds',(side,draw)=>{
 // Initial cover chance, duration, strafe chance, side, duration, final duck chance.
 const {step,state,sideClear,duck}=movingGuard([0,0,4,draw,32768,1]);
 sideClear.mockReturnValue(false);
 expect(step(0,8)).toBe(true);
 expect(step(4000,8)).toBe(true);
 expect(sideClear).not.toHaveBeenCalled();
 expect(step(4001,8)).toBe(true);
 expect(sideClear).toHaveBeenCalledExactlyOnceWith(side,2.5);
 expect(duck).toHaveBeenCalledExactlyOnceWith(6000);
 expect(state).toMatchObject({side:-side,moveUntilMs:6001,startedMs:4001,attackUntilMs:10001});
 expect(armedFootMovement(state,6000,64,{ducking:false})).toEqual({x:-side,y:0});
 expect(armedFootMovement(state,6001,64,{ducking:false})).toEqual({x:0,y:0});
});

test('a soft guard skips seeking beyond ten metres but still uses the seek draw before the strafe draw',()=>{
 const {step,state,sideClear,duck}=movingGuard([0,0,3,0,1,0,1],{notAllowedToDuck:true});
 expect(step(0,20)).toBe(true);
 expect(step(4001,20)).toBe(true);
 expect(sideClear).toHaveBeenCalledExactlyOnceWith(1,2.5);
 expect(state.side).toBe(1);
 expect(duck).not.toHaveBeenCalled();
});

test.each([[45,23],[20,16]])('preferred distance for range %i includes %i metres and never exceeds 23',(r,limit)=>{
 const near=movingGuard([0,0,1,0,1,0,0]),far=movingGuard([0,0,1]);
 for(const f of [near,far]){
  expect(f.step(0,8,true,r)).toBe(true);
  expect(f.step(2500,limit,true,r)).toBe(true);
 }
 expect(near.step(2501,limit,true,r)).toBe(true);
 expect(near.state.side).toBe(1);
 expect(far.step(2501,limit+.01,true,r)).toBe(false);
 expect(far.state.waitUntilMs).toBe(2601);
 expect(far.sideClear).not.toHaveBeenCalled();
 expect(far.duck).toHaveBeenCalledExactlyOnceWith(6000);
});

test('no strafe at five metres; no duck chance for an unskilled guard',()=>{
 const {step,duck,sideClear,random}=movingGuard([1,0,0,1],{competence:0});
 expect(step(0,5)).toBe(true);
 expect(step(4001,5)).toBe(true);
 expect(random).toHaveBeenCalledTimes(4);
 expect(duck).not.toHaveBeenCalled();
 expect(sideClear).not.toHaveBeenCalled();
});

test('an ending subtask waits for readiness and lost sight may override the original side without probing again',()=>{
 const ready=vi.fn(()=>false);
 const {step,sideClear,state,random}=movingGuard([0,0,0,1,0,0,0,0],{ready});
 step(0,8);
 expect(step(175,8,false)).toBe(false);
 expect(random).toHaveBeenCalledTimes(2);
 ready.mockReturnValue(true);
 expect(step(200,8,false)).toBe(false);
 expect(sideClear).toHaveBeenCalledExactlyOnceWith(1,2.5);
 expect(state).toMatchObject({side:-1,moveUntilMs:2200,waitUntilMs:300});
 expect(armedFootMovement(state,250,64,{ducking:false})).toEqual({x:0,y:0});
 expect(step(300,8)).toBe(true);
 expect(armedFootMovement(state,300,64,{ducking:false})).toEqual({x:-1,y:0});
});

test('only an available gun may move; duck rolls require strictly more than three seconds since the last command',()=>{
 const state:ArmedFootAttack={startedMs:0,moveUntilMs:8000,side:1};
 const still={x:0,y:0},roll={x:1,y:0},ducking=true;
 expect(armedFootMovement(state,3000,100,{ducking})).toEqual(still);
 expect(armedFootMovement(state,3001,100,{ducking,hardStay:true})).toEqual(still);
 expect(armedFootMovement(state,3001,100,{ducking,targetInWater:true})).toEqual(still);
 expect(armedFootMovement(state,3001,100,{ducking,ready:()=>false})).toEqual(still);
 expect(armedFootMovement(state,3001,100,{ducking})).toEqual(roll);
 expect(armedFootMovement(state,6001,100,{ducking})).toEqual(still);
 expect(armedFootMovement(state,6002,100,{ducking})).toEqual(roll);
 expect(armedFootMovement(state,7000,9,{ducking:false})).toEqual(roll);
 expect(armedFootMovement(state,8000,16,{ducking:false})).toEqual(still);
 expect(armedFootMovement(state,8000,15,{ducking:false})).toEqual({x:0,y:1});
});

test.each([[6,false,false],[6.01,false,true],[30,true,false],[30.01,true,true]] as const)(
 'first cover opportunity at %f metres with targetMelee=%s', (distance,targetMelee,allowed)=>{
  const {step,findCover,duck,state}=movingGuard([1,0],{targetMelee});
  findCover.mockReturnValue(true);
  step(0,distance);
  expect(findCover).toHaveBeenCalledTimes(+allowed);
  if(allowed){
   expect(findCover).toHaveBeenCalledWith(true,false);
   expect(duck).toHaveBeenCalledExactlyOnceWith(6000);
   expect(state.startedMs).toBeUndefined();
   expect(state.waitUntilMs).toBeUndefined();
  }
 });

test('a failed cover search falls through to strafing and a subsequent successful reservation stops it',()=>{
 const {step,findCover,sideClear,duck,state}=movingGuard([0,0,1,0,0,0,0,1,0],{targetMelee:false,competence:2});
 expect(step(0,8)).toBe(true);
 expect(step(4001,8)).toBe(true);
 expect(findCover).toHaveBeenCalledExactlyOnceWith(false,true,33.75);
 expect(sideClear).toHaveBeenCalledExactlyOnceWith(-1,2.5);
 findCover.mockReturnValue(true);
 expect(step(4500,8,false)).toBe(false);
 expect(duck).toHaveBeenCalledExactlyOnceWith(6000);
 expect(state.startedMs).toBeUndefined();
 expect(state.side).toBeUndefined();
 expect(state.moveUntilMs).toBeUndefined();
});

test('cover arrival branches solely on sight and preserves the armed task roll cooldown',()=>{
 const state:ArmedFootAttack={lastDuckMoveMs:300,side:1,moveUntilMs:2200};
 const random=vi.fn(()=>.5);
 expect(armedFootArrived(state,400,false,random)).toBe(false);
 expect(random).not.toHaveBeenCalled();
 expect(state.waitUntilMs).toBe(500);
 expect(state.side).toBeUndefined();
 expect(armedFootArrived(state,500,true,random)).toBe(true);
 expect(state).toMatchObject({startedMs:500,attackUntilMs:6500,lastDuckMoveMs:300});
 expect(state.waitUntilMs).toBeUndefined();
 expect(random).toHaveBeenCalledOnce();
});

function heldGuard(type:number,draws:number[],options:Partial<ArmedFootOptions>={}){
 const heldCover={type,stillValid:vi.fn(()=>true),distance:vi.fn(():number|undefined=>.74),release:vi.fn()};
 const clearDuck=vi.fn();
 const f=movingGuard(draws,{heldCover,clearDuck,targetMelee:false,...options});
 armedFootArrived(f.state,0,true,()=>0);
 return {...f,heldCover,clearDuck};
}

test.each([[1,-1],[2,1]])('type %i cover moves sideways, reverses once and suppresses the extra duck', (type,side)=>{
 const {step,state,heldCover,duck,clearDuck,random}=heldGuard(type,[0,1]);
 const move=(now:number)=>armedFootMovement(state,now,64,{ducking:false});
 expect(step(4001,8)).toBe(true);
 expect(state).toMatchObject({startedMs:4001,attackUntilMs:9001,moveUntilMs:6501,side,reverse:true});
 expect(heldCover.release).not.toHaveBeenCalled();
 expect(clearDuck).toHaveBeenCalledOnce();
 expect(duck).not.toHaveBeenCalled();
 expect(random).toHaveBeenCalledTimes(2);
 expect(move(6500)).toEqual({x:side,y:0});
 expect(move(6501)).toEqual({x:0,y:0});
 expect(move(6502)).toEqual({x:-side,y:0});
 expect(move(9000)).toEqual({x:-side,y:0});
 expect(move(9001)).toEqual({x:0,y:0});
 expect(move(9002)).toEqual({x:0,y:0});
});

test('a cover point at .75 m after float32 rounding is released before retrying cover',()=>{
 const {step,heldCover,findCover,duck}=heldGuard(1,[1,1,0,1]);
 heldCover.distance.mockReturnValue(.75-1e-9);
 expect(step(4001,8)).toBe(true);
 expect(heldCover.release).toHaveBeenCalledOnce();
 expect(findCover).toHaveBeenCalledOnce();
 expect(heldCover.release).toHaveBeenCalledBefore(findCover);
 expect(duck).toHaveBeenCalledOnce();
});

test.each([false,true])('an invalid or unresolved held point is released once on a fresh search (resolved=%s)',valid=>{
 const replacement=vi.fn(()=>({type:2}));
 const {step,heldCover,duck}=heldGuard(1,[1,1],{findCover:replacement});
 heldCover.stillValid.mockReturnValue(valid);
 heldCover.distance.mockReturnValue(undefined);
 expect(step(4001,8)).toBe(false);
 expect(heldCover.distance).toHaveBeenCalledTimes(+valid);
 expect(heldCover.release).toHaveBeenCalledOnce();
 expect(heldCover.release).toHaveBeenCalledBefore(replacement);
 expect(replacement).toHaveBeenCalledWith(false,false,33.75);
 expect(duck).toHaveBeenCalledExactlyOnceWith(6000);
});

test('type zero cover can replace gun control with a 2500 ms standalone duck',()=>{
 const {step,state,duck,clearDuck,heldCover}=heldGuard(0,[0,0,32768]);
 expect(step(4001,8)).toBe(false);
 expect(state.duckUntilMs).toBe(6501);
 expect(duck).toHaveBeenCalledExactlyOnceWith(2500);
 expect(step(6501,8)).toBe(false);
 expect(clearDuck).not.toHaveBeenCalled();
 expect(step(6502,8)).toBe(true);
 expect(clearDuck).toHaveBeenCalledOnce();
 expect(state.attackUntilMs).toBe(12502);
 expect(heldCover.release).not.toHaveBeenCalled();
});

test.each([[8,true,false],[8,false,true],[12,false,false]] as const)(
 'type zero cover skips its primary duck at distance %i, busy=%s, denied=%s',(d,secondaryBusy,notAllowedToDuck)=>{
  const {step,duck,heldCover}=heldGuard(0,[...secondaryBusy?[0]:[],0,...d>10?[2]:[],1,0,0],{secondaryBusy,notAllowedToDuck});
  expect(step(4001,d)).toBe(true);
  expect(heldCover.release).toHaveBeenCalledOnce();
  expect(duck).not.toHaveBeenCalled();
 });
