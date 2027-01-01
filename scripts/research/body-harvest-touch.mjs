// node scripts/research/body-harvest-touch.mjs PORT after-truck.json OUTPUT [--drive | --board | --deliver]
// Start at the Angel Pine disc after the tanker robbery. Sweet can ring before First Date.
import { writeFileSync } from 'node:fs';
import { replayFromSlot } from './ryder-replay.mjs';
import { park, ridge } from './angel-pine-roads.mjs';

// Stay east of the fence, then follow the high ground around the ravine.
const foot = [
  [-920, -1652],
  [-903, -1649],
  [-872, -1657],
  [-867, -1576],
  [-877, -1534],
  [-919, -1490],
  [-938, -1458],
  [-972, -1422],
];

async function reachFarm({ walk, walkStep, dist, until, drive, input, wait, page }) {
  await walk('motel-exit', [-2199, -2278], 1.4, true, true);
  await walk('hospital', [-2188, -2287], 1.5, true, true);
  const cars = await page.evaluate(() => {
    const g = window.__game;
    return [...g.fleet().cars].flatMap((c) => {
      if (
        c.disposed ||
        c.occupied ||
        !c.car.body.isEnabled() ||
        c.wrecked ||
        c.autopilot ||
        c.speed2D() > 0.01
      )
        return [];
      const p = c.car.body.translation();
      if (Math.hypot(p.x + 2202.52, p.z - 2315.99) > 85) return [];
      const local = g.carEntry().doorPoint(c, 'left');
      if (!local) return [];
      const d = c.worldPoint(local);
      return [{ model: c.modelId, door: [d.x, -d.z], locked: c.locked }];
    });
  });
  console.log('parked', cars);
  const van = cars.find((c) => c.model === 416 && !c.locked);
  if (!van) throw Error('No ambulance at Angel Pine hospital');
  await until(
    'van',
    (s) => s.labels.includes('Enter') && dist(s, van.door) < 1.7,
    (s) => walkStep(s, van.door, 0.33, true),
    18000,
  );
  await input.tap('Enter');
  const rider = await until('aboard', (s) => s.ride && s.car && s.labels.includes('Gas'), undefined, 18000);
  if (rider.labels.includes('Arrows')) await input.tap('Arrows');
  await wait(500);
  const start = await drive('ridge', ridge, (s) => dist(s, ridge.at(-1)) < 4.2, false, true, rider.ride);
  console.log('approach', start.ms, start.p, start.missionStage);
  await park({ until, input });
  for (const [i, point] of foot.entries()) await walk('path-' + i, point, 1.8, true, true);
  await until(
    'entrance',
    (s) => s.missionStage > 0 || !s.control,
    (s) => walkStep(s, [-1047.59, -1347.25], 0.25, true),
    40000,
  );
  // MAIN deletes the combine seen in the introduction. Wait for its
  // replacement and driver, not the earlier vehicle in the same local.
  const field = await until(
    'field',
    (s) =>
      s.mission === 'TRUTH1' &&
      s.missionStage === 5 &&
      s.control &&
      !s.fade &&
      s.target?.id > 0 &&
      s.passenger === s.target.id,
    undefined,
    90000,
  );
  console.log('field', field.ms, field.p, field.ride, field.target, field.passenger);
  return field;
}

