import {expect,test} from 'vitest';
import {DynamicResolution,RESOLUTION_STEPS,SHARP_PIXELS,desktopSteps,scaledRatio,sharpRatio} from '../src/core/dynamicResolution';
import {DEFAULT_TOUCH,parseTouchSettings} from '../src/input/touchSettings';

/** Frames `interval` ms apart until the controller changes the scale or `limit` ms of them have gone: the new scale (or
 * none) and after how many seconds. A change closes a window, so the next call starts a fresh one. */
function next(drs:DynamicResolution,clock:{now:number},interval:number|(()=>number),limit:number,playing=true){
 const start=clock.now;
 while(clock.now-start<limit){clock.now+=typeof interval==='number'?interval:interval();const scale=drs.frame(clock.now,playing);if(scale!==undefined)return{scale,after:Math.round((clock.now-start)/1000)};}
 return{scale:undefined,after:Math.round((clock.now-start)/1000)};
}

test('a game falling behind draws fewer pixels a step a window, while each step quickens it, down to the last',()=>{
 const drs=new DynamicResolution(),clock={now:0};
 // 30 a second (the frame limiter's) keeps up for good.
 expect(next(drs,clock,1000/30,120000).scale).toBeUndefined();expect(drs.scale).toBe(1);
 // 17 a second, each step buying a little: down within a window or two (the first may hold quick frames).
 expect(next(drs,clock,60,10000).scale).toBe(.85);
 expect(next(drs,clock,52,10000)).toEqual({scale:.72,after:3});
 expect(next(drs,clock,46,10000)).toEqual({scale:.6,after:3});
 // Quicker at the last step, and still behind: it stays there.
 expect(next(drs,clock,42,60000).scale).toBeUndefined();expect(drs.scale).toBe(RESOLUTION_STEPS.at(-1));
});

test('a step that does not quicken a game still behind is taken back, and the resolution held a while, longer each time',()=>{
 const drs=new DynamicResolution(),clock={now:0};
 // A game held back by something else (the CPU): fewer pixels change nothing.
 expect(next(drs,clock,50,10000)).toEqual({scale:.85,after:3});
 expect(next(drs,clock,50,10000)).toEqual({scale:1,after:3});
 // Held a minute, then tried again; taken back again and held two.
 expect(next(drs,clock,50,120000)).toEqual({scale:.85,after:60});
 expect(next(drs,clock,50,10000)).toEqual({scale:1,after:3});
 expect(next(drs,clock,50,240000)).toEqual({scale:.85,after:120});
 // A step that brings the game up to pace stays, however little it bought.
 expect(next(drs,clock,38,25000).scale).toBeUndefined();expect(drs.scale).toBe(.85);
});

test('a game that keeps up tries a step back up after half a minute, and after one too many, twice as long the next time',()=>{
 const drs=new DynamicResolution(),clock={now:0};
 expect(next(drs,clock,60,10000)).toEqual({scale:.85,after:3});
 // At the lower step the game keeps up: half a minute on, a step up.
 expect(next(drs,clock,1000/30,120000)).toEqual({scale:1,after:30});
 // Too much: back down, and the next try a minute on.
 expect(next(drs,clock,60,10000)).toEqual({scale:.85,after:3});
 expect(next(drs,clock,1000/30,120000)).toEqual({scale:1,after:60});
 // Keeping up there, it stays.
 expect(next(drs,clock,1000/30,300000).scale).toBeUndefined();expect(drs.scale).toBe(1);
});

test('only play counts: slow frames under a menu change nothing, nor a load\'s stalls between quick ones',()=>{
 const drs=new DynamicResolution(),clock={now:0};
 expect(next(drs,clock,80,20000,false).scale).toBeUndefined();
 let n=0;expect(next(drs,clock,()=>++n%10===0?400:1000/30,30000).scale).toBeUndefined();
 expect(drs.scale).toBe(1);
});

test('a game crawling at a few frames a second, each a quarter second or more, is behind, not stalled',()=>{
 const drs=new DynamicResolution(),clock={now:0};
 expect(next(drs,clock,300,10000).scale).toBe(.85);
});

test('the renderer\'s ratio: the chosen one at the step, never under half a pixel, nor raised to it',()=>{
 expect(scaledRatio(2,.6)).toBeCloseTo(1.2);expect(scaledRatio(1,.6)).toBeCloseTo(.6);
 expect(scaledRatio(.75,.6)).toBe(.5);expect(scaledRatio(.4,.85)).toBe(.4);expect(scaledRatio(1,1)).toBe(1);
});

