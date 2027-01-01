// From a Johnson house save after Just Business. All commands go
// through touch. Samples of the marked car and convoy guide the driver.
import { appendFileSync, writeFileSync } from 'node:fs';
import { replayFromHouse } from './ryder-replay.mjs';
import { cars, getOut, visitBurgerShot, returnToGrove } from './og-loc-travel.mjs';
const stage = (page) =>
  page.evaluate(() => window.__game.missionForProfiling().runtime.globals.getInt32(455 * 4, true));
const hotelApproach = [
  [1358, -1151],
  [1365, -1150],
  [1371, -1144],
  [1366, -1140.8],
  [1334, -1140.8],
  [1305, -1140.8],
];

await replayFromHouse(
  {
    passes: 22,
    last: 'SMOKE_4',
    bindings: { log: 'management', vehicle: 73, passenger: 76, localStage: 122, coords: [471, 472, 473] },
  },
  async (context) => {
    const { page, before, getRide, walk, watch } = context;
    if (before.respect !== 129 || before.wanted || (await stage(page)) !== 2)
      throw Error('Expected the third OG Loc contact');
    await visitBurgerShot(context);
    await watch(
      'MUSIC3',
      'start',
      'strap3a',
      5,
      735,
      103000,
      (s) => s.target && s.ground && !s.fade && !s.loading && s.control && !s.scene,
    );
    // Avoid the recessed windows east of the shop and the cars parked to its west.
    await walk('east', [812, -1595], 1, true);
    await walk('south', [817, -1626], 1, true);
    const car = await getRide(cars);
    const stolen = await intercept(context, car.ride);
    await park(context, stolen);
    const passengers = await escort(context);
    await escape(context, passengers);
  },
);
async function intercept(context, ride) {
  const { drive, until, dist, walkStep, input, wait } = context;
  // Approach the marked driver on the southbound road before he starts wandering.
  const road = [
    [817, -1635],
    [838, -1614],
    [873, -1578],
    [888, -1572],
    [917, -1572],
    [917, -1324],
    [942, -1324],
    [942, -1145],
    [1160, -1145],
    [1160, -971],
    [1160, -953],
    [1176, -943],
  ];
  const distance = (s) => (s.target ? dist(s, [s.target.x, s.target.y]) : Infinity);
  const arrival = await drive(
    'intercept',
    road,
    (s) => distance(s) < 42 || dist(s, road.at(-1)) < 6,
    false,
    true,
    ride,
  );
  if (distance(arrival) > 44) throw Error('Marked driver got away');
  await until(
    'stop',
    (s) => s.car?.speed < 1.6,
    () => input.drive(['Space'], true),
    4500,
  );
  const out = await getOut(context);
  // Stay clear of the Greenwood and take the nearer door of the marked car.
  const stolen = await until(
    'theft',
    (s) =>
      s.ride &&
      s.ride === s.target?.id &&
      s.control &&
      s.car &&
      s.labels.includes('Gas') &&
      s.missionStage === 1,
    async (s) => {
      if (s.ride || !s.target || !s.control || s.entryPhase) return input.drive([], false);
      const t = s.target,
        [x, y] = t.door,
        h = dist(s, t.door);
      if (t.selected && s.labels.includes('Enter') && (h < 2.7 || distance(s) < 5.65)) {
        await input.drive([], false);
        await input.tap('Enter');
        await wait(240);
        return;
      }
      if (s.p.y < out.p.y + 3.7 && t.y > out.p.y + 3.7)
        return walkStep(s, [out.p.x - 0.95, Math.min(t.y, out.p.y + 5)], 0.18, true);
      return walkStep(s, s.p.x < t.x ? [t.x - 1.9, t.y + 0.3] : [x, y], 0.18, h > 5);
    },
    27000,
  );
  if (stolen.labels.includes('Arrows')) await input.tap('Arrows');
  return stolen;
}
async function park(context, car) {
  const { until, drive, input } = context;
  const { x, y } = car.p;
  let way;
  if (x < 1190 && y < -958 && car.car.fy < -0.6) {
    // Back up before turning so the Elegant clears the Greenwood's bonnet.
    await until(
      'make-room',
      (s) => s.p.y >= y + 8,
      () => input.drive(['KeyS'], true),
      7300,
    );
    await until(
      'turnaround',
      (s) => s.car?.speed < 0.55,
      () => input.drive(['Space'], true),
      5500,
    );
    way = [
      [1163.4, y - 3],
      [1163.4, y - 9],
      [1159.7, y - 20],
      [1159.7, -1147],
    ];
  } else if (x > 1190) {
    way = [
      [1211, -936],
      [1257, -929],
      [1263, -982],
      [1263, -1149],
    ];
  } else {
    way = [
      [1161, -948],
      [1163, -1039],
      [1263, -1039],
      [1263, -1149],
    ];
  }
  let arrival = await drive(
    'hotel',
    [...way, ...hotelApproach],
    (s) => s.missionStage === 2 || s.car?.visibleDamage || s.car?.health <= 700,
    false,
    false,
    car.ride,
  );
  if (arrival.missionStage !== 2) arrival = await repair(context, arrival);
  if (arrival.control || arrival.car.health <= 700 || arrival.ride !== car.ride)
    throw Error('Rendezvous handoff failed');
}

