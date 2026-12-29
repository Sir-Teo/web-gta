import {expect,it} from 'vitest';
import {bikeRiderTuck} from '../src/simulation/nativeBikeRiderController';

const f=Math.fround;
const pose={identifier:199,amount:1,time:.1};
it('requires a majority forward association inside the Android time window',()=>{
 for(const associations of [[],[{...pose,identifier:198}],[{...pose,amount:.5}],[{...pose,time:.06}],[{...pose,time:.14}]]){
  expect(bikeRiderTuck(associations,.6,1,1,false)).toBeUndefined();
 }
 expect(bikeRiderTuck([{...pose,amount:.5001,time:.0601}],.6,1,1,false)?.drag).toBe(f(.6));
 expect(bikeRiderTuck([{...pose,time:.1399}],.6,1,1,true)?.drag).toBe(f(.85));
});
it('reduces drag without adding speed when coasting, braking or below the speed threshold',()=>{
 for(const [speed,gas] of [[.6,0],[.6,-1],[.6,.5],[.25,1],[-.6,1]]){
  expect(bikeRiderTuck([pose],speed,gas,1,false)).toEqual({thrust:0,drag:f(.6)});
 }
});
it('applies the Android forward impulse at 4 m/s² above both thresholds',()=>{
 for(const dt of [1/120,1/50,1/30]){
  const step=bikeRiderTuck([pose],.2501,.5001,dt*50,true)!;
  expect(step.thrust*50/dt).toBeCloseTo(4,5);
  expect(step.drag).toBe(f(.85));
 }
});
