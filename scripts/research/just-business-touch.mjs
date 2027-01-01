// Start outside after loading the Johnson house save from Wrong Side of the Tracks.
import { appendFileSync, writeFileSync } from 'node:fs';
import { replayFromHouse, walkToSmoke } from './ryder-replay.mjs';

await replayFromHouse(
  {
    passes: 21,
    last: 'SMOKE_3',
    bindings: {
      log: 'business',
      vehicle: 34,
      passenger: 130,
      globalPassenger: true,
      localStage: 90,
      coords: [],
    },
  },
  async (context) => {
    const { page, before, watch, drive, board, dist, dir } = context;
    const stage = () =>
      page.evaluate(() => window.__game.missionForProfiling().runtime.globals.getInt32(454 * 4, true));
    if ((await stage()) !== 3 || before.respect !== 119 || before.wanted)
      throw Error('Unexpected campaign at Smoke’s house');
    await walkToSmoke(context, 'DRUGS1');
    const car = await watch(
      'DRUGS1',
      'car',
      'smoke4a',
      3,
      728,
      20000,
      (s) => s.target && s.ride === s.target.id && s.passenger === s.ride && s.control && !s.fade && !s.scene,
    );
    if (car.skipped || car.passengerHealth !== 500 || dist(car, [2058.86, -1694.61]) > 4)
      throw Error('Missing Glendale handoff');
    await board('glendale');
    const route = [
      [2082, -1695],
      [2082, -1752],
      [1942, -1752],
      [1942, -1622],
      [1934, -1612],
      [1810, -1612],
      [1776, -1607],
      [1722.568, -1597.92],
    ];
    await drive('atrium', route, (s) => !s.control && dist(s, route.at(-1)) < 10, false, true);
    writeFileSync(dir + '/fight.jsonl', '');
    await fight(context);
  },
);

