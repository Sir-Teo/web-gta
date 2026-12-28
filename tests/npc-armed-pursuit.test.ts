import {expect,test,vi} from 'vitest';
import {armedFootAttack,armedFootMovement,type ArmedFootAttack,type ArmedFootOptions,type ArmedSeekRequest} from '../src/simulation/npcAttack';
import {attackSight} from '../src/simulation/npcAttackSight';

function guard(draws:number[],extra:Partial<ArmedFootOptions>={}){
 const state:ArmedFootAttack={};
 const sight=vi.fn(()=>true),seekFinished=vi.fn((_request:ArmedSeekRequest)=>false);
 const say=vi.fn(),duck=vi.fn(),sideClear=vi.fn(()=>true),findCover=vi.fn(()=>false);
 const options:ArmedFootOptions={targetMelee:true,free:true,sideClear,seekFinished,say,duck,findCover,...extra};
 const random=vi.fn(()=>{
  const sample=draws.shift();
  if(sample===undefined)throw new Error('unexpected armed task draw');
  return sample/65536;
 });
 const step=(now:number,distance:number,range=45)=>armedFootAttack(state,now,distance**2,range,sight,random,options);
 const move=(now:number,ducking=false)=>armedFootMovement(state,now,12**2,{ducking});
 return {state,step,move,options,sight,seekFinished,say,duck,sideClear,findCover,random};
}

test('CreateFirst accepts half range exactly. Active pursuit requires strictly less and checks the prior gun clock',()=>{
 const near=guard([0,0]),far=guard([0,0]);
 expect(near.step(100,22.5)).toBe(true);
 expect(near.state.seek).toBeUndefined();
 expect(far.step(100,22.51)).toBe(false);
 const request=far.state.seek;
 expect(request).toMatchObject({radius:6,startedMs:100});
 expect(far.step(2000,22)).toBe(false);
 expect(far.step(2001,22.5)).toBe(false);
 expect(far.sight).not.toHaveBeenCalled();
 expect(far.seekFinished).toHaveBeenCalledTimes(2);
 expect(far.seekFinished).toHaveBeenCalledWith(request);
 expect(far.step(2002,22.49)).toBe(true);
 expect(far.state.seek).toBeUndefined();
 expect(far.state.startedMs).toBe(2002);
 expect(far.seekFinished).toHaveBeenCalledTimes(2);
});

test('an approaching victim bypasses the 2000 ms delay but still needs sight inside half range',()=>{
 const {step,sight,state}=guard([0,0],{targetApproaching:true});
 sight.mockReturnValue(false);
 expect(step(400,8)).toBe(false);
 expect(state.seek?.radius).toBe(6);
 expect(step(450,8)).toBe(false);
 sight.mockReturnValue(true);
 expect(step(500,22.5)).toBe(false);
 expect(step(550,8)).toBe(true);
 expect(state.seek).toBeUndefined();
});

test('water permits an early shot from outside half range, a leader firing line forces gun control even without sight',()=>{
 const water=guard([0,0],{targetInWater:true});
 water.step(500,28);
 water.sight.mockReturnValue(false);
 expect(water.step(600,28)).toBe(false);
 water.sight.mockReturnValue(true);
 expect(water.step(700,28)).toBe(true);
 const leader=guard([0,0],{inLeaderFiringLine:()=>true});
 leader.step(500,28);
 leader.sight.mockReturnValue(false);
 expect(leader.step(600,28)).toBe(false);
 expect(leader.state.startedMs).toBe(600);
 expect(leader.state.seek).toBeUndefined();
});

test('a finished seek starts a visible shot at any distance and a missed shot retries after a 100 ms pause',()=>{
 const {state,step,seekFinished,sight,say}=guard([0,0],{grouped:true,targetPlayer:true});
 seekFinished.mockReturnValue(true);
 expect(step(1000,30)).toBe(false);
 const first=state.seek;
 sight.mockReturnValue(false);
 expect(step(1200,30)).toBe(false);
 expect(state).toMatchObject({seek:undefined,waitUntilMs:1300,blockedSinceMs:1200});
 sight.mockReturnValue(true);
 expect(step(1299,30)).toBe(false);
 expect(step(1300,30)).toBe(false);
 expect(state.seek).not.toBe(first);
 expect(state.seek?.radius).toBe(6);
 expect(sight).toHaveBeenCalledTimes(1);
 expect(step(1400,30)).toBe(true);
 expect(state.blockedSinceMs).toBeUndefined();
 expect(step(1500,30)).toBe(true);
 expect(say.mock.calls).toEqual([[43],[65],[144],[43],[65],[207],[207]]);
});