test('the adaptive resolution is on unless turned off, and kept',()=>{
 expect(DEFAULT_TOUCH.dynamicResolution).toBe(true);
 expect(parseTouchSettings({}).dynamicResolution).toBe(true);
 expect(parseTouchSettings({dynamicResolution:false}).dynamicResolution).toBe(false);
 expect(parseTouchSettings({dynamicResolution:'no'}).dynamicResolution).toBe(true);
});

test('a desktop draws its screen\'s own density, up to twice and to 4K\'s pixels, and never under one',()=>{
 expect(sharpRatio(1,1920,1080)).toBe(1);expect(sharpRatio(1.25,1536,864)).toBe(1.25);expect(sharpRatio(2,1440,900)).toBe(2);
 expect(sharpRatio(2,1920,1080)).toBe(2);expect(sharpRatio(3,800,600)).toBe(2);
 // A 5K screen: as many pixels as 4K's, no more. A browser zoomed out, or one that says nothing, draws one.
 const five=sharpRatio(2,2560,1440);expect(five).toBeLessThan(2);expect(2560*1440*five*five).toBeCloseTo(SHARP_PIXELS,0);
 expect(sharpRatio(.5,3840,2160)).toBe(1);expect(sharpRatio(0,800,600)).toBe(1);expect(sharpRatio(2,5000,3000)).toBe(1);
});

test('its steps go from there through one pixel per CSS pixel to the ones under it',()=>{
 expect(desktopSteps(1)).toEqual([...RESOLUTION_STEPS]);
 expect(desktopSteps(2)).toEqual([2,1.5,1.25,...RESOLUTION_STEPS]);
 // No step so near the last that it buys nothing.
 expect(desktopSteps(1.5)).toEqual([1.5,1.25,...RESOLUTION_STEPS]);expect(desktopSteps(1.25)).toEqual([1.25,...RESOLUTION_STEPS]);
 for(let sharp=1;sharp<=2;sharp+=.01){const steps=desktopSteps(sharp);expect(steps.every((step,i)=>i===0||step<steps[i-1])).toBe(true);expect(steps).toContain(1);}
});

test('a sharp picture that costs the pace gives way a step at a time, and one far behind goes straight to one',()=>{
 const near=new DynamicResolution(desktopSteps(2)),clock={now:0};
 expect(near.scale).toBe(2);
 expect(next(near,clock,50,10000).scale).toBe(1.5);
 expect(next(near,clock,1000/30,20000).scale).toBeUndefined();expect(near.scale).toBe(1.5);
 const far=new DynamicResolution(desktopSteps(2)),then={now:0};
 expect(next(far,then,120,10000).scale).toBe(1);
 // From one it goes on a step at a time.
 expect(next(far,then,100,10000).scale).toBe(.85);
});

test('a game the processor holds back keeps its sharp picture: the drop, even a long one, is taken back whole',()=>{
 const drs=new DynamicResolution(desktopSteps(2)),clock={now:0};
 expect(next(drs,clock,120,10000).scale).toBe(1);
 expect(next(drs,clock,120,10000).scale).toBe(2);
 expect(next(drs,clock,120,50000).scale).toBeUndefined();expect(drs.scale).toBe(2);
});

test('with the frame limiter off, sharpness gives way before 60 a second does, and one pixel per CSS pixel does not',()=>{
 let unlimited=true;
 const drs=new DynamicResolution(desktopSteps(1.25),undefined,()=>unlimited),clock={now:0};
 expect(next(drs,clock,22,10000).scale).toBe(1);
 // 50 a second at one is no reason to soften the picture further, nor quick enough to try the sharp one again.
 expect(next(drs,clock,20,120000).scale).toBeUndefined();expect(drs.scale).toBe(1);
 expect(next(drs,clock,1000/90,120000).scale).toBe(1.25);
 // The limiter back on, 30 a second is keeping up.
 unlimited=false;expect(next(drs,clock,1000/30,120000).scale).toBeUndefined();expect(drs.scale).toBe(1.25);
});

test('a session starts where the last one settled, but never softer than one pixel per CSS pixel',()=>{
 expect(new DynamicResolution(desktopSteps(2),1.25).scale).toBe(1.25);
 expect(new DynamicResolution(desktopSteps(2),.6).scale).toBe(1);
 expect(new DynamicResolution(desktopSteps(2),2).scale).toBe(2);expect(new DynamicResolution(desktopSteps(2)).scale).toBe(2);
 // Settled on another screen: the nearest step this one has, under it.
 expect(new DynamicResolution(desktopSteps(1.6),1.55).scale).toBe(1.25);expect(new DynamicResolution(desktopSteps(1.25),1.5).scale).toBe(1.25);
 // It climbs back if the game keeps up.
 const drs=new DynamicResolution(desktopSteps(2),1),clock={now:0};
 expect(next(drs,clock,1000/30,60000).scale).toBe(1.25);
});
