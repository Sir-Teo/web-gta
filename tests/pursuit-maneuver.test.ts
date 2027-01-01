import {expect,test} from 'vitest';
import {pursuitManeuver} from '../src/simulation/pursuitManeuver';
import {tempActionPedals} from '../src/vehicle/nativeCarCtrl';

const v=(x:number,y:number,z=0)=>({x,y,z});
const car={position:v(0,0),forward:v(0,1),right:v(1,0),moveSpeed:v(0,.3)};
const player={position:v(0,-14),forward:v(0,1),moveSpeed:v(0,.5)};
const wait={action:'wait',ms:250};
test('a faster vehicle approaching from behind makes a pursuit car wait only past 12 units',()=>{
 const sample=(y:number,z=0)=>pursuitManeuver(car,{...player,position:v(0,y,z)});
 expect(sample(-12)).toBeUndefined();
 expect(sample(-12.001)).toEqual(wait);
 expect(sample(-12,1)).toEqual(wait);
 expect(sample(18)).toBeUndefined();
 expect(pursuitManeuver(car,{...player,moveSpeed:v(0,.3)})).toBeUndefined();
 expect(pursuitManeuver(car,{...player,moveSpeed:v(.5,.1)})).toBeUndefined();
 expect(pursuitManeuver(car,{...player,forward:v(1,0)})).toBeUndefined();
 expect(pursuitManeuver({...car,moveSpeed:v(0,0)},{...player,moveSpeed:v(0,.1)})).toBeUndefined();
});

test('the 250 ms boost wins in the overlapping range and aims 120 frames ahead',()=>{
 const fast={...player,moveSpeed:v(0,.8)};
 expect(pursuitManeuver(car,fast)).toEqual({action:'boost',ms:250,angle:0});
 expect(pursuitManeuver(car,{...fast,position:v(0,-20)})).toEqual(wait);
 expect(pursuitManeuver(car,{...fast,position:v(0,-19.99)})?.action).toBe('boost');
 expect(pursuitManeuver(car,{...fast,moveSpeed:v(0,.6)})).toEqual(wait);
 expect(pursuitManeuver({...car,moveSpeed:v(0,.6)},fast)).toEqual(wait);
 expect(pursuitManeuver(car,{...fast,forward:v(.6,.8)})).toEqual(wait);
 expect(pursuitManeuver(car,{...fast,forward:v(0,.6,.8)})?.action).toBe('boost');
 const angle=pursuitManeuver(car,{...fast,position:v(5,-14)})?.angle;
 expect(angle).toBeCloseTo(-Math.atan(5/82),6);
 expect(tempActionPedals('boost',0,{angle})).toEqual({swerve:angle,accel:1,brake:0,handbrake:false});
 const limited=pursuitManeuver({...car,moveSpeed:v(0,.75)},{...fast,moveSpeed:v(.8,.8)});
 expect(limited?.angle).toBe(-Math.fround(.2));
});

test('oncoming handbrake turns use the full distance and signed side of the player',()=>{
 const approaching={...car,moveSpeed:v(0,.51)},other={...player,forward:v(0,-1),moveSpeed:v(0,-.31)};
 const sample=(x:number,y:number,z=0)=>pursuitManeuver(approaching,{...other,position:v(x,y,z)});
 expect(sample(-14.99,20)).toEqual({action:'handbrakeTurnLeft',ms:2000});
 expect(sample(0,20)).toEqual({action:'handbrakeTurnRight',ms:2000});
 expect(sample(15,20)).toBeUndefined();
 expect(sample(0,45)).toBeUndefined();
 expect(sample(0,44,10)).toBeUndefined();
 expect(pursuitManeuver({...approaching,moveSpeed:v(0,.5)},other)).toBeUndefined();
 expect(pursuitManeuver(approaching,{...other,moveSpeed:v(0,-.3)})).toBeUndefined();
 expect(pursuitManeuver(approaching,{...other,forward:v(.6,-.8)})).toBeUndefined();
});