// MAIN 1320138 supplies the tractor on an on-foot approach. Use it
// through the lane where the other tractors try to knock CJ down.
async function takeCombine(ctx, field) {
  const { page, walk, until, dist, walkStep, board, input, drive, wait } = ctx;
  const tractor = await page.evaluate(() => {
    const g = window.__game,
      m = g.missionForProfiling(),
      id = m.runtime.missionLocals.getInt32(90 * 4, true);
    const v = m.vehicles.entity(id);
    if (v?.modelId !== 531) return;
    const d = v.worldPoint(g.carEntry().seatDoorPoint(v, 'driver'));
    return { id, health: v.health, door: [d.x, -d.z] };
  });
  if (!tractor) throw Error('No farm tractor');
  console.log('tractor', tractor);
  await until(
    'tractor',
    (s) => s.labels.includes('Enter') && dist(s, tractor.door) < 2.15,
    (s) => walkStep(s, tractor.door, 0.1, true),
    15000,
  );
  await input.tap('Enter');
  const rider = await until(
    'aboard',
    (s) => s.ride === tractor.id && s.car && s.labels.includes('Gas'),
    undefined,
    20000,
  );
  if (rider.labels.includes('Arrows')) await input.tap('Arrows');
  await wait(500);
  const lane = [
    [-1046, -1266],
    [-1051, -1224],
    [-1054, -1173],
    [-1051, -1136],
    [-1050, -1099],
    [-1050, -1078],
  ];
  const near = await drive('cross', lane, (s) => dist(s, lane.at(-1)) < 3, false, true, tractor.id);
  console.log('disembark', near.ms, near.p, near.hp, near.target);
  await park(ctx);
  await walk('wall', [-1050, -1054], 2, true, 3);
  // Cut across the circuit to meet the machine on the north edge.
  await walk('lead', [-1120, -925], 3, true, true);
  await until(
    'intercept',
    (s) => s.target?.selected && s.labels.includes('Enter') && dist(s, [s.target.x, s.target.y]) < 5.7,
    async (s) => {
      const a = s.target;
      if (!a) return;
      const x = s.ms - field.ms < 83000 ? Math.max(-1132, a.x) : a.x;
      await walkStep(s, a.door ?? [x, a.y + 3.5], 0.2, true);
    },
    65000,
  );
  await board('machine', { waitForPassenger: false });
  const seat = await until(
    'delivery-objective',
    (s) => s.ride === field.target.id && s.brief === 'TRU1_5',
    undefined,
    9000,
  );
  console.log('seated', seat.ms, seat.p, seat.hp, seat.ride, seat.brief, seat.car?.health);
}

// Use the opening west of the stone wall. Leave the farm down the
// same central lane, then turn east before the drop into the ravine.
// MAIN 1330195 checks the gate, east of the barn's radar marker.
async function deliverCombine({ page, dir, drive, dist, until }, field) {
  const route = [
    [-1094, -947],
    [-1094, -971],
    [-1114, -985],
    [-1175, -985],
    [-1205, -1020],
    [-1210, -1064],
    [-1208, -1098],
    [-1204, -1112],
    [-1185, -1118],
    [-1126, -1118],
    [-1066, -1116],
    [-1052, -1127],
    // Keep the throttle on down the straight lane. Braking for
    // intermediate points here lets the tractors pin the cutter.
    [-1046, -1432],
    [-1016, -1453],
    [-980, -1453],
    [-927, -1472],
    [-913, -1496],
    [-916, -1519],
    [-940, -1551],
    // Cross squarely between two breakable mesh sections.
    [-974, -1564],
    [-987, -1579],
    [-987, -1613],
    [-1007, -1621],
    [-1040, -1621],
    [-1100, -1621],
  ];
  const gate = await drive(
    'barn',
    route,
    (s) => !s.control || dist(s, route.at(-1)) < 4,
    false,
    true,
    field.target.id,
  );
  console.log('gate', gate.p, gate.hp, gate.car?.health);
  const call = new Set();
  const passed = await until(
    'reward',
    (s) => {
      if (/^MCES05[A-HJ-R]$/.test(s.brief)) call.add(s.brief.at(-1));
      return !s.busy && !s.mission && s.control && !s.fade && s.last === 'TRUTH_1';
    },
    undefined,
    99000,
  );
  const reward = await page.evaluate(() => {
    const r = window.__game.missionForProfiling().runtime,
      at = (n) => r.globals.getInt32(n, true),
      { carGenerators, stats, radar } = r.game;
    const trace = radar.traces[radar.index(at(1936))];
    return {
      progress: stats.get(0),
      trailer: trace?.tracking && trace.position,
      combines: Array.from({ length: 8 }, (_, i) => carGenerators.at(at(11460 + i * 4)).generateCount),
    };
  });
  console.log('reward', passed.ms, passed.hp, passed.respect, passed.passes, reward);
  if (
    passed.passes !== 30 ||
    reward.progress !== 30 ||
    passed.respect !== field.respect + 5 ||
    [...call].join('') !== 'ABCDEFGHJKLMNOPQR' ||
    !reward.trailer ||
    !reward.combines.every((x) => x === 65535)
  )
    throw Error('Incorrect farm reward');

  const auto = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.autosave'));
  const snapshot = JSON.parse(auto);
  if (
    snapshot?.savedLocation?.campaign?.passed !== 'TRUTH_1' ||
    snapshot.auto?.health !== passed.hp ||
    snapshot.money !== passed.money
  )
    throw Error('Missing Body Harvest autosave');
  writeFileSync(dir + '/harvest-autosave.json', auto);
}

