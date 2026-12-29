import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test, vi } from 'vitest';
import { Simulation } from '../src/simulation/Simulation';
import { WorldPedestrians } from '../src/simulation/WorldPedestrians';
import { WeaponSystem } from '../src/weapons/WeaponSystem';
import { meleeColliderContact, meleeObjectContacts, meleeSphereContact, meleeStrikeProbes, groundMeleeTargetWithinReach } from '../src/combat/meleeContact';
import { NATIVE_MELEE_COMBOS } from '../src/simulation/nativeMelee';
import { readWeaponData } from '../src/weapons/weaponData';

const data = readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
const origin = { x: 0, y: 0, z: 0 };
const forward = { x: 0, y: 0, z: 1 };
const camera = { origin: { ...origin, y: 1.3 }, direction: forward };
beforeAll(async () => RAPIER.init());

test('the ground search uses the target axes and narrows along the forward axis for a ducking victim', () => {
  expect(groundMeleeTargetWithinReach(0, 1.4, 0, .4, true, false)).toBe(true);
  expect(groundMeleeTargetWithinReach(0, 1.4, Math.PI / 2, .4, true, false)).toBe(false);
  expect(groundMeleeTargetWithinReach(0, 1.2, 0, .4, false, true)).toBe(false);
  expect(groundMeleeTargetWithinReach(0, 1, 0, .4, false, true)).toBe(true);
  expect(groundMeleeTargetWithinReach(0, 1, 0, .4, false, false)).toBe(false);
});

test('the extended ground strike checks a second sphere along the attack direction', () => {
  const target = [{center: { x: 1.5, y: .16, z: 0 }, radius: .18, piece: 3}];
  const contact = (heading: number, stage: typeof NATIVE_MELEE_COMBOS.UNARMED.ground) =>
    meleeSphereContact(meleeStrikeProbes(origin, heading, stage), stage.radius, target);
  expect(contact(Math.PI / 2, NATIVE_MELEE_COMBOS.UNARMED.ground)).toBeUndefined();
  expect(contact(Math.PI / 2, NATIVE_MELEE_COMBOS.BBALLBAT.ground)).toEqual(target[0].center);
  expect(contact(0, NATIVE_MELEE_COMBOS.BBALLBAT.ground)).toBeUndefined();
});

test('a moving strike leads by the displacement of the current step', () => {
  const moving = NATIVE_MELEE_COMBOS.UNARMED.moving;
  const [first, second] = meleeStrikeProbes(origin, Math.PI / 2, moving, { x: .08, y: .02, z: -.04 });
  expect(first.x).toBeCloseTo(.78, 6);
  expect(first.y).toBeCloseTo(1.52, 6);
  expect(first.z).toBeCloseTo(-.04, 6);
  expect(second.x - first.x).toBeCloseTo(.6, 6);
});

// These timing fixtures use a single capsule in place of the animated
// pedestrian. Expose it through the ped scan, independent of vehicle hits.
function capsuleCrowd(sim: Simulation, damageCollider: (handle:number, damage:number)=>boolean) {
  return {damageCollider, targets: () => [], frighten() {},
    meleePedContacts(_from:RAPIER.Vector, probes:readonly RAPIER.Vector[], radius:number) {
      const hit = meleeColliderContact(sim.world, probes[0], radius, sim.playerBody,
        c => c.shapeType() === RAPIER.ShapeType.Capsule);
      return hit ? [{handle:hit.collider.handle, point:hit.point}] : [];
    },
  };
}