// Observe both sides of the area transfer. During the arriving car shot,
// Smoke still has a seat and no walking controller. Locals 42–48 and
// 51–54 are indoors, 49–50 and 55–59 are on the plaza.
async function fight(context) {
  const { page, dir, until } = context;
  const observe = async () => {
    const state = await page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        t = r.active.find((a) => a.thread.name === 'DRUGS1')?.thread;
      if (!t) return;
      const local = (i) => t.locals.getInt32(i * 4, true),
        global = (i) => r.globals.getInt32(i * 4, true),
        p = w.pedPosition(1),
        R = g.RAPIER;
      const actor = (i) => {
        const h = i === 130 ? global(i) : local(i);
        if (h <= 1 || !w.pedExists(h)) return;
        const e = m.peds.entity(h),
          b = e?.view?.bonePosition(3),
          a = w.pedPosition(h);
        const torso = b ? [b.x, -b.z, b.y] : [a.x, a.y, a.z + 0.25];
        const [x, y, z] = torso,
          d = [x - p.x, y - p.y, z - p.z - 0.3],
          length = Math.hypot(...d);
        const ray = (x, y, z, dx, dy, dz, l) =>
          g.sim.world.castRay(
            new R.Ray({ x, y: z, z: -y }, { x: dx, y: dz, z: -dy }),
            l,
            true,
            R.QueryFilterFlags.ONLY_FIXED,
          );
        const floor = ray(a.x, a.y, a.z + 0.4, 0, 0, -1, 20);
        const head = e?.view?.bonePosition(5),
          gun = e?.gunState,
          source = e?.lastDamagedBy?.ped;
        return {
          i,
          h,
          id: e?.id,
          source: e?.lastDamagedBy?.player ? 'player' : source?.id,
          weapon: e?.lastWeaponDamage,
          head: head && [head.x, -head.z, head.y],
          rounds: gun?.rounds,
          rate: e?.shootingRate,
          accuracy: e?.gunAccuracy,
          firing: e?.firingWeapon,
          duck: e?.actor?.player?.crouched,
          ...a,
          hp: w.pedHealth(h),
          order: e?.order?.kind,
          ground: e?.actor?.player?.grounded,
          area: w.pedAreaCode(h),
          outside: e?.outsideArea,
          waiting: !!e?.collisionWait,
          torso,
          length,
          clear: length > 0.1 && !ray(p.x, p.y, p.z + 0.3, ...d.map((v) => v / length), length),
          floor: floor && a.z + 0.4 - floor.timeOfImpact,
        };
      };
      return {
        ms: g.gameTimeMs(),
        p,
        hp: g.sim.player.health,
        stage: global(6898),
        area: r.game.currentArea,
        step: local(90),
        dead: local(124),
        bullet: g.state().lastBulletLine,
        inventory: g.weapons().inventory.snapshot(),
        aim: g.weapons().aiming,
        weapon: g.weapons().inventory.selected,
        smoke: actor(130),
        guards: [42, 43, 44, 45, 46, 47, 48, 51, 52, 53, 54, 49, 50, 55, 56, 57, 58, 59]
          .map(actor)
          .filter(Boolean),
      };
    });
    if (state) appendFileSync(dir + '/fight.jsonl', JSON.stringify(state) + '\n');
    return state;
  };
  let last = -1000;
  await until(
    'interior',
    (s) => s.area === 18 && s.control && !s.fade && s.ground && !s.scene,
    async (s) => {
      if (s.ms > last + 300) {
        last = s.ms;
        await observe();
      }
    },
    145000,
  );
  const start = await observe();
  if (!start || start.guards.length !== 11 || start.step !== 11 || !start.smoke)
    throw Error('Incomplete atrium handoff');
  console.log(
    'interior guards',
    start.guards.map((e) => [e.i, e.z]),
  );

  await clearGuards(context, observe);
}
async function clearGuards(context, observe) {
  const { until, shot, walkStep, dist, page, input, wait } = context;
  let fire = 0,
    next = 0,
    log = 0,
    skip = new Map(),
    prior,
    repeat = 0;
  const interior = [
    [1725.5, -1645],
    [1725.5, -1654],
    [1714, -1654],
    [1706, -1659],
    [1701, -1667],
  ];
  const exterior = [
    [1689, -1668],
    [1679, -1669],
    [1665, -1672],
    [1666, -1685],
  ];
  let i = 0,
    j = 0,
    exited = false,
    flank = false;
  await until(
    'combat',
    (s) => {
      if (!s.mission) throw Error('mission ended: ' + s.brief);
      return s.ride || s.missionStage > 11;
    },
    async (s) => {
      const a = await observe();
      if (!a || !s.control || s.fade || s.scene || s.loading) return input.drive([], false);
      const outside = s.area === 0;
      if (outside && !exited) {
        exited = true;
        await shot('plaza');
      }
      if (!outside && (s.p.z < 19 || a.guards.some((e) => e.hp > 0 && e.z < 19)))
        throw Error('Lost the atrium floor at ' + s.ms);
      if (s.ms > log) {
        console.log(
          'foes',
          s.ms,
          a.stage,
          a.dead,
          s.hp,
          a.smoke?.hp,
          a.weapon,
          a.aim,
          a.guards
            .filter((e) => e.hp > 0)
            .map((e) => e.i + ':' + e.hp + (e.clear ? '' : '#') + '@' + e.z.toFixed(1))
            .join(','),
        );
        log = s.ms + 900;
      }
      // Step past Smoke before shooting west across the plaza. Firing
      // from the doorway can catch him as he crosses the player's sight.
      if (outside && !flank) {
        if (s.p.x > 1688.5) return walkStep(s, [1686, -1665.9], 0.4, true);
        await input.drive([], false);
        flank = true;
        await shot('flank');
        return;
      }
      if (a.weapon !== 31 && a.guards.some((e) => e.hp > 0) && s.labels.includes('Aim') && s.ms > next) {
        if (a.aim) await input.tap('Aim');
        await page.locator('.weapon-slot').tap({ timeout: 1800 });
        next = s.ms + 240;
        return;
      }
      if (s.ms < next) return;
      // Guard 59 fires an MP5 at Smoke. Clear the other visible MP5s
      // before turning back to the pistol at 50.
      const enemy = a.guards
        .filter((e) => e.hp > 0 && e.clear && e.z > 17 && (skip.get(e.i) ?? 0) < s.ms)
        .sort((a, b) => {
          const score = (e) =>
            e.length +
            (outside ? (e.i === 59 ? -52 : e.i === 50 ? 29 : e.i >= 55 && e.i !== 56 ? -22 : 0) : 0);
          return score(a) - score(b);
        })[0];
      if (enemy && s.labels.includes('Fire')) {
        await input.drive([], false);
        if (!a.aim) {
          await input.tap('Aim');
          await wait(245);
          return;
        }
        const key = enemy.i + '-' + enemy.hp;
        if (prior === key) repeat++;
        else repeat = 0;
        prior = key;
        if (repeat >= 2) {
          skip.set(enemy.i, s.ms + 2600);
          repeat = 0;
          return;
        }
        for (let n = 0; n < 4; n++) {
          const b = (await observe())?.guards.find((e) => e.i === enemy.i);
          if (!b || b.hp <= 0) return;
          if (await input.aimAt(b.head ?? b.torso, 0.013)) break;
        }
        console.log('fire', s.ms, enemy.i, enemy.hp, enemy.length);
        await input.hold('Fire', async () => {
          for (let k = 0; k < 5; k++) {
            await wait(105);
            const now = await observe();
            if (
              !now ||
              (now.smoke?.weapon === 31 && now.smoke.hp < a.smoke.hp) ||
              !now.guards.some((e) => e.i === enemy.i && e.hp > 0)
            )
              break;
          }
        });
        await shot('sight-' + fire++);
        return;
      }
      if (a.aim) {
        await input.tap('Aim');
        await wait(120);
        return;
      }
      if (outside) {
        if (j < exterior.length - 1 && dist(s, exterior[j]) < 1.2) j++;
        await walkStep(s, exterior[j], 0.5, true);
      } else {
        if (i < interior.length - 1 && dist(s, interior[i]) < 1.2) i++;
        await walkStep(s, interior[i], 0.5, true);
      }
    },
    140000,
  );
  if (!exited || !flank) throw Error('Missing the plaza fight');
  await passenger(context);
}

