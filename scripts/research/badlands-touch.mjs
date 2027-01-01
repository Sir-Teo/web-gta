// node scripts/research/badlands-touch.mjs PORT after-sabre.json OUTPUT
// node scripts/research/badlands-touch.mjs PORT badlands-autosave.json OUTPUT --resume
// Follow the Angel Pine handoff on the touch HUD. Live positions, weapon state
// and sight lines inform the inputs. The campaign runs without state edits.
import { appendFileSync, writeFileSync } from 'node:fs';
import { replayFromSlot, saveAtPine } from './ryder-replay.mjs';

// Both switchbacks on the ranger station trail, in uphill order.
const trail = [
  [-2350, -2212],
  [-2342, -2191],
  [-2315, -2169],
  [-2282, -2154],
  [-2256, -2137],
  [-2210, -2092],
  [-2144, -2009],
  [-2129, -1978],
  [-2100, -1896],
  [-2102, -1883],
  [-2116, -1887],
  [-2134, -1923],
  [-2158, -1982],
  [-2190, -2011],
  [-2224, -2053],
  [-2256, -2074],
  [-2322, -2098],
  [-2352, -2103],
  [-2410, -2095],
  [-2512, -2072],
  [-2566, -2072],
  [-2604, -2084],
  [-2622, -2071],
  [-2625, -2017],
  [-2652, -1957],
  [-2677, -1888],
  [-2690, -1876],
  [-2730, -1877],
  [-2758, -1864],
  [-2767, -1833],
  [-2782, -1723],
  [-2771, -1660],
  [-2766, -1610],
  [-2771, -1593],
];
const resume = process.argv[5] === '--resume';
await replayFromSlot(
  {
    resume,
    passes: resume ? 28 : 27,
    last: resume ? 'BCRASH1' : 'LA1FIN2',
    motorcycle: true,
    bindings: { log: 'chiliad', vehicle: 322, passenger: 284 },
  },
  async (ctx) => {
    if (resume) return callAndSave({ ...ctx, result: ctx.before });
    const { page, walk, until, walkStep, wait, dir } = ctx;
    writeFileSync(dir + '/ranger.jsonl', '');
    const loadout = () =>
      page.evaluate(() => {
        const inv = window.__game.weapons().inventory;
        const rounds = (id) => {
          const a = inv.ammo.get(id);
          return a ? a.clip + a.reserve : 0;
        };
        return { film: rounds(43), smg: rounds(28) };
      });
    await wait(850);
    const start = await loadout();
    await until(
      'contact',
      (s) => s.mission === 'BCRASH1',
      (s) => walkStep(s, [-2043.34, -2525.99], 0.16),
      14500,
    );
    const begin = await until(
      'witness',
      (s) => s.mission === 'BCRASH1' && s.control && s.brief === 'BCR1_03',
    );
    if ((await loadout()).film !== start.film + 30000) throw Error('Camera was not supplied');
    console.log('mission', begin.p);
    await walk('corner', [-2040, -2546], 0.8, true, true);
    await walk('behind', [-2030, -2553], 0.8, true, true);
    await walk('out', [-2032, -2563], 0.7, true, true);
    await walk('pickup', [-2038, -2562], 0.56, true, true);

    await wait(1200);
    if ((await loadout()).smg < 60) throw Error('Missed the pickup behind the trailers');
    await climb(ctx);
  },
);

async function dismount({ until, input }, label) {
  // The Exit button stays on screen throughout the dismount animation.
  // A second tap near its end can queue a fresh mount on the same bike.
  let nextTap = 0;
  await until(
    label,
    (s) => !s.ride && s.ground && s.control,
    async (s) => {
      if (!s.ride) return;
      if (s.car?.speed > 1) return input.drive(['Space'], true);
      await input.drive([], false);
      if (s.ms >= nextTap && s.labels.includes('Exit')) {
        await input.tap('Exit');
        nextTap = s.ms + 2500;
      }
    },
    16000,
  );
}

