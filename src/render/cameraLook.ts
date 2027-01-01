import { angleDelta, clamp } from '../core/math';

export type CameraGlance = 'none' | 'left' | 'right' | 'behind';

/** CCam::Process_FollowPed_SA, ordinary stick movement with no manual look.
 * The offset angles point from the ped towards the eye. BetaSpeed is in
 * radians per 20 ms game step and the host supplies metres per second. */
export function walkingTurnSpeed(yaw: number, previous: number, trail: number, heading: number,
  speed: number, inside: boolean, step: number) {
  if (step <= 0) return previous;
  const difference = angleDelta(trail, heading + Math.PI);
  if (Math.abs(difference) < 170 * Math.PI / 180) {
    const swing = Math.min(1, step * (inside ? .3 : .1) * speed / 50);
    const limit = step * (inside ? .05 : .02);
    trail += clamp(difference * swing, -limit, limit);
  }
  const target = clamp(angleDelta(yaw, trail) / Math.max(1, step), -.1, .1);
  const weight = .8 ** step;
  const turn = (1 - weight) * target + weight * previous;
  return Math.abs(turn) < .0001 ? 0 : turn;
}

/** Supported CCoronas camera-look bits; native GetLookDirection()==0 has no current browser mode. */
export function coronaLookMask(glance:CameraGlance) {
  return glance==='left'?1:glance==='right'?2:glance==='behind'?4:0;
}

export function cameraGlance(inVehicle: boolean, left: boolean, right: boolean, behind: boolean): CameraGlance {
  if (behind || inVehicle && left && right) return 'behind';
  if (inVehicle && left) return 'left';
  if (inVehicle && right) return 'right';
  return 'none';
}

// Yaw describes the camera-to-target offset, rather than the viewing direction.
// Temporary views leave the movement camera's stored yaw/pitch untouched.
export function glanceOrientation(glance: CameraGlance, yaw: number, pitch: number, vehicleHeading?: number) {
  if (glance === 'none') return { yaw, pitch };
  if (vehicleHeading === undefined) return { yaw: yaw + Math.PI, pitch };
  const offset = glance === 'left' ? Math.PI / 2 : glance === 'right' ? -Math.PI / 2 : 0;
  return { yaw: vehicleHeading + offset, pitch: 0.2 };
}

/** Keep enough vertical field for rider and wheels, including a margin for the rear tyre. */
export interface BikeCameraBounds {baseOffset:number;nativeBody:{boundsMin:{y:number}}}
export function bikeFramingDistance(fov:number,touch=false,bike?:BikeCameraBounds,pitch=.22) {
  // A single touch riding prompt and its bottom inset occupy about 10%
  // of the screen. That leaves 80% of the lower half for the rear tyre.
  const tangent=Math.tan(fov*Math.PI/360);
  const minimum=Math.max(3.5,2.05/((touch ? .8 : 1)*tangent));
  if(!bike)return minimum;
  // A short bike can bottom out before the camera sees its rear tyre. Project the
  // lower rear corner of its resting bounds onto the camera's back and up axes.
  const rear=Math.abs(bike.nativeBody.boundsMin.y),drop=1.3+bike.baseOffset;
  const c=Math.cos(pitch),s=Math.sin(pitch);
  const depth=rear*c-drop*s,below=drop*c+rear*s;
  return Math.max(minimum,depth+below/((touch ? .8 : .9)*tangent));
}

/** A short boom can put both wheels below the frame. Keep the last clear angle while the
 * automatic follow turns into a wall, then try a small arc on either side. Every accepted
 * direction has its own collision check. The arc is bounded relative to the bike, so the
 * camera cannot walk around to the front over successive frames. */
export function bikeFollowAngle(
  requested: number, previous: number, behind: number, length: number, fov: number,
  clearance: (yaw: number) => number, touch=false,framing=bikeFramingDistance(fov,touch),
) {
  const minimum = Math.min(length * .85, framing);
  // A wall can still hide the tyre when the centre ray just clears its
  // edge. On touch, prefer half a search step of space on either side.
  // Fall back to the first clear centre in passages too narrow for both.
  const fits = (yaw:number) => !touch || (clearance(yaw - .06) >= minimum && clearance(yaw + .06) >= minimum);
  const distance = clearance(requested);
  if (distance >= minimum && fits(requested)) return {yaw: requested, distance};
  let fallback = {yaw: requested, distance};
  for (const yaw of [previous, requested - .12, requested + .12, requested - .24, requested + .24]) {
    if (yaw === requested || Math.cos(yaw - behind) < Math.cos(.45)) continue;
    const room = clearance(yaw);
    if (room < minimum) continue;
    if (fits(yaw)) return {yaw, distance: room};
    if (fallback.distance < minimum) fallback = {yaw, distance: room};
  }
  return fallback;
}
