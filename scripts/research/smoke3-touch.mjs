// From the Running Dog disc to the original station, train and return marker.
// Use the same navigation as the staged keyboard sweep, with touch controls throughout.
import { appendFileSync, writeFileSync } from 'node:fs';
import { smoke3RailKeys, smoke3RailEndY, smoke3RoadHandoff } from '../../tests/browser/smoke3RailChase.ts';
import { replayFromHouse, walkToSmoke } from './ryder-replay.mjs';
import { storyTouch } from './story-touch.mjs';
import { touchRideInput } from './touch-ride-input.mjs';

const bindings = { passenger: 130, globalPassenger: true, localStage: 80, localSeats: true, coords: [] };
await replayFromHouse(
  { passes: 20, last: 'SMOKE_2', bindings: { ...bindings, vehicle: 78, log: 'rail' } },
  async (context) => {
    const { page, dir, dist, watch, board, drive, until, shot, before } = context;
    const stage = () =>
      page.evaluate(() => window.__game.missionForProfiling().runtime.globals.getInt32(454 * 4, true));
    if ((await stage()) !== 2 || before.respect !== 114 || before.wanted)
      throw Error('Unexpected post-chase campaign');
    await walkToSmoke(context, 'SMOKE3');
    await watch(
      'SMOKE3',
      'car',
      'smoke3a',
      8,
      727,
      30000,
      (s) => s.target && s.control && !s.fade && !s.scene && dist(s, [2068, -1695]) < 14,
    );
    await board('glendale');
    const route = [
      [2082, -1695],
      [2082, -1752],
      [1822, -1752],
      [1822, -1889],
      [1804, -1889],
      [1793, -1897],
      [1789, -1916],
      [1783.21, -1933.13],
    ];
    await drive('station', route, (s) => !s.control && dist(s, route.at(-1)) < 12, false, true);
    let next = 0;
    const ready = await until(
      'bike',
      (s) => s.control && !s.scene && !s.fade && s.missionStage === 2,
      async (s) => {
        if (s.ms > next) {
          await shot('scene-' + s.ms);
          next = s.ms + 3600;
        }
      },
      145000,
    );
    if (ready.ride || ready.passengerHealth !== 500 || dist(ready, [1775, -1943]) > 6)
      throw Error('Unexpected platform scene handoff');
    const input = await touchRideInput(page, dir, { motorcycle: true });
    const bike = storyTouch(page, input, dir, { ...bindings, log: 'sanchez', vehicle: 54 }, 34);
    await bike.board('sanchez');
    const exit = await chase(page, dir, input, bike);
    await returnRide(context, bike, exit, stage);
  },
);

