import {readFileSync} from 'node:fs';
import {afterEach,expect,test} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {indexFlyingHandling} from '../src/assets/flyingHandling';
import {CHEATS} from '../src/simulation/nativeCheats';
import {cheatFlightControls,flyingCheat} from '../src/simulation/nativeCheatFlight';
import {flyingControlTail,type FlyingBody} from '../src/simulation/nativeFlyingControl';

const handling=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));
const flight=indexFlyingHandling(handling.supplements).get('SEAPLANE')!.values;
const start=(v=.4):FlyingBody=>({moveSpeed:[0,v,0],turnSpeed:[0,0,0],position:[0,0,30],right:[1,0,0],forward:[0,1,0],up:[0,0,1],
 comWorld:[0,0,0],tailY:-2.5,allWheelsInAir:true,gearStatus:1});
const pad={leftRight:0,upDown:0,gunUpDown:0,gas:255,brake:0};
afterEach(()=>CHEATS.reset());

test('a flying car must move and have player, physics or remote status, without another flight path',()=>{
 expect(flyingCheat(start(),flight,1,'car',492,0,pad)).toBe(false);
 CHEATS.enable('carsFly');
 for(const status of [0,1,2,3,4,5,6,7,8,9]){
  const car=start();
  expect(flyingCheat(car,flight,1,'car',492,status,pad)).toBe([0,3,8].includes(status));
  expect(car.moveSpeed[1]).toBeCloseTo(status===0?.404:status===3||status===8?.402:.4,7);
 }
 expect(flyingCheat(start(0),flight,1,'car',492,0,pad)).toBe(false);
 expect(flyingCheat(start(),flight,0,'car',492,0,pad)).toBe(false);
 expect(flyingCheat(start(),flight,1,'car',539,0,pad)).toBe(false);
 expect(flyingCheat(start(),flight,1,'boat',430,0,pad)).toBe(false);
});

test('model 5 cuts thrust to one tenth, preserving other aircraft forces and shared speed resistance',()=>{
 const car=start(),boat=start();
 CHEATS.enable('boatsFly');
 expect(flyingCheat(start(),flight,1,'car',492,0,pad)).toBe(false);
 expect(flyingCheat(start(),flight,1,'boat',460,0,pad)).toBe(false);
 CHEATS.enable('carsFly');
 flyingCheat(car,flight,1,'car',492,0,pad);
 flyingCheat(boat,flight,1,'boat',430,0,pad);
 expect(car.moveSpeed[1]-.4).toBeCloseTo(.004,8);
 expect(boat.moveSpeed[1]-.4).toBeCloseTo(.0004,8);
 expect(boat.moveSpeed[2]).toBeCloseTo(.0032,8);
 expect(boat.moveSpeed[2]).toBe(car.moveSpeed[2]);
 const a=start(),b=start();
 a.turnSpeed=b.turnSpeed=[.05,.02,-.03];
 flyingControlTail(a,flight,3,1);flyingControlTail(b,flight,5,1);
 expect(a.turnSpeed).toEqual(b.turnSpeed);
});

test('raw steering controls both yaw and bank, and a non-centred gun axis overrides pitch',()=>{
 const p={...pad,leftRight:64,upDown:64,gunUpDown:-1,brake:102};
 const controls=cheatFlightControls(p);
 expect(controls.rudder).toBe(.5);expect(controls.roll).toBeCloseTo(Math.SQRT1_2);
 expect(controls.pitch).toBe(.5);expect(controls.accel).toBe(.6);
 expect(cheatFlightControls({...p,gunUpDown:2}).pitch).toBe(-2/128);
 expect(cheatFlightControls(undefined)).toEqual({rudder:0,pitch:0,roll:0,accel:0});
 CHEATS.enable('carsFly');
 const car=start(.8);
 flyingCheat(car,flight,1,'car',492,0,p);
 expect(car.turnSpeed[0]).toBeGreaterThan(0);expect(car.turnSpeed[1]).toBeGreaterThan(0);expect(car.turnSpeed[2]).toBeLessThan(0);
 expect(car.moveSpeed[2]).toBeGreaterThan(.008); // enough lift to overcome gravity
});