async function climb(ctx) {
  const { until, walk, walkStep, drive, dist, input, wait, read } = ctx;
  await walk('out-back', [-2031, -2562], 0.8, true);
  await walk('behind-back', [-2030, -2552], 0.7, true);
  await walk('corner-back', [-2040, -2546], 0.8, true);
  await walk('trailer', [-2046, -2528], 1, true, true);
  const bike = [-2048.75, -2521.25];
  await until(
    'parked',
    (s) => s.labels.includes('Enter') && dist(s, bike) < 2.2,
    (s) => walkStep(s, bike, 0.3),
    14000,
  );
  await input.tap('Enter');
  const rider = await until('mounted', (s) => s.car && s.ride && s.labels.includes('Gas'), undefined, 14000);
  if (rider.labels.includes('Arrows')) await input.tap('Arrows');
  console.log('mount', rider.p, rider.car, rider.labels);
  await wait(460);
  const pines = [
    [-2051, -2511],
    [-2043, -2498],
    [-2046, -2489],
    [-2192, -2373],
    [-2212, -2353],
    [-2305, -2298],
    [-2339, -2260],
    [-2347, -2240],
  ];
  await drive('climb', pines, (s) => dist(s, pines.at(-1)) < 4, false, true, rider.ride);
  const stage = () =>
    ctx.page.evaluate(() => window.__game.missionForProfiling().runtime.globals.getInt32(27860, true));
  await wait(400);
  console.log('climb', await read('begin-climb').then((s) => s.p), await stage());
  if ((await stage()) !== 0) throw Error('Missed the trailhead');

  await drive('mountain', trail, (s) => !s.control && s.p.y > -1720, false, false, rider.ride);
  console.log('ranger', await read('overlook').then((s) => s.p), await stage());
  await overlook(ctx);
}

async function overlook(ctx) {
  const { page, dir, drive, until, dist } = ctx;
  const intro = await until(
    'rangers',
    (s) => s.mission === 'BCRASH1' && s.control && !s.fade && !s.loading,
    undefined,
    39000,
  );
  console.log('briefed', intro.p, intro.weapon, intro.hp, intro.ride);
  if (intro.ride) {
    const route = [
      [-2772, -1645],
      [-2766, -1610],
      [-2775, -1590],
      [-2788, -1571],
    ];
    while (route.length > 1 && route[0][1] < intro.p.y) route.shift();
    await drive('curves', route, (s) => dist(s, route.at(-1)) < 4, false, false, intro.ride);
    await dismount(ctx, 'foot');
  }
  // BCRASH1 uses local 284 for the witness and 291–294 for the four guards.
  const observe = async () => {
    const f = await page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        n = (i) => r.missionLocals.getInt32(i * 4, true),
        p = w.pedPosition(1);
      const actors = [];
      for (const i of [284, 291, 292, 293, 294]) {
        const h = n(i);
        if (h <= 1 || !w.pedExists(h)) continue;
        const a = w.pedPosition(h),
          e = m.peds.entity(h),
          v = w.pedVehicle(h),
          head = e?.view?.bonePosition(5),
          hp = w.pedHealth(h);
        const aim = head ? [head.x, -head.z, head.y - (hp > 0 ? 0.065 : 0)] : [a.x, a.y, a.z + 0.45];
        const dx = aim[0] - p.x,
          dy = aim[1] - p.y,
          dz = aim[2] - p.z - 0.5,
          d = Math.hypot(dx, dy, dz);
        const ray = g.sim.world.castRay(
          new g.RAPIER.Ray({ x: p.x, y: p.z + 0.5, z: -p.y }, { x: dx / d, y: dz / d, z: -dy / d }),
          d,
          true,
          g.RAPIER.QueryFilterFlags.ONLY_FIXED,
        );
        actors.push({ i, h, a, hp, v, d, aim, clear: !ray || ray.timeOfImpact > d - 0.35 });
      }
      return {
        ms: g.gameTimeMs(),
        p,
        hp: g.sim.player.health,
        stage: r.globals.getInt32(27860, true),
        photos: r.game.stats.get(166),
        aiming: g.weapons().aiming,
        weapon: g.weapons().inventory.snapshot(),
        actors,
      };
    });
    appendFileSync(dir + '/ranger.jsonl', JSON.stringify(f) + '\n');
    return f;
  };
  await photograph({ ...ctx, observe });
}

