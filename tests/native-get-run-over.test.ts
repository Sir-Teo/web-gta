import {describe,expect,it} from 'vitest';
import {avoidDirection,potentialGetRunOver,vehicleWarning,vehiclePotentialCollisionResponse,type GetRunOverVehicle} from '../src/ped/nativeGetRunOver';

/** A car at the origin heading +z, 2 units wide and 5 long, at `speed` units per frame. */
const car=(speed:number,extra:Partial<GetRunOverVehicle>={}):GetRunOverVehicle=>({position:{x:0,z:0},height:0,forward:{x:0,z:1},right:{x:1,z:0},boundsMin:{x:-1,y:-2.5},boundsMax:{x:1,y:2.5},forwardSpeed:speed,horn:false,playerDriven:true,...extra});
const respond=(ped:{x:number;z:number},v:GetRunOverVehicle,random01:number,randomInt1000=999)=>vehiclePotentialCollisionResponse({ped,isCop:false,createdByGame:true,vehicle:v,random01,randomInt1000,respondingToRunOver:false,randomRange:(a)=>a});

describe('the iOS SlowCarDownForPedsSectorList warning standing in for CVehiclePotentialCollisionScanner',()=>{
 it('keeps horn-only and passing warnings distinct when CJ is in either seat',()=>{
  const ped={x:0,z:5,height:0};
  expect(vehicleWarning(ped,car(0,{horn:true}))).toBe('horn');
  expect(vehicleWarning(ped,car(.2,{horn:true}))).toBe('path');
  expect(vehicleWarning(ped,car(.2,{playerDriven:false,playerPassenger:true}))).toBe('path');
  expect(vehicleWarning(ped,car(0,{playerDriven:false,playerPassenger:true,horn:true}))).toBe('horn');
  expect(vehicleWarning(ped,car(0,{playerDriven:false,aiDriven:true,horn:true}))).toBeUndefined();
 });
 it('flags peds ahead that the car reaches within 1 s and within half its width plus 0.35',()=>{
  // 0.2 units per frame is 10 units per second: 10 units of warning past the 2.5-unit front.
  expect(potentialGetRunOver({x:0,z:10,height:0},car(.2))).toBe(true);
  expect(potentialGetRunOver({x:1.3,z:8,height:0},car(.2))).toBe(true);
  expect(potentialGetRunOver({x:1.4,z:8,height:0},car(.2))).toBe(false);
  expect(potentialGetRunOver({x:0,z:13,height:0},car(.2))).toBe(false);
  // Behind the front already, too slow (0.05 units a frame or less), or off the car's slope.
  expect(potentialGetRunOver({x:0,z:2,height:0},car(.2))).toBe(false);
  expect(potentialGetRunOver({x:0,z:3,height:0},car(.05))).toBe(false);
  expect(potentialGetRunOver({x:0,z:10,height:3.5},car(.2))).toBe(false);
  // Uphill the slope carries the test: 3.5 above, 10 ahead on a rise of 0.35.
  const uphill=car(.2,{forward3:{x:0,y:.33,z:.94}});
  expect(potentialGetRunOver({x:0,z:10,height:3.5},uphill)).toBe(true);
 });
 it('looks as far as ±44 for the player and 11 or 14 for the AI, and only from a driven car',()=>{
  expect(potentialGetRunOver({x:0,z:30,height:0},car(.6))).toBe(true);
  expect(potentialGetRunOver({x:0,z:30,height:0},car(.6,{playerDriven:false,aiDriven:true}))).toBe(false);
  expect(potentialGetRunOver({x:0,z:13,height:0},car(.6,{playerDriven:false,aiDriven:true,scanHalf:14}))).toBe(true);
  expect(potentialGetRunOver({x:0,z:10,height:0},car(.2,{playerDriven:false}))).toBe(false);
 });
 it('flags everyone within 7 units of a honking player, stopped or not',()=>{
  expect(potentialGetRunOver({x:5,z:-4,height:0},car(0,{horn:true}))).toBe(true);
  expect(potentialGetRunOver({x:5,z:-5,height:0},car(0,{horn:true}))).toBe(false);
  expect(potentialGetRunOver({x:5,z:-4,height:0},car(0,{horn:true,playerDriven:false,aiDriven:true}))).toBe(false);
 });
 it('looks behind a reversing car, past its front length',()=>{
  expect(potentialGetRunOver({x:0,z:-8,height:0},car(-.2))).toBe(true);
  expect(potentialGetRunOver({x:0,z:8,height:0},car(-.2))).toBe(false);
 });
 it('measures the nearer side from the offset collision box and breaks a central tie on plane 3',()=>{
  const van=car(.2,{forward:{x:0,z:-1},boundsMin:{x:-2,y:-3},boundsMax:{x:1,y:3}});
  expect(avoidDirection({x:-.3,z:-5},van).x).toBe(1);
  expect(avoidDirection({x:-.8,z:-5},van).x).toBe(-1);
  expect(avoidDirection({x:0,z:-5},car(.2,{forward:{x:0,z:-1}})).x).toBe(1);
 });
 it('the broad combine header makes the long projected axis run across the vehicle',()=>{
  const combine=car(.2,{forward:{x:0,z:-1},boundsMin:{x:-4.312,y:-2.444},boundsMax:{x:4.208,y:5.693},horn:true});
  const ahead=respond({x:.2,z:-9},combine,.6);
  expect(ahead.task).toBe('evasiveStep');
  if(ahead.task==='evasiveStep')expect(ahead.avoid.z).toBe(-1);
  expect(avoidDirection({x:-.2,z:4},combine).z).toBe(1);
 });
 it('points the avoid direction out of the path on the ped side',()=>{
  expect(avoidDirection({x:.3,z:5},car(.2)).x).toBe(1);
  expect(avoidDirection({x:-.3,z:5},car(.2)).x).toBe(-1);
 });
});

