import {expect,test} from 'vitest';
import {emptyPadState} from '../src/engine/ScmPads';
import {PokerInput} from '../src/input/TouchPoker';
import {touchCasinoActions} from '../src/input/casinoControls';

function machine(stage=1){
 const locals=new DataView(new ArrayBuffer(136));
 locals.setInt32(12,stage,true);locals.setInt32(16,1,true);
 const globals=new Map<number,number>();
 const owner={name:'VIDPOK',locals,readInt:({value}: {value:unknown})=>globals.get(Number(value))??0};
 const input=new PokerInput();
 input.sync(owner);
 const tick=(active=owner)=>{
  const pad=emptyPadState();
  input.step(active,pad);
  return Object.keys(pad).filter(key=>pad[key as keyof typeof pad]);
 };
 return {owner,input,locals,globals,tick};
}

test('two rapid holds navigate via the nearest card and wait for the script latches',()=>{
 const {globals,input,tick}=machine(3);
 input.tap(4);input.tap(1);input.tap('deal');
 expect(tick()).toEqual(['dpadLeft']);
 globals.set(35376,4);globals.set(35484,1);
 expect(tick()).toEqual(['cross']);
 globals.set(35476,1);
 expect(tick()).toEqual([]);
 globals.set(35484,0);
 expect(tick()).toEqual(['dpadRight']);
 globals.set(35376,0);globals.set(35484,1);
 expect(tick()).toEqual([]);
 globals.set(35484,0);
 expect(tick()).toEqual(['dpadRight']);
 globals.set(35376,1);
 expect(tick()).toEqual([]);
 globals.set(35476,0);
 expect(tick()).toEqual(['cross']);
 expect(tick()).toEqual(['dpadDown']);
 globals.set(35376,5);
 expect(tick()).toEqual(['cross']);
 expect(tick()).toEqual([]);
});

test('switching machines, hiding controls and leaving the hand retire pending selections',()=>{
 const {owner,input,locals,tick}=machine();
 expect(touchCasinoActions(owner)).toEqual([]);
 input.tap('deal');
 expect(tick()).toEqual(['dpadRight']);
 expect(tick(machine().owner)).toEqual([]);
 expect(tick()).toEqual([]);
 input.tap('coin');input.sync();input.sync(owner);
 expect(tick()).toEqual([]);
 input.tap('coin');locals.setInt32(12,2,true);
 expect(tick()).toEqual([]);
 input.sync(owner);
 expect(input.mode).toBe('waiting');
 input.tap('exit');
 expect(tick()).toEqual(['triangle']);
 locals.setInt32(28,1,true);
 input.sync(owner);
 expect(input.mode).toBeUndefined();
 expect(tick()).toEqual([]);
});

test('Continue cannot select a second deal after a timeout, and Exit preempts a pending bet',()=>{
 const {owner,input,locals,tick}=machine(6);
 input.tap('continue');
 locals.setInt32(12,1,true);
 expect(tick()).toEqual([]);
 input.sync(owner);
 input.tap('deal');input.tap('exit');input.tap('coin');
 expect(tick()).toEqual(['triangle']);
 expect(tick()).toEqual([]);
 owner.name='BANDIT';
 input.sync(owner);
 expect(input.mode).toBeUndefined();
 expect(touchCasinoActions(owner)).toEqual([]);
 owner.name='POOL2';
 expect(touchCasinoActions(owner)).toBeUndefined();
});
