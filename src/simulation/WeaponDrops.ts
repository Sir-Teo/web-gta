import {Group} from 'three';
import {modelObject} from '../assets/ModelObjects';
import {PICKUP_TYPE} from '../assets/pickupTypes';
import {PickupSlots} from '../engine/PickupSlots';
import type {DropSchedule, ScheduleDrop} from './WorldPickups';
import {pickupTouchingPlayer,storedDropCoordinate,storedDropPosition} from './nativePickup';

export interface DropAsset { model: Parameters<typeof modelObject>[0]; textures: Parameters<typeof modelObject>[1] }
interface Drop { weapon: number; rounds: number; position: { x: number; y: number; z: number }; root?: Group; owner?: ReturnType<typeof modelObject>; age: number;
  schedule: DropSchedule;
  /** PICKUP_ONCE_FOR_MISSION (bDeathPickupsPersist): never times out and is never merged into. */
  persist?: boolean;
  /** CPickup's bEmpty (ExtractAmmoFromPickup took the rounds) and bHelpMessageDisplayed. */
  empty?: boolean; helpShown?: boolean }
/** What the player's collect callback sees of a drop: the rounds it holds, whether it was emptied, whether it showed
 * its help. The callback may empty it (an exchangeable slot's weapon takes the ammo) and leave it lying. */
export type DropAmmo = { rounds: number; empty?: boolean; helpShown?: boolean };
/** Android CPickups::GenerateNewOne (0x404eb4) gives type 4 20,000 ms.
 * CPickup::Update (0x4048b0) removes it strictly after the deadline. */
export const DROP_TIMEOUT_SECONDS = 20;
/** AmmoForWeapon_OnStreet (Android ARM64 0x8791a6, PC 0x8A5F50), indexed by eWeaponType. */
export const AMMO_FOR_WEAPON_ON_STREET = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 8, 8, 8, 8, 4, 4, 30, 10, 10, 15, 10, 10, 60, 60, 80, 80, 60, 20, 10, 4, 3, 100, 500, 5, 1, 500, 500, 36, 0, 0, 1] as const;
/** WEAPON_CANE, the last melee weapon type. */
const LAST_MELEE = 15;
/** CPed::CreateDeadPedWeaponPickups (Android ARM64 0x407584) skips fists, the detonator and empty guns.
 * Both merging (0x407688) and creating a pickup (0x40773c) halve the street ammo cap with LSR #1.
 * A melee weapon still drops when that yields zero. */
export function deadPedWeaponDrops(weapons: readonly { type: number; totalAmmo: number }[]) {
  const out: { weapon: number; ammo: number }[] = [];
  for (const w of weapons) {
    if (w.type === 0 || w.type === 40 || out.some(o => o.weapon === w.type)) continue;
    if (!w.totalAmmo && w.type > LAST_MELEE) continue;
    out.push({ weapon: w.type, ammo: Math.min(w.totalAmmo, (AMMO_FOR_WEAPON_ON_STREET[w.type] ?? 0) >>> 1) });
  }
  return out;
}
/** Android ARM64 0x4075d4 and 0x40770c compare the 3D distance against 5.5, excluding equality. */
const MERGE_RADIUS = 5.5;
/** Standalone worlds update every drop on every step, with the same slot rules. */
function immediateSchedule(): ScheduleDrop {
  const slots = new PickupSlots();
  return (point, type, evict) => {
    const lease = slots.reserve(type, evict);
    return lease && { slot: lease.slot, position: storedDropPosition(point), visible: true, due: true, release: lease.release };
  };
}

/** Dropped weapons from dead peds (PICKUP_ONCE_TIMEOUT): reported by the street population, grounded by the host
 * raycast, merged into a nearby same-weapon drop, and collected on foot.
 * CPickup::Update checks the deadline on a visible pickup's collection frame. */
