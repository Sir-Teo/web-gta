import {describe,expect,it,vi} from 'vitest';
import {ambientAircraftPosition,noBigPlaneZone,noPlaneZone} from '../src/simulation/ambientAircraftPosition';

describe('Android ambient aircraft camera exclusions',()=>{
 it('uses a strict three-dimensional 200 m sphere around the restricted base',()=>{
  expect(noPlaneZone([-1073,-675,249.99])).toBe(true);
  expect(noPlaneZone([-1073,-675,250])).toBe(false);
  expect(noPlaneZone([-953,-515,50])).toBe(false);
 });
 it.each([[-2743,-2626,1300,2200],[-1668,-1122,541,1118]])('excludes the interior of the rectangle at X=%i at all heights',(l,r,b,t)=>{
  const x=(l+r)/2,y=(b+t)/2;
  expect(noPlaneZone([x,y,2000])).toBe(true);
  for(const [u,v] of [[l,y],[r,y],[x,b],[x,t]])expect(noPlaneZone([u,v,0])).toBe(false);
 });
 it('checks both large-plane circles in XY with float32 rounding before comparison',()=>{
  for(const [x,y] of [[1522,-1237],[-1836,659]]){
   expect(noBigPlaneZone([x+799.9,y,1000])).toBe(true);
   expect(noBigPlaneZone([x+800,y,0])).toBe(false);
  }
  // The double-precision distance is 799.99999558 m.
  expect(noBigPlaneZone([2309.84619140625,-1098.0814208984375,0])).toBe(false);
 });
});

describe('CPlane::FindPlaneCreationCoors',()=>{
 it.each([476,511,512,520,497,577,592])('places model %i relative to the player and flies toward camera front',model=>{
  const big=model===577||model===592,r=big?340:140,h=big?200:25;
  const blocked=vi.fn(()=>false);
  const result=ambientAircraftPosition(model,[50,100,50],[0,1,0],()=>0,blocked);
  expect(result.position).toEqual([50+r,100,50+h]);
  expect(result.altitude).toBe(h+20);
  expect(result.heading).toBeCloseTo(Math.atan2(20,-r),6);
  expect(blocked).toHaveBeenCalledExactlyOnceWith(result.position,[50-r,140,50+h],15);
 });
 it('wraps native integer draws and projects the sight line through the elevated aim point',()=>{
  const draws=[417,17,63],blocked=vi.fn(()=>false);
  const result=ambientAircraftPosition(476,[1234.01,-555.123,29.1],[.37,-.91,.12],()=>draws.shift()!,blocked);
  expect(result).toEqual({position:[1310.259521484375,-437.7091064453125,55.099998474121094],heading:4.375490188598633,altitude:46});
  expect(blocked).toHaveBeenCalledExactlyOnceWith(result.position,[1195.50048828125,-765.3568115234375,67.34000396728516],15);
 });
 it('draws a fresh bearing, height and aim offset for each obstructed approach',()=>{
  const draws=[0,15,31,90,2,3],blocked=vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
  const result=ambientAircraftPosition(497,[300,500,9],[1,0,0],()=>draws.shift()!,blocked);
  expect(blocked.mock.calls).toEqual([[[440,500,49],[262,500,49],15],[[300,640,46],[346,360,46],15]]);
  expect(result.position).toEqual([300,640,46]);
  expect(result.altitude).toBe(57);
 });
 it('keeps the 50th candidate even when all checks fail',()=>{
  const rand=vi.fn(()=>0),blocked=vi.fn(()=>true);
  const result=ambientAircraftPosition(577,[0,0,8],[1,0,0],rand,blocked);
  expect(result).toEqual({position:[340,0,698],heading:Math.fround(Math.PI),altitude:710});
  expect(blocked).toHaveBeenCalledTimes(50);
  expect(rand).toHaveBeenCalledTimes(150);
 });
});
