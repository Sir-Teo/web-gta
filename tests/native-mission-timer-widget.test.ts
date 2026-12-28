import {expect,test} from 'vitest';
import {NativeMissionTimerWidget} from '../src/ui/nativeMissionTimerWidget';

test('the timer widget updates before the HUD refresh and keeps one enabled tick after it stops',()=>{
 const w=new NativeMissionTimerWidget();
 const step=(refresh:boolean)=>w.step(1/32,refresh,false);
 expect([step(false),step(true),step(true),step(false),step(false),step(false)]).toEqual([0,0,24,48,24,0]);
 expect(step(false)).toBe(0);
});

test('widget alpha is a clamped byte and vital stats disable it even during a refresh',()=>{
 const w=new NativeMissionTimerWidget();
 expect(w.step(0,true,false)).toBe(0);
 expect(w.step(1/30,true,false)).toBe(25);
 expect(w.step(1/30,true,false)).toBe(50);
 expect(w.step(.5,true,false)).toBe(255);
 expect(w.step(1/30,true,true)).toBe(229);
 expect(w.step(1/30,true,false)).toBe(203);
 expect(w.step(1/30,true,false)).toBe(228);
});
