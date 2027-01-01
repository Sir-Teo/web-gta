// node scripts/research/first-date-touch.mjs PORT after-badlands.json OUTPUT [--tanker | --deliver [--direct | --defend | --short-wait]]
// The game supplies the parked vehicle, call and contact. Only touch input
// moves CJ and the car. The observer also reads script state and positions.
import { replayFromSlot } from './ryder-replay.mjs';
import { takeTanker } from './tanker-touch.mjs';

// Follow the installed road nodes from the Angel Pine driveway to the bar.
// Start the eastbound hairpin early to stay on the inside of the bend.
const travel = [
  [-2116, -2511],
  [-2109, -2509],
  [-2105, -2503.88],
  [-2074.24, -2467.74],
  [-2021.8, -2510.56],
  [-2001.55, -2487.29],
  [-1975.03, -2484.33],
  [-1955.54, -2475.36],
  [-1920.39, -2442.65],
  [-1888, -2419.59],
  [-1832.24, -2344.98],
  [-1812.78, -2328.02],
  [-1795.41, -2317.23],
  [-1778.08, -2313.04],
  [-1728.28, -2314.47],
  [-1704.77, -2311.08],
  [-1690.71, -2301.57],
  [-1682, -2290.75],
  [-1675.31, -2255.21],
  [-1673.03, -2218.5],
  [-1676.16, -2170.75],
  [-1628.6, -2176.1],
  [-1545.71, -2158.95],
  [-1479.75, -2151.6],
  [-1424.11, -2161.31],
  [-1389.84, -2174.36],
  [-1293.19, -2198.54],
  [-1278.48, -2226.87],
  [-1253.32, -2316.56],
  [-1241.36, -2330.39],
  [-1204.77, -2351.65],
  [-1151.83, -2371.91],
  [-1084.72, -2380.83],
  [-995.55, -2373.21],
  [-956.34, -2358.71],
  [-917.61, -2376.17],
  [-879.39, -2400.96],
  [-840.01, -2430.21],
  [-813, -2455],
  [-800, -2465],
  [-784, -2460],
  [-766.64, -2444.39],
  [-739.49, -2401.68],
  [-719.66, -2359.02],
  [-683.5, -2260.81],
  [-667.1, -2228.03],
  [-645.2, -2200.71],
  [-631.49, -2189.62],
  [-596.65, -2172.73],
  [-558.15, -2165.21],
  [-508.15, -2168.95],
  [-420.5, -2197.81],
  [-400.83, -2197.84],
  [-382.61, -2188.33],
  [-313.05, -2116.56],
  [-262.46, -2082.81],
  [-254, -2067.94],
  [-279.9, -1880.56],
  [-257.58, -1778.56],
  [-242.93, -1687.69],
  [-231.77, -1665.35],
  [-219.45, -1651.34],
  [-201.68, -1637.87],
  [-184.92, -1631.66],
  [-112.89, -1629.83],
  [-71.46, -1614.52],
  [-48.56, -1594.19],
  [-36.1, -1574.9],
  [-26.23, -1550.37],
  [-21.78, -1517.66],
  [92.33, -1528.04],
  [108.55, -1488.98],
  [172.9, -1403.97],
  [236.89, -1343.24],
  [282.56, -1309.8],
  [360.58, -1266.56],
  [567.22, -1186.24],
  [594.94, -1171.88],
  [606.42, -1161.72],
  [614.28, -1146.6],
  [612.8, -1131.5],
  [606.74, -1120.41],
  [644.61, -1096.64],
  [679.46, -1057.51],
  [709.16, -1003.14],
  [684.75, -982],
  [671.19, -950.8],
  [629.44, -880.05],
  [622.05, -851.84],
  [615.96, -761.91],
  [600.96, -704.79],
  [603.59, -698.88],
  [609.5, -696.7],
  [681.49, -696.72],
  [683, -530],
  // Stop on the east shoulder before the bar. Cross traffic at the
  // junction can collide with the stationary passenger as she boards.
  [687.5, -494],
];
await replayFromSlot(
  {
    passes: 28,
    last: 'BCRASH1',
    bindings: { log: 'road', vehicle: 327, passenger: 147, globalPassenger: true },
  },
  async (ctx) => {
    const { walk, page, until, wait, dist, input, shot, drive, walkStep } = ctx;
    const contact = await page.evaluate(() => {
      const r = window.__game.missionForProfiling().runtime,
        radar = r.game.radar;
      const marker = radar.traces[radar.index(r.globals.getInt32(1932, true))];
      return r.globals.getInt32(5424, true) === 1 && marker?.sprite === 37 && marker.position;
    });
    if (!contact || Math.hypot(contact.x - 681.595, contact.y + 478.791) > 0.1)
      throw Error('Expected the Dillimore contact');
    await walk('trailers', [-2052, -2529], 1, true);
    await walk('row', [-2053, -2511], 1.1, true);
    await walk('gate', [-2044, -2503], 1.1, true);
    await walk('road', [-2045, -2488], 1.2, true);
    await walk('crosswalk', [-2078, -2464], 1.3, true, true);
    await walk('street', [-2109, -2498], 1.3, true, true);
    await walk('driveway', [-2119, -2509], 1, true, true);
    const parkedDoor = (radius) =>
      page.evaluate((limit) => {
        const g = window.__game;
        let nearest = limit,
          choice;
        for (const c of g.fleet().cars) {
          if (c.disposed || c.locked || !c.car.body.isEnabled()) continue;
          // The farm tractor can occupy the first space. Its central
          // steering position leaves no separate place for Catalina.
          const driver = c.seatPosition('driver'),
            passenger = c.seatPosition(0);
          if (
            !c.scriptPassengerCapacity ||
            !driver ||
            !passenger ||
            Math.hypot(driver.x - passenger.x, driver.y - passenger.y) < 0.25
          )
            continue;
          const p = c.car.body.translation();
          const distance = Math.hypot(p.x + 2124.8, p.z - 2503.94);
          if (distance > nearest || c.wrecked || c.occupied || c.autopilot || c.speed2D() > 0.01) continue;
          const point = g.carEntry().doorPoint(c, 'left');
          if (!point) continue;
          const d = c.worldPoint(point);
          nearest = distance;
          choice = [d.x, -d.z, c.modelId];
        }
        return choice;
      }, radius);
    // The first space can be empty. Give the lot time to stream,
    // then look at the adjoining spaces before abandoning the walk.
    let door = await parkedDoor(2.5);
    for (let attempt = 0; !door && attempt < 8; attempt++) {
      await wait(500);
      door = await parkedDoor(13);
    }
    if (!door) throw Error('No available car at the parking lot');
    console.log('door', door);
    await until(
      'to-door',
      (s) => s.labels.includes('Enter') && dist(s, door) < 2.65,
      (s) => ctx.walkStep(s, door, 0.3, true),
      16000,
    );
    await input.tap('Enter');
    const rider = await until('enter', (s) => s.ride && s.car && s.labels.includes('Gas'), undefined, 18000);
    if (rider.labels.includes('Arrows')) await input.tap('Arrows');
    await wait(500);
    console.log('ride', rider.p, rider.car);
    const driveTo = await drive(
      'dillimore',
      travel,
      (s) => dist(s, travel.at(-1)) < 5,
      false,
      true,
      rider.ride,
    );
    console.log('arrived', driveTo.ms, driveTo.p, driveTo.passenger);
    let exit = 0;
    await until(
      'park',
      (s) => !s.ride && s.ground && s.control,
      async (s) => {
        if (!s.ride) return;
        if (s.car?.speed > 1) return input.drive(['Space'], true);
        await input.drive([], false);
        if (s.ms >= exit && s.labels.includes('Exit')) {
          await input.tap('Exit');
          exit = s.ms + 3000;
        }
      },
      16000,
    );
    const carDoor = () =>
      page.evaluate((id) => {
        const g = window.__game,
          m = g.missionForProfiling(),
          e = m.vehicles.entity(id);
        if (!e || e.disposed) return;
        const d = e.worldPoint(g.carEntry().doorPoint(e, 'left'));
        return [d.x, -d.z];
      }, rider.ride);
    console.log('door before intro', await carDoor());
    // Sweet can call before the first job. The script reserves the mission
    // slot while the phone is ringing, even inside the marker.
    let answered = 0;
    await until(
      'catalina',
      (s) => s.mission === 'CATALIN',
      async (s) => {
        if (s.busy) {
          if (s.help === 'ANSWER' && s.labels.includes('Action') && s.ms > answered) {
            const line = await page.evaluate(() => {
              const r = window.__game.missionForProfiling().runtime;
              return {
                call: r.globals.getInt32(5648, true),
                pending: r.globals.getInt32(5652, true),
                threads: r.active.map((t) => t.thread.name).filter((n) => n.startsWith('MOB')),
              };
            });
            console.log('Answer in Dillimore', line);
            answered = s.ms + 32000;
            // A ring can interrupt a stride. Lift the steering finger
            // before tapping so CJ stops while he is on the phone.
            await input.drive([], false);
            await input.tap('Action');
          }
          return input.drive([], false);
        }
        await walkStep(s, [681.595, -478.791], 0.21);
      },
      130000,
    );
    let max = 0,
      heard = false,
      seen = false;
    const intro = await until(
      'first-date',
      (s) => s.mission === 'CATALIN' && seen && !s.scene && !s.fade && s.control,
      async (s) => {
        if (s.scene === 'cat_1') {
          max = Math.max(max, s.time);
          heard ||= s.track === 655;
          if (!seen && s.time > 12100 && s.cast === 9) {
            await shot('bar');
            seen = true;
          }
        }
      },
      115000,
    );
    console.log('first-date', intro.p, heard, seen, max, intro.passes);
    if (!heard || max < 22000 || intro.passes !== 28) throw Error('Incomplete First Date');
    const returnDoor = await carDoor();
    console.log('door after intro', returnDoor);
    if (!returnDoor) throw Error('The car was not retained');
    // Traffic can halt in front of the bar during the cutscene. Cross
    // to the east of the stopped lane before heading to the parked car.
    if (returnDoor[1] < -490) await walk('bar-crossing', [686, -486], 1.1, false, true);
    await until(
      'back-to-car',
      (s) => s.ride || (s.labels.includes('Enter') && dist(s, returnDoor) < 2.7),
      (s) => walkStep(s, returnDoor, 0.2),
      22000,
    );
    await input.tap('Enter');
    let nextShot = 0;
    const shared = await until(
      'board',
      (s) => s.ride === rider.ride && s.passenger === s.ride && s.labels.includes('Gas'),
      async (s) => {
        if (s.mission !== 'CATALIN') throw Error('Lost Catalina while boarding');
        if (s.ms >= nextShot) {
          const rider = await page.evaluate(() => {
            const r = window.__game.missionForProfiling().runtime;
            return r.world.pedPosition(r.globals.getInt32(588, true));
          });
          console.log('boarding', s.ms, rider, s.passengerHealth);
          nextShot = s.ms + 1200;
        }
      },
      76000,
    );
    if (shared.labels.includes('Arrows')) await input.tap('Arrows');
    const choices = () =>
      page.evaluate(() => {
        const g = window.__game,
          m = g.missionForProfiling(),
          r = m.runtime,
          radar = r.game.radar;
        const i = (n) => r.missionLocals.getInt32(n * 4, true);
        return {
          flags: [238, 239, 240, 241].map(i),
          marks: [242, 243, 244, 245].map((n) => radar.traces[radar.index(i(n))]?.position),
        };
      });
    let all;
    await until(
      'robberies',
      (s) => all?.flags.every((x) => x === 1),
      async () => {
        all = await choices();
      },
      76000,
    );
    console.log('choices', shared.p, shared.ride, shared.passenger, all);

    if (all.marks.some((m) => !m) || shared.passes !== 28) throw Error('Missing robbery markers');
    const deliver = process.argv.includes('--deliver');
    if (deliver || process.argv.includes('--tanker')) await takeTanker(ctx, all.marks, deliver);
  },
);