test.each([30, 60, 120])('a buffered swing preserves the first contact at %i Hz', hz => {
  const sim = new Simulation();
  const damageCollider = vi.fn((_handle: number, _damage: number) => true);
  const weapons = new WeaponSystem(sim, () => capsuleCrowd(sim, damageCollider), () => undefined);
  try {
    sim.player.position = { ...origin };
    sim.player.heading = 0;
    const target = sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6, .3).setTranslation(0, .9, 1.2));
    sim.world.step();
    weapons.inventory.installNative(data);
    weapons.meleeClips = () => ({ durations: { attacks: [.1, .9, .9] } });
    expect(weapons.fire(camera)).toBe(true);
    expect(weapons.fire(camera)).toBe(false);
    for (let frame = 0; frame < hz / 2; frame++) weapons.tick(1 / hz);
    expect(damageCollider.mock.calls.map(([handle, amount]) => [handle, amount])).toEqual([[target.handle, 6], [target.handle, 9]]);
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test('each link of an aimed combo uses the body heading when the link starts', () => {
  const sim = new Simulation();
  const standingMeleeHeading = vi.fn((_feet, heading: number) => heading - .7);
  const weapons = new WeaponSystem(sim, () => ({ damageCollider: () => false, targets: () => [], frighten() {}, standingMeleeHeading }), () => undefined);
  try {
    sim.player.position = { ...origin };
    sim.player.heading = 0;
    weapons.installNative(data);
    weapons.aiming = true;
    expect(weapons.fire(camera, Math.PI / 2)).toBe(true);
    expect(weapons.meleeFacing()).toBeCloseTo(-.7);
    expect(weapons.fire(camera, Math.PI / 2)).toBe(false);
    sim.player.heading = -.7;
    for (let frame = 0; frame < 60 && standingMeleeHeading.mock.calls.length < 2; frame++) weapons.tick(1 / 60);
    expect(standingMeleeHeading.mock.calls.map(([, heading]) => heading)).toEqual([0, -.7]);
    expect(weapons.meleeFacing()).toBeCloseTo(-1.4);
    weapons.interruptMelee();
    expect(weapons.meleeFacing()).toBeUndefined();
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test('switching weapons cancels the old swing and its buffered follow-up', () => {
  const sim = new Simulation();
  const damageCollider = vi.fn(() => true);
  const weapons = new WeaponSystem(sim, () => capsuleCrowd(sim, damageCollider), () => undefined);
  try {
    sim.player.position = { ...origin };
    sim.player.heading = 0;
    sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6, .3).setTranslation(0, .9, 1.2));
    sim.world.step();
    weapons.inventory.installNative(data);
    weapons.inventory.give(5, 1, false);
    weapons.fire(camera);
    weapons.fire(camera);
    weapons.inventory.select(5);
    weapons.tick(.2);
    expect(damageCollider).not.toHaveBeenCalled();
    expect(weapons.fightStance).toBe(false);
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test.each([true, false])('a walking punch uses the player position at contact (approaching: %s)', approaching => {
  const sim = new Simulation();
  const damageCollider = vi.fn(() => true);
  const weapons = new WeaponSystem(sim, () => capsuleCrowd(sim, damageCollider), () => undefined);
  try {
    sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10, .5, 10).setTranslation(0, -.5, 0));
    sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6, .3).setTranslation(0, .9, approaching ? 1.48 : 1.22));
    sim.respawn = { ...origin, y: .025 };
    sim.resetPlayer();
    sim.world.step();
    sim.player.grounded = true;
    sim.player.heading = 0;
    weapons.inventory.installNative(data);
    expect(weapons.fire(camera)).toBe(true);
    const step = 1 / 60;
    for (let frame = 0; frame < 12; frame++) {
      weapons.tick(step);
      sim.step(step, { x: 0, y: approaching ? 1 : -1, walk: true, sprint: false, jump: false, cameraYaw: Math.PI, facing: 0,
        animationMotionSpace: 'world', animationMotion: { x: 0, z: (approaching ? 1 : -1) * 1.55 * step } });
    }
    expect(sim.player.position.z).toBeCloseTo(approaching ? .31 : -.31, 2);
    expect(damageCollider).toHaveBeenCalledTimes(approaching ? 1 : 0);
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test.each([0, 14])('a running attack with weapon %i lands on the standard moving hit frame', id => {
  const sim = new Simulation();
  const damage = vi.fn(() => true);
  const weapons = new WeaponSystem(sim, () => capsuleCrowd(sim, damage), () => undefined);
  try {
    sim.player.position = { ...origin };
    sim.player.previous = { ...origin };
    sim.player.heading = 0;
    sim.footMove = 'run';
    const target = sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6, .3).setTranslation(0, .9, 1.2));
    sim.world.step();
    weapons.installNative(data);
    weapons.inventory.select(id);
    expect(weapons.fire(camera)).toBe(true);
    for (let step = 0; step < 13; step++) weapons.tick(1 / 60);
    expect(damage).not.toHaveBeenCalled();
    weapons.tick(1 / 30);
    expect(damage).toHaveBeenCalledOnce();
    expect(damage).toHaveBeenCalledWith(target.handle, 5, forward, 'melee', expect.objectContaining({
      weapon: id, fight: expect.objectContaining({ move: 4, combo: 'UNARMED' })
    }));
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test.each(['free', 'lock', 'leave', 'distant lock', 'behind', 'wall', 'adrenaline'] as const)(
  'a gun butt checks the bike rider in the current scanner on contact (%s)', scenario => {
    const sim = new Simulation(), weapons = new WeaponSystem(sim, () => undefined, () => undefined);
    const body = sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const position = {x: 0, y: .65, z: scenario === 'behind' ? -.85 : .85};
    const bike = {car: {body}}, rider = {
      car: bike, seat: 0, local: position, bike: true, kind: 'script' as const, rider: {health: 100},
      hitOrigin: () => position, head: {...position, y: 1.3},
      hitSpheres: () => [{center: {...position, y: 1.4}, radius: .23, piece: 3}],
    };
    const distant = {...rider, rider: {}, seat: 1, hitOrigin: () => ({...position, z: 1.01})};
    const hit = vi.fn(() => 'hit' as const), training = vi.fn(), noise = vi.fn(), swing = vi.fn();
    try {
      sim.player.position = {...origin};
      sim.player.heading = 0;
      sim.player.adrenaline = scenario === 'adrenaline' ? 1 : 0;
      weapons.installNative(data);
      weapons.inventory.give(22, 20);
      weapons.seatedPeds = () => [rider, distant];
      weapons.meleeRiders = () => [rider];
      weapons.playerBuild = () => ({fat: 200, muscle: 50});
      weapons.onSeatedShot = hit;
      weapons.onPistolWhip = swing;
      weapons.onMeleeNoise = noise;
      weapons.onHit = training;
      const targets = weapons.automaticAimTargets({targetRange: 30, flags: 0});
      const locked = scenario === 'lock' ? targets[0].handle : scenario === 'distant lock' ? targets[1].handle : undefined;
      sim.world.step();
      expect(weapons.fire(camera, 0, locked)).toBe(true);
      if (scenario === 'distant lock' || scenario === 'behind') {
        expect(swing).not.toHaveBeenCalled();
        expect(weapons.inventory.shots).toBe(1);
        return;
      }
      expect(swing).toHaveBeenCalledOnce();
      expect(weapons.inventory.shots).toBe(0);
      if (scenario === 'leave') weapons.meleeRiders = () => [];
      if (scenario === 'wall') sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, .05).setTranslation(0, 1, .4));
      sim.world.step();
      weapons.tick(.2);
      expect(hit).not.toHaveBeenCalled();
      weapons.tick(.05);
      const miss = scenario === 'wall' || scenario === 'leave';
      expect(noise.mock.calls.map(([level]) => level)).toEqual([miss ? 40 : 55]);
      if (miss) expect(hit).not.toHaveBeenCalled();
      else expect(hit).toHaveBeenCalledWith(rider, scenario === 'adrenaline' ? 50 : 10, 22, 3, 'ped');
      expect(training).not.toHaveBeenCalled();
    } finally { weapons.dispose(); sim.dispose(); }
  }
);

test.each([[0, 6], [5, 18], [22, 10]])('overlapping bike and rider give one impact from weapon %i', (weapon, damage) => {
  const sim = new Simulation(), weapons = new WeaponSystem(sim, () => undefined, () => undefined);
  const body = sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const center = {x: 0, y: 1.15, z: .8};
  sim.world.createCollider(RAPIER.ColliderDesc.ball(.42).setTranslation(0, 1.15, .8), body);
  const target = {
    car: {car: {body}}, seat: 0, local: center, bike: true, kind: 'script' as const, rider: {health: 100},
    hitOrigin: () => center, head: {...center, y: 1.4},
    hitSpheres: () => [3, 4].map(piece => ({center, radius: .24, piece})),
  };
  const hit = vi.fn(() => 'hit' as const), sound = vi.fn();
  try {
    sim.player.position = {...origin};
    sim.player.heading = 0;
    sim.world.step();
    weapons.installNative(data);
    if (weapon) weapons.inventory.give(weapon, 20);
    weapons.meleeRiders = () => [target];
    weapons.onSeatedShot = hit;
    weapons.onSound = sound;
    expect(weapons.fire(camera, 0)).toBe(true);
    weapons.tick(.4);
    expect(hit).toHaveBeenCalledOnce();
    expect(hit).toHaveBeenCalledWith(target, damage, weapon, 3, 'ped');
    expect(sound.mock.calls.filter(([kind]) => kind === 'impact')).toEqual([['impact', weapon === 22 ? 0 : weapon, center]]);
  } finally { weapons.dispose(); sim.dispose(); }
});

test.each(['open', 'wall', 'out of reach', 'held trigger', 'reload', 'duck before contact'] as const)('a gun butt uses the aimed facing and rechecks contact (%s)', scenario => {
  const sim = new Simulation();
  const position = { x: .8, y: .9, z: 0 };
  const feet = { ...position, y: 0 };
  const body = sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, position.z));
  const collider = sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6, .3), body);
  const ped = { health: 100, down: 0, body, collider, actor: { player: { position: feet } }, view: {
    update() {}, headPosition: () => ({ ...position, y: position.y + .75 }),
    hitSpheres: () => [{ center: { ...position, y: position.y + .16 }, radius: .22, piece: 3 }],
  } };
  const damageCollider = vi.fn((handle: number) => handle === collider.handle);
  const crowd = Object.assign(Object.create(WorldPedestrians.prototype), {
    sim, people: [ped], playerPedScanner: { entities: [ped] }, bodyHandles: new Set([body.handle]),
    damageCollider, playerView: () => undefined, targets: () => [], frighten() {},
  });
  const weapons = new WeaponSystem(sim, () => crowd, () => undefined);
  const swing = vi.fn(), guard = vi.spyOn(crowd, 'tryPedMeleeBlock');
  weapons.onPistolWhip = swing;
  try {
    sim.player.position = { ...origin };
    sim.player.heading = 0;
    sim.world.step();
    weapons.installNative(data);
    weapons.inventory.give(22, 20);
    weapons.aiming = true;
    const reloading = scenario === 'reload';
    if (reloading) {
      weapons.inventory.ammo.get(22)!.clip = 1;
      expect(weapons.fire(camera)).toBe(true);
      weapons.tick(weapons.inventory.cooldown + 1 / 60);
      expect(weapons.inventory.reloading).toBeGreaterThan(0);
      expect(weapons.fire(camera, Math.PI / 2)).toBe(false);
      expect(swing).not.toHaveBeenCalled();
      weapons.tick(weapons.inventory.reloading + 1 / 60);
    }
    weapons.fireHeld = scenario === 'held trigger';
    expect(weapons.fire(camera, Math.PI / 2)).toBe(true);
    expect(swing).toHaveBeenCalledOnce();
    expect(weapons.inventory.shots).toBe(reloading ? 1 : 0);
    sim.player.heading = Math.PI / 2;
    if (scenario === 'wall') sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.05, 2, 2).setTranslation(.4, 1, 0));
    if (scenario === 'out of reach') {
      position.y = 3;
      feet.y = 2.1;
      body.setTranslation(position, true);
      body.setNextKinematicTranslation(position);
    }
    sim.world.step();
    const duck = scenario === 'duck before contact';
    if (duck) {
      expect(swing).toHaveBeenCalledWith(false);
      sim.player.crouched = true;
    }
    weapons.tick(.25);
    const pedHits = damageCollider.mock.calls.filter(([handle]) => handle === collider.handle);
    const contact = scenario === 'open' || scenario === 'held trigger' || reloading || duck;
    expect(pedHits).toHaveLength(contact ? 1 : 0);
    if (contact) expect(guard).toHaveBeenCalledWith(collider.handle, 'PISTOL_WHIP', duck ? 1 : 0, 22);
    else expect(guard).not.toHaveBeenCalled();
    if (scenario === 'held trigger') {
      weapons.tick(.25);
      expect(weapons.fire(camera, Math.PI / 2)).toBe(true);
      expect(weapons.inventory.shots).toBe(1);
      expect(swing).toHaveBeenCalledOnce();
    }
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test.each(['open', 'wall', 'above', 'behind'] as const)('NPC punches use hit-frame contact (%s)', scenario => {
  const sim = new Simulation();
  const crowd = Object.assign(Object.create(WorldPedestrians.prototype), { sim, meleeRandom: () => .25 }) as any;
  const attacker = {
    actor: { player: { position: { ...origin }, heading: 0 } },
    meleeCooldown: 0,
    headingChange: 7.5,
    view: { playMeleeReaction: vi.fn(), reactionDuration: () => 1 },
  };
  const target = { x: 0, y: 0, z: 1.2 };
  const hit = vi.fn();
  try {
    sim.world.step();
    const step = () => crowd.stepFight(attacker, 'UNARMED', ['jab', 'cross', 'hook', 'stomp'], { position: target, body: sim.playerBody, reachable: true }, 1 / 60, 0, hit);
    step();
    if (scenario === 'wall') {
      sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, .08).setTranslation(0, 1, .6));
      sim.world.step();
    }
    if (scenario === 'above') target.y = 2.4;
    for (let frame = 0; frame < 8; frame++) step();
    if (scenario === 'behind') target.z = -1.2;
    for (let frame = 0; frame < 3; frame++) step();
    expect(hit).toHaveBeenCalledTimes(scenario === 'open' ? 1 : 0);
  } finally {
    sim.dispose();
  }
});

