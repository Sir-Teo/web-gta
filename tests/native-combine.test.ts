import {expect,test} from 'vitest';
import {insideCombineBlades,stepCombine} from '../src/vehicle/nativeCombine';

const step=50/30,rest={reel:0,roll:0},front={x:1.5,y:2,z:-1};

test('the combine reel uses only forward motion and caps at 0.1 native units per step',()=>{
 const reel=(speed:number)=>stepCombine(rest,speed,step,front,-1,-1,0,0,true,false).reel;
 expect(reel(-1)).toBe(0);
 expect(reel(0)).toBe(0);
 expect(reel(.05)).toBeCloseTo(-.05*step,7);
 expect(reel(1)).toBeCloseTo(-.1*step,7);
});

test('the combine header follows the mean front suspension height and the height difference separately',()=>{
 const pose=(left:number,right:number)=>stepCombine(rest,0,step,front,left,right,0,0,true,false);
 expect(pose(-1,-1)).toMatchObject({pitch:0,tilt:0});
 expect(pose(-.6,-.6).pitch).toBeCloseTo(Math.atan2(.4,2),7);
 expect(pose(-.7,-1.3).tilt).toBeCloseTo(Math.atan2(.6,3),7);
 expect(pose(-1.3,-.7).tilt).toBeCloseTo(-Math.atan2(.6,3),7);
});

test('the cab rolls at the native rate with a 30 degree stop, easing back during boarding or inversion',()=>{
 const tilted=stepCombine(rest,0,step,front,-1,-1,0,.95,true,false);
 expect(tilted.roll).toBeCloseTo((1-.95**step)*Math.PI/6,7);
 for(const [upright,changing] of [[true,true],[false,false]]){
  const reset=stepCombine(tilted,0,step,front,-1,-1,0,.95,upright,changing);
  expect(reset.roll).toBeCloseTo(tilted.roll*.95**step,7);
 }
});

test('only targets strictly within the combine strip qualify, including on uneven ground',()=>{
 expect(insideCombineBlades(4.5,-3.99,3.99)).toBe(true);
 for(const d of [4,5,-4.5,0])expect(insideCombineBlades(d,0,0)).toBe(false);
 for(const d of [-4,4]){
  expect(insideCombineBlades(4.5,d,0)).toBe(false);
  expect(insideCombineBlades(4.5,0,d)).toBe(false);
 }
});
