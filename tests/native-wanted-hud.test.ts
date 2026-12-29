import {expect,it} from 'vitest';
import {WANTED_BLINK_MS,wantedStarsDrawn} from '../src/ui/WantedHud';

it('blinks the wanted stars on the frame counter for 2 s after a change, then holds them',()=>{
 // Frames 0-3 of each eight at 30 fps are off, 4-7 on.
 const ms=(n:number)=>Math.floor(n*1000/30);
 expect([0,3,4,7,8,12].map(n=>wantedStarsDrawn(ms(n),0,n))).toEqual([false,false,true,true,false,true]);
 expect(wantedStarsDrawn(WANTED_BLINK_MS+134,0,64)).toBe(true);
 expect(wantedStarsDrawn(ms(600),10*WANTED_BLINK_MS-1,600)).toBe(false);
});

it('uses the 350 ms mobile pulse until strictly after the two-second warning',()=>{
 for(const frame of [0,4,15,16]){
  expect([0,150,151,349,350,500,501].map(ms=>wantedStarsDrawn(ms,0,frame,true)))
   .toEqual([false,false,true,true,false,false,true]);
  expect(wantedStarsDrawn(2100,100,frame,true)).toBe(false);
  expect(wantedStarsDrawn(2101,100,frame,true)).toBe(true);
 }
});
