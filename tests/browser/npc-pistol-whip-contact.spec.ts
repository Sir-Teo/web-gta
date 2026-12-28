import { expect, test } from '@playwright/test';
import { endStoryMission } from './freeRoam';

for (const wall of [false, true]) test(`an NPC pistol whip ${wall ? 'cannot hurt CJ through a wall' : 'hits CJ in the open'}`, async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.waitForFunction(() => {
    const g = (window as any).__game;
    return g.sim.player.grounded && !g.state().terrainHold && g.render().nativeCharacter?.hasHitSpheres;
  });
  const guard = await page.evaluate(() => {
    const g = (window as any).__game, m = g.missionForProfiling(), p = g.sim.player.position;
    return m.peds.create(4, 'MALE01', { x: p.x + 2, y: -p.z, z: p.y });
  });
  await page.waitForFunction(id => !!(window as any).__game.missionForProfiling().peds.entity(id)?.actor, guard);
  await page.evaluate(id => (window as any).__game.missionForProfiling().runtime.world.givePedWeapon(id, 22, 30), guard);
  await page.waitForFunction(id => {
    const p = (window as any).__game.missionForProfiling().peds.entity(id);
    return p?.weapon?.info.type === 22 && p.view.hasReaction('gun_butt') && !p.collisionWait;
  }, guard);

  const before = await page.evaluate(async ({ guard, wall }) => {
    const dep = '/tests/fixtures/native-render-dependencies.ts', { RAPIER } = await import(/* @vite-ignore */ dep);
    const g = (window as any).__game, m = g.missionForProfiling(), w = m.runtime.world;
    const crowd = g.pedestrians(), ped = m.peds.entity(guard), cj = g.sim.player;
    const feet = { ...cj.position, z: cj.position.z - .9 };
    g.turnPlayer(Math.PI);
    cj.armour = 0;
    w.freezePedPosition(guard, true);
    crowd.placeScriptedPed(ped, { ...feet, groundPending: false });
    ped.actor.player.heading = 0;
    const sounds = crowd.soundEvents, post = sounds.postQuiet, levels: number[] = [];
    const step = crowd.stepNpcPistolWhip, contact = crowd.npcStrikeContact;
    let touched: boolean | undefined;
    sounds.postQuiet = function (event: any) {
      if (event.source === ped) levels.push(event.level);
      return post.call(this, event);
    };
    crowd.npcStrikeContact = function (attacker: any, target: any, ...args: any[]) {
      const hit = contact.call(this, attacker, target, ...args);
      if (attacker === ped && target.body === g.sim.playerBody) touched = hit;
      return hit;
    };
    crowd.stepNpcPistolWhip = function (attacker: any, dt: number) {
      if (attacker !== ped) return step.call(this, attacker, dt);
      const whip = ped.pistolWhip, time = whip.time;
      // Let the AI start the swing against an unobstructed target. Add a solid
      // panel between the capsules during windup, before frame 7 of melee.dat.
      if (wall && time === 0) g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1, 1.5, .03)
        .setTranslation(feet.x, feet.y + 1, feet.z + .45));
      const result = step.call(this, attacker, dt);
      if (whip.struck) {
        const impact = { time, end: whip.time, clip: ped.view.reactionName, touched, levels, health: cj.health,
          ammo: w.pedWeaponAmmo(guard, 22), distance: Math.hypot(cj.position.x - feet.x, cj.position.z - feet.z),
          faults: g.state().subsystemFaults };
        // The host consumes CJ's damage events between the crowd's two physics hooks.
        const after = crowd.afterStep;
        crowd.afterStep = function (...args: any[]) {
          crowd.afterStep = after;
          const view = g.render().nativeCharacter;
          g.pistolImpact = { ...impact, reaction: view.reactionName, tracksGuard: view.hitAttacker === ped.collider.handle };
          return after.apply(this, args);
        };
        crowd.stepNpcPistolWhip = step;
        crowd.npcStrikeContact = contact;
        sounds.postQuiet = post;
      }
      return result;
    };
    w.givePedScriptedTask(guard, { kind: 'killPedOnFoot', target: 1, time: -1, flags: 0,
      actionDelay: 0, actionChance: 0, mustBeOnFoot: true }, 0x05be);
    return cj.health;
  }, { guard, wall });
  const impact = await page.waitForFunction(() => (window as any).__game.pistolImpact, undefined, { timeout: 10000 });
  const hit = await impact.jsonValue();
  console.log('NPC pistol whip', JSON.stringify({ wall, before, hit }));
  expect(hit).toMatchObject({ clip: 'gun_butt', touched: !wall, levels: wall ? [] : [55], ammo: 30, faults: [] });
  expect(hit.time).toBeLessThan(7 / 30);
  expect(hit.end).toBeGreaterThanOrEqual(7 / 30);
  expect(hit.distance).toBeCloseTo(.9, 1);
  if (wall) expect(hit.health).toBe(before);
  else {
    expect(hit.health).toBeCloseTo(before - 3.3, 4);
    expect(hit).toMatchObject({ reaction: 'hita_2', tracksGuard: true });
  }
});
