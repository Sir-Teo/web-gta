// node scripts/research/trucking-touch.mjs PORT tanker-autosave.json OUTPUT
// Use --stage with a disc slot to start just outside the depot contact.
// --stage-arrival isolates job eight's final junction after a live four-star departure.
// --stage-unhook separates the cab before departure to check touch recovery.
// --check-save stages the trip back to Angel Pine after the payout.
// With --stage on a DESERT4 slot, --jobs-from FILE stages only the three
// trucking counters from a six-delivery save made before Las Venturas.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { replayFromSlot, saveAtPine } from './ryder-replay.mjs';

// Keep long straights as a single steering instruction. Splitting at the
// largest lateral error preserves the bends without braking at every node.
function steeringPoints(points, tolerance = 1.7) {
  if (points.length < 3) return points;
  const [x, y] = points[0],
    [endX, endY] = points.at(-1);
  const dx = endX - x,
    dy = endY - y;
  let worst = tolerance,
    split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const px = points[i][0] - x,
      py = points[i][1] - y;
    const t = Math.max(0, Math.min(1, (dx * px + dy * py) / (dx * dx + dy * dy || 1)));
    const distance = Math.hypot(px - t * dx, py - t * dy);
    if (distance > worst) {
      worst = distance;
      split = i;
    }
  }
  if (!split) return [points[0], points.at(-1)];
  return [
    ...steeringPoints(points.slice(0, split + 1), tolerance).slice(0, -1),
    ...steeringPoints(points.slice(split), tolerance),
  ];
}

