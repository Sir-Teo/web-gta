import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import {pushSwingDoor} from './doorHinge';
import RAPIER from '@dimforge/rapier3d-compat';

export type PedPlacement = 'origin' | 'feet';
export const RESTING_CONTACT_DEPTH = .02;
export const WALL_NORMAL_Y_LIMIT = .1;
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
/** CPhysical::ProcessShiftSectorList sums contact normals and uses the deepest contact.
 * Restrict this correction to sideways overlaps within the capsule radius. Leave floors,
 * ceilings and deeper intersections to the existing vertical recovery and movement. */
export function characterWallShift(
  center: RAPIER.Vector3, shape: RAPIER.Shape, rotation: RAPIER.Rotation, colliders: Iterable<RAPIER.Collider>,
) {
  let x = 0, z = 0, depth = 0;
  for (const collider of colliders) {
    const hit = collider.contactShape(shape, center, rotation, 0);
    if (!hit || hit.distance >= -RESTING_CONTACT_DEPTH) continue;
    // Allow for contact rounding at the 30 cm radius of the standing and crouching capsules.
    if (Math.abs(hit.normal1.y) > WALL_NORMAL_Y_LIMIT || hit.distance < -.3001) return undefined;
    x += hit.normal1.x;
    z += hit.normal1.z;
    depth = Math.max(depth, -hit.distance);
  }
  const length = Math.hypot(x, z);
  if (!depth || length < .001) return undefined;
  const scale = depth * (1.5 * depth > .3 ? 1.8 : 1.5) / Math.max(1, length);
  return { x: center.x + x * scale, y: center.y, z: center.z + z * scale };
}

// A foot coordinate can be below the road mesh. Match the controller's
// 25 mm gap so it starts outside the floor, including on a walkable incline.
const PED_GAP = .025;
function clearPlacementFloor(center: RAPIER.Vector3, shape: RAPIER.Shape, fixed: readonly RAPIER.Collider[]) {
  if (!(shape instanceof RAPIER.Capsule)) return center;
  const { halfHeight, radius } = shape;
  // Keep the short probe for resting contacts and crouched clearance.
  const limit = halfHeight < .5 ? .1 : .3;
  const probe = limit + PED_GAP;
  const feet = center.y - halfHeight - radius;
  const ray = new RAPIER.Ray({ ...center, y: feet + probe }, { x: 0, y: -1, z: 0 });
  let rise = 0;
  for (const collider of fixed) {
    const hit = collider.castRayAndGetNormal(ray, probe + PED_GAP, true);
    if (!hit || hit.timeOfImpact <= 0 || hit.normal.y < Math.SQRT1_2) continue;
    const lift = probe - hit.timeOfImpact + (radius + PED_GAP) / hit.normal.y - radius;
    if (lift <= limit + PED_GAP + .0001) rise = Math.max(rise, lift);
  }
  // CPed::ProcessEntityCollision (PC Ped.cpp 1991, Android 0x58b964)
  // casts from the ped origin to the feet. Check the rest of that metre
  // for standing placements, including both rooftop positions in ZERO1.
  if (!rise && halfHeight >= .5) {
    const origin = feet + PED_ORIGIN_HEIGHT;
    const down = new RAPIER.Ray({ ...center, y: origin + PED_GAP }, { x: 0, y: -1, z: 0 });
    for (const collider of fixed) {
      const hit = collider.castRayAndGetNormal(down, PED_ORIGIN_HEIGHT + PED_GAP - limit, true);
      if (!hit || hit.normal.y < Math.SQRT1_2 || hit.timeOfImpact < PED_GAP - RESTING_CONTACT_DEPTH) continue;
      const lift = PED_ORIGIN_HEIGHT + PED_GAP - hit.timeOfImpact + (radius + PED_GAP) / hit.normal.y - radius;
      rise = Math.max(rise, lift);
    }
  }
  return rise ? { ...center, y: center.y + rise } : center;
}

/** Preview and live placement must try the same correction. A floor overlap
 * would otherwise veto the wall shift even if both contacts can be cleared. */