async function repair({ drive, until, dist, input }, car) {
  // The script marks Santa Maria but tests the car's condition.
  // From the hill, turn west to the nearer Temple shop.
  const reverse = car.p.y < -1050 && car.car.fy < -0.6;
  const approach =
    car.p.x > 1177 && car.p.y < -1120
      ? [
          [1264, -1150],
          [1264, -1040],
          [1163, -1039],
        ]
      : [[1163, -1039]];
  // Begin the turn on the road. Stop when the shop holds the car.
  // At Y -1026.28 the rear can still be outside the box.
  const bay = [1024.95, -1023.9];
  await drive(
    'spray',
    [...approach, [1040, -1040], [1028.9, -1040.5], [1025, -1031], bay],
    // The garage locks the pad separately from SET_PLAYER_CONTROL.
    // MUSIC3 retains player control throughout a successful respray.
    (s) => dist(s, bay) < 3 && (s.car?.speed < 0.65 || s.resprays > car.resprays),
    reverse,
    false,
    car.ride,
  );
  const fixed = await until(
    'repair',
    (s) => s.control && !s.fade && s.car?.health > 970 && s.resprays === car.resprays + 1,
    undefined,
    22000,
  );
  if (fixed.money !== car.money - 100 || fixed.wanted || fixed.ride !== car.ride || fixed.car.visibleDamage)
    throw Error('Incorrect respray result');
  // Reverse clear of the jamb, then swing the nose east before taking the forward route.
  await until(
    'reverse',
    (s) => s.p.y < -1032.25,
    () => input.drive(['KeyS'], true),
    10500,
  );
  await until(
    'turn',
    (s) => s.car.fx > 0.84 || s.car.fy < 0,
    (s) => input.drive(s.car.speed < 6 ? ['KeyS', 'ArrowLeft'] : ['ArrowLeft'], true),
    4200,
  );
  await until(
    'stop',
    (s) => s.car.speed < 0.5,
    () => input.drive(['Space'], true),
    3200,
  );
  // Start the turn before the centre line. The front corner can reach
  // the lamp on the east kerb if the driver waits until X 1264.
  const road = [[1038, -1041], [1262, -1040], [1262, -1062], [1264, -1149], ...hotelApproach];
  return drive(
    'hotel-after-repair',
    road,
    (s) => {
      if (s.car?.visibleDamage || s.car?.health <= 700) throw Error('Elegant damaged again after repair');
      return s.missionStage === 2;
    },
    false,
    false,
    car.ride,
  );
}
async function escort({ page, dir, input, until }) {
  const trace = dir + '/escort.jsonl';
  writeFileSync(trace, '');
  // The lead and rear driver tasks must run throughout this handoff.
  const rolling = await until(
    'rolling',
    (s) => s.missionStage === 3 && s.control && s.car && !s.fade,
    undefined,
    95000,
  );

  const sample = async () =>
    page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        a = r.active.find((e) => e.thread.name === 'MUSIC3')?.thread;
      if (!a) return {};
      const n = (i) => a.locals.getInt32(i * 4, true),
        v = (i) => {
          const id = n(i),
            c = m.vehicles.entity(id);
          if (!c) return;
          const p = r.world.vehiclePosition(id),
            speed = c.car.body.linvel();
          return {
            ...p,
            id,
            speed: Math.hypot(speed.x, speed.z),
            health: c.health,
            vis: c.visiblyDamaged,
            kind: g.scriptCars().missions.get(c)?.kind,
          };
        };
      return {
        lead: v(72),
        follow: v(74),
        stage: n(122),
        sub: n(123),
        occupants: [75, 77, 102, 103].map((i) => (r.world.pedExists(n(i)) ? r.world.pedVehicle(n(i)) : null)),
      };
    });
  const start = await sample();
  if (
    !start.lead ||
    !start.follow ||
    start.occupants[0] !== start.lead.id ||
    start.occupants[1] !== start.follow.id ||
    start.follow.kind !== 'followCarClose'
  )
    throw Error('Convoy not ready');
  appendFileSync(trace, JSON.stringify({ ms: rolling.ms, ...start }) + '\n');
  const stopped = await until(
    'escort',
    (s) => s.missionStage >= 4,
    async (s) => {
      if (!s.car || !s.control || s.loading || s.fade) return input.drive([], false);
      const e = await sample();
      appendFileSync(trace, JSON.stringify({ ms: s.ms, ...e }) + '\n');
      const { lead } = e;
      if (!lead || !e.follow) throw Error('Lost the convoy');
      const gap = s.p.x - lead.x;
      // Travel west 12 m behind the leader. The script switches
      // to a stopped-car check when the lead driver reaches the venue.
      const tx = Math.min(s.p.x - 6, Math.max(1015, lead.x + 2)),
        ty = Math.min(-1138, Math.max(-1143, lead.y));
      const { speed, fx, fy, rate } = s.car,
        dx = tx - s.p.x,
        dy = ty - s.p.y;
      const angle = Math.atan2(fx * dy - fy * dx, fx * dx + fy * dy) - rate * 0.28;
      const keys = angle > 0.065 ? ['ArrowLeft'] : angle < -0.065 ? ['ArrowRight'] : [];
      const limit =
        e.sub === 1
          ? Math.max(0, Math.min(8, s.p.x - 1027))
          : Math.max(0, Math.min(19, lead.speed + (gap - 12) * 0.86));
      if (speed > limit + 0.7 || limit < 0.3) keys.push('Space');
      else if (speed < limit - 0.1) keys.push('KeyW');
      if ((await input.drive(keys, true)) === false) throw Error('Missing convoy control');
    },
    105000,
  );
  console.log('awards', JSON.stringify(stopped));
  const leaving = await until(
    'getaway',
    (s) => s.control && s.missionStage === 5 && s.car && !s.fade,
    undefined,
    120000,
  );
  const end = await sample();
  appendFileSync(trace, JSON.stringify({ ms: leaving.ms, ...end }) + '\n');
  if (
    end.occupants?.[2] !== leaving.ride ||
    end.occupants?.[3] !== leaving.ride ||
    leaving.ride !== rolling.ride
  )
    throw Error('Missing passengers');
  return leaving;
}