async function passenger(context) {
  const { page, dir, until, input, shot, wait } = context;
  let next = 0,
    startShots,
    fired = false;
  const recordings = new Set();
  writeFileSync(dir + '/passenger.jsonl', '');
  const seated = await until(
    'bf400',
    (s) => s.ride && s.control && s.missionStage >= 19,
    async (s) => {
      if (s.mission !== 'DRUGS1') throw Error('Lost Smoke before the bike');
      if (s.ms > next) {
        next = s.ms + 2500;
        await shot('start-' + s.ms);
      }
    },
    95000,
  );
  if (seated.passenger !== seated.ride || seated.weapon !== 28) throw Error('Missing bike handoff');
  const snapshot = () =>
    page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        t = r.active.find((a) => a.thread.name === 'DRUGS1')?.thread;
      if (!t) return;
      const p = w.pedPosition(1),
        bike = w.pedVehicle(1),
        l = (i) => t.locals.getInt32(i * 4, true);
      const foes = Array.from({ length: 18 }, (_, n) => n + 42)
        .flatMap((i) => {
          const h = l(i);
          if (h <= 1 || !w.pedExists(h) || !(w.pedHealth(h) > 0)) return [];
          const a = w.pedPosition(h),
            e = m.peds.entity(h);
          if (!e?.rider || e.car.disposed) return [];
          // Mirror the script seat keys used by VehicleOccupants.
          const key = 'script:' + e.car.car.body.handle + ':';
          const b =
            g.occupants().boneOf(key + e.seat, 3) ??
            (e.seat !== 'driver' ? g.occupants().boneOf(key + 'pillion', 3) : null);
          const ride = w.pedVehicle(h),
            d = Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z);
          return ride && ride !== bike && b && d < 73
            ? [{ i, h, d, ride, hp: w.pedHealth(h), point: [b.x, -b.z, b.y] }]
            : [];
        })
        .sort((a, b) => a.d - b.d);
      return {
        gate: l(281),
        step: l(280),
        ms: g.gameTimeMs(),
        p,
        bike,
        foes,
        weapon: g.weapons().inventory.snapshot(),
        aim: g.render().passengerAim,
        play: r.game.vehicleRecordings.playbacks.filter(Boolean).map((p) => [p.fileNumber, p.runningTime]),
        faults: g.state().subsystemFaults,
      };
    });
  await until(
    'finale',
    (s) => {
      if (s.mission) return false;
      if (s.passes !== 22) throw Error('Chase ended without a pass');
      return true;
    },
    async (s) => {
      const a = await snapshot();
      if (!a) return; // The script can finish between the two samples.
      if (a.faults.length) throw Error(JSON.stringify(a.faults));
      startShots ??= a.weapon.shots;
      fired ||= a.bike === seated.ride && a.aim && a.weapon.id === 28 && a.weapon.shots > startShots;
      for (const [id] of a.play) recordings.add(id);
      appendFileSync(dir + '/passenger.jsonl', JSON.stringify(a) + '\n');
      if (s.ms > next) {
        next = s.ms + 3600;
        await shot('ride-' + s.ms);
        console.log(
          'ride',
          s.ms,
          s.hp,
          s.car?.health,
          s.missionStage,
          a.aim,
          a.weapon.shots,
          a.play.map((v) => v[0]),
        );
      }
      if (!s.control || !a.aim || s.fade || !s.labels.includes('Fire')) return;
      const gate =
        a.play.some((v) => v[0] === 282) &&
        Math.hypot(a.p.x - 2631.85, a.p.y + 1482.75) < 93 &&
        a.p.y < -1482.75;
      const point = gate ? [2631.852, -1482.75, 18.109] : a.foes[0]?.point;
      if (point && (await input.aimAt(point, gate ? 0.025 : 0.049)))
        await input.hold('Fire', () => wait(590));
    },
    480000,
  );
  if (![252, 258, 272, 282].every((id) => recordings.has(id))) throw Error('Incomplete bike recordings');
  if (!fired) throw Error('CJ did not shoot from the bike');
  await home(context);
}

