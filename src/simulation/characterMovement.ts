import RAPIER from '@dimforge/rapier3d-compat';

export const CHARACTER_LIFT_LIMIT = 3;

/** Find the same vertical escape pose with either live or candidate terrain. */
export function findLiftedCharacterHeight(y: number, overlaps: (height: number) => boolean) {
  if (!overlaps(y)) return undefined;
  for (let rise = .25; rise <= CHARACTER_LIFT_LIMIT; rise += .25) {
    if (!overlaps(y + rise)) return y + rise;
  }
  return undefined;
}

/** Find a clear capsule pose above a fixed-world overlap, within the controller's recovery range. */
export function liftedCharacterCenter(
  world: RAPIER.World, collider: RAPIER.Collider, center: RAPIER.Vector3, ignored?: ReadonlySet<number>,
) {
  const shape = collider.shape, rotation = collider.rotation(), body = collider.parent() ?? undefined;
  const flags = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
  const filter = ignored && ((candidate: RAPIER.Collider) => !ignored.has(candidate.handle));
  const overlaps = (y: number) => !!world.intersectionWithShape({ x: center.x, y, z: center.z }, rotation, shape,
    flags, undefined, collider, body, filter);
  return findLiftedCharacterHeight(center.y, overlaps);
}
/** Substep long strides so fast sprint roots cannot tunnel low ceilings. Lag
 * spikes (dt clamped to 100 ms upstream) split into ≤15 cm substeps (≤6),
 * resolving lateral before gravity per substep so floor contact never consumes
 * the sweep. Crouched seam-climbing is handled by the stance autostep in
 * Simulation instead of finer global substeps. */
/** Colliders the last sweep ran into, for contact responses the controller itself does not apply. */
function sweptColliders(controller: RAPIER.KinematicCharacterController, into: Set<number> | undefined) {
  if (!into) return;
  const count = controller.numComputedCollisions();
  for (let i = 0; i < count; i++) {
    const hit = controller.computedCollision(i)?.collider;
    if (hit) into.add(hit.handle);
  }
}
const NO_HITS: ReadonlySet<number> = new Set();
type ColliderFilter = (collider: RAPIER.Collider) => boolean;
function moveOnce(controller: RAPIER.KinematicCharacterController, collider: RAPIER.Collider, desired: RAPIER.Vector3, hits: Set<number> | undefined, filter?: ColliderFilter) {
  if (desired.y >= 0 || (desired.x === 0 && desired.z === 0)) {
    controller.computeColliderMovement(collider, desired, undefined, undefined, filter);sweptColliders(controller, hits);
    return { movement: controller.computedMovement(), grounded: controller.computedGrounded(), hits: hits ?? NO_HITS };
  }
  controller.computeColliderMovement(collider, { x: desired.x, y: 0, z: desired.z }, undefined, undefined, filter);sweptColliders(controller, hits);
  const lateral = controller.computedMovement();
  // Grounded after the lateral sweep (snap-to-ground keeps a walker on the floor), a downward sweep cannot
  // move the capsule further: skip it. This halves the controller work of every walking ped.
  if (controller.computedGrounded()) return { movement: lateral, grounded: true, hits: hits ?? NO_HITS };
  // Query only: restore the world-space collider pose before the body is integrated.
  const start = collider.translation();
  try {
    collider.setTranslation({ x: start.x + lateral.x, y: start.y + lateral.y, z: start.z + lateral.z });
    controller.computeColliderMovement(collider, { x: 0, y: desired.y, z: 0 }, undefined, undefined, filter);
    const vertical = controller.computedMovement();
    return { movement: { x: lateral.x + vertical.x, y: lateral.y + vertical.y, z: lateral.z + vertical.z }, grounded: controller.computedGrounded(), hits: hits ?? NO_HITS };
  } finally {
    collider.setTranslation(start);
  }
}
/** Resolve lateral travel before gravity so persistent floor contact cannot consume the lateral sweep. `filter`
 * drops colliders from every sweep (a fallen ped ignores the car parked over it, which would otherwise push it
 * through the road). */
export function characterMovement(controller: RAPIER.KinematicCharacterController, collider: RAPIER.Collider, desired: RAPIER.Vector3, filter?: ColliderFilter, collectHits = true) {
 const lateralLen = Math.hypot(desired.x, desired.z);
 const hits = collectHits ? new Set<number>() : undefined;
 if (lateralLen <= 0.15) return moveOnce(controller, collider, desired, hits, filter);
 const steps = Math.min(6, Math.ceil(lateralLen / 0.15));
  const stride = { x: desired.x / steps, y: desired.y / steps, z: desired.z / steps };
  const origin = collider.translation();
  let mx = 0, my = 0, mz = 0, grounded = false;
  try {
    for (let i = 0; i < steps; i++) {
      const part = moveOnce(controller, collider, stride, hits, filter);
      // Only the following sweep uses this temporary pose.
      if (i + 1 < steps) {
        const now = collider.translation();
        collider.setTranslation({ x: now.x + part.movement.x, y: now.y + part.movement.y, z: now.z + part.movement.z });
      }
      mx += part.movement.x; my += part.movement.y; mz += part.movement.z;
      grounded = part.grounded;
    }
  } finally {
    // Restore exactly: the caller integrates via setNextKinematicTranslation.
    collider.setTranslation(origin);
  }
  return { movement: { x: mx, y: my, z: mz }, grounded, hits: hits ?? NO_HITS };
}
