// Drive from a Johnson house slot to the lowrider race. All steering,
// acceleration and braking use the same HUD controls available to the player.
import { appendFileSync, writeFileSync } from 'node:fs';
import { replayFromHouse } from './ryder-replay.mjs';
import { cars, eastToGrove, getOut } from './og-loc-travel.mjs';

// Road-centre bends between CPRACE gates. Third value is the intended
// speed in metres per second at the turn. Use the visible checkpoint
// to select the section, so a missed gate stays the objective.
const sections = [
  [
    [1517, -1875],
    [1490, -1873],
    [1450, -1872],
    [1418, -1872],
  ],
  [
    [1370, -1871, 28],
    [1350, -1862, 29],
    [1330, -1853, 28],
    [1298, -1852],
  ],
  [
    [1063, -1851, 14],
    [1060, -1839, 16],
    [1054, -1823, 20],
    [1040, -1806, 20],
    [1021, -1797],
    [998, -1789],
    [939, -1776],
    [907, -1772],
    [800, -1770],
    [774, -1768],
    [737, -1761],
    [690, -1745],
  ],
  [
    [633, -1730, 14],
    [639, -1692],
    [640, -1661],
    [637, -1570],
    [638, -1290],
    [635, -1249],
  ],
  [
    [631, -1216, 14],
    [595, -1228],
    [556, -1246],
    [529, -1263],
  ],
  [
    [482, -1302, 14],
    [495, -1318],
  ],
  [
    [506, -1344, 14],
    [468, -1361],
    [429, -1384],
  ],
  [[393, -1411, 14]],
  [
    [427, -1459, 14],
    [374, -1499],
    [358, -1513, 20],
    [344, -1530, 19],
    [330, -1552, 20],
    [323, -1576, 20],
    [323, -1614],
  ],
  [[325, -1642, 14]],
  [
    [370, -1648, 14],
    [370, -1830],
  ],
];