await replayFromSlot(
  { passes: 29, last: 'CAT_3', bindings: { log: 'harvest', vehicle: 34, passenger: 38, localStage: 117 } },
  async (ctx) => {
    const { page, input, walk, until, shot, walkStep } = ctx;
    const calls = [];
    const contact = async () =>
      page.evaluate(() => {
        const r = window.__game.missionForProfiling().runtime,
          at = (i) => r.globals.getInt32(i, true);
        const radar = r.game.radar,
          trace = radar.traces[radar.index(at(1944))];
        return {
          call: at(5648),
          first: at(5436),
          second: at(5428),
          point: trace?.tracking && trace.position,
        };
      });
    const initial = await contact();
    const expected = initial.first ? '15' : '24,15';
    console.log('loaded', initial);
    let marker,
      ready = 0;
    await until(
      'phone',
      (s) => !!marker && !s.busy && s.control,
      async (s) => {
        const line = await contact();
        if (line.first && line.second && line.point) marker = line.point;
        if (s.help === 'ANSWER' && s.labels.includes('Action') && s.ms > ready) {
          console.log('answer', s.ms, line);
          await shot('call-' + line.call);
          await input.tap('Action');
          calls.push(line.call);
          ready = s.ms + 3000;
        }
      },
      240000,
    );
    console.log('contact', calls, marker);
    if (calls.join(',') !== expected || Math.hypot(marker.x + 2198.87, marker.y + 2261.2) > 0.1)
      throw Error('Expected calls ' + expected + ' and the Angel Pine contact');
    for (const [i, point] of [
      [-2052, -2529],
      [-2053, -2511],
      [-2044, -2503],
      [-2045, -2488],
      [-2111, -2439],
      [-2189, -2376],
      [-2192, -2368],
      [-2153, -2316],
      [-2196, -2281],
      [-2200, -2278],
    ].entries()) {
      await walk('town-' + i, point, 1.3, true, true);
    }
    await until(
      'truth',
      (s) => s.mission === 'TRUTH1',
      (s) => walkStep(s, [marker.x, marker.y], 0.2),
      22000,
    );
    let scene = 0,
      heard = false;
    const farm = await until(
      'farm',
      (s) => {
        if (s.scene === 'truth_1' && s.cast === 5) {
          scene = Math.max(scene, s.time);
          heard ||= s.track === 758;
        }
        return s.mission === 'TRUTH1' && s.control && !s.fade && s.brief === 'TRU1_1';
      },
      undefined,
      240000,
    );
    if (!heard || scene < 120000 || farm.passes !== 29) throw Error('Incomplete motel scene');
    console.log('motel', scene, heard);
    console.log('to farm', farm.p, farm.missionStage);
    const deliver = process.argv.includes('--deliver');
    if (deliver || process.argv.includes('--board')) {
      const field = await reachFarm(ctx);
      await takeCombine(ctx, field);
      if (deliver) await deliverCombine(ctx, field);
    } else if (process.argv.includes('--drive')) await reachFarm(ctx);
  },
);
