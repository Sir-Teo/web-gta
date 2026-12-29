import {expect,test} from 'vitest';
import {TouchSprintJump} from '../src/input/touchSprintJump';

test('a double tap has one jump edge and a hold bounded by the first press',()=>{
 const taps=new TouchSprintJump();
 taps.press(1,100);taps.release(1,true);
 expect(taps.read(200)).toBeUndefined();
 taps.press(2,300);taps.release(2,true);
 expect(taps.read(310)).toBe('press');
 expect(taps.read(429)).toBe('held');
 expect(taps.read(430)).toBeUndefined();
 taps.press(3,630);
 expect(taps.read(631)).toBeUndefined();
});

test('overlapping fingers, cancelled taps and mode changes cannot fake a second press',()=>{
 const taps=new TouchSprintJump();
 taps.press(1,100);taps.press(2,150);taps.release(2,true);
 expect(taps.read(160)).toBeUndefined();
 taps.release(1,false);taps.press(1,200);taps.release(1,true);
 expect(taps.read(210)).toBeUndefined();
 taps.reset();taps.press(3,260);taps.release(3,true);
 expect(taps.read(270)).toBeUndefined();
 taps.press(1,300);taps.release(1,false);
 expect(taps.read(310)).toBeUndefined();
});