await replayFromHouse(
  {
    passes: 23,
    last: 'STRAP_3',
    alternatives: [{ passes: 24, last: 'STRAP_4' }],
    bindings: { log: 'cesar', vehicle: 125, localStage: 34, coords: [480, 481, 482] },
  },
  async (context) => {
    const { before, page, drive, getRide, dist, until, watch, shot } = context;
    const car = await getRide(cars);
    const road = [
      [2481, -1659],
      [2355, -1659],
      [2343, -1659],
      [2343, -1732],
      [2185, -1732],
      [2184, -1746],
      [2177, -1752],
      [2082, -1752],
      [1962, -1752],
      [1962, -1850],
      [1962, -1932],
      [1962, -2052],
      [1823, -2052],
      [1823, -2113],
      [1782, -2113],
    ];
    await drive(
      'el-corona',
      road,
      (s) => s.car?.speed < 1.5 && dist(s, road.at(-1)) < 4,
      false,
      true,
      car.ride,
    );
    await getOut(context);
    await shot('lot');
    // Clear the front of the Greenwood before crossing the traffic lane.
    await context.walk('past-bumper', [1777, -2114.9], 1);
    // Either of the parked cars at the north and south ends of the lot.
    const low = await getRide([536, 412, 567, 534, 535, 566, 575, 576]);
    await drive(
      'race-contact',
      [
        [1772, -2113],
        [1792, -2113],
        [1801, -2116],
      ],
      (s) => !!s.mission || !s.control,
      false,
      false,
      low.ride,
    );
    const start = await watch(
      'CESAR1',
      'intro',
      'cesar1a',
      4,
      659,
      33000,
      (s) => s.control && !s.fade && !s.scene && s.missionStage === 1 && s.target && s.ride,
    );
    if (start.ride !== low.ride || start.target.id === low.ride)
      throw Error('The intro did not preserve both lowriders');
    const route = [
      [1822, -2115],
      [1821, -2164],
      [1740, -2164],
      [1694, -2163],
      [1667, -2162],
      [1638, -2157],
      [1611, -2145],
      [1587, -2129],
      [1566, -2108],
      [1550, -2083],
      [1539, -2055],
      [1533, -2026],
      [1532, -1921],
      [1532, -1876],
      [1518.3, -1875.02],
    ];
    await drive(
      'line',
      route,
      (s) =>
        s.mission === 'CPRACE' ||
        (dist(s, route.at(-1)) < 3 && s.car?.speed < 0.9) ||
        (!s.control && s.missionStage >= 2),
      false,
      true,
      start.ride,
    );
    await until(
      'race',
      (s) => s.mission === 'CPRACE',
      () => context.input.drive(['Space'], true),
      136000,
    );
    const end = await race(context);
    const standings = () =>
      page.evaluate(() => {
        const r = window.__game.missionForProfiling().runtime,
          at = (addr) => r.globals.getInt32(addr, true);
        return {
          wins: at(9320),
          won: at(9200),
          stage: at(1828),
          rank: at(8840),
          seconds: at(8960),
          races: r.game.stats.get(258),
          best: r.game.stats.get(259),
          progress: r.game.stats.get(0),
        };
      });
    const record = await standings();
    console.log('result', end.passes, end.last, end.money, record);
    if (
      end.passes !== before.passes + 1 ||
      end.last !== 'CESAR_1' ||
      end.money !== before.money + 1000 ||
      end.respect !== before.respect ||
      record.races !== 1 ||
      record.best !== record.seconds ||
      record.progress !== end.passes ||
      record.wins !== 1 ||
      record.stage !== 1 ||
      record.won !== 1 ||
      record.rank !== 1 ||
      record.seconds <= 0 ||
      record.seconds >= 999999999
    )
      throw Error('Unexpected Lowrider Race result');
    if (process.argv.includes('--save')) {
      if (!end.ride) throw Error('The winning lowrider is missing');
      const autosave = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.autosave'));
      if (autosave && JSON.parse(autosave).savedLocation?.campaign?.passed === end.last)
        writeFileSync(context.dir + '/pier-autosave.json', autosave);
      // The finish faces a row of shops. Clear the last lamppost before
      // turning around, keeping room for the rest of the grid to finish.
      const clear = [373, -2006];
      await drive('back-out', [clear], (s) => dist(s, clear) < 3 && s.car.speed < 1.5, true, true, end.ride);
      const home = [
        [367, -1985],
        [370, -1900],
        [370, -1800],
        [370, -1700],
        [370, -1647],
        [432, -1657],
        [490, -1662],
        [567, -1670],
        [629, -1677],
        [622, -1729],
        [690, -1745],
        [737, -1761],
        [774, -1768],
        [810, -1772],
        ...eastToGrove,
      ];
      await drive(
        'pier-home',
        home,
        (s) => dist(s, home.at(-1)) < 5 && s.car?.speed < 1.5,
        false,
        true,
        end.ride,
      );
      await getOut(context);
      await context.walk('street-home', [2495, -1675], 1, true, true);
      await context.saveRyderProgress('after-race.json', end, async (s) => {
        const saved = await standings();
        if (
          s.passes !== end.passes ||
          s.last !== end.last ||
          s.respect !== end.respect ||
          Object.keys(record).some((k) => saved[k] !== record[k])
        )
          throw Error('Lost race progress on reload');
      });
    }
  },
);