// Read a separate copy of the installed roads so planning never changes
// the live stream or the collision areas loaded around the truck.
async function longRoute(page, job, coastal) {
  const blueberry = job.mode === 4 && job.goal[1] > -1000 && process.argv.includes('--blueberry');
  const hillside = job.mode === 6 && process.argv.includes('--hillside');
  const points = await page.evaluate(
    async ({ goal: [x, y, z], blueberry, coastal, hillside }) => {
      const [{ openStaticWorld }, { worldPaths }, { findTrafficRouteFromPosition }] = await Promise.all([
        import('/src/assets/staticWorldArchive.ts'),
        import('/src/assets/worldPaths.ts'),
        import('/src/simulation/trafficRoute.ts'),
      ]);
      const paths = worldPaths(await openStaticWorld(new URL('/play/world/', location.href).href));
      const loaded =
        y > 800
          ? await paths.readAreasNear(0, 0, 3000)
          : y > -1000
            ? await paths.readAreasNear(-1360, -90, 1750)
            : await paths.readAreasNear(-1060, 1910, 1570);
      const areas = new Map(loaded.map((area) => [area.area, area]));
      // The shorter westbound ramp at (-162, -1493) has too little clearance
      // for the tanker. Use the southbound exit and stay on the coast road.
      const via = hillside
        ? [
            { x: -355, y: -778, z: 28 },
            { x: -395, y: -535, z: 20 },
          ]
        : coastal
          ? [
              { x: -103.2, y: -1140.32, z: 3 },
              { x: -141.63, y: -1436.91, z: 3 },
              { x: 1063.1, y: -1852.19, z: 14 },
            ]
          : y < -2300
            ? [
                { x: -36.1, y: -1574.9, z: 2 },
                { x: -276, y: -1880, z: 12 },
                { x: -634, y: -2190, z: 30 },
                { x: -956, y: -2359, z: 60 },
              ]
            : blueberry
              ? // Under pursuit, take the broad westbound road near Blueberry.
                // A cruiser can wedge the tanker across the hillside hairpin.
                [{ x: -157, y: -370, z: 1 }]
              : [];
      const stops = [{ x: -85, y: -1119, z: 1 }, ...via, { x, y, z }];
      return stops.slice(1).flatMap((end, i) => {
        const links = findTrafficRouteFromPosition(areas, stops[i], end, Infinity, undefined, true);
        if (!links) throw Error('No road to ' + JSON.stringify(end));
        return links.map((link) => [link.end.x, -link.end.z]);
      });
    },
    { goal: job.goal, blueberry, coastal, hillside },
  );
  if (!points?.length) throw Error('No truck route to ' + job.goal);
  const route = steeringPoints(points);
  // Reach the gap in the depot wall before turning onto the north ramp.
  if (route[0][1] < -1130) route.unshift([-90, -1125]);
  else {
    const beyond = route.findIndex(([, y]) => y > -1000);
    if (beyond < 0) throw Error('Missing northern ramp exit');
    route.splice(0, beyond, ...northRamp);
    const fork = route[northRamp.length];
    if (blueberry || (job.type >= 6 && fork?.[0] > -133 && fork[1] > -990)) {
      // Join the lane at the fork well before the sign on the right.
      const exit = route.findIndex(([, y]) => y > -970);
      if (exit < 0) throw Error('Missing Blueberry turn');
      route.splice(northRamp.length, exit - northRamp.length, [-122, -989], [-127, -984], [-121, -974]);
      // Leave enough room for the trailer on the inside of each left turn.
      // A single target at the centre makes the tractor turn back for it
      // after a sideswipe, across the next lane of traffic.
      const corners = [
        [
          [-248, -264],
          [-243, -272],
          [-249, -267],
          [-257, -270],
        ],
        [
          [-946, -233],
          [-938, -235],
          [-945, -236],
          [-950, -245],
        ],
      ];
      for (const [[cx, cy], ...arc] of corners) {
        const turn = route.findIndex(([x, y]) => Math.hypot(x - cx, y - cy) < 4);
        if (turn >= 0) route.splice(turn, 1, ...arc);
      }
    }
  }
  if (coastal) {
    // The graph can put the cab on the opposite carriageway near the beach.
    // Use the eastbound lanes already driven for the first illegal load.
    const join = route.findIndex(([x, y]) => x > 1300 && y < -1800);
    if (join > 0) {
      const coast = cityRoute([2414, 0]).filter(([x]) => x < 1060);
      // Start the turn before the curb. The next road node is across
      // the junction, too late for the cab to straighten under tow.
      coast.push([1063, -1838], [1076, -1850], [1098, -1854], [1288, -1854]);
      route.splice(join, 1, [1304, -1849], [1313, -1835], [1314, -1808]);
      // Keep the trailer clear of the median as pursuit traffic joins
      // from the left, just beyond the first eastbound curve.
      for (const p of coast) if (p[0] >= -46 && p[0] <= 103) p[1] -= 3;
      route.splice(0, join, ...coast);
      // Begin turning before the centre of the junction. With a cruiser
      // across the grille, a turn started at y=834 runs onto the median.
      const vegas = route.findIndex(([x, y]) => Math.abs(x - 1806) < 3 && Math.abs(y - 834) < 3);
      if (vegas >= 0) route.splice(vegas, 1, [1806, 823], [1813, 831], [1829, 834]);
      // Roll through the grid in quarter circles. A tight pivot at the
      // second light lets pursuit vehicles wedge between cab and tanker.
      for (let i = route.length - 2; i > 0; i--) {
        const [x, y] = route[i];
        if (x < 2050 || y < 825 || y > 1660) continue;
        const [ax, ay] = route[i - 1],
          [bx, by] = route[i + 1];
        const a = Math.hypot(x - ax, y - ay),
          b = Math.hypot(bx - x, by - y);
        if (a < 25 || b < 13) continue;
        const ux = (x - ax) / a,
          uy = (y - ay) / a,
          vx = (bx - x) / b,
          vy = (by - y) / b;
        if (Math.abs(ux * vx + uy * vy) > 0.25) continue;
        const r = Math.min(16, a * 0.42, b);
        const middle = r * (1 - Math.SQRT1_2);
        const arc = [
          [x - ux * r, y - uy * r],
          [x + (vx - ux) * middle, y + (vy - uy) * middle],
        ];
        if (b > r + 6) arc.push([x + vx * r, y + vy * r]);
        route.splice(i, 1, ...arc);
      }
    }
  }
  // Slow down before the sharp right at the end of the long straight.
  // Overshooting this bend leaves the trailer sideways in the junction.
  const east = route.findIndex(([x, y]) => Math.hypot(x - 34, y + 649) < 3);
  if (east >= 0 && route[east + 1]?.[0] > 50)
    route.splice(east, 2, [27, -667], [33, -658], [41, -656], [71, -668]);
  // Round the turn into the hillside road before reaching its lane node.
  const hill = route.findIndex(([x, y]) => Math.hypot(x + 299, y + 871) < 5);
  if (hill >= 0) {
    route.splice(hill, 1, [-288, -875], [-295, -869]);
    // The tractor can start the uphill bend before reaching the inside
    // lane. Keep the next point beyond the bend so a nudge from a police
    // car doesn't send it back downhill toward the trailer.
    if (job.mode === 4 || hillside) {
      const crest = route.findIndex(([x, y]) => Math.hypot(x + 302, y + 794) < 4);
      if (crest >= 0) route.splice(crest, 1, [-297, -798], [-310, -792]);
    }
  }
  // Start the turn before the junction so the whole trailer clears it.
  const bend = route.findIndex(([x, y]) => Math.hypot(x + 793, y + 2471) < 6);
  if (bend >= 0) route.splice(bend, 1, [-785, -2457], [-798, -2463], [-812, -2454]);
  // The eastern fence at the desert yard blocks the straight line from
  // the last road node. Enter the gap at y=1401..1420, then turn south.
  if (Math.hypot(job.goal[0] - 274.27, job.goal[1] - 1382.78) < 1)
    route.push([317, 1397], [307, 1407], [290, 1410], [280, 1405], [275, 1396]);
  return [...route, job.goal.slice(0, 2)];
}

// Preserve momentum on gentle stretches. Brake normally if the route
// turns more than 20 degrees from the cab within the next 40 metres.
function clearRoadAhead(s, route, index) {
  const { fx, fy, rate } = s.car;
  if (Math.abs(rate) > 0.32) return false;
  let from = [s.p.x, s.p.y],
    ahead = 0;
  for (const [x, y] of route.slice(index)) {
    const dx = x - from[0],
      dy = y - from[1],
      length = Math.hypot(dx, dy);
    if (fx * dx + fy * dy < 0.94 * length) return false;
    ahead += length;
    if (ahead > 40) return true;
    from = [x, y];
  }
  return false;
}

