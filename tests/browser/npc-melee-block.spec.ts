import { expect, test } from '@playwright/test';
import { endStoryMission } from './freeRoam';

for (const guard of [true, false]) test(`a scripted boxer ${guard ? 'blocks' : 'takes'} CJ’s frontal punch`, async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.waitForFunction(() => {
    const g = (window as any).__game;
    return g.sim.player.grounded && !g.state().terrainHold && g.state().weapons.ready;
  });
  const boxer = await page.evaluate(() => {
    const g = (window as any).__game, p = g.sim.player.position;
    return g.missionForProfiling().peds.create(4, 'MALE01', { x: p.x + 2, y: -p.z, z: p.y });
  });
  await page.waitForFunction(id => {
    const p = (window as any).__game.missionForProfiling().peds.entity(id);
    return p?.alpha > 240 && p.view.hasHitSpheres && !p.collisionWait;
  }, boxer);
  await page.evaluate(id => {
    const w = (window as any).__game.missionForProfiling().runtime.world;
    w.freezePedPosition(id, true);
    w.givePedMeleeAttack(id, 5, 6);
    w.setPedShootRate(id, 40);
  }, boxer);
  await page.waitForFunction(id => {
    const view = (window as any).__game.missionForProfiling().peds.entity(id).view;
    return view.hasReaction('fightb_3') && view.hasReaction('fightb_block');
  }, boxer);

  await page.mouse.move(700, 450);
  const start = await page.evaluate(({ boxer, guard }) => {
    const g = (window as any).__game, m = g.missionForProfiling(), w = m.runtime.world, ped = m.peds.entity(boxer);
    const player = g.sim.player, crowd = g.pedestrians(), weapons = g.weapons();
    g.turnPlayer(Math.PI);
    w.setTimeScale(.25);
    w.freezePedPosition(boxer, false);
    const feet = { ...player.position, z: player.position.z - .95 }, center = { ...feet, y: feet.y + .9 };
    Object.assign(ped.actor.player, { position: feet, previous: { ...feet }, heading: 0 });
    ped.body.setTranslation(center, true);
    ped.body.setNextKinematicTranslation(center);

    // Same initial attack delay and opener in both cases. Only the defensive roll differs.
    let samples = 0;
    crowd.meleeControlRandom = () => samples++ === 0 || !guard ? .8 : .005;
    crowd.meleeRandom = () => .95;

    // Observe the actual sphere contacts before FightHitPed can change the pose.
    const contacts = crowd.meleePedContacts, noise = weapons.onMeleeNoise, resolve = weapons.resolveStrike;
    const levels: number[] = [];
    let impact: object | undefined;
    weapons.onMeleeNoise = function (level: number, ...args: any[]) {
      levels.push(level);
      return noise?.call(this, level, ...args);
    };
    crowd.meleePedContacts = function (...args: any[]) {
      const hits = contacts.apply(this, args), p = ped.actor.player, pose = ped.view.meleeReaction;
      impact = { onlyBoxer: hits.length === 1 && hits[0].handle === ped.collider.handle, health: ped.health,
        forward: (player.position.x - p.position.x) * Math.sin(p.heading) + (player.position.z - p.position.z) * Math.cos(p.heading),
        order: ped.order?.kind, idle: ped.view.fightIdleName, clip: pose?.name, paused: pose?.stopped, time: pose?.time };
      return hits;
    };
    weapons.resolveStrike = function (strike: any) {
      const result = resolve.call(this, strike);
      g.boxerImpact = { ...impact, combo: strike.combo, move: strike.move, levels, after: ped.health,
        afterClip: ped.view.reactionName, resumed: ped.view.meleeReaction?.stopped === false, faults: g.state().subsystemFaults };
      weapons.resolveStrike = resolve;
      weapons.onMeleeNoise = noise;
      crowd.meleePedContacts = contacts;
      return result;
    };
    w.givePedScriptedTask(boxer, { kind: 'killPedOnFoot', target: 1, time: -1, flags: 0,
      actionDelay: 0, actionChance: 0, mustBeOnFoot: true }, 0x05be);
    return g.gameTimeMs();
  }, { boxer, guard });

  // CJ's jab lands another 5/30 s after the press, past the 6/30 s guard mark.
  await page.waitForFunction(t => (window as any).__game.gameTimeMs() - t >= 110, start);
  await page.mouse.click(700, 450);
  const hit = await (await page.waitForFunction(() => (window as any).__game.boxerImpact, undefined, { timeout: 10000 })).jsonValue();
  expect(hit).toMatchObject({ onlyBoxer: true, idle: 'fightb_idle', order: 'killPed', combo: 'UNARMED', move: 0, faults: [] });
  expect(hit.forward).toBeGreaterThan(.3);
  if (guard) {
    expect(hit).toMatchObject({ clip: 'fightb_block', paused: true, afterClip: 'fightb_block', resumed: true, after: hit.health, levels: [] });
    expect(hit.time).toBeCloseTo(.2, 3);
  } else {
    expect(hit.after).toBeLessThan(hit.health);
    expect(hit.levels).toEqual([55]);
  }
});