export function characterPlacementShift(
  center: RAPIER.Vector3, shape: RAPIER.Shape, rotation: RAPIER.Rotation, fixed: readonly RAPIER.Collider[],
) {
  const raised = clearPlacementFloor(center, shape, fixed);
  const pose = characterWallShift(raised, shape, rotation, fixed) ?? raised;
  return pose === center ? undefined : pose;
}

/** Only on release from scripted placement. Reject a push into another fixed obstruction. */
export function shiftedCharacterCenter(
  world: RAPIER.World, collider: RAPIER.Collider, center: RAPIER.Vector3, ignored?: ReadonlySet<number>,
) {
  const shape = collider.shape, rotation = collider.rotation();
  const fixed: RAPIER.Collider[] = [];
  // Cover the capsule, its lateral shift (up to 54 cm) and the headroom above a full origin-height rise.
  world.collidersWithAabbIntersectingAabb(center, { x: 1, y: 2.1, z: 1 }, candidate => {
    const parent = candidate.parent();
    if (!candidate.isSensor() && candidate.isEnabled() && parent?.isFixed() !== false && parent?.isEnabled() !== false &&
        candidate.handle !== collider.handle && !ignored?.has(candidate.handle)) fixed.push(candidate);
    return true;
  });
  const pose = characterPlacementShift(center, shape, rotation, fixed);
  if (!pose || fixed.some(candidate => (candidate.contactShape(shape, pose, rotation, 0)?.distance ?? 0) < -RESTING_CONTACT_DEPTH)) return undefined;
  return pose;
}

/** Substep long strides so fast sprint roots cannot tunnel low ceilings. Lag
 * spikes (dt clamped to 100 ms upstream) split into ≤15 cm substeps (≤6),
 * resolving lateral before gravity per substep so floor contact never consumes
 * the sweep. Crouched seam-climbing is handled by the stance autostep in
 * Simulation instead of finer global substeps. */
/** Colliders the last sweep ran into, for contact responses the controller itself does not apply. */
type ImpactObserver = (hit: RAPIER.CharacterCollision) => void;
function sweptColliders(controller: RAPIER.KinematicCharacterController, into: Set<number> | undefined, desired:RAPIER.Vector3, onImpact?: ImpactObserver) {
  if (!into && !onImpact) return;
  const count = controller.numComputedCollisions();
  for (let i = 0; i < count; i++) {
    const hit = controller.computedCollision(i);
    if (hit?.collider) {
      into?.add(hit.collider.handle);
      // Read contact velocity before the controller adds its own door kick.
      onImpact?.(hit);
      if (into && hit.normal1.y<.8) pushSwingDoor(hit,desired);
    }
  }
}
const NO_HITS: ReadonlySet<number> = new Set();
/** Asked during a controller sweep, when Rapier will not read a collider (solverGroups, translation and the like throw,
 * are taken for "collide", and leave the world impossible to free): only its handle, parent and shape are to hand. */
type ColliderFilter = (collider: RAPIER.Collider) => boolean;
// At large coordinates a standing capsule can be a fraction of a millimetre
// inside the controller margin. Rapier repeatedly reports the same flat floor
// at time zero and spends the entire sweep without advancing. Retry from just
// above that contact, using the same collision filter and snap-to-ground.
function retryFloorContact(controller:RAPIER.KinematicCharacterController,collider:RAPIER.Collider,
  desired:RAPIER.Vector3,hits:Set<number>|undefined,filter?:ColliderFilter,onImpact?:ImpactObserver){
  const floor=(c:RAPIER.CharacterCollision|null)=>!!c&&c.toi<=.0005&&c.normal1.y>=.999;
  if(!floor(controller.computedCollision(0)))return;
  for(let i=1,count=controller.numComputedCollisions();i<count;i++)if(!floor(controller.computedCollision(i)))return;
  const start=collider.translation();
  try{
    // The second lift clears a ped placed deeper in the margin, whom two millimetres leave where he was.
    for(const lift of [.002,.012]){
      collider.setTranslation({...start,y:start.y+lift});
      const rise=collider.translation().y-start.y;
      controller.computeColliderMovement(collider,{x:desired.x,y:0,z:desired.z},undefined,undefined,filter);
      const step=controller.computedMovement(),gain=step.x*desired.x+step.z*desired.z;
      if(!controller.computedGrounded()||gain<=0||lift>.002&&gain<.1*(desired.x*desired.x+desired.z*desired.z)||Math.abs(step.y+rise)>lift+.0002)continue;
      sweptColliders(controller,hits,desired,onImpact);
      return {x:step.x,y:step.y+rise,z:step.z};
    }
  }finally{collider.setTranslation(start);}
}
/** With another person inside the gap the controller keeps, a sweep can spend itself at time zero on him, or on the
 * floor, whichever way it goes: a shoved ped stood where he was. Someone upright who is moved away from only gets
 * further off, so he can be left out of a second sweep; everyone and everything ahead stays in it. */
