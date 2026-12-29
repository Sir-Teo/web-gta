import RAPIER from '@dimforge/rapier3d-compat';
import { scannerDistanceSquared } from '../ped/nativePedScanner';
import type { FleetVehicle } from '../simulation/WorldFleet';
import { nativePlanarDistanceSquared } from '../simulation/nativeObjectSearch';
import { PED_SOLVER_GROUPS } from '../simulation/solverGroups';
import { MELEE_HIT_LEVELS, type NativeMeleeStage } from '../simulation/nativeMelee';
import { PED_ORIGIN_HEIGHT } from '../simulation/nativeSwim';
import type { PedHitSphere } from './nativePedHitSpheres';

/** RequirePistolWhip (0x617034–148) tests the CPed origin, then the height of its live head. */
export function inWhipArc(dx: number, dz: number, sin: number, cos: number) {
  const forward = dx * sin + dz * cos;
  return dx * dx + dz * dz < 1 && forward > 0 && Math.abs(dx * cos - dz * sin) < forward / Math.sqrt(3);
}

export const STRIKE_FORWARD = .7; // START_LEVELS, melee.dat
const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };

/** FindTargetOnGround bounds an explicit target in that ped's forward and right axes. */
export function groundMeleeTargetWithinReach(dx: number, dz: number, targetHeading: number, radius: number, headLow: boolean, ducking: boolean) {
  if (!headLow && !ducking) return false;
  const sin = Math.sin(targetHeading), cos = Math.cos(targetHeading);
  const reach = STRIKE_FORWARD + radius;
  return Math.abs(dx * sin + dz * cos) < reach + (headLow ? .4 : 0)
    && Math.abs(dx * cos - dz * sin) < reach + .2;
}

/** ProcessPed transforms the melee.dat hit level through the ped's pose. AMOVING adds the movement in this step.
 * FightStrike checks extended levels a second time, 1.5 radii farther along the forward axis. */
export function meleeStrikeProbes(feet: RAPIER.Vector, heading: number, stage: NativeMeleeStage, movement?: RAPIER.Vector) {
  const {height, extend} = MELEE_HIT_LEVELS[stage.level], sin = Math.sin(heading), cos = Math.cos(heading);
  const x = feet.x + (movement?.x ?? 0), y = feet.y + PED_ORIGIN_HEIGHT + height + (movement?.y ?? 0), z = feet.z + (movement?.z ?? 0);
  const at = (forward: number) => ({ x: x + forward * sin, y, z: z + forward * cos });
  return extend ? [at(STRIKE_FORWARD), at(STRIKE_FORWARD + 1.5 * stage.radius)] : [at(STRIKE_FORWARD)];
}

/** FightStrike accepts the first overlapping sphere in the victim's animated collision model. */
export function meleeSphereContact(probes: readonly RAPIER.Vector[], reach: number, spheres: readonly PedHitSphere[]) {
  for (const probe of probes) {
    const hit = spheres.find(({center, radius}) =>
      (center.x - probe.x) ** 2 + (center.y - probe.y) ** 2 + (center.z - probe.z) ** 2 < (radius + reach) ** 2);
    if (hit) return hit.center;
  }
}

/** A car or object can be struck where the sphere overlaps its collision geometry. */
export function meleeColliderContact(world: RAPIER.World, probe: RAPIER.Vector, radius: number,
  attacker: RAPIER.RigidBody, accepts: (collider: RAPIER.Collider) => boolean) {
  let best: { collider: RAPIER.Collider; point: RAPIER.Vector; distance: number } | undefined;
  world.intersectionsWithShape(probe, IDENTITY, new RAPIER.Ball(radius), collider => {
    const point = collider.projectPoint(probe, true)?.point;
    if (!point) return true;
    const distance = (point.x - probe.x) ** 2 + (point.y - probe.y) ** 2 + (point.z - probe.z) ** 2;
    if (!best || distance < best.distance) best = { collider, point, distance };
    return true;
  }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, attacker, accepts);
  return best;
}

/** CGlass tests the first strike sphere against window triangles, including
 * the edges of panes whose origins are outside the five-unit prop search.
 * Finish the query before removing a shattered window from the scene. */