async function escape(context, car) {
  const { page, input, until, drive, shot } = context;
  const route = [
    [947, -1140],
    [942, -1168],
    [942, -1320],
    [917, -1323],
    [917, -1572],
    [917, -1784],
    [835.8, -1784],
    [835.8, -1834],
    [835.8, -2068],
  ];
  let cue = false;
  const launch = await drive(
    'pier',
    route,
    (s) => s.p.y < -2027 && s.car?.speed > 11,
    false,
    true,
    car.ride,
    async (s, keys) => {
      if (s.p.y < -1980 && s.p.x > 823 && s.p.x < 848) {
        const ix = keys.indexOf('Space');
        if (ix >= 0) keys.splice(ix, 1);
        if (!keys.includes('KeyW')) keys.push('KeyW');
      }
      if (!cue && s.brief === 'STP3_34') {
        cue = true;
        console.log('bailout cue', s.prompt, s.car?.speed);
        await shot('cue');
      }
    },
  );

  if (!cue || launch.ride !== car.ride) throw Error('Expected the bailout cue in the convoy car');
  await input.tap('Exit');
  await until('jump', (s) => !s.ride && !s.control && s.missionStage === 5, undefined, 16000);
  const landing = await until(
    'landing',
    (s) => s.control && !s.fade && (s.missionStage === 6 || s.passes === 23),
    undefined,
    66000,
  );
  if (landing.missionStage === 6) throw Error('The escorts caught up before the car went into the sea');
  const validate = async (s) => {
    if (s.passes !== 23 || s.respect !== 134 || s.last !== 'STRAP_3' || s.wanted || (await stage(page)) !== 3)
      throw Error('Unexpected end of Management Issues');
  };
  const end = await until('passed', (s) => !s.mission && s.passes === 23 && s.control, undefined, 18000);
  if (end.skipped) throw Error('Skipped the opening scene');
  console.log('pass', JSON.stringify(end));
  await validate(end);
  if (process.argv.includes('--save')) await home(context, end, validate);
}
async function home(context, end, validate) {
  const { input, walk, until, walkStep } = context;
  if (end.labels.includes('Swim') || end.p.z < 4) {
    // Clear the piles to the east before swimming to the beach.
    for (const [x, y] of [
      [865, -2090],
      [880, -1940],
      [880, -1850],
    ]) {
      await until(
        'swim-' + x + '-' + y,
        (s) => (s.ground && s.p.z > 0) || Math.hypot(s.p.x - x, s.p.y - y) < 3,
        async (s) => {
          if (!s.labels.includes('Swim')) return walkStep(s, [x, y]);
          const dx = x - s.p.x,
            dz = s.p.y - y;
          const a = Math.atan2(
            dx * Math.cos(s.camera) - dz * Math.sin(s.camera),
            -dx * Math.sin(s.camera) - dz * Math.cos(s.camera),
          );
          return input.stick(a, 'Swim');
        },
        120000,
      );
    }
    await walk('shore', [880, -1784], 1.45, true, true);
  } else {
    await walk('pier-return', [836, -1915], 1.3, true, true);
    await walk('pier-gate', [836, -1808], 1.3, true, true);
    await walk('pier-exit', [836, -1785], 1.3, true, true);
  }
  const result = await returnToGrove(context);
  await validate(result);
  await context.saveRyderProgress('after-management.json', result, validate);
}