export class WeaponDrops {
  private drops: Drop[] = [];
  private loading = new Map<number, Promise<DropAsset | undefined>>();
  constructor(private scene: { add(o: Group): void }, private assets: { load: (weapon: number) => Promise<{ asset?: DropAsset }> },
    private ground: (point: Drop['position']) => number | undefined, private schedule: ScheduleDrop = immediateSchedule()) {}
  /** Queue a dropped weapon, or add its ammo to a same-weapon drop within MERGE_RADIUS. A `placed`
   * position includes the 0.3 lift over CreateDeadPedPickupCoors. Other drops need a ground probe. */
  async report(position: { x: number; y: number; z: number }, weapon: number, rounds: number, persist = false, placed = false) {
   if (!Number.isFinite(position.x + position.y + position.z) || !Number.isInteger(weapon) || !(rounds >= 0)) return false;
   // CPed::CreateDeadPedWeaponPickups tries TryToMerge_WeaponType into a PICKUP_ONCE_TIMEOUT pickup first whether or
   // not the ped's own drops persist; only a new pickup takes PICKUP_ONCE_FOR_MISSION.
   const merge = this.drops.find(d => !d.persist && d.weapon === weapon && Math.hypot(d.position.x - position.x, d.position.y - position.y, d.position.z - position.z) < MERGE_RADIUS);
   if (merge) { merge.rounds += Math.floor(rounds); return true; }
   // Listed at once, so a second body dropping the same weapon this frame merges into it.
   const type = persist ? PICKUP_TYPE.onceForMission : PICKUP_TYPE.onceTimeout;
   const schedule = this.schedule(position, type, () => this.discard(drop));
   if (!schedule) return false;
   // GenerateNewOne compresses only new pickups, after the merge test. The mesh,
   // pickup bubble and collection check all read that same point (0x40337c, 0x4036c4).
   const point = schedule.position;
   const drop: Drop = { weapon, rounds: Math.floor(rounds), position: point, age: 0, persist, schedule };
   // CPickups::Update scans each slice in ascending slot order (0x40319c).
   // A reused slot can precede both older and newer weapons at this spot.
   const next = this.drops.findIndex(d => d.schedule.slot > schedule.slot);
   if (next < 0) this.drops.push(drop);
   else this.drops.splice(next, 0, drop);
   try {
    let pending = this.loading.get(weapon);
    if (!pending) {
      pending = this.assets.load(weapon).then(loaded => (loaded.asset ? { model: loaded.asset.model, textures: loaded.asset.textures } : undefined)).catch(() => undefined);
      this.loading.set(weapon, pending);
    }
    const resolved = await pending;
    if (!resolved && this.loading.get(weapon) === pending) this.loading.delete(weapon);
    // The slot may already belong to a different pickup after an eviction.
    if (!resolved || !this.drops.includes(drop)) return false;
    if (!placed) {
      const ground = this.ground(position);
      if (ground === undefined) return false;
      point.y = storedDropCoordinate(ground + 0.15);
    }
    const owner = drop.owner = modelObject(resolved.model, resolved.textures);
    // Weapon models carry their muzzle-flash atomic, which only renders while the gun fires: a dropped gun lay on
    // the ground with its flash lit.
    for (const binding of owner.materialBindings) if (binding.source.texture?.toLowerCase().startsWith('muzzle')) binding.material.visible = false;
    // GiveUsAPickUpObject sets every pickup's heading to -π/2.
    owner.root.position.copy(point); owner.root.rotation.y = -Math.PI / 2;
    owner.root.visible = schedule.visible;
    this.scene.add(owner.root);
    drop.root = owner.root;
    return true;
   } finally {
    // Failed placement or model construction must not strand a mission slot.
    if (!drop.root) this.discard(drop);
   }
  }
  /** Age out old drops and hand nearby ones to the player on foot: CPickup::Update's reach is under √1.8 across and
   * under 2 in height. */
  step(dt: number, player: { position: { x: number; y: number; z: number }; alive: boolean; onFoot: boolean }, collect: (weapon: number, drop: DropAmmo) => string | undefined) {
    for (let i = 0; i < this.drops.length; i++) {
      const drop = this.drops[i];
      drop.age += dt;
      if (!drop.root) continue;
      drop.root.visible = drop.schedule.visible;
      if (!drop.schedule.due) continue;
      // Even an overdue pickup gets its collection attempt first (Android
      // 0x40424c, 0x404450). Only surviving timed pickups reach 0x4048b0.
      const taken = player.alive && player.onFoot && pickupTouchingPlayer(drop.position, player.position) &&
        collect(drop.weapon, drop) !== undefined;
      // CTimer uses integer milliseconds. At 60 Hz, summing 1/60 for
      // twenty seconds puts the floating-point clock just past 20.
      const expired = !drop.persist && Math.floor(drop.age * 1000) > DROP_TIMEOUT_SECONDS * 1000;
      if (taken || expired) {
        this.drops.splice(i, 1);
        this.retire(drop);
        i--;
      }
    }
  }
  /** CPickups::PassTime moves the drops' timeouts on: a minute of passed game time is a second. */
  passTime(minutes: number) { for (const drop of this.drops) drop.age += Math.max(0, minutes); }
  /** CPickups::RemoveUnnecessaryPickups skips the boundary (Android ARM64 0x407328). */
  removeInSphere(at: { x: number; y: number; z: number }, radius: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      if (!drop.persist && Math.hypot(drop.position.x - at.x, drop.position.y - at.y, drop.position.z - at.z) < radius) {
        this.retire(this.drops.splice(i, 1)[0]);
      }
    }
  }
  private discard(drop: Drop) {
    const index = this.drops.indexOf(drop);
    if (index >= 0) this.retire(this.drops.splice(index, 1)[0]);
  }
  private retire(drop: Drop) { drop.schedule.release(); drop.root?.removeFromParent(); drop.owner?.dispose(); }
  snapshot() { return this.drops.filter(d => d.root).map(d => ({ weapon: d.weapon, rounds: d.rounds, position: { ...d.position }, age: d.age })); }
  dispose() { for (const drop of this.drops) this.retire(drop); this.drops.length = 0; this.loading.clear(); }
}