// MAIN 2779408–9619 picks a Los Santos yard for the first illegal load.
// Follow the coast road past the beach, then split at the airport approach.
function cityRoute(goal) {
  const coast = [
    [-90, -1125],
    [-103.2, -1140.32],
    [-121.46, -1179.11],
    [-136.28, -1220.28],
    [-143.71, -1260.77],
    [-153.47, -1342.87],
    [-151.33, -1403.35],
    [-141.63, -1436.91],
    [-126.51, -1465.68],
    [-99.64, -1494.61],
    [-68.29, -1510.76],
    [-31.98, -1518.33],
    [14.38, -1519.63],
    [102.85, -1529.54],
    [124.77, -1538.66],
    [162.05, -1567.91],
    [240.16, -1660.89],
    [255.02, -1673.39],
    [273.52, -1683.6],
    [297.14, -1691.98],
    [326.94, -1697.93],
    [437.21, -1701.65],
    [598.12, -1723.29],
    [676.13, -1739.45],
    [728.26, -1756.73],
    [771.52, -1766.05],
    [907.07, -1770.65],
    [952.39, -1776.55],
    [1003.48, -1788.81],
    [1040.23, -1804.33],
    [1054.81, -1822.33],
    [1062.61, -1841.91],
    [1063.1, -1852.19],
    [1322.23, -1853.85],
    [1332.18, -1855.09],
    [1367.77, -1872.23],
  ];
  if (Math.round(goal[0]) === 2414)
    return [
      ...coast,
      [1389.02, -1873.72],
      [1659.5, -1873.72],
      [1671.43, -1871.45],
      [1681.53, -1864.7],
      [1688.45, -1854.78],
      [1691.07, -1842.44],
      [1691.1, -1812.25],
      [1718.13, -1813.85],
      [1792.46, -1833.79],
      [1821.49, -1833.97],
      [1819.9, -1927.25],
      [1821.81, -1931.66],
      [1826.31, -1933.82],
      [2076.75, -1933.85],
      [2081.04, -1931.94],
      [2083.09, -1927.46],
      [2083.1, -1894.38],
      [2308.75, -1895.97],
      [2312.06, -1899.56],
      [2312.15, -1972.25],
      [2413.75, -1973.85],
      goal,
    ];
  const airport = [
    ...coast,
    [1529.88, -1873.72],
    [1528.15, -2013.63],
    [1533.41, -2053.46],
    [1539.86, -2072.64],
    [1559.91, -2107.63],
    [1573.3, -2122.81],
    [1605.15, -2147.27],
    [1642.48, -2162.76],
    [1662.19, -2166.69],
  ];
  switch (Math.round(goal[0])) {
    case 2785:
      return [
        ...airport,
        [2060.63, -2169.47],
        [2079.58, -2174.67],
        [2097.29, -2183.44],
        [2112.91, -2195.28],
        [2140.87, -2223.13],
        [2284.62, -2081.64],
        [2602.49, -2400.87],
        [2614.95, -2406.29],
        [2743.9, -2406.85],
        [2751.38, -2410.1],
        [2756.72, -2416.21],
        [2759.59, -2425.97],
        [2759.4, -2442.24],
        goal,
      ];
    case 2113:
      return [
        ...airport,
        [1702.45, -2167.97],
        [1961.63, -2167.97],
        [1963.22, -2109.89],
        [2117.61, -2112.85],
        goal,
      ];
    case 1764:
      return [
        ...airport,
        [1702.45, -2167.97],
        [1823.01, -2167.97],
        [1824.6, -2073.5],
        [1804.75, -2071.75],
        goal,
      ];
    default:
      throw Error('Unknown Los Santos yard ' + goal);
  }
}

// TRUCK chooses one of four timed yards at MAIN 2778368–2778479 and two
// fragile cargo yards at 2778617–2778674.
// Road nodes guide steering. The marked yard in Blueberry opens on the east.
const northRamp = [
  [-89, -1123],
  // The cab cuts west of the lane node as the attached rig comes round.
  [-87.5, -1107],
  [-78.28, -1070.22],
  [-82.07, -1045.02],
  [-106.4, -1004.4],
];
function deliveryRoute(goal) {
  const ramp = [...northRamp, [-122, -989], [-127, -984], [-121, -974]];
  const north = [
    [-106.37, -958.69],
    [-62.32, -869.97],
    [-7.92, -754.41],
    [22.36, -681.6],
    [47.8, -601.9],
    [52.34, -571.29],
    [50.58, -548.74],
    [31.18, -509.28],
  ];
  const town = [
    [4.08, -481.44],
    [-17.8, -464.46],
    [-107.04, -408.59],
    [-152.18, -370.06],
    [-205.96, -315.78],
    [-248.08, -264.06],
    [-285.5, -206.05],
    [-295.92, -183.09],
    [-306.58, -148.08],
    [-204.63, -175.93],
    [-120.4, -192.83],
    [-34.45, -204.84],
    [62.9, -212.22],
  ];
  const east = [
    [-101.59, -949.76],
    [-19.55, -780.19],
    [34.26, -648.54],
    [53.15, -660.86],
    [105.46, -680.88],
    [146.55, -684.47],
    [168.06, -682.34],
    [188.52, -669.48],
    [250.34, -580.17],
    [265.93, -569.76],
    [290.93, -566.47],
  ];
  switch (Math.round(goal[0])) {
    case -187:
      return [
        ...ramp,
        ...north,
        [14.14, -490.63],
        [-17.8, -464.46],
        [-87.56, -422.5],
        [-120.37, -397.88],
        [-169.53, -353.71],
        [-233.14, -283.86],
        goal,
      ];
    case 58:
      return [...ramp, ...north, ...town, goal];
    case 96:
      return [
        ...ramp,
        ...north,
        ...town,
        [106, -211],
        [120, -205],
        [122, -189],
        [119, -164],
        [113, -155],
        goal,
      ];
    case 810:
      return [
        ...ramp,
        ...east,
        [343.87, -573.58],
        [407.05, -586.19],
        [493.17, -611.03],
        [617.02, -654.65],
        [644.41, -661.06],
        [681.58, -664.1],
        [683.1, -599.98],
        [711.63, -601.6],
        [722.19, -594.79],
        [723.1, -529.99],
        [791.61, -531.72],
        [790.67, -589.01],
        [801.11, -596.59],
        [808.25, -596.73],
        goal,
      ];
    case 1338:
    case 1404:
      return [
        ...ramp,
        ...east,
        [313.69, -569.09],
        [417.55, -589.28],
        [457.54, -457.56],
        [490.05, -334.4],
        [510.44, -244.82],
        [527.33, -149.98],
        [531.72, -98.38],
        [532.72, -17.86],
        [558.76, -22.67],
        [569.14, -45.1],
        [589.33, -68.81],
        [607.42, -75.53],
        [624.45, -77.6],
        [633.72, -76.33],
        [652.65, -68.09],
        [706.58, -11.43],
        [743.47, 12.39],
        [761.46, 21.32],
        [818.1, 34.94],
        [839.63, 36.91],
        [859.06, 31.93],
        [886.32, 13.33],
        [914.44, -12.95],
        [922.79, -14.94],
        [965.44, -14.47],
        [1021, -3.08],
        [1105.05, 1.78],
        [1117.97, 5.72],
        [1160.51, 28.47],
        [1225.42, 71.81],
        [1237.71, 76.64],
        [1242.46, 123.29],
        [1252.9, 161.51],
        ...(goal[0] > 1400
          ? [
              [1350.33, 382.71],
              [1356.99, 377.21],
              [1394.29, 360.32],
            ]
          : []),
        goal,
      ];
    default:
      throw Error('Unknown delivery ' + goal);
  }
}