test.each([[2999,6],[3000,6],[5500,3.5],[7999,Math.fround(6-Math.fround(4.999))],[8000,1]])(
 'after %i ms of blocked arrivals the next pursuit has radius %f',(elapsed,radius)=>{
  const seekOffset=vi.fn(),{state,step,seekFinished,sight}=guard([0],{seekOffset});
  seekFinished.mockReturnValue(true);
  sight.mockReturnValue(false);
  step(200,8);
  step(500,8);
  step(600,8);
  step(500+elapsed-100,8);
  expect(state.blockedSinceMs).toBe(500);
  step(500+elapsed,8);
  expect(state.seek?.radius).toBe(radius);
  expect(seekOffset).not.toHaveBeenCalled();
 });

test.each([-1,1,0])('after eight seconds try left then right, else fall back to one metre (clear side %i)',clear=>{
 const point={x:4,y:3,z:2},seekOffset=vi.fn((side:number)=>side===clear?point:undefined);
 const {step,state,seekFinished,sight}=guard([0,0],{seekOffset,targetInWater:true});
 state.blockedSinceMs=100;
 state.waitUntilMs=8101;
 step(8101,5);
 expect(seekOffset.mock.calls).toEqual(clear===-1?[[-1]]:[[-1],[1]]);
 expect(state.seek?.point).toEqual(clear?point:undefined);
 expect(state.seek?.radius).toBe(clear ? .5 : 1);
 if(clear){
  expect(step(8200,5)).toBe(false); // A fixed destination cannot be interrupted by sight.
  expect(sight).not.toHaveBeenCalled();
  seekFinished.mockReturnValue(true);
 }
 expect(step(8300,5)).toBe(true);
});

test.each([[45,24,20],[20,17,12]])('outside preferred distance for a %i m gun, seek to 60 percent capped at 20 m',(range,distance,radius)=>{
 const {state,step,say,duck,sight}=guard([0,0,1]);
 step(8000,5,range);
 expect(step(10500,distance,range)).toBe(true);
 sight.mockClear();
 expect(step(10501,distance,range)).toBe(false);
 expect(state.seek).toMatchObject({radius,startedMs:10501});
 expect(duck).toHaveBeenCalledExactlyOnceWith(6000);
 expect(say).not.toHaveBeenCalled();
 expect(sight).not.toHaveBeenCalled();
});

test('closing by four metres still draws a strafe, which survives early return to gun control',()=>{
 // Skip cover, minimum duration, short seek, left strafe, no duck, new gun duration.
 const {step,state,sideClear,move,say}=guard([0,0,0,0,0,0,0]);
 expect(step(8000,18)).toBe(true);
 expect(step(12001,18)).toBe(false);
 expect(state.seek?.radius).toBe(14);
 expect(say).toHaveBeenCalledExactlyOnceWith(144);
 expect(sideClear).toHaveBeenCalledExactlyOnceWith(-1,2.5);
 expect(move(12001)).toEqual({x:0,y:0});
 expect(step(12002,18)).toBe(true); // +0x24 is the prior gun start, not the seek start.
 expect(move(12002)).toEqual({x:-1,y:0});
 expect(move(14001)).toEqual({x:0,y:0});
});

test('advance lasts two seconds, including while crouched, and a strafe roll can replace it',()=>{
 for(const strafe of [false,true]){
  const {step,move}=guard([0,0,1,...strafe?[0,1]:[2],0,0]);
  step(0,14);
  expect(step(4001,14)).toBe(true);
  expect(move(4001)).toEqual(strafe?{x:1,y:0}:{x:0,y:-1});
  expect(move(6000,true)).toEqual(strafe?{x:1,y:0}:{x:0,y:-1});
  expect(move(6001)).toEqual({x:0,y:0});
 }
});

test('a blocked gun pose prefers a two-metre seek over cover, independently of loss of sight',()=>{
 const {step,state,findCover,say}=guard([0,0,0],{gunBlocked:true,targetMelee:false});
 step(0,9);
 expect(step(4001,9)).toBe(false);
 expect(findCover).not.toHaveBeenCalled();
 expect(state.seek?.radius).toBe(2);
 expect(say).toHaveBeenCalledExactlyOnceWith(144);
});

