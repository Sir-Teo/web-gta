import {expect,test} from 'vitest';
import {emptyPadState} from '../src/engine/ScmPads';
import {BettingInput} from '../src/input/TouchBetting';

function machine(){
 const locals=new DataView(new ArrayBuffer(580*4));
 const set=(i:number,value:number)=>locals.setInt32(i*4,value,true);
 const owner={name:'OTB',locals};
 const input=new BettingInput();
 input.sync(owner);
 const tick=(active=owner)=>{
  const pad=emptyPadState();
  input.step(active,pad);
  return Object.keys(pad).filter(key=>pad[key as keyof typeof pad]);
 };
 return {owner,set,input,tick};
}

test('horse selection waits for Down to release and accepts the highlighted row only once',()=>{
 const {set,input,tick}=machine();
 set(65,1);
 input.tap(2);
 expect(tick()).toEqual(['dpadDown']);
 set(65,0);set(66,1);set(71,1);
 expect(tick()).toEqual([]);
 set(71,0);
 expect(tick()).toEqual(['dpadDown']);
 set(66,0);set(67,1);
 expect(tick()).toEqual(['cross']);
 expect(tick()).toEqual([]);
});

test('stakes use the two-column cursor and an empty wager cannot queue a race',()=>{
 const {set,input,tick,owner}=machine();
 set(76,1);set(78,1);
 input.sync(owner);
 input.tap('place');
 expect(tick()).toEqual([]);
 input.tap(1);input.tap(1);input.tap('place');
 expect(tick()).toEqual(['dpadRight']);
 set(78,0);set(79,1);
 expect(tick()).toEqual(['cross']);
 set(79,2);set(74,1);set(87,5);
 expect(tick()).toEqual([]);
 set(79,1);set(74,0);
 expect(tick()).toEqual(['cross']);
 set(87,10);
 expect(tick()).toEqual(['dpadDown']);
 set(79,0);set(86,2);
 expect(tick()).toEqual(['cross']);
 expect(tick()).toEqual([]);
});

test('Back cancels a pending stake, and neither a new machine nor a race inherits a tap',()=>{
 const {set,input,tick,owner}=machine();
 set(76,1);set(78,1);input.sync(owner);
 input.tap(7);input.tap('back');
 expect(tick()).toEqual(['triangle']);
 expect(tick()).toEqual([]);
 input.tap(5);
 expect(tick(machine().owner)).toEqual([]);
 expect(tick()).toEqual([]);
 input.tap(6);
 set(453,1);input.sync(owner);
 input.tap('continue');
 expect(tick()).toEqual([]);
 set(579,1);input.sync(owner);
 expect(tick()).toEqual([]);
 input.tap('continue');
 expect(tick()).toEqual(['cross']);
});
