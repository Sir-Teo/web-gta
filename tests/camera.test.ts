import { expect, test } from 'vitest';
import { bikeFollowAngle, cameraGlance, glanceOrientation, walkingTurnSpeed } from '../src/render/cameraLook';

test('walking camera swing uses the outdoor and indoor PEDCAM_SET rows in game steps', () => {
  // The camera already trails due south. A one-radian change in facing
  // at 5 m/s adds .01 or .03 rad per step before BetaSpeed smoothing.
  const turn = (inside: boolean, speed: number, step: number) =>
    walkingTurnSpeed(0, 0, 0, 1 - Math.PI, speed, inside, step);
  expect(turn(false, 5, 1)).toBeCloseTo(.002, 8);
  expect(turn(true, 5, 1)).toBeCloseTo(.006, 8);
  expect(turn(false, 20, 2)).toBeCloseTo(.02 * (1 - .8 ** 2), 8);
  expect(turn(true, 20, 2)).toBeCloseTo(.05 * (1 - .8 ** 2), 8);
});

test('walking turn wraps the trail, caps angular speed and skips the opposite heading', () => {
  expect(walkingTurnSpeed(Math.PI - .01, 0, -Math.PI + .01, .01, 5, false, 1)).toBeCloseTo(.004, 8);
  expect(walkingTurnSpeed(0, .04, 1, 0, 0, false, 1)).toBeCloseTo(.052, 8);
  expect(walkingTurnSpeed(0, 0, 0, 0, 8, false, 1)).toBe(0);
  expect(walkingTurnSpeed(0, .0001, 0, 0, 0, false, 1)).toBe(0);
  expect(walkingTurnSpeed(0, .04, 1, 0, 0, false, 0)).toBe(.04);
});

test('vehicle look keys combine into rear view without affecting on-foot Q/E', () => {
  expect(cameraGlance(true, true, false, false)).toBe('left');
  expect(cameraGlance(true, false, true, false)).toBe('right');
  expect(cameraGlance(true, true, true, false)).toBe('behind');
  expect(cameraGlance(true, true, false, true)).toBe('behind');
  expect(cameraGlance(false, true, true, false)).toBe('none');
  expect(cameraGlance(false, false, false, true)).toBe('behind');
});

test('temporary viewpoints use vehicle heading and preserve the stored orbit on release', () => {
  const yaw = 0.7, pitch = 0.4, heading = 1.1;
  expect(glanceOrientation('left', yaw, pitch, heading).yaw).toBeCloseTo(heading + Math.PI / 2);
  expect(glanceOrientation('right', yaw, pitch, heading).yaw).toBeCloseTo(heading - Math.PI / 2);
  expect(glanceOrientation('behind', yaw, pitch, heading).yaw).toBe(heading);
  expect(glanceOrientation('behind', yaw, pitch).yaw).toBeCloseTo(yaw + Math.PI);
  expect(glanceOrientation('none', yaw, pitch, heading)).toEqual({ yaw, pitch });
});


test('distance modes cycle and isolate walking and vehicle preferences', async () => {
  const { nextCameraMode, parseCameraSettings, cameraNominalDistance, vehicleZoomScale } = await import('../src/render/cameraSettings');
  expect(nextCameraMode('near')).toBe('medium'); expect(nextCameraMode('medium')).toBe('far'); expect(nextCameraMode('far')).toBe('near');
  // A vehicle's zooms end in the bumper view (CCam::Process_1stPerson), unless the script turned it off.
  expect(nextCameraMode('far', true)).toBe('bumper'); expect(nextCameraMode('bumper', true)).toBe('near'); expect(nextCameraMode('far', true, false)).toBe('near');
  expect(parseCameraSettings({ foot: 'far', vehicle: 'bad' })).toEqual({ foot: 'far', vehicle: 'medium' });
  expect(parseCameraSettings({ foot: 'bumper', vehicle: 'bumper' })).toEqual({ foot: 'medium', vehicle: 'bumper' });
  expect(parseCameraSettings(null)).toEqual({ foot: 'medium', vehicle: 'medium' });
  expect(cameraNominalDistance('near')).toBeLessThan(cameraNominalDistance('medium'));
  expect(cameraNominalDistance('medium')).toBeLessThan(cameraNominalDistance('far'));
  // The car zooms scale the vehicle's chase distance around the medium one it always had.
  expect([vehicleZoomScale('near'), vehicleZoomScale('medium'), vehicleZoomScale('far')]).toEqual([.75, 1, 1.35]);
});

test('bike follow checks a bounded arc only when the rider would be cropped', () => {
  const probes: number[] = [];
  const clear = (yaw:number) => { probes.push(yaw); return 9; };
  expect(bikeFollowAngle(0, -.15, 0, 9, 36, clear)).toEqual({yaw:0, distance:9});
  expect(probes).toEqual([0]);
  const wall = (yaw:number) => yaw < -.18 ? 8 : 1.5;
  expect(bikeFollowAngle(0, -.2, 0, 9, 36, wall)).toEqual({yaw:-.2, distance:8});
  expect(bikeFollowAngle(0, 0, Math.PI*2, 9, 36, wall)).toEqual({yaw:-.24, distance:8});
  expect(bikeFollowAngle(0, -.9, 0, 9, 36, yaw => yaw < -.5 ? 9 : 1)).toEqual({yaw:0, distance:1});
  expect(bikeFollowAngle(0, 0, 0, 9, 36, yaw => yaw > 0 ? 7 : 1)).toEqual({yaw:.12, distance:7});
});

test('touch bike follow keeps the rear tyre above the riding prompt in a narrow alley',()=>{
 // Opening BMX at 568 × 320. The alley wall clips the boom just past
 // the normal framing limit. The next angle away from it is clear.
 const room=(yaw:number)=>yaw<-.05?9:5.24;
 expect(bikeFollowAngle(0,0,0,9,43.057,room)).toEqual({yaw:0,distance:5.24});
 expect(bikeFollowAngle(0,0,0,9,43.057,room,true)).toEqual({yaw:-.12,distance:9});
 expect(bikeFollowAngle(0,0,0,9,43.057,()=>5.24,true)).toEqual({yaw:0,distance:5.24});
 // At 844 × 390 the centre line clears the wall but the tyre is hidden
 // on one side. Keep the previous angle if the full rider fits there.
 const edge=(yaw:number)=>yaw>.02?3:9;
 expect(bikeFollowAngle(0,-.12,0,9,35.86,edge,true)).toEqual({yaw:-.12,distance:9});
 // A narrow passage can leave just one usable centre line.
 expect(bikeFollowAngle(0,0,0,9,35.86,yaw=>yaw===.12?9:3,true)).toEqual({yaw:.12,distance:9});
});

test('script zoom overrides local settings until released',async()=>{
 const {cameraNominalDistance,vehicleCameraDistance}=await import('../src/render/cameraSettings');
 expect(cameraNominalDistance('far',.25)).toBe(.25);
 expect(cameraNominalDistance('far')).toBe(3.6);
 expect(vehicleCameraDistance(18,'near',0)).toBe(18);
 expect(vehicleCameraDistance(18,'near',-2)).toBe(16);
 expect(vehicleCameraDistance(18,'near')).toBe(13.5);
});