test('hard stay skips cover and time limits but loses sight and pauses, then resumes within full range',()=>{
 const {step,state,sight,random,findCover,duck}=guard([1,1,0],{hardStay:true,targetMelee:false});
 expect(step(0,15)).toBe(true);
 expect(step(15000,44)).toBe(true);
 expect(random).toHaveBeenCalledOnce();
 sight.mockReturnValue(false);
 expect(step(15001,44)).toBe(false);
 expect(state.waitUntilMs).toBe(15101);
 expect(duck).toHaveBeenCalledExactlyOnceWith(6000);
 sight.mockReturnValue(true);
 expect(step(15101,44)).toBe(true);
 expect(state.seek).toBeUndefined();
 expect(findCover).not.toHaveBeenCalled();
});

test('an initial blocked stay order samples the ray before gun creation resets only its blocked timestamp',()=>{
 const {state,options,random}=guard([0,0],{free:false});
 const shooter={x:0,y:0,z:0},target={x:8,y:0,z:0};
 const probe=vi.fn(()=>false);
 const step=(now:number)=>armedFootAttack(state,now,64,45,
  ()=>attackSight(state.sight??={},now,shooter,target,true,true,probe),random,options);
 expect(step(6000)).toBe(false);
 expect(state.startedMs).toBe(6000);
 expect(state.sight).toEqual({shooter,target,blockedMs:0,clearMs:0});
 expect(probe).toHaveBeenCalledOnce();
 probe.mockReturnValue(true);
 expect(step(6016)).toBe(true);
 expect(state.sight).toEqual({shooter,target,blockedMs:0,clearMs:6016});
 expect(probe).toHaveBeenCalledTimes(2);
});

test('a failed seek retains the blocked timestamp through the pause and retry, without extra probes',()=>{
 const {state,options,random,seekFinished}=guard([0]);
 const probe=vi.fn(()=>false);
 const step=(now:number)=>armedFootAttack(state,now,64,45,
  ()=>attackSight(state.sight??={},now,{x:0,y:0,z:0},{x:8,y:0,z:0},true,true,probe),random,options);
 expect(step(7000)).toBe(false);
 seekFinished.mockReturnValue(true);
 expect(step(7200)).toBe(false);
 expect(state.waitUntilMs).toBe(7300);
 expect(step(7300)).toBe(false);
 expect(state.seek?.startedMs).toBe(7300);
 expect(state.sight?.blockedMs).toBe(7000);
 expect(probe).toHaveBeenCalledOnce();
});

test('direct held-cover gun control retains its sight cache and side step',()=>{
 const {state,sight,step}=guard([0,0],{targetMelee:false,
  heldCover:{type:1,distance:()=>.3,stillValid:()=>true,release:vi.fn()}});
 state.startedMs=7000;
 state.sight={blockedMs:7100};
 sight.mockReturnValue(false);
 expect(step(7100,7)).toBe(false);
 expect(state).toMatchObject({startedMs:7100,attackUntilMs:12100,side:-1,sight:{blockedMs:7100}});
});

test.each([[0,199],[1,199],[2,43],[8,43]])('a cop among %i pursuers requests %i, then CJ replies only to accepted lines',(pursuingCops,context)=>{
 const reply=vi.fn();
 const {step,say,state,seekFinished,sight}=guard([0],{pursuingCops,targetPlayer:true,reply});
 say.mockReturnValueOnce(false);
 expect(step(8000,29)).toBe(false);
 expect(say).toHaveBeenCalledExactlyOnceWith(context);
 expect(reply).not.toHaveBeenCalled();
 sight.mockReturnValue(false);
 seekFinished.mockReturnValue(true);
 step(9000,29);
 say.mockReturnValue(true);
 step(9100,29);
 expect(state.seek?.startedMs).toBe(9100);
 expect(say.mock.calls).toEqual([[context],[144],[context]]);
 expect(reply).toHaveBeenCalledExactlyOnceWith(44,3500);
});

test('only a cop seeking CJ can request the reply, including when another group member uses the same line',()=>{
 const reply=vi.fn();
 const gang=guard([0],{grouped:true,targetPlayer:true,reply});
 gang.say.mockReturnValue(true);
 gang.step(8000,29);
 expect(gang.say).toHaveBeenCalledExactlyOnceWith(43);
 const cop=guard([0],{pursuingCops:1,targetPlayer:false,reply});
 cop.say.mockReturnValue(true);
 cop.step(8000,29);
 expect(cop.say).not.toHaveBeenCalled();
 expect(reply).not.toHaveBeenCalled();
});