async function photograph(ctx) {
  const { until, input, page, observe, shot, wait, walkStep, dist } = ctx;
  let stage = -1,
    log = 0,
    stair = 0;
  const proof = await until(
    'photo',
    (s) => s.brief === 'BCR1_17',
    async (s) => {
      if (s.mission !== 'BCRASH1') throw Error('Badlands ended before the photo');
      if (!s.control || s.fade || s.loading) return input.drive([], false);
      const f = await observe();
      if (stage !== f.stage || s.ms > log) {
        console.log(
          'trail',
          s.ms,
          f.stage,
          f.weapon.id,
          f.weapon.clip,
          f.weapon.reserve,
          f.hp,
          JSON.stringify(f.actors.map((a) => [a.i, a.hp, Math.round(a.d), a.clear, !!a.v])),
        );
        if (stage !== f.stage) await shot('stage-' + f.stage);
        stage = f.stage;
        log = s.ms + 3600;
      }
      if (f.stage === 8) return input.drive([], false);
      const mark = f.actors.find((a) => a.i === 284);
      if (!mark) throw Error('Missing subject');
      const guards = f.actors.filter((a) => a.i !== 284 && a.hp > 0).sort((a, b) => a.d - b.d);
      if (f.stage === 4 && mark.v && mark.d > 42) throw Error('The witness got away in the sedan');
      const west = s.p.x < -2826 && s.p.y > -1543;
      const target =
        mark.clear && mark.hp > 0 && mark.d < 32
          ? mark
          : guards.find((a) => a.clear && (a.d < 10 || (west && a.d < 28)));
      const photo = mark.hp <= 0 && !target;
      const move = async (pt, r, sprint = false) => {
        if (f.aiming) {
          await input.tap('Aim');
          await wait(120);
          return;
        }
        return walkStep(s, pt, r, sprint);
      };
      const choose = async (id) => {
        await input.drive([], false);
        if (s.weapon !== id) {
          if (f.aiming) await input.tap('Aim');
          else await page.locator('.weapon-slot').tap({ timeout: 1500 });
          await wait(140);
          return false;
        }
        if (!f.aiming) {
          if (s.labels.includes('Aim')) await input.tap('Aim');
          await wait(160);
          return false;
        }
        return s.labels.includes('Fire') && !f.weapon.reloading;
      };
      if (!target && !photo) {
        if (s.p.y >= -1578 && s.p.y < -1531) {
          const corner = s.p.x > -2827 ? [-2830, -1536] : [-2829, -1528];
          return move(corner, 0.6, true);
        }
        if (s.p.y >= -1531 && s.p.x < -2826) return move([-2828, -1513], 1, true);
        const pt =
          s.p.y < -1610
            ? [-2768, -1606]
            : s.p.y < -1568
              ? [-2789, -1562]
              : s.p.y < -1538
                ? [-2808, -1535]
                : [mark.a.x, mark.a.y];
        return move(pt, 1, true);
      }
      if (photo && mark.a.x > -2821.3 && s.p.x < -2821.6) {
        // A photo taken from outside can be blocked by the porch.
        const steps = [
          [-2828, -1513],
          [-2822.9, -1513.6],
          [-2822.72, -1518.55],
          [-2820.9, -1518.55],
        ];
        if (stair < steps.length && dist(s, steps[stair]) < 0.44) stair++;
        if (stair < steps.length) return move(steps[stair], 0.18);
      }
      if (photo && (!mark.clear || mark.d > 18)) return move([mark.a.x, mark.a.y], 4);
      if (!(await choose(photo ? 43 : 28))) return;
      for (let i = 0; i < 5; i++) {
        const a = (await observe()).actors.find((a) => a.i === (target || mark).i);
        if (!a || (!photo && a.hp <= 0)) return;
        if (await input.aimAt(a.aim, photo ? 0.055 : 0.008, true)) break;
      }
      if (photo) {
        await shot('proof-' + f.photos);
        await input.tap('Fire');
        await wait(950);
      } else {
        await input.hold('Fire', async () => {
          for (let j = 0; j < 4; j++) {
            await wait(84);
            const a = (await observe()).actors.find((a) => a.h === target.h);
            if (!a || a.hp <= 0 || !a.clear || Math.hypot(...a.aim.map((q, k) => q - target.aim[k])) > 0.32)
              break;
          }
        });
      }
    },
    95000,
  );
  console.log('proof', proof.ms, proof.p, proof.hp, proof.weapon);
  await descend(ctx);
}