function retryLeaving(controller:RAPIER.KinematicCharacterController,collider:RAPIER.Collider,
  desired:RAPIER.Vector3,hits:Set<number>|undefined,filter?:ColliderFilter,onImpact?:ImpactObserver){
  const first=controller.computedCollision(0);
  if(!first||first.normal1.y<.9&&!(first.collider?.shape instanceof RAPIER.Capsule))return;
  // Rapier refuses to read a collider while the controller's query runs, so gather first and ask after.
  const people:RAPIER.Collider[]=[];
  controller.computeColliderMovement(collider,{x:desired.x,y:0,z:desired.z},undefined,undefined,other=>{
    if(filter&&!filter(other))return false;
    if(other.shape instanceof RAPIER.Capsule)people.push(other);
    return true;
  });
  const at=collider.translation(),behind=new Set<number>();
  for(const other of people){
    const q=other.translation();
    if((at.x-q.x)*desired.x+(at.z-q.z)*desired.z>0)behind.add(other.handle);
  }
  if(!behind.size)return;
  controller.computeColliderMovement(collider,{x:desired.x,y:0,z:desired.z},undefined,undefined,
    other=>!behind.has(other.handle)&&(filter?.(other)??true));
  sweptColliders(controller,hits,desired,onImpact);
  return controller.computedMovement();
}
/** A capsule can spend a whole stride sliding back down a stair nosing.
 * Retry only at a fixed tread, the foot of a ramp or a low floor seam.
 * Sweep up first for headroom, then take the original stride and let the
 * controller snap back onto the edge. Never integrate the temporary pose. */