async function chase(page, dir, input, { until, dist, release, shot }) {
  writeFileSync(dir + '/railpath.jsonl', '');
  const sample = (leavingTracks) =>
    page.evaluate((leavingTracks) => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        t = r.active.find((a) => a.thread.name === 'SMOKE3')?.thread;
      if (!t) return;
      const int = (i) => t.locals.getInt32(i * 4, true),
        ride = int(54),
        trainHandle = int(40);
      const engine = m.vehicles.entity(trainHandle)?.carriage,
        bike = m.vehicles.entity(ride);
      const body = bike?.car?.body;
      if (!body || !bike.occupied || bike.scriptDriven) return;
      const p = body.translation(),
        q = body.rotation(),
        v = body.linvel();
      const roof = leavingTracks
        ? []
        : [34, 35, 36, 37]
            .map(int)
            .filter(
              (h) =>
                m.peds.exists(h) &&
                !m.peds.isDead(h) &&
                m.peds.rideOf(h)?.vehicle === trainHandle &&
                m.peds.rideOf(h)?.offset,
            );
      if (!leavingTracks && !roof.length) return;
      let tail = engine;
      while (tail?.next) tail = tail.next;
      const trainRear = tail
        ? [
            tail.position[0] - (tail.forward[0] * tail.model.boxLength) / 2,
            tail.position[1] - (tail.forward[1] * tail.model.boxLength) / 2,
          ]
        : [p.x, -p.z];
      const traffic = [];
      const fleet = g.fleet();
      for (const car of fleet?.cars ?? []) {
        if (car.disposed || !car.car.body.isEnabled()) continue;
        const b = car.assets.collision.bounds,
          center = car.worldPoint({ x: b.center[0], y: b.center[1], z: b.center[2] });
        if (Math.abs(center.y - p.y) > 3 || Math.hypot(center.x - p.x, center.z - p.z) > 70) continue;
        const origin = car.car.body.translation(),
          velocity = car.car.body.linvel();
        const halfAxes = [
          [b.max[0] - b.min[0], 0, 0],
          [0, b.max[1] - b.min[1], 0],
          [0, 0, b.max[2] - b.min[2]],
        ].map(([x, y, z]) => {
          const axis = car.worldPoint({ x: x / 2, y: y / 2, z: z / 2 });
          return [axis.x - origin.x, origin.z - axis.z];
        });
        traffic.push({ center: [center.x, -center.z], velocity: [velocity.x, -velocity.z], halfAxes });
      }
      // The opposing freight shares this shoulder through the hillside bend.
      if (-p.z >= -708)
        for (const train of fleet?.trains ?? []) {
          const { body, carriage } = train;
          const [x, y, z] = carriage.position;
          if (
            train.disposed ||
            carriage.trackId === engine?.trackId ||
            !body.isEnabled() ||
            Math.abs(z - p.y) > 4 ||
            Math.hypot(x - p.x, y + p.z) > 95
          )
            continue;
          const b = train.asset.collision.bounds,
            halfWidth = (b.max[0] - b.min[0]) / 2,
            halfLength = carriage.model.boxLength / 2;
          const [rx, ry] = carriage.right,
            [fx, fy] = carriage.forward,
            velocity = body.linvel();
          traffic.push({
            center: [x + rx * b.center[0] + fx * b.center[1], y + ry * b.center[0] + fy * b.center[1]],
            velocity: [velocity.x, -velocity.z],
            halfAxes: [
              [rx * halfWidth, ry * halfWidth],
              [fx * halfLength, fy * halfLength],
            ],
          });
        }
      return {
        height: p.y,
        nose: 2 * (q.w * q.x - q.y * q.z),
        contact: bike.bikeContactFrame,
        pad: bike.rawSteer,
        lean: bike.riderForward,
        angle: bike.steer,
        position: [p.x, -p.z],
        forward: [-2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)],
        speed: Math.hypot(v.x, v.z),
        yawRate: body.angvel().y,
        trainSpeed: Math.abs(engine?.speed ?? 0) * 50,
        roof: roof.map((h) => {
          const { x, y } = r.world.pedPosition(h);
          return [x, y];
        }),
        trainRear,
        traffic,
        leavingTracks,
      };
    }, leavingTracks);
  let next = 0,
    leaving,
    progress = 0,
    prev;
  const handoff = await until(
    'chase',
    (s) => {
      if (s.mission !== 'SMOKE3') throw Error('Lost the train');
      if (!s.ride || s.passenger !== s.ride) throw Error('Lost a rider at ' + JSON.stringify(s.p));
      if (s.missionStage === 3) {
        if (leaving === undefined) leaving = s.p.y >= -550 && s.p.y < -230 && s.p.x < 2740;
        if (!leaving || (s.p.z < 11 && dist(s, smoke3RoadHandoff) < 4)) return true;
      }
      if (s.p.y >= smoke3RailEndY) throw Error('end of tracks');
      return false;
    },
    async (s) => {
      const info = await sample(!!leaving);
      if (!info) return release();
      const keys = smoke3RailKeys(info);
      if ((await input.drive(keys, true)) === false) throw Error('Missing bike control');
      appendFileSync(dir + '/railpath.jsonl', JSON.stringify({ ms: s.ms, ...info, keys }) + '\n');
      if (!prev || dist(s, prev) > 3) {
        progress = s.ms;
        prev = [s.p.x, s.p.y];
      } else if (s.ms - progress > 11000) throw Error('stuck ' + JSON.stringify(info));
      if (s.ms > next) {
        console.log('rail', s.ms, s.missionStage, info.roof.length, info.trainSpeed, ...keys);
        await shot('rail-' + s.ms);
        next = s.ms + 4400;
      }
    },
    265000,
  );
  console.log('exit', JSON.stringify(handoff));

  return handoff;
}

async function returnRide(context, { drive, dist, shot, until }, handoff, stage) {
  if (dist(handoff, smoke3RoadHandoff) > 5)
    throw Error('Reached the return objective away from the coastal road');
  const home = [2061.68, -1694.71];
  const road = [
    [2824, -299],
    [2834, -317],
    [2841, -356],
    [2840, -377],
    [2830, -397],
    [2803, -431],
    [2781, -482],
    [2785, -503],
    [2826, -564],
    [2845, -608],
    [2847, -653],
    [2844, -868],
    [2843, -937],
    [2838, -1050],
    [2563, -1048],
    [2561, -1065],
    [2552, -1083],
    [2532, -1092],
    [2433, -1086],
    [2398, -1090],
    [2355, -1106],
    [2329, -1127],
    [2323, -1154],
    [2303, -1151],
    [2303, -1384],
    [2212, -1384],
    [2212, -1560],
    [2197, -1643],
    [2101, -1613],
    [2082, -1613],
    [2082, -1695],
    home,
  ];

  const arrival = await drive('house', road, (s) => !s.control && dist(s, home) < 12, false, false);
  console.log('home', JSON.stringify(arrival));
  const passed = await until(
    'result',
    (s) => s.passes === 21 && !s.mission && s.control && !s.fade && !s.loading,
    undefined,
    110000,
  );
  console.log('passed', JSON.stringify(passed));

  const check = async (s) => {
    if (s.passes !== 21 || s.last !== 'SMOKE_3' || s.respect !== 119 || s.wanted || (await stage()) !== 3)
      throw Error('Unexpected SMOKE3 result');
  };
  await check(passed);
  await shot('passed');
  if (process.argv.includes('--save')) {
    if (passed.ride) await context.input.tap('Exit');
    await until('clear', (s) => s.control && !s.ride && s.ground && !s.fade);
    for (const pt of [
      [2086, -1699],
      [2086, -1618],
      [2110, -1618],
      [2229, -1654],
      [2337, -1654],
      [2450, -1654],
      [2481, -1674],
      [2495, -1675],
    ])
      await context.walk('home-' + pt.join('_'), pt, 1.45, true, true);
    await context.saveRyderProgress('after-smoke3.json', passed, check);
  }
}