describe('CEventHandler::ComputeVehiclePotentialCollisionResponse',()=>{
 it('ignores cars at 0.05 units per frame or slower',()=>{
  expect(respond({x:0,z:4},car(.05),0).task).toBe('none');
 });
 it('uses the padded leading face for the two-second cutoff in either direction',()=>{
  // Front/rear faces at ±2.85, plus 20 units of travel.
  for(const sign of [-1,1]){
   const v=car(sign*.2,{horn:true});
   expect(respond({x:1,z:sign*22.8},v,.6).task).toBe('evasiveStep');
   expect(respond({x:1,z:sign*22.9},v,.6).task).toBe('none');
  }
 });
 it('measures lateral clearance relative to the offset face midpoint',()=>{
  const v=car(.4,{boundsMin:{x:-2,y:-3},boundsMax:{x:1,y:3}});
  expect(respond({x:.5,z:-.5},v,.1).task).toBe('evasiveStep');
  expect(respond({x:-1,z:-.5},v,.1).task).toBe('handsUp');
 });
 it('projects the full height of a rolled vehicle into the direction decision',()=>{
  const rolled=car(.2,{forward:{x:0,z:-1},right3:{x:0,y:1,z:0},up3:{x:-1,y:0,z:0},
   boundsMin:{x:-1,y:-2,z:-.5},boundsMax:{x:1,y:2,z:1.5}});
  expect(avoidDirection({x:-.25,z:-4},rolled).x).toBe(1);
  expect(avoidDirection({x:-.75,z:-4},rolled).x).toBe(-1);
 });
 it('mostly lets a ped ahead be, unless the horn sounds, then steps aside or dives',()=>{
  // Fast car (over 0.3): horn needed above 0.1, dive at or below 0.05.
  expect(respond({x:0,z:8},car(.4),.5).task).toBe('none');
  expect(respond({x:0,z:8},car(.4),.5,999).task).toBe('none');
  expect(respond({x:0,z:8},car(.4,{horn:true}),.5).task).toBe('evasiveStep');
  expect(respond({x:0,z:8},car(.4),.08).task).toBe('evasiveStep');
  expect(respond({x:0,z:8},car(.4),.04).task).toBe('evasiveDive');
 });
 it('beside the car steps away or shakes a fist, and in its footprint raises hands or dives',()=>{
  // The ped is just behind the car's middle, 1.5 units out: beyond 1 - 0.175.
  expect(respond({x:1.5,z:-.5},car(.4),.5).task).toBe('evasiveStep');
  expect(respond({x:1.5,z:-.5},car(.4),.05)).toEqual({task:'shakeFist',face:true});
  expect(respond({x:.2,z:-1},car(.4),.1).task).toBe('handsUp');
  expect(respond({x:.2,z:-1},car(.4),.5).task).toBe('evasiveDive');
 });
 it('beyond 2 s of travel, a honking player sends some peds running, fists shaking or heads turning',()=>{
  const far={x:0,z:30};
  expect(respond(far,car(.2,{horn:true}),.5,10)).toEqual({task:'flee',seconds:.75});
  expect(respond(far,car(.2,{horn:true}),.5,50)).toEqual({task:'shakeFist',face:true});
  for(const n of [100,199])expect(respond(far,car(.2,{horn:true}),.5,n)).toEqual({task:'face',lookMs:1300});
  for(const n of [200,399])expect(respond(far,car(.2,{horn:true}),.5,n)).toEqual({task:'none',lookMs:1300});
  expect(respond(far,car(.2,{horn:true}),.5,400)).toEqual({task:'none'});
  expect(respond(far,car(.2,{horn:true}),.5,500).task).toBe('none');
  expect(respond(far,car(.2),.5,10).task).toBe('none');
 });
});
