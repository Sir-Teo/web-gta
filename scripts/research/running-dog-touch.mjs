// Continue from the Johnson house disc after Robbing Uncle Sam.
// Read the campaign for navigation and use only the touch controls.
import { replayFromHouse, walkToSmoke } from './ryder-replay.mjs';

await replayFromHouse(
  {
    passes: 19,
    last: 'RYDER_2',
    bindings: { log: 'dog', vehicle: 34, passenger: 35, pursuitVehicle: 42, coords: [6893, 6894, 6895] },
  },
  async (context) => {
    const { page, before, walk, watch, board, drive, dist, shot, saveRyderProgress } = context;
    const stage = () =>
      page.evaluate(() => window.__game.missionForProfiling().runtime.globals.getInt32(454 * 4, true));
    if ((await stage()) !== 1 || before.respect !== 111 || before.money !== 300 || before.wanted)
      throw Error('Unexpected post-docks campaign');
    await walkToSmoke(context, 'SMOKE2');
    await watch(
      'SMOKE2',
      'car',
      'smoke2a',
      6,
      725,
      20000,
      (s) =>
        s.target &&
        s.passenger === s.target.id &&
        s.control &&
        !s.fade &&
        !s.scene &&
        dist(s, [2068, -1695]) < 14,
    );
    await board('glendale');
    const route = [
      [2082, -1695],
      [2082, -1621],
      [2090, -1613],
      [2118, -1619],
      [2227, -1651],
      [2257, -1659],
      [2343, -1659],
      [2343, -1590],
      [2343, -1524],
      [2398, -1524],
      [2398, -1487],
      [2431, -1487],
      [2431, -1444],
      [2512, -1444],
      [2514.34, -1411.93],
    ];
    await drive('meeting', route, (s) => !s.control && dist(s, route.at(-1)) < 7, false, true);
    const start = await watch(
      'SMOKE2',
      'curb',
      'smoke2b',
      6,
      726,
      40000,
      (s) => s.control && !s.ride && s.ground && !s.fade && !s.scene && s.brief === 'SMK2_17',
    );
    if (!start.runner || start.runner.hp !== 200 || dist(start, [2442.07, -1370.23]) > 1)
      throw Error('Missing chase handoff');
    await shot('chase-start');
    console.log('chase', start.ms, JSON.stringify(start.runner));
    const passed = await pursue(context);
    const check = async (s) => {
      if (
        s.passes !== before.passes + 1 ||
        s.last !== 'SMOKE_2' ||
        s.respect !== before.respect + 3 ||
        (await stage()) !== 2 ||
        s.wanted
      )
        throw Error('Unexpected Running Dog result ' + JSON.stringify(s));
    };
    await check(passed);
    await shot('passed');
    console.log('passed', JSON.stringify(passed));
    if (process.argv.includes('--save')) {
      for (const pt of [
        [2200, -1301],
        [2271, -1301],
        [2271, -1384],
        [2342, -1384],
        [2343, -1524],
        [2343, -1602],
        [2343, -1659],
        [2474, -1659],
        [2474, -1675],
        [2495, -1675],
      ])
        await walk('home-' + pt.join('_'), pt, 1.3, true, true);
      await saveRyderProgress('after-dog.json', passed, check);
    }
  },
);

async function pursue({ page, input, read, until, walkStep, wait, shot, dist, before }) {
  // Follow the runner's first two sequences, then take the street
  // while he circles the block through the yards to the north.
  const route = [
    [2414.49, -1369.36],
    [2410.2, -1364],
    [2399.7, -1358.2],
    [2382, -1354.9],
    [2343, -1351.41],
    [2336, -1311],
    [2272, -1301],
    [2200, -1301],
    [2200, -1290],
  ];
  let index = 0,
    progress = 0,
    best = Infinity,
    jumpUntil = 0,
    vaults = 0;
  const arrived = await until(
    'pursuit',
    (s) => {
      if (s.passes > before.passes) return true;
      const runner = s.runner;
      if (!runner) throw Error('Lost the runner at ' + s.ms);
      return runner.hp <= 0 || (s.p.x < 2210 && s.p.y > -1295 && runner.y < -1265 && runner.x < 2210);
    },
    async (s) => {
      while (index < route.length - 1 && dist(s, route[index]) < 1.85) {
        await shot('cross-' + index);
        index++;
        best = Infinity;
        vaults = 0;
      }
      const d = dist(s, route[index]);
      if (index === route.length - 1 && d < 1.7) return input.drive([], false);
      if (d < best - 0.32 || s.climbing || !s.ground) {
        best = d;
        progress = s.ms;
      }
      if (s.ms - progress > 460 && s.ground && s.ms > jumpUntil && s.labels.includes('Jump')) {
        if (++vaults > 4) throw Error('Blocked at ' + JSON.stringify(s.p));
        jumpUntil = s.ms + 740;
        progress = s.ms;
      }
      await walkStep(s, route[index], 0.38, true, s.ms < jumpUntil);
    },
    105000,
  );
  if (arrived.runner?.hp > 0) {
    let next = 0;
    await until(
      'choose',
      (s) => s.weapon === 31,
      async (s) => {
        if (s.ms >= next && s.labels.includes('Aim')) {
          await page.locator('.weapon-slot').tap({ timeout: 1800 });
          next = s.ms + 310;
        }
      },
      9000,
    );
    const aiming = () => page.evaluate(() => window.__game.weapons().aiming);
    for (let i = 0; i < 15; i++) {
      let s = await read('engage');
      if (!s.runner || s.runner.hp <= 0 || !s.mission) break;
      if (!(await aiming())) {
        await input.tap('Aim');
        await wait(340);
      }
      // The runner is moving. Update the projected aim point between drags.
      for (let j = 0; j < 5; j++) {
        s = await read('track');
        if (!s.runner || s.runner.hp <= 0) break;
        const { x, y, z } = s.runner;
        if (await input.aimAt([x, y, z + 0.25], 0.014)) break;
      }
      if (!s.runner || s.runner.hp <= 0) break;
      await shot('sight-' + i);
      await input.hold('Fire', () => wait(760));
      await wait(120);
    }
    if (await aiming()) await input.tap('Aim');
  }
  return until('result', (s) => s.passes === before.passes + 1 && !s.mission, undefined, 15000);
}