async function descend(ctx) {
  const { until, page, input, walk, walkStep, dist, drive, wait, observe } = ctx;
  const f = await observe();
  if (f.stage !== 8 || !f.photos) throw Error('Missing accepted proof');
  if (f.aiming) await input.tap('Aim');
  await wait(340);
  const bike = await page.evaluate(() => {
    const g = window.__game,
      r = g.missionForProfiling().runtime,
      w = r.world,
      n = (i) => r.missionLocals.getInt32(i * 4, true);
    return w.vehiclePosition(n(328));
  });
  console.log('to-bike', f.p, bike, f.photos);
  if (f.p.x > -2824 && f.p.y < -1515) {
    if (f.p.x > -2821.6) await walk('door', [-2820.6, -1518.56], 0.42);
    await walk('porch', [-2822.7, -1518.56], 0.45);
    await walk('stairs', [-2822.85, -1513.25], 0.6);
  } else await walk('west', [-2829, -1507], 1, true, true);
  await walk('north', [-2802, -1506], 1, true, true);
  await until(
    'near-bike',
    (s) => s.labels.includes('Enter') && dist(s, [bike.x, bike.y]) < 2.1,
    (s) => walkStep(s, [bike.x, bike.y], 0.4),
    17000,
  );
  await input.tap('Enter');
  const rider = await until('remount', (s) => s.car && s.ride && s.labels.includes('Gas'), undefined, 18000);
  if (rider.labels.includes('Arrows')) await input.tap('Arrows');
  await wait(450);

  // Heading downhill the bike can run wide on the outside of the bend.
  // Follow both intermediate road nodes on the way out of the hairpin.
  const downhill = [
    [-2792, -1544],
    [-2774, -1573],
    ...trail.toReversed().flatMap((pt) => (pt[0] === -2100 ? [pt, [-2106, -1916], [-2115, -1940]] : [pt])),
    [-2347, -2240],
  ];
  await drive('descent', downhill, (s) => dist(s, downhill.at(-1)) < 5, false, false, rider.ride);
  await deliver({ ...ctx, rider });
}