async function home(context) {
  const { page, until, shot, walk, saveRyderProgress } = context;
  const check = async (s) => {
    const stage = await page.evaluate(() =>
      window.__game.missionForProfiling().runtime.globals.getInt32(454 * 4, true),
    );
    if (s.last !== 'SMOKE_4' || s.passes !== 22 || s.respect !== 129 || s.wanted || stage !== 4)
      throw Error('Unexpected end of Just Business');
  };
  const passed = await until(
    'passed',
    (s) => s.control && !s.ride && s.ground && !s.loading && !s.fade && !s.mission && s.passes === 22,
  );
  console.log('result', JSON.stringify(passed));
  await check(passed);
  await shot('passed');
  if (!process.argv.includes('--save')) return;
  // Follow the southern pavement back from the bike drop-off.
  const route = [
    [2826, -1565],
    [2844, -1566],
    [2820, -1616],
    [2817, -1627],
    [2815, -1649],
    [2846, -1649],
    [2846, -1671],
    [2833, -1718],
    [2817, -1838],
    [2815, -1898],
    [2709, -1898],
    [2684, -1886],
    [2664, -1872],
    [2646, -1850],
    [2636, -1815],
    [2636, -1725],
    [2572, -1724],
    [2543, -1725],
    [2542, -1713],
    [2531, -1693],
    [2511, -1676],
    [2495, -1675],
  ];
  for (const pt of route) await walk('home-' + pt.join('_'), pt, 1.65, true, true);
  await saveRyderProgress('after-business.json', passed, check);
}
