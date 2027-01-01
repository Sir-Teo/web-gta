// Start with the exported Management Issues save. The first visit moves
// the contact. Only the return visit on Grove Street can earn a pass.
import { appendFileSync } from 'node:fs';
import { replayFromHouse } from './ryder-replay.mjs';
import { visitBurgerShot, returnToGrove } from './og-loc-travel.mjs';

async function loc(page) {
  return page.evaluate(() => {
    const r = window.__game.missionForProfiling().runtime;
    return {
      stage: r.globals.getInt32(455 * 4, true),
      invited: r.globals.getInt32(1939 * 4, true),
      party: [474, 475, 476].map((i) => r.globals.getFloat32(i * 4, true)),
    };
  });
}

await replayFromHouse(
  {
    passes: 23,
    last: 'STRAP_3',
    bindings: { log: 'party', localStage: 80, coords: [471, 472, 473] },
  },
  async (context) => {
    const { page, before, walk, until, watch, walkStep, saveRyderProgress, input, read } = context;
    if (before.respect !== 134 || before.wanted || (await loc(page)).stage !== 3)
      throw Error('Expected the final OG Loc contact');
    await visitBurgerShot(context);
    await watch(
      'MUSIC5',
      'invitation',
      'strap4a',
      2,
      736,
      49500,
      (s) => s.scene === 'strap4a' && s.time >= 50000,
    );
    const invitation = await until(
      'invited',
      (s) => !s.mission && s.control && !s.fade && !s.scene,
      undefined,
      35000,
    );
    const { stage, invited, party } = await loc(page);
    if (
      stage !== 4 ||
      !invited ||
      invitation.passes !== before.passes ||
      invitation.respect !== before.respect ||
      invitation.last !== before.last
    )
      throw Error('The invitation should only move the contact');
    // The shopfront projects into the return path at X 795.
    await walk('step-out', [792, -1628.25], 0.45);
    await walk('outside-counter', [800, -1628.25], 0.85, true);
    await walk('parking', [811, -1636], 1.1, true, true);
    await returnToGrove(context, true);
    // STRAP accepts 20:00 through 05:59. Wait on the street outside the trigger.
    const night = await until(
      'night',
      (s) => s.clockMinutes >= 1200 || s.clockMinutes < 360,
      undefined,
      870000,
    );
    // An incoming call on the drive home can still own the mission
    // flag when CJ reaches Grove Street. Answer before crossing the road.
    if (night.help === 'ANSWER' && night.labels.includes('Action')) {
      await input.tap('Action');
      await until('phone-start', (s) => s.help !== 'ANSWER' && !!s.brief);
      await until(
        'hang-up',
        (s) => !s.brief && s.control && s.labels.includes('Sprint') && !s.busy,
        undefined,
        125000,
      );
    }
    await walk('across', [2487, -1658], 1, true, true);
    await until(
      'party',
      (s) => s.mission === 'MUSIC5',
      (s) => walkStep(s, party, 0.75),
      26000,
    );
    await watch('MUSIC5', 'inside', 'strp4b1', 10, 737, 26500, (s) => s.scene === 'strp4b2');
    await watch(
      'MUSIC5',
      'street',
      'strp4b2',
      9,
      738,
      29000,
      (s) => s.control && !s.fade && !s.scene && s.ground,
    );
    await defend(context);
    if (await page.evaluate(() => window.__game.weapons().aiming)) await input.tap('Aim');
    const validate = async (s) => {
      if (
        s.passes !== 24 ||
        s.respect !== 144 ||
        s.last !== 'STRAP_4' ||
        s.wanted ||
        (await loc(page)).stage !== 5
      )
        throw Error('Unexpected end of House Party');
    };
    const end = await read('complete');
    await validate(end);
    if (process.argv.includes('--save')) {
      await walk('street-home', [2495, -1675], 1, true, true);
      await saveRyderProgress('after-party.json', end, validate);
    }
  },
);
async function defend(context) {
  const { page, input, until, shot, wait, walkStep, dir } = context;
  const observe = async () => {
    const s = await page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        t = r.active.find((a) => a.thread.name === 'MUSIC5')?.thread;
      if (!t) return;
      const n = (i) => t.locals.getInt32(i * 4, true);
      const sweet = r.globals.getInt32(524, true);
      const ally = w.pedExists(sweet) ? { ...w.pedPosition(sweet), hp: w.pedHealth(sweet) } : null;
      const p = w.pedPosition(1),
        enemies = [];
      for (let i = 47; i <= 58; i++) {
        const h = n(i);
        if (h <= 1 || !w.pedExists(h)) continue;
        const hp = w.pedHealth(h);
        if (hp <= 0) continue;
        const e = m.peds.entity(h),
          a = w.pedPosition(h),
          head = e?.view?.bonePosition(5);
        const aim = head ? [head.x, -head.z, head.y] : [a.x, a.y, a.z + 0.5],
          dx = aim[0] - p.x,
          dy = aim[1] - p.y,
          dz = aim[2] - p.z - 0.55,
          d = Math.hypot(dx, dy, dz);
        const ray = g.sim.world.castRay(
          new g.RAPIER.Ray({ x: p.x, y: p.z + 0.55, z: -p.y }, { x: dx / d, y: dz / d, z: -dy / d }),
          d,
          true,
          g.RAPIER.QueryFilterFlags.ONLY_FIXED,
        );
        // MUSIC5 sets ONLY_DAMAGED_BY_PLAYER twice on Sweet. He runs
        // through the southern lane during the last attack. Leave room
        // for movement and the shoulder camera offset. A missed round
        // can reach him behind the target, too.
        const along = ally ? ((ally.x - p.x) * dx + (ally.y - p.y) * dy) / (dx * dx + dy * dy) : 0;
        const crossing =
          ally &&
          along > 0 &&
          p.z + 0.55 + along * dz < ally.z + 1.4 &&
          Math.hypot(p.x + along * dx - ally.x, p.y + along * dy - ally.y) < (n(80) === 3 ? 3 : 1.2);
        enemies.push({
          i,
          h,
          hp,
          seated: !!w.pedVehicle(h),
          ...a,
          d,
          aim,
          clear: !ray && !crossing,
          crossing: !!crossing,
          order: e?.order?.kind,
          firing: e?.firingWeapon,
        });
      }
      const weapons = g.weapons();
      return {
        ms: g.gameTimeMs(),
        stage: n(80),
        sub: n(81),
        p,
        health: g.sim.player.health,
        sweet: ally,
        aim: weapons.aiming,
        ammo: weapons.inventory.snapshot(),
        enemies: enemies.sort((a, b) => a.d - b.d),
      };
    });
    if (s) appendFileSync(dir + '/fight.jsonl', JSON.stringify(s) + '\n');
    return s;
  };
  let shotNo = 0,
    phase,
    last = 0,
    prior,
    repeat = 0;
  const skip = new Map();
  const result = await until(
    'defend',
    (s) => s.last === 'STRAP_4' && !s.mission && s.control,
    async (s) => {
      if (!s.mission) throw Error('House Party ended before the pass: ' + s.brief);
      if (!s.control || s.fade || s.loading || s.scene) return input.drive([], false);
      const a = await observe();
      if (!a) return;
      if (phase !== a.stage || s.ms - last > 3000) {
        phase = a.stage;
        last = s.ms;
        console.log(
          'defending',
          s.ms,
          a.stage,
          a.sub,
          s.hp,
          s.weapon,
          JSON.stringify(a.enemies.map((t) => [t.i, Math.round(t.d), Math.round(t.hp), t.clear])),
        );
        await shot('phase-' + phase);
      }
      if (a.ammo.id !== 31 && a.enemies.length && s.labels.includes('Aim')) {
        if (a.aim) {
          await input.tap('Aim');
          await wait(140);
          return;
        }
        await page.locator('.weapon-slot').tap({ timeout: 1800 });
        await wait(260);
        return;
      }
      // MUSIC5 at 1037608 sends attacker 58 into Sweet's path.
      const visible = a.enemies.filter((e) => e.clear && e.d < 40 && (skip.get(e.h) ?? 0) < s.ms);
      const target = (a.stage === 3 && visible.find((e) => e.i === 58)) || visible[0];
      if (!target) {
        if (a.aim) {
          await input.tap('Aim');
          await wait(140);
          return;
        }
        const close = a.enemies[0];
        if (close?.crossing && a.stage === 1) return walkStep(s, [2468, -1661], 0.3, true);
        if (close?.crossing && a.stage === 3) {
          const flank = s.p.x < 2485 ? [2491, -1672] : [2494, -1676];
          return walkStep(s, flank, 0.3, true);
        }
        if (close && a.stage === 2 && !close.clear) {
          // A steep shot from beside the cars can hit the parapet.
          // Back away from the bridge until the head clears it.
          return walkStep(s, [2471, -1657], 0.3, true);
        }
        if (close && close.d > 28 && !close.seated && a.stage === 3)
          return walkStep(s, [2480, -1671], 0.3, true);
        return input.drive([], false);
      }
      if (!s.labels.includes('Fire')) return;
      await input.drive([], false);
      if (!a.aim) {
        if (s.labels.includes('Aim')) await input.tap('Aim');
        await wait(225);
        return;
      }
      const key = target.h + '-' + target.hp;
      repeat = prior === key ? repeat + 1 : 0;
      prior = key;
      if (repeat > 1) {
        skip.set(target.h, s.ms + 2200);
        repeat = 0;
        return;
      }
      for (let i = 0; i < 4; i++) {
        const b = (await observe())?.enemies.find((e) => e.h === target.h);
        if (!b?.clear) return;
        if (await input.aimAt(b.aim, 0.012)) break;
      }
      console.log('shot', target.i, target.hp, Math.round(target.d), s.hp, s.weapon);
      await input.hold('Fire', async () => {
        for (let k = 0; k < 5; k++) {
          await wait(100);
          if (!(await observe())?.enemies.some((e) => e.h === target.h && e.clear)) break;
        }
      });
      if (++shotNo % 3 === 1) await shot('fire-' + shotNo);
    },
    205000,
  );
  console.log('result', JSON.stringify(result));
}