async function deliver(ctx) {
  const { until, walkStep, walk, drive, dist, wait, page, dir, rider } = ctx;
  const road = [
    [-2339, -2260],
    [-2305, -2298],
    [-2212, -2353],
    [-2192, -2373],
    [-2045, -2490],
  ];
  await drive('pine-road', road, (s) => dist(s, road.at(-1)) < 3.8, false, true, rider.ride);
  await dismount(ctx, 'dismount');
  // Retrace the dirt lane west of the long trailer. The porch opens
  // to the south, so line up from the same side as the initial contact.
  await walk('through-gate', [-2044.6, -2505], 1.15, true);
  await walk('lane', [-2051, -2513], 1.15, true);
  await walk('parking', [-2051, -2526], 1.15, true);
  await walk('around-disc', [-2040, -2528.5], 0.6, false, true);
  const mark = [-2044.1, -2523.86];
  const result = await until(
    'return-proof',
    (s) => !s.mission && s.control && s.last === 'BCRASH1',
    async (s) => {
      if (s.mission && s.mission !== 'BCRASH1') throw Error('Unexpected mission');
      return walkStep(s, mark, 0.2);
    },
    37000,
  );
  await wait(1200);
  const report = await page.evaluate(() => {
    const g = window.__game,
      m = g.missionForProfiling(),
      r = m.runtime;
    const { clip, reserve } = g.weapons().inventory.ammo.get(43);
    return {
      stats: [147, 0, 166, 319].map((i) => r.game.stats.get(i)),
      film: clip + reserve,
      contact: r.globals.getInt32(1972, true),
      threads: r.active.map(({ thread: t }) => t.name).filter((n) => ['MOB_CAT', 'BCRASH'].includes(n)),
    };
  });
  console.log('drop', result.p, result.hp, result.passes, result.last, result.money, result.respect, report);
  if (
    result.passes !== 28 ||
    report.contact !== 1 ||
    report.stats[3] !== 1 ||
    report.stats[2] <= 0 ||
    report.film !== 36
  )
    throw Error('Incorrect Badlands hand-in');
  const auto = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.autosave'));
  if (JSON.parse(auto)?.savedLocation?.campaign?.passed !== 'BCRASH1')
    throw Error('Missing Badlands autosave');
  writeFileSync(dir + '/badlands-autosave.json', auto);
  await callAndSave({ ...ctx, result });
}

async function callAndSave(ctx) {
  const { page, until, input, dir, result } = ctx;
  const contact = () =>
    page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        at = (n) => r.globals.getInt32(n, true),
        radar = r.game.radar;
      const marker = radar.traces[radar.index(at(1932))],
        film = g.weapons().inventory.ammo.get(43);
      return {
        introduced: at(5424),
        jobs: r.active.filter(({ thread: t }) => t.name === 'CAT').length,
        marker: marker?.position,
        sprite: marker?.sprite,
        photos: r.game.stats.get(166),
        film: film ? film.clip + film.reserve : 0,
        disc: r.game.pickups.at(at(3512))?.position,
      };
    });
  const call = await until(
    'ring',
    (s) => s.help === 'ANSWER' && s.labels.includes('Action'),
    undefined,
    44000,
  );
  await input.tap('Action');
  await page.waitForFunction(
    () => {
      const r = window.__game.missionForProfiling().runtime;
      return (
        r.globals.getInt32(5424, true) === 1 &&
        r.namedThread('CAT') &&
        r.game.radar.traces[r.game.radar.index(r.globals.getInt32(1932, true))]?.sprite === 37
      );
    },
    undefined,
    { timeout: 70000 },
  );
  const called = await contact();
  console.log('Catalina', call.ms, called);
  if (called.jobs !== 1 || Math.hypot(called.marker.x - 681.595, called.marker.y + 478.791) > 2)
    throw Error('Missing Catalina marker');
  // Leave the west trailer through the gap in its porch rail. Reach
  // the disc before another phone call can temporarily disable saving.
  await ctx.walk('porch-exit', [-2041, -2527.4], 0.65);
  const saved = await saveAtPine(ctx, called.disc, result);
  const restored = await contact();
  console.log('reloaded Catalina', restored);
  if (
    restored.introduced !== 1 ||
    restored.jobs !== 1 ||
    restored.sprite !== 37 ||
    restored.film !== 36 ||
    restored.photos !== called.photos ||
    Math.hypot(restored.marker.x - called.marker.x, restored.marker.y - called.marker.y) > 0.05
  )
    throw Error('Contact changed across save');
  writeFileSync(dir + '/after-badlands.json', saved);
}
