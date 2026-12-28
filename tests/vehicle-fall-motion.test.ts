import {expect,test} from 'vitest';
import {stepVehicleFall,vehicleFallMotion,type VehicleFall} from '../src/simulation/carRollout';

test('a bike fall consumes airborne frames and takes only the next grounded forward shift',()=>{
 const fall:VehicleFall={kind:'bike',clip:'bike_fall_off',elapsed:0};
 // PED.IFP root Y at 0, 8 and 14 ticks. X remains on the skeleton.
 const keys=new Map([[0,0],[8,-653],[14,-1459]]);
 const view={reactionClipMotion(name:string,from:number,to:number){
  expect(name).toBe(fall.clip);
  return {x:1,y:(keys.get(Math.round(to*60))!-keys.get(Math.round(from*60))!)/1024};
 }};
 vehicleFallMotion(fall,view,Math.PI/2,8/60);
 const shift=vehicleFallMotion(fall,view,Math.PI/2,6/60);
 expect(shift.x).toBeCloseTo(-806/1024,6);
 expect(shift.z).toBeCloseTo(0,6);
 expect(fall.elapsed).toBeCloseTo(14/60,6);
});

test('a fallen rider changes horizontal speed by at most 25 m/s² across both axes',()=>{
 const v={x:0,z:0};
 stepVehicleFall(v,-.4,{x:-.03,z:.04},1/60);
 expect(v.x).toBeCloseTo(-.25,6);
 expect(v.z).toBeCloseTo(1/3,6);
 stepVehicleFall(v,-.4,{x:0,z:0},1/60);
 expect(Math.hypot(v.x,v.z)).toBeCloseTo(0,6);
});

test('the first grounded train rollout frame takes both motion axes immediately',()=>{
 const fall:VehicleFall={kind:'train',clip:'car_rollout_lhs',elapsed:.3};
 const view={reactionClipMotion:()=>({x:-.03,y:.04})};
 const shift=vehicleFallMotion(fall,view,0,1/60);
 const v={x:0,z:20};
 stepVehicleFall(v,0,shift,1/60,false);
 expect(v.x).toBeCloseTo(1.8,6);
 expect(v.z).toBeCloseTo(2.4,6);
});

test('a car rollout still carries the vehicle speed and both animation axes',()=>{
 const fall:VehicleFall={kind:'car',clip:'car_rollout_lhs',elapsed:0,initialSpeed:8};
 const view={reactionClipMotion:()=>({x:.1,y:-.02})};
 const shift=vehicleFallMotion(fall,view,0,1/50);
 expect(shift.x).toBeCloseTo(-.1,6);
 expect(shift.z).toBeCloseTo(8*.96/50-.02,6);
});