export function* meleeGlassContacts<T>(world: RAPIER.World, probe: RAPIER.Vector, radius: number,
  windowAt: (handle: number) => T | undefined) {
  const handles: number[] = [];
  world.intersectionsWithShape(probe, IDENTITY, new RAPIER.Ball(radius), collider => {
    if (collider.shapeType() === RAPIER.ShapeType.TriMesh) handles.push(collider.handle);
    return true;
  }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  // Use descending collider order as the browser analogue of the object pool.
  for (const handle of handles.sort((a,b) => b-a)) {
    const window = windowAt(handle);
    if (window !== undefined) yield window;
  }
}

export interface MeleeObjectContact {
  collider: RAPIER.Collider;
  point: RAPIER.Vector;
  normal: RAPIER.Vector;
}

/** FightStrike (0x612130–168, 0x61250c–600) gathers up to sixteen objects
 * by horizontal distance from the first probe. A compound object contributes
 * one hit. Finish the Rapier query before damage can wake or remove a body. */
export function meleeObjectContacts(world: RAPIER.World, probe: RAPIER.Vector, radius: number,
  isObject: (handle: number) => boolean) {
  const bodies = new Map<number, RAPIER.RigidBody>();
  const centre = {x:probe.x, y:-probe.z, z:probe.y};
  world.collidersWithAabbIntersectingAabb(probe, {x:5, y:10000, z:5}, collider => {
    const body = collider.parent();
    if (!body || bodies.has(body.handle) || !body.isEnabled() || !collider.isEnabled()
        || collider.isSensor() || !isObject(collider.handle)) return true;
    const p = body.translation();
    if (nativePlanarDistanceSquared({x:p.x, y:-p.z, z:p.y}, centre) < 25) bodies.set(body.handle, body);
    return bodies.size < 16;
  });
  const hits: MeleeObjectContact[] = [], sphere = new RAPIER.Ball(radius);
  for (const body of bodies.values()) {
    const hit = firstBodyContact(body, probe, sphere);
    if (hit) hits.push(hit);
  }
  return hits;
}

/** FightHitCar and FightHitObj receive the first contact on the actual model. */
function firstBodyContact(body: RAPIER.RigidBody, probe: RAPIER.Vector, sphere: RAPIER.Ball): MeleeObjectContact | undefined {
  for (let i = 0; i < body.numColliders(); i++) {
    const collider = body.collider(i);
    if (!collider.isEnabled() || collider.isSensor()) continue;
    const contact = collider.contactShape(sphere, probe, IDENTITY, 0);
    if (contact && contact.distance < 0) return {collider, point: contact.point1, normal: contact.normal1};
  }
}

export function meleeCarContact(body: RAPIER.RigidBody, probe: RAPIER.Vector, radius: number) {
  if (!body.isValid() || !body.isEnabled()) return;
  return firstBodyContact(body, probe, new RAPIER.Ball(radius));
}

/** FightStrike (0x612248–32c) walks the cached slots in order, including
 * past deleted references. Vehicle class +0x734 is zero for CAutomobile
 * subclasses too. The narrower subtype field is at +0x738. */
export function* meleeCarContacts(vehicles: Iterable<FleetVehicle | undefined>, probe: RAPIER.Vector, radius: number) {
  const f = Math.fround, origin = {x:probe.x, y:-probe.z, z:probe.y}, sphere = new RAPIER.Ball(radius);
  for (const car of vehicles) {
    if (!car || !('fightHit' in car) || car.disposed || ('quad' in car && !car.quad)) continue;
    const body = car.body, bounds = car.assets.collision?.bounds;
    if (!bounds || !body.isValid() || !body.isEnabled()) continue;
    // 0x6122c4–2d0 and 0x61250c–53c use the model sphere, including its local offset.
    const [x,y,z] = bounds.center, at = car.worldPoint({x,y,z});
    const reach = f(f(radius) + f(bounds.radius));
    if (!(scannerDistanceSquared(origin, {x:at.x, y:-at.z, z:at.y}) < f(reach*reach))) continue;
    const hit = firstBodyContact(body, probe, sphere);
    if (hit) yield { car, hit };
  }
}

/** Bystanders don't block this line, but world geometry and props do. */
export function meleePathClear(world: RAPIER.World, from: RAPIER.Vector, to: RAPIER.Vector, attacker?: RAPIER.RigidBody, targetBody?: Pick<RAPIER.RigidBody, 'handle'>) {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
  const distance = Math.hypot(x, y, z);
  if (distance < 1e-4) return true;
  const ray = new RAPIER.Ray(from, { x: x / distance, y: y / distance, z: z / distance });
  return !world.castRay(ray, distance, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined,
    undefined, attacker, collider => collider.solverGroups() !== PED_SOLVER_GROUPS &&
      (!targetBody || collider.parent()?.handle !== targetBody.handle));
}