async function race({ page, until, input, dir, before }) {
  const control = racer();
  let previous,
    green,
    gate = 0,
    stuck,
    back = 0;
  const finish = await until(
    'high-stakes',
    (s) => s.passes > before.passes && !s.mission && s.control,
    async (s) => {
      const field = await page.evaluate(() => {
        const m = window.__game.missionForProfiling(),
          r = m.runtime,
          w = r.world,
          t = r.active.find(({ thread }) => thread.name === 'CPRACE')?.thread;
        const loc = (i) => t?.locals.getInt32(i * 4, true),
          stage = loc(49);
        const cars = Array.from({ length: 6 }, (_, i) => {
          const id = loc(379 + i);
          if (!id || !m.vehicles.entity(id)) return;
          const p = w.vehiclePosition(id);
          return { id, gate: loc(257 + i), x: p.x, y: p.y, driver: w.vehicleDriver(id) };
        });
        return { stage, course: r.globals.getInt32(1408, true), cp: r.game.checkpoints.all[0], cars };
      });
      const { cp, stage, cars } = field;
      appendFileSync(dir + '/race.jsonl', JSON.stringify({ ms: s.ms, p: s.p, car: s.car, ...field }) + '\n');
      if (gate && !s.mission && s.control && !s.busy) throw Error('The race ended without a win');
      if (stage !== 12 || !s.car || !s.control || s.loading || !cp) return input.drive([], false);
      // The lowrider alongside changes lanes at the start. Tuck in behind
      // it before accelerating to avoid getting pinned against the kerb.
      green ??= s.ms;
      if (s.ms - green < 480) return input.drive([], false);
      if (previous !== cp.referenceIndex) {
        if (
          !gate &&
          (field.course !== 0 ||
            cars.some((c) => !c) ||
            new Set(cars.map((c) => c.id)).size !== 6 ||
            !cars.some((c) => c.id === s.ride && c.driver === 1))
        )
          throw Error('Expected the six-car lowrider grid');
        previous = cp.referenceIndex;
        console.log('gate', s.ms, ++gate, cp.position);
        stuck = undefined;
      }
      const { speed } = s.car;
      let { keys, steer } = control(s, cp, gate);
      if (speed < 1) stuck ??= s.ms;
      else stuck = undefined;
      if (s.ms - stuck > 850) {
        back = s.ms + 790;
        stuck = undefined;
      }
      if (back > s.ms) keys = ['KeyS', steer > 0 ? 'ArrowRight' : 'ArrowLeft'];
      await input.drive(keys, true);
    },
    320000,
  );
  if (gate !== sections.length) throw Error('Incomplete course, saw ' + gate + ' checkpoints');
  return finish;
}
function racer() {
  let index = -1,
    i = 0,
    route;
  return (s, cp, gate) => {
    if (gate !== index) {
      index = gate;
      i = 0;
      route = [...(sections[gate - 1] || []), [cp.position.x, cp.position.y]];
    }
    const { speed, fx, fy, rate } = s.car;
    const { x, y } = s.p,
      range = ([a, b]) => Math.hypot(a - x, b - y);
    while (i < route.length - 1) {
      const [a, b] = route[i],
        [u, v] = route[i + 1];
      if (
        range(route[i]) > Math.max(5, Math.min(11, speed * 0.5)) &&
        (x - a) * (u - a) + (y - b) * (v - b) < 0
      )
        break;
      i++;
    }
    let [tx, ty] = route[i],
      limit = 41;
    // Anticipate the turn after this checkpoint, even before hitting it.
    let d = range(route[i]),
      ax = tx,
      ay = ty;
    for (const [bx, by, goal = 41] of [...route.slice(i), ...(sections[gate] || []).slice(0, 2)]) {
      d += Math.hypot(bx - ax, by - ay);
      ax = bx;
      ay = by;
      limit = Math.min(limit, Math.sqrt(goal ** 2 + 22 * Math.max(0, d - 5)));
    }
    if (i) {
      const [u, v] = route[i - 1],
        dx = tx - u,
        dy = ty - v,
        len = Math.hypot(dx, dy);
      const reduce = Math.max(0, ((tx - x) * dx + (ty - y) * dy) / len - Math.max(11, speed * 0.76));
      tx -= (dx / len) * reduce;
      ty -= (dy / len) * reduce;
    }
    const dx = tx - x,
      dy = ty - y;
    const heading = Math.atan2(fx * dy - fy * dx, fx * dx + fy * dy),
      steer = heading - rate * 0.22;
    if (Math.abs(heading) > 0.85) limit = Math.min(limit, 9);
    else if (Math.abs(heading) > 0.45) limit = Math.min(limit, 15);
    const keys = steer > 0.06 ? ['ArrowLeft'] : steer < -0.06 ? ['ArrowRight'] : [];
    if (speed > limit + 1.5) keys.push('Space');
    else if (speed < limit) keys.push('KeyW');
    return { keys, steer, limit, i, tx, ty };
  };
}