function checkScripts(s) {
  if (s.faults.length || s.errors.length || s.skipped.length)
    throw Error('Script or engine error ' + JSON.stringify(s));
}
// MAIN 2773381–2774067 gives the driver and hitch one shared countdown.
// Track both actual tow points as the cab pulls clear, stops and reverses.
// Only the game's ScanForTowLink can reattach the trailer.
async function recoverTrailer({ input, until, dir }, report, staged = false) {
  let phase = 'align',
    recovered = false,
    countdown = false,
    attempts = 0,
    linkedAt;
  await input.drive([], false);
  await until(
    'rehitch',
    () => recovered,
    async (s) => {
      if (s.mission !== 'TRUCK' || !s.ride || !s.car) throw Error('Lost the truck during recovery');
      const j = await report();
      checkScripts(j);
      if (!j.bar || !j.hitch || j.health.some((h) => h <= 0)) throw Error('Lost a tow point during recovery');
      if (j.recovery === 1) countdown = true;
      const { fx, fy, rate, speed } = s.car;
      const dx = j.hitch.x - j.bar.x,
        dy = j.hitch.y - j.bar.y;
      const along = -(fx * dx + fy * dy),
        lat = fx * dy - fy * dx,
        gap = Math.hypot(dx, dy);
      let keys = [];
      if (j.link) {
        linkedAt ??= s.ms;
        phase = 'linked';
        // Require a stable link through a script update. A jackknifed
        // trailer can connect for a single frame before breaking away.
        if (s.ms - linkedAt > 350 && j.recovery === 0 && j.remaining === 0) recovered = true;
        if (speed > 0.3) keys.push('Space');
      } else {
        if (linkedAt !== undefined) {
          linkedAt = undefined;
          phase = 'align';
        }
        const predicted = lat + rate * (along + 6) * 0.26;
        if (phase === 'align' && along >= 8 && Math.abs(predicted) < 0.66) phase = 'brake';
        // Give the legs time to raise the hitch. Reversing too soon
        // pushes the low trailer with the back of the chassis.
        if (phase === 'brake' && speed < 0.35 && j.hitch.z >= j.bar.z - 0.25) phase = 'reverse';
        if (phase === 'reverse' && (along < -0.4 || (gap < 1.4 && speed < 0.18 && Math.abs(lat) > 0.4))) {
          phase = 'align';
          attempts++;
        }
        const angle = Math.atan2(lat, Math.max(0.5, along));
        const reverse = phase === 'reverse';
        const steer = reverse ? angle + 0.24 * rate : phase === 'align' ? -angle - 0.26 * rate : 0;
        if (Math.abs(steer) > 0.022) keys.push(steer > 0 ? 'ArrowLeft' : 'ArrowRight');
        const limit = reverse ? Math.min(3.7, Math.max(1.2, gap * 0.7)) : Math.abs(angle) > 0.18 ? 4 : 3;
        if (phase === 'brake' || speed > limit + 0.6) keys.push('Space');
        else if (speed < limit) keys.push(reverse ? 'KeyS' : 'KeyW');
      }
      appendFileSync(
        dir + '/recovery.jsonl',
        JSON.stringify({ ...j, phase, attempts, gap, along, lat, keys }) + '\n',
      );
      await input.drive(keys, true);
    },
    66000,
  );
  if (staged && !countdown) throw Error('The staged disconnect did not trigger the recovery timer');
  console.log('Reattached trailer', { attempts, countdown, linkedAt });
}