test('a ground strike also hits each overlapping object once and ignores objects in the extended ped probe', () => {
  const sim = new Simulation(), impacts = vi.fn(), sound = vi.fn(), noise = vi.fn();
  const downed = {handle: 123, position: {x: 0, y: 0, z: .8}, angle: 0, dead: false};
  const target = {damageCollider: impacts, targets: () => [], frighten() {}, groundMeleeTarget: () => downed,
    meleePedContacts: () => [{handle: downed.handle, point: downed.position}]};
  const weapons = new WeaponSystem(sim, () => target, () => undefined);
  const props = new Set<number>(), struck: number[] = [];
  try {
    sim.player.position = {...origin};
    sim.player.heading = 0;
    const [probe, extended] = meleeStrikeProbes(origin, 0, NATIVE_MELEE_COMBOS.BBALLBAT.ground);
    for (const {x, z} of [{x: -.2, z: probe.z}, {x: .2, z: probe.z}, extended]) {
      const body = sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, probe.y, z));
      for (const radius of [.08, .1]) props.add(sim.world.createCollider(RAPIER.ColliderDesc.ball(radius), body).handle);
    }
    sim.world.step();
    weapons.installNative(data);
    weapons.inventory.give(5, 1);
    weapons.inventory.select(5);
    weapons.onSound = sound;
    weapons.onMeleeNoise = noise;
    weapons.isMeleeObject = handle => props.has(handle);
    weapons.onMeleeObject = ({collider, normal}, base, weapon) => {
      const body = collider.parent()!, x = body.translation().x;
      expect([base, weapon]).toEqual([25, 5]);
      expect(x * normal.x).toBeLessThan(0);
      struck.push(body.handle);
      sim.world.removeRigidBody(body);
      return true;
    };
    expect(weapons.fire(camera)).toBe(true);
    for (let i = 0; i < 40; i++) weapons.tick(1/60);
    expect(impacts).toHaveBeenCalledOnce();
    expect(impacts.mock.calls[0].slice(0, 2)).toEqual([123, 25]);
    expect(struck).toHaveLength(2);
    expect(new Set(struck).size).toBe(2);
    expect(sound.mock.calls.filter(call => call[0] === 'impact' && call[3] === 'object')).toHaveLength(2);
    expect(noise.mock.calls.map(call => call[0])).toEqual([55]);
  } finally {
    weapons.dispose();
    sim.dispose();
  }
});

test('object strikes respect the five-unit origin cutoff, sensors and the sixteen-object scan limit', () => {
  const sim = new Simulation();
  try {
    const props = new Set<number>();
    const add = (x: number, sensor=false) => {
      const body = sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,0,0));
      props.add(sim.world.createCollider(RAPIER.ColliderDesc.ball(.1).setTranslation(.25-x,0,0).setSensor(sensor), body).handle);
    };
    const count = () => {
      sim.world.step();
      return meleeObjectContacts(sim.world, origin, .4, handle => props.has(handle)).length;
    };
    add(5); add(0,true); add(4.99);
    expect(count()).toBe(1);
    for(let i=0;i<25;i++)add(i/10);
    expect(count()).toBe(16);
  } finally {sim.dispose();}
});
