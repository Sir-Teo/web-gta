import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {armedFootArrived,armedFootAttack,armedFootMovement,type ArmedFootAttack,type ArmedFootOptions} from '../src/simulation/npcAttack';
import {hasWeaponFlag,nativeWeaponInfo,readWeaponData,WEAPON_FLAG} from '../src/weapons/weaponData';

const weapons=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));

function guard(extra:Partial<ArmedFootOptions>={},type=16){
 const info=nativeWeaponInfo(weapons,type)!;
 const state:ArmedFootAttack={};
 const sight=vi.fn(()=>true),random=vi.fn(()=>0),ready=vi.fn(()=>false),say=vi.fn();
 const sideClear=vi.fn(()=>true),duck=vi.fn(),findCover=vi.fn(()=>false);
 const options:ArmedFootOptions={targetMelee:true,throwing:hasWeaponFlag(info,WEAPON_FLAG.throw),
  free:true,grouped:true,ready,say,sideClear,duck,findCover,...extra};
 const step=(now:number,distance:number,throwFinished=false)=>{
  options.throwFinished=throwFinished;
  return armedFootAttack(state,now,distance**2,info.targetRange,sight,random,options);
 };
 return {state,sight,step,random,ready,say,sideClear,duck,findCover,options};
}

test.each([16,17,18,39])('weapon %i at half range starts ThrowControl with no gun deadline, LOS recheck or 207',type=>{
 const {state,sight,step,random,ready,say}=guard({},type);
 state.sight={blockedMs:50};
 expect(step(1000,15)).toBe(true);
 expect(state).toMatchObject({throwing:true,startedMs:1000,lastControlMs:1000,sight:{blockedMs:0}});
 expect(state.attackUntilMs).toBeUndefined();
 sight.mockReturnValue(false);
 expect(step(12000,50)).toBe(true);
 expect(sight).toHaveBeenCalledOnce();
 expect(ready).not.toHaveBeenCalled();
 expect(random).toHaveBeenCalledOnce(); // Initial cover draw only.
 expect(say).not.toHaveBeenCalled();
 expect(step(12001,50,true)).toBe(false);
 expect(state.throwing).toBeUndefined();
 expect(state.seek).toMatchObject({radius:18,startedMs:12001});
});

test.each([false,true])('a concealed thrower with stay set pauses then retries inside full range (hard=%s)',hardStay=>{
 const {step,state,sight}=guard({free:false,hardStay});
 sight.mockReturnValue(false);
 expect(step(1000,9)).toBe(false);
 expect(state.waitUntilMs).toBe(1100);
 expect(state.startedMs).toBeUndefined();
 sight.mockReturnValue(true);
 expect(step(1099,15)).toBe(false);
 expect(step(1100,30)).toBe(false);
 expect(sight).toHaveBeenCalledOnce();
 expect(step(1200,29.99)).toBe(true);
 expect(state.throwing).toBe(true);
 expect(step(1250,29.99,true)).toBe(false);
 expect(state.waitUntilMs).toBe(1350);
 expect(state.throwing).toBeUndefined();
});

test('a free thrower pursues a distant target and switches inside half range',()=>{
 const {step,state,sight}=guard();
 expect(step(3000,15.01)).toBe(false);
 expect(state.seek?.radius).toBe(6);
 expect(step(3100,15)).toBe(false);
 expect(sight).not.toHaveBeenCalled();
 expect(step(3200,14.99)).toBe(true);
 expect(state.throwing).toBe(true);
 expect(state.seek).toBeUndefined();
});

test('finishing at 3–10 m skips gun blockage and can draw a side without ever commanding a roll or strafe',()=>{
 const {step,state,ready,say,sideClear}=guard({gunBlocked:true});
 step(1000,8);
 expect(step(2100,8,true)).toBe(true);
 expect(state).toMatchObject({throwing:true,startedMs:2100,side:-1,moveUntilMs:4100});
 expect(sideClear).toHaveBeenCalledExactlyOnceWith(-1,2.5);
 expect(say).not.toHaveBeenCalled();
 expect(ready).not.toHaveBeenCalled();
 for(const ducking of [false,true])expect(armedFootMovement(state,3500,64,{ducking})).toEqual({x:0,y:0});
 expect(state.lastDuckMoveMs).toBeUndefined();
});

test('a restart within three metres dispatches directly without checking the gun sight',()=>{
 const {step,state,sight}=guard();
 step(1000,8);
 sight.mockReturnValue(false);
 expect(step(2000,2.99,true)).toBe(true);
 expect(sight).toHaveBeenCalledOnce();
 expect(step(3000,3,true)).toBe(false);
 expect(state.waitUntilMs).toBe(3100);
});

test('arrival behind side cover starts a throw but the next attack cannot take the gun peek branch',()=>{
 const release=vi.fn();
 const {state,random,step,options,say,findCover}=guard({targetMelee:false,
  heldCover:{type:1,stillValid:()=>true,distance:()=>.2,release}});
 expect(armedFootArrived(state,1000,true,random,options)).toBe(true);
 expect(state.throwing).toBe(true);
 expect(random).not.toHaveBeenCalled();
 expect(step(2000,8,true)).toBe(true);
 expect(release).toHaveBeenCalledOnce();
 expect(findCover).not.toHaveBeenCalled();
 expect(random).toHaveBeenCalledTimes(5); // Peek, fresh cover, strafe, side, duck.
 expect(state.throwing).toBe(true);
 expect(state.attackUntilMs).toBeUndefined();
 expect(say).not.toHaveBeenCalled();
});