const stage = process.argv.includes('--stage');
const stageUnhook = process.argv.includes('--stage-unhook');
if (stageUnhook && !stage) throw Error('The disconnect check requires --stage');
const stageArrival = process.argv.includes('--stage-arrival');
if (stageArrival && !stage) throw Error('The arrival check requires --stage');
const source = process.argv.indexOf('--jobs-from');
await replayFromSlot(
  {
    passes: 29,
    last: 'CAT_3',
    alternatives: stage ? [{ passes: 60, last: 'DESERT4' }] : [],
    resume: !stage,
    bindings: { log: 'jobs', vehicle: 74, passenger: 0 },
  },
  async (ctx) => {
    const { page, dir, read, input, until, walkStep, wait, drive, dist } = ctx;
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const report = () =>
      page.evaluate(() => {
        const g = window.__game,
          m = g.missionForProfiling(),
          r = m.runtime,
          i = (n) => r.globals.getInt32(4 * n, true),
          income = r.game.pickups.at(i(1933)),
          radar = r.game.radar,
          t = r.active.find(({ thread }) => thread.name === 'TRUCK')?.thread;
        const l = (n) => t?.locals.getInt32(4 * n, true),
          f = (n) => t?.locals.getFloat32(4 * n, true);
        const c = t && m.vehicles.exists(l(74)) && m.vehicles.entity(l(74)),
          truck = t && m.vehicles.exists(l(75)) && m.vehicles.entity(l(75));
        return {
          ms: g.gameTimeMs(),
          p: r.world.pedPosition(1),
          money: r.game.money,
          wanted: r.game.wanted.level,
          departed: l(106),
          contact: r.active.filter(({ thread }) => thread.name === 'TRUCKS').length,
          disc: r.game.pickups.at(i(878))?.position,
          marker: radar.traces[radar.index(i(22))]?.position,
          jobs: i(8159),
          complete: i(1492),
          depotIncome: income && { ...income.position, limit: income.price, rate: income.moneyPerDay },
          cities: r.game.stats.get(181),
          stats: [147, 0, 161, 162].map((n) => r.game.stats.get(n)),
          call: i(1412),
          pending: i(1413),
          type: l(86),
          stage: l(36),
          step: l(37),
          nearby:
            c &&
            l(88) === 6 &&
            [...g.fleet().cars]
              .filter((other) => !other.disposed && other !== c && other !== truck)
              .flatMap((other) => {
                const p = c.car.body.translation(),
                  q = other.car.body.translation();
                return Math.hypot(p.x - q.x, p.z - q.z) < 13
                  ? [[other.modelId, Math.round(q.x - p.x), Math.round(p.z - q.z)]]
                  : [];
              }),
          cabPos: c && r.world.vehiclePosition(l(74)),
          cabHeading: c && r.world.vehicleHeading(l(74)),
          trailerPos: truck && r.world.vehiclePosition(l(75)),
          trailerHeading: truck && r.world.vehicleHeading(l(75)),
          recovery: l(105),
          remaining: l(84),
          bar: c && truck && c.towBarPos(true, truck),
          hitch: c && truck && truck.towHitchPos(true, c),
          combo: [c?.modelId, truck?.modelId],
          link: c && truck && c.towedVehicle === truck && truck.towingVehicle === c,
          goal: [f(102), f(103), f(104)],
          mode: l(88),
          elapsed: l(47),
          deadline: l(81),
          paymentStage: l(92),
          health: [c?.health, truck?.health],
          allowance: l(90),
          baseFee: l(91),
          condition: i(8161),
          time: i(8162),
          fee: i(8160),
          faults: g.state().subsystemFaults,
          errors: m.gaveUp,
          skipped: [...m.skipped.values()],
        };
      });

    if (source >= 0) {
      const initial = await report();
      if (
        !stage ||
        ctx.before.last !== 'DESERT4' ||
        initial.cities < 2 ||
        initial.jobs ||
        initial.stats[2] ||
        initial.stats[3]
      )
        throw Error('Expected a staged Las Venturas campaign with no previous deliveries');
      const slot = JSON.parse(readFileSync(process.argv[source + 1], 'utf8'));
      const saved = slot.savedLocation.campaign;
      const jobs = Buffer.from(saved.globals, 'base64').readInt32LE(32636 - 8);
      const earnings = saved.ints[162 - 120];
      if (
        jobs !== 6 ||
        saved.ints[161 - 120] !== jobs ||
        !(earnings > 0) ||
        slot.sideJobs?.globals[32636] !== jobs ||
        slot.sideJobs.stats[162] !== earnings
      )
        throw Error('Expected matching campaign and side-job totals after six deliveries');
      console.log('Staging the previous trucking results', { jobs, earnings });
      await page.evaluate(
        ({ jobs, earnings }) => {
          const r = window.__game.missionForProfiling().runtime;
          r.globals.setInt32(32636, jobs, true);
          r.game.stats.set(161, jobs);
          r.game.stats.set(162, earnings);
        },
        { jobs, earnings },
      );
    }
    const start = await report();
    checkScripts(start);
    console.log('start', start);
    const gate =
      start.jobs >= 6 && start.cities < 2
        ? 'TRK_H17'
        : start.jobs >= 4 && start.cities < 1
          ? 'TRK_H18'
          : undefined;
    if ((!gate && ![0, 1, 2, 3, 4, 5, 6, 7].includes(start.jobs)) || start.contact !== 1 || !start.marker)
      throw Error('Expected the depot before one of the eight deliveries or a locked city');
    const { x, y, z } = start.marker;
    if (stage)
      await page.evaluate(
        ({ x, y, z }) =>
          window.__game.missionForProfiling().runtime.world.setPedCoordinates(1, x - 2.4, y, z + 1),
        start.marker,
      );
    else if (Math.hypot(start.p.x - x, start.p.y - y) > 80) throw Error('Expected a save at the depot');
    let answer = 0;
    await until(
      'contact',
      (s) => s.mission === 'TRUCK',
      async (s) => {
        if (!s.control || !s.ground || s.fade) return;
        if (s.busy) {
          if (s.help === 'ANSWER' && s.labels.includes('Action') && s.ms >= answer) {
            answer = s.ms + 30000;
            await input.drive([], false);
            await input.tap('Action');
          }
          return;
        }
        await walkStep(s, [x, y], 0.15);
      },
      85000,
    );
    console.log('launch', await report());
    if (gate) {
      // The depot still starts TRUCK. Its own script displays the city
      // requirement and returns control before ending the job.
      await until('gate', (s) => s.brief === gate && s.control && !s.fade && !s.ride, undefined, 15000);
      await until('return', (s) => !s.busy && s.control && !s.fade && !s.ride, undefined, 18000);
      const after = await report();
      console.log('gate', gate, after);
      checkScripts(after);
      if (
        after.contact !== 1 ||
        after.jobs !== start.jobs ||
        after.money !== start.money ||
        after.cities !== start.cities ||
        after.wanted !== start.wanted ||
        after.stats.some((v, i) => v !== start.stats[i])
      )
        throw Error('Changed progress after a locked delivery');
      if (errors.length) throw Error(errors.join(', '));
      return;
    }
    await until(
      'setup',
      (s) => s.mission === 'TRUCK' && s.control && !s.fade && s.ground && s.target?.id,
      undefined,
      35000,
    );
    console.log('setup', await report());
    await until(
      'approach',
      (s) => s.target?.selected && s.labels.includes('Enter') && dist(s, [s.target.x, s.target.y]) < 5.8,
      (s) => walkStep(s, s.target.door ?? [s.target.x, s.target.y], 0.18),
      26000,
    );
    await input.tap('Enter');
    const seated = await until(
      'board',
      (s) => s.ride === s.target?.id && s.car && s.control && s.labels.includes('Gas'),
      undefined,
      25000,
    );
    console.log('seat', seated.car, await report());
    if (seated.labels.includes('Arrows')) await input.tap('Arrows');
    await wait(450);
    const job = await report();
    console.log('next', job);

    checkScripts(job);
    const sixth = start.jobs === 5,
      seventh = start.jobs === 6,
      eighth = start.jobs === 7;
    // MAIN 2776715–6739 picks either western region for the sixth load.
    const regions = sixth ? [4, 5] : seventh ? [6, 7] : [start.jobs + 1];
    if (!job.link || !regions.includes(job.type)) throw Error('Unexpected rig or destination area');
    if (seventh && (job.mode !== 5 || job.baseFee !== 7000 || job.allowance !== 500 || !job.time))
      throw Error('Incorrect timed fragile cargo dispatch');
    if (eighth && (job.mode !== 6 || job.baseFee !== 10000 || job.wanted))
      throw Error('Incorrect Las Venturas illegal cargo dispatch');
    if (sixth && (job.mode !== 4 || job.baseFee !== 5000 || job.wanted))
      throw Error('Incorrect western illegal cargo dispatch');
    if (!sixth && job.type === 5 && (job.mode !== 3 || job.baseFee !== 4000 || job.allowance !== 250))
      throw Error('Incorrect San Fierro fragile cargo dispatch');
    if (job.type === 1 && (job.mode !== 2 || job.baseFee !== 1000 || !job.time))
      throw Error('Incorrect timed dispatch');
    if (job.type === 2 && (job.mode !== 1 || job.baseFee !== 1500 || job.allowance !== 500))
      throw Error('Incorrect fragile cargo dispatch');
    if (job.type === 3 && (job.mode !== 4 || job.baseFee !== 2000 || job.wanted))
      throw Error('Incorrect illegal cargo dispatch');
    const goal = job.goal.slice(0, 2);
    if (!sixth && job.type === 4 && (job.mode !== 2 || job.baseFee !== 3000 || !job.time))
      throw Error('Incorrect southern dispatch');
    const coastal = eighth && process.argv.includes('--coast');
    if (coastal && process.argv.includes('--hillside')) throw Error('Choose one route to Las Venturas');
    const route =
      job.type >= 4
        ? await longRoute(page, job, coastal)
        : job.type === 3
          ? cityRoute(goal)
          : deliveryRoute(goal);
    writeFileSync(dir + '/recovery.jsonl', '');
    if (stageUnhook) {
      // Move only the cab five metres forward. The game deploys the
      // unhitched trailer's support legs and starts the timer.
      await page.evaluate(() => {
        const m = window.__game.missionForProfiling(),
          r = m.runtime,
          w = r.world;
        const t = r.active.find(({ thread }) => thread.name === 'TRUCK').thread;
        const cab = t.locals.getInt32(74 * 4, true),
          load = t.locals.getInt32(75 * 4, true);
        const p = w.vehiclePosition(cab),
          a = (w.vehicleHeading(cab) * Math.PI) / 180;
        w.detachTrailerFromCab(load, cab);
        w.setCarCoordinatesNoOffset(cab, p.x - 5 * Math.sin(a), p.y + 5 * Math.cos(a), p.z);
      });
      await recoverTrailer(ctx, report, true);
    }
    if (stageArrival) {
      // Separate the last junction, depot cutscene and save from the full
      // drive. Keep the original attached pair, timers and police response.
      const turn = route.findIndex(([x, y]) => Math.hypot(x - 2549, y - 1693) < 4);
      if (!eighth || turn < 1 || Math.hypot(goal[0] - 2596.52, goal[1] - 1738.58) > 1)
        throw Error('Unknown final approach');
      // MAIN 2770345–2770471 checks that the trailer crosses the band
      // 20–40 metres from the depot. A direct warp misses the pursuit.
      await drive(
        'departure',
        cityRoute([2414, 0]).slice(0, 4),
        (s) => s.p.x < -106,
        false,
        true,
        seated.ride,
      );
      const departure = await report();
      checkScripts(departure);
      if (!departure.link || departure.departed !== 1 || departure.wanted !== 4)
        throw Error('Missed the four-star departure');
      console.log('Four-star departure', departure);
      route.splice(0, turn + 1, [2549, 1678], [2553, 1689], [2565, 1693]);
      await page.evaluate(() => {
        const g = window.__game,
          m = g.missionForProfiling(),
          r = m.runtime,
          w = r.world;
        const t = r.active.find(({ thread }) => thread.name === 'TRUCK').thread;
        const cab = t.locals.getInt32(74 * 4, true),
          tank = t.locals.getInt32(75 * 4, true);
        const c = m.vehicles.entity(cab),
          b = m.vehicles.entity(tank);
        for (const id of [cab, tank]) {
          w.setVehicleHeading(id, 0);
          w.setVehicleForwardSpeed(id, 0);
        }
        const hitch = b.towHitchPos(true, c),
          bar = c.towBarPos(true, b);
        const a = w.vehiclePosition(cab),
          p = w.vehiclePosition(tank);
        w.setCarCoordinatesNoOffset(
          tank,
          2549 + p.x - a.x + bar.x - hitch.x,
          1646 + p.y - a.y + bar.y - hitch.y,
          11.5 + p.z - a.z + bar.z - hitch.z,
        );
        w.setCarCoordinatesNoOffset(cab, 2549, 1646, 11.5);
        g.render().yaw = 0;
      });
      console.log('Staging final approach', await report());
    }
    const stars = job.mode === 6 ? 4 : job.mode === 4 ? 3 : 0;
    writeFileSync(dir + '/route.json', JSON.stringify(route));
    writeFileSync(dir + '/positions.jsonl', '');
    let last = 0,
      pursuit = false,
      pinnedSince,
      passing = false,
      nextBrake = 0,
      brakeUntil = 0;
    const finish = await drive(
      'delivery',
      route,
      (s) => {
        if (!s.busy || s.mission !== 'TRUCK') throw Error('Truck lost ' + s.ms);
        return dist(s, goal) < 7 && !s.control;
      },
      false,
      true,
      (await read('cab')).ride,
      async (s, keys, index) => {
        // Keep the accelerator down along the straights between the junctions.
        const { x, y } = s.p,
          { fx, fy, speed } = s.car;
        if (
          speed < 21 &&
          ((job.type >= 4 && speed < 16 && clearRoadAhead(s, route, index)) ||
            (job.type >= 3 && fy < -0.88 && y < -1150 && y > -1390) ||
            (job.type === 3 && fx > 0.91 && x > 325 && x < 980) ||
            (x > -150 && fy > 0.78 && y > -955 && y < (job.type >= 6 ? -713 : -610)) ||
            (job.type < 4 && y > -562 && y < -432 && fx < -0.56) ||
            // Keep climbing through the short lane segments on the hill.
            (job.mode === 4 && x < -276 && x > -302 && y > -874 && y < -799 && fy > 0.65 && speed < 10) ||
            // Cross the bridge at speed, leaving room to brake for the west turn.
            (job.mode === 4 && x < -75 && x > -223 && y > -432 && y < -296 && fx < -0.5 && fy > 0.48) ||
            (job.type < 4 && y > -430 && y < -228 && fx < -0.51 && fy > 0.51) ||
            (x < 72 && x > -245 && fx > 0.88 && y > -225 && y < -140) ||
            (y > -1102 && y < -1023 && fy > 0.76 && speed < 13) ||
            (job.type < 4 && y > -605 && y < -550 && fy > 0.9 && speed < 12))
        ) {
          if (keys.includes('Space')) keys.splice(keys.indexOf('Space'), 1);
          if (!keys.includes('KeyW')) keys.push('KeyW');
        }
        // Change pace on exposed roads to break the helicopter's two-second
        // prediction. Carry speed around shallow bends between short lane
        // segments, keeping the original braking near sharp turns and arrival.
        if (eighth && index > (coastal ? 3 : 8) && index + 2 < route.length) {
          const [tx, ty] = route[index];
          const dx = tx - x,
            dy = ty - y;
          const heading = (fx * dx + fy * dy) / (Math.hypot(dx, dy) || 1);
          const turn = route[index + 1];
          const ax = turn[0] - tx,
            ay = turn[1] - ty;
          const next = (fx * ax + fy * ay) / (Math.hypot(ax, ay) || 1);
          if (heading > 0.84 && (next > 0.65 || Math.hypot(dx, dy) > 31)) {
            if (speed > 17 && s.ms >= nextBrake) {
              brakeUntil = s.ms + 670;
              nextBrake = s.ms + 4200;
            }
            const limit = s.ms < brakeUntil ? 8 : heading > 0.97 && next > 0.9 ? 22 : 14;
            for (const key of ['Space', 'KeyW']) if (keys.includes(key)) keys.splice(keys.indexOf(key), 1);
            if (speed > limit + 1) keys.push('Space');
            else if (speed < limit) keys.push('KeyW');
          }
        }
        let j;
        if (s.ms >= last) {
          last = s.ms + 650;
          j = await report();
          // A cruiser can sit across the grille along the coast or in
          // Las Venturas. Only use the left lane on open straights.
          const beach = coastal && x > 330 && x < 982 && y < -1690 && y > -1810;
          const venturas = x > 1820 && x < 2025 && Math.abs(y - 833) < 9;
          if (eighth && (beach || venturas) && fx > 0.88) {
            const pinned = speed < 10 && j.nearby.some(([, dx, dy]) => dx > 0 && dx < 9 && Math.abs(dy) < 2);
            pinnedSince = pinned ? (pinnedSince ?? s.ms) : undefined;
            if (
              pinnedSince !== undefined &&
              s.ms - pinnedSince > 1100 &&
              !j.nearby.some(([, , dy]) => dy > 2 && dy < 8)
            )
              passing = true;
          } else {
            pinnedSince = undefined;
            passing = false;
          }
        }
        if (passing) {
          const [px, py] = route[index - 1],
            [tx, ty] = route[index];
          const lane = y > 0 ? 838.5 : py + ((ty - py) * (x + 11 - px)) / Math.max(1, tx - px) + 4;
          const steer = Math.atan2(fx * (lane - y) - fy * 11, fx * 11 + fy * (lane - y)) - 0.3 * s.car.rate;
          for (const key of ['ArrowLeft', 'ArrowRight'])
            if (keys.includes(key)) keys.splice(keys.indexOf(key), 1);
          if (Math.abs(steer) > 0.07) keys.push(steer > 0 ? 'ArrowLeft' : 'ArrowRight');
        }
        if (j) {
          if (passing) j.overtaking = true;
          appendFileSync(dir + '/positions.jsonl', JSON.stringify({ ...j, index, keys }) + '\n');
          checkScripts(j);
          if (stars && j.departed === 1 && j.wanted >= stars) pursuit = true;
          if (!j.link) {
            await recoverTrailer(ctx, report);
            passing = false;
            pinnedSince = undefined;
            return 'recovered';
          }
        }
      },
    );
    const stopped = await report();
    console.log('finish', finish.ms, stopped);
    const delivered = await until('delivered', (s) => !s.busy && s.control && !s.fade, undefined, 65000);

    const paid = await report();
    console.log('paid', delivered.ms, paid);
    checkScripts(paid);
    const verify = (s) => {
      checkScripts(s);
      const asset = s.depotIncome;
      if (
        eighth &&
        (s.complete !== 1 ||
          asset?.x !== -82.25 ||
          asset.y !== -1135.5 ||
          asset.z !== 0.5 ||
          asset.limit !== 2000 ||
          asset.rate !== 2000)
      )
        throw Error('Incorrect Flint asset ' + JSON.stringify(s));
      if (
        s.contact !== 1 ||
        s.cities !== start.cities ||
        (stars && s.wanted !== 0) ||
        s.jobs !== start.jobs + 1 ||
        // Road pickups can change the balance between dispatch and arrival.
        s.money !== stopped.money + paid.fee ||
        s.stats[0] !== start.stats[0] + Number(eighth) ||
        s.stats[1] !== start.stats[1] + Number(eighth) ||
        s.stats[2] !== start.stats[2] + 1 ||
        s.stats[3] !== start.stats[3] + paid.fee
      )
        throw Error('Incorrect delivery credit ' + JSON.stringify(s));
    };
    if (paid.fee <= 0 || paid.fee > job.baseFee || delivered.ride || delivered.last !== ctx.before.last)
      throw Error('Delivery failed');
    if (stars && (!pursuit || paid.wanted || paid.fee !== job.baseFee))
      throw Error('Incorrect pursuit or payment on illegal delivery');
    let expected = job.baseFee;
    if (job.mode === 2 || job.mode === 5) {
      // MAIN 2775465–5692 halves the payment for each late window.
      const stage = stopped.paymentStage;
      expected = Math.trunc(job.baseFee / 2 ** (stage - 1));
      if (![1, 2, 3, 4].includes(stage) || stopped.baseFee !== expected)
        throw Error('Incorrect timed payment ' + JSON.stringify({ stage, fee: paid.fee }));
    }
    if (job.mode === 1 || job.mode === 3 || job.mode === 5) {
      // MAIN 2775310–5455 copies the lower health to both halves and
      // 2775750–5830 truncates the condition before applying the percentage.
      const condition = Math.trunc(((Math.trunc(Math.min(...stopped.health)) - 250) * 100) / job.allowance);
      expected = Math.trunc((expected * condition) / 100);
      if (stopped.condition !== condition) throw Error('Incorrect fragile cargo payment');
    }
    if (paid.fee !== expected) throw Error('Incorrect delivery fee ' + JSON.stringify({ expected, paid }));
    verify(paid);
    if (process.argv.includes('--check-save')) {
      const disc = paid.disc;
      await page.evaluate(
        ({ x, y, z }) => window.__game.missionForProfiling().runtime.world.setPedCoordinates(1, x + 5, y, z),
        disc,
      );
      await until(
        'pine',
        (s) => s.ground && s.control && !s.loading && !s.fade && dist(s, [disc.x, disc.y]) < 8,
        undefined,
        35000,
      );
      const slot = await saveAtPine(ctx, disc, delivered);
      const after = await report();
      console.log('reloaded', after);
      verify(after);
      writeFileSync(dir + '/after-truck.json', slot);
    }
    if (errors.length) throw Error(errors.join(', '));
  },
);