function retryStair(controller:RAPIER.KinematicCharacterController,collider:RAPIER.Collider,
  desired:RAPIER.Vector3,hits:Set<number>|undefined,filter?:ColliderFilter,onImpact?:ImpactObserver){
  // At a settled foot the floor contact may precede the stair face.
  let hit=controller.computedCollision(0);
  for(let i=1;hit&&hit.normal1.y>=.999&&i<controller.numComputedCollisions();i++)hit=controller.computedCollision(i);
  const face=hit?.collider;
  if(!hit||!face||hit.normal1.y<-.01||hit.normal1.y>=.7||
    hit.normal1.x*desired.x+hit.normal1.z*desired.z>=0)return;
  const height=controller.autostepMaxHeight(),width=controller.autostepMinWidth();
  if(!height||!width||face.parent()?.isFixed()===false)return;
  const shape=collider.shape;
  if(!(shape instanceof RAPIER.Capsule))return;
  const start=collider.translation(),floor=start.y-shape.halfHeight-shape.radius-controller.offset();
  const edge=hit.witness1,rise=edge.y-floor;
  if(rise<=.01)return;
  const reach=width/Math.hypot(hit.normal1.x,hit.normal1.z);
  const dx=-hit.normal1.x*reach,dz=-hit.normal1.z*reach;
  // A stair mesh can start with a lip and rise continuously beyond it.
  // The PC leg line reaches below the body spheres even when ducking.
  // Keep the short crouch step for flat ledges. On a ramp require the
  // supporting plane to meet the lip and stay within the climb angle.
  const angle=Math.min(controller.maxSlopeClimbAngle(),Math.PI/4);
  const depth=width*Math.tan(angle)+.01;
  const ray=new RAPIER.Ray({x:edge.x+dx,y:edge.y+depth,z:edge.z+dz},{x:0,y:-1,z:0});
  let lift=Math.min(rise,controller.snapToGroundDistance()??0,.1);
  const tread=face.castRayAndGetNormal(ray,depth+.005,false);
  if(!tread){
    // A vertical mesh seam can protrude through a continuous floor.
    // CTempColModels::ms_colModelPed1 has a .35 leg sphere at -.20,
    // leaving .45 above the leg line's foot. Check the floor beyond the
    // face and clearance at the bottom of that sphere before stepping.
    const clearance=1-.2-.35,margin=.03;
    if(height<.3||rise>clearance||face.shapeType()!==RAPIER.ShapeType.TriMesh)return;
    const across=new RAPIER.Ray({x:edge.x-dx,y:floor+clearance,z:edge.z-dz},{x:dx,y:0,z:dz});
    if(face.castRay(across,2,false)>=0)return;
    for(const t of [.1,.5,1]){
      const down=new RAPIER.Ray({x:edge.x+t*dx,y:floor+clearance,z:edge.z+t*dz},{x:0,y:-1,z:0});
      const base=face.castRayAndGetNormal(down,clearance+margin,false);
      if(!base||base.normal.y<.999||Math.abs(base.timeOfImpact-clearance)>margin)return;
    }
    lift=Math.min(height,controller.snapToGroundDistance()??0);
  }else{
    if(hit.normal1.y<.05||rise>Math.max(height,shape.radius)||tread.normal.y<Math.cos(angle))return;
    const n=tread.normal,climb=-(dx*n.x+dz*n.z)/n.y;
    if(rise>height&&climb<=.005)return;
    if(Math.abs(depth-tread.timeOfImpact-climb)>.005)return;
  }
  if(!lift)return;
  controller.computeColliderMovement(collider,{x:0,y:lift,z:0},undefined,undefined,filter);
  if(controller.computedMovement().y<lift-.001)return;
  try{
    collider.setTranslation({...start,y:start.y+lift});
    controller.computeColliderMovement(collider,{x:desired.x,y:0,z:desired.z},undefined,undefined,filter);
    const step=controller.computedMovement();
    if(!controller.computedGrounded()||step.y+lift>height||step.x*desired.x+step.z*desired.z<.5*(desired.x**2+desired.z**2))return;
    sweptColliders(controller,hits,desired,onImpact);
    return {x:step.x,y:step.y+lift,z:step.z};
  }finally{collider.setTranslation(start);}
}
function moveOnce(controller: RAPIER.KinematicCharacterController, collider: RAPIER.Collider, desired: RAPIER.Vector3, hits: Set<number> | undefined, filter?: ColliderFilter, onImpact?: ImpactObserver) {
  if (desired.y >= 0 || (desired.x === 0 && desired.z === 0)) {
    controller.computeColliderMovement(collider, desired, undefined, undefined, filter);
    sweptColliders(controller, hits, desired, onImpact);
    const movement = controller.computedMovement();
    // At the margin of a large box the controller can declare a grounded
    // contact yet spend the entire downward step with no hit. Recheck
    // from just above the margin to avoid sinking through the floor.
    if (desired.y < 0 && movement.y <= desired.y + 1e-6 && controller.computedGrounded() && !controller.numComputedCollisions()) {
      const start = collider.translation(), lift = 2 * controller.offset();
      try {
        collider.setTranslation({ ...start, y: start.y + lift });
        controller.computeColliderMovement(collider, { x: 0, y: desired.y - lift, z: 0 }, undefined, undefined, filter);
        const retry = controller.computedMovement(), hit = controller.computedCollision(0);
        if (hit && hit.normal1.y > .9 && retry.y + lift > movement.y && retry.y + lift <= .001) {
          sweptColliders(controller, hits, desired, onImpact);
          return { movement: { x: retry.x, y: retry.y + lift, z: retry.z }, grounded: true, hits: hits ?? NO_HITS };
        }
      } finally { collider.setTranslation(start); }
      return { movement, grounded: true, hits: hits ?? NO_HITS };
    }
    // At map edges a rounded capsule position can sit just inside the wall margin.
    // If gravity spent its entire sweep on the same vertical face, let Rapier
    // sweep away from it by 2 mm while falling. Keep all obstacles in the query.
    if (desired.y < 0 && movement.y === 0 && !controller.computedGrounded() && controller.numComputedCollisions() >= 2) {
      const first = controller.computedCollision(0);
      const last = controller.computedCollision(controller.numComputedCollisions() - 1);
      if (first?.toi === 0 && last?.toi === 0 && first.collider === last.collider &&
          Math.abs(first.normal1.y) < .001 && first.normal1.x * last.normal1.x + first.normal1.z * last.normal1.z > .999) {
        const away = { x: first.normal1.x * .002, y: desired.y, z: first.normal1.z * .002 };
        controller.computeColliderMovement(collider, away, undefined, undefined, filter);
        sweptColliders(controller, hits, away);
        return { movement: controller.computedMovement(), grounded: controller.computedGrounded(), hits: hits ?? NO_HITS };
      }
    }
    return { movement, grounded: controller.computedGrounded(), hits: hits ?? NO_HITS };
  }
  controller.computeColliderMovement(collider, { x: desired.x, y: 0, z: desired.z }, undefined, undefined, filter);
  sweptColliders(controller, hits, desired, onImpact);
  let lateral = controller.computedMovement();
  const grounded = controller.computedGrounded();
  const stalled = lateral.x * desired.x + lateral.z * desired.z < .5 * (desired.x * desired.x + desired.z * desired.z);
  if (stalled) lateral = (grounded ? retryFloorContact(controller, collider, desired, hits, filter, onImpact)
    ?? retryStair(controller, collider, desired, hits, filter, onImpact) : undefined)
    ?? retryLeaving(controller, collider, desired, hits, filter, onImpact) ?? lateral;
  // Grounded after the lateral sweep (snap-to-ground keeps a walker on the floor), a downward sweep cannot
  // move the capsule further: skip it. This halves the controller work of every walking ped.
  if (grounded) return { movement: lateral, grounded: true, hits: hits ?? NO_HITS };
  // Query only: restore the world-space collider pose before the body is integrated.
  const start = collider.translation();
  try {
    collider.setTranslation({ x: start.x + lateral.x, y: start.y + lateral.y, z: start.z + lateral.z });
    controller.computeColliderMovement(collider, { x: 0, y: desired.y, z: 0 }, undefined, undefined, filter);
    if (onImpact) sweptColliders(controller, undefined, desired, onImpact);
    const vertical = controller.computedMovement();
    return { movement: { x: lateral.x + vertical.x, y: lateral.y + vertical.y, z: lateral.z + vertical.z }, grounded: controller.computedGrounded(), hits: hits ?? NO_HITS };
  } finally {
    collider.setTranslation(start);
  }
}
/** Resolve lateral travel before gravity so persistent floor contact cannot consume the lateral sweep. `filter`
 * drops colliders from every sweep (a fallen ped ignores the car parked over it, which would otherwise push it
 * through the road). */
export function characterMovement(controller: RAPIER.KinematicCharacterController, collider: RAPIER.Collider, desired: RAPIER.Vector3, filter?: ColliderFilter, collectHits = true, onImpact?: ImpactObserver) {
 const lateralLen = Math.hypot(desired.x, desired.z);
 const hits = collectHits ? new Set<number>() : undefined;
 if (lateralLen <= 0.15) return moveOnce(controller, collider, desired, hits, filter, onImpact);
 const steps = Math.min(6, Math.ceil(lateralLen / 0.15));
  const stride = { x: desired.x / steps, y: desired.y / steps, z: desired.z / steps };
  const origin = collider.translation();
  let mx = 0, my = 0, mz = 0, grounded = false;
  try {
    for (let i = 0; i < steps; i++) {
      const part = moveOnce(controller, collider, stride, hits, filter, onImpact);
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
