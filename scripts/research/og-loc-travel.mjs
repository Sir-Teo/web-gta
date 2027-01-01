// Both OG Loc contacts use the same roads between Grove Street and Burger Shot.
export const cars = [405, 492, 600];
export async function getOut({ input, until }) {
  await input.tap('Exit');
  return until('on-foot', (s) => !s.ride && s.ground && s.control);
}

export async function visitBurgerShot(context) {
  const { getRide, drive, dist, walk, until, walkStep } = context;
  const ride = await getRide(cars);
  const route = [
    [2481, -1659],
    [2355, -1659],
    [2343, -1659],
    [2343, -1732],
    [2185, -1732],
    [2184, -1746],
    [2177, -1752],
    [2082, -1752],
    [1822, -1752],
    [1822, -1832],
    [1793, -1832],
    [1718, -1812],
    [1690, -1812],
    [1690, -1842],
    [1681, -1863],
    [1660, -1872],
    [1389, -1872],
    [1368, -1871],
    [1332, -1853],
    [1062, -1852],
    [1054, -1823],
    [1040, -1806],
    [1013, -1794],
    [939, -1776],
    [907, -1772],
    [810, -1769],
    [810, -1675],
    [812, -1650],
    [815, -1635],
  ];
  await drive(
    'burger',
    route,
    (s) => s.car?.speed < 1.6 && dist(s, route.at(-1)) < 4,
    false,
    true,
    ride.ride,
  );
  await getOut(context);
  await walk('counter', [800, -1626], 1.25, true, true);
  await until(
    'contact',
    (s) => !!s.mission,
    (s) => walkStep(s, s.counter, 0.21),
    32000,
  );
}
export const eastToGrove = [
  [916, -1786],
  [998, -1805],
  [1033, -1819],
  [1046, -1843],
  [1046, -1852],
  [1180, -1853],
  [1332, -1853],
  [1368, -1871],
  [1389, -1872],
  [1510, -1872],
  [1660, -1872],
  [1681, -1863],
  [1690, -1842],
  [1690, -1812],
  [1718, -1812],
  [1793, -1832],
  [1822, -1832],
  [1822, -1752],
  [1950, -1752],
  [2082, -1752],
  [2177, -1752],
  [2184, -1746],
  [2185, -1732],
  [2343, -1732],
  [2343, -1659],
  [2481, -1659],
  [2495, -1675],
];

export async function returnToGrove(context, fromBurgerShot = false) {
  const { page, walk, until, dist, getRide, drive, input, read } = context;
  const route = eastToGrove;
  const models = fromBurgerShot
    ? cars
    : await page.evaluate(() => {
        const g = window.__game,
          p = g.sim.player.position;
        return [...g.fleet().cars]
          .filter(
            (c) =>
              !c.disposed &&
              c.car.body.isEnabled() &&
              !c.locked &&
              c.health > 500 &&
              !c.autopilot &&
              !c.occupied &&
              c.speed2D() < 0.01,
          )
          .flatMap((c) => {
            const t = c.car.body.translation();
            if (Math.abs(t.y - p.y) > 3 || Math.abs(t.z - p.z) > 14 || t.x < p.x - 10 || t.x > p.x + 36)
              return [];
            return [c.modelId];
          });
      });
  console.log('roadside vehicles', models);
  if (models.length) {
    const ride = await getRide(models);
    await drive(
      'home',
      fromBurgerShot ? [[815, -1675], [815, -1774], ...route] : route,
      (s) => s.car?.speed < 1.5 && dist(s, route.at(-1)) < 5,
      false,
      true,
      ride.ride,
    );
    await input.tap('Exit');
    await until('out', (s) => !s.ride && s.ground && s.control);
    await walk('street', [2495, -1675], 1.1, true, true);
  } else {
    // The foot route may take longer than the walking watchdog on the
    // two long boulevards. Use shorter legs without changing the road.
    let { p } = await read('walk-home');
    for (const [x, y] of route) {
      const start = p,
        legs = Math.ceil(Math.hypot(x - start.x, y - start.y) / 90);
      for (let n = 1; n <= legs; n++) {
        const q = [start.x + ((x - start.x) * n) / legs, start.y + ((y - start.y) * n) / legs];
        p = (await walkStreet(context, 'home-' + x + '_' + y + '-' + n, q)).p;
      }
    }
  }
  return read('home-check');
}

// Traffic can stop nose-to-nose with CJ. A jump at the bumper of a
// moving vehicle won't get him through it. Take a few steps sideways,
// trying the opposite side if the first one is blocked.
async function walkStreet({ until, dist, walkStep }, label, target) {
  let best = Infinity,
    progress,
    detour,
    attempts = 0;
  return until(
    label,
    (s) => dist(s, target) < 1.55,
    (s) => {
      const d = dist(s, target);
      if (d < best - 0.4 || !s.control || !s.ground) {
        best = d;
        progress = s.ms;
        attempts = 0;
      }
      if (detour && (dist(s, detour.point) < 0.6 || s.ms >= detour.until)) {
        detour = undefined;
        progress = s.ms;
      }
      if (!detour && s.ms - progress > 1200) {
        const side = ++attempts % 2 ? 1 : -1;
        const dx = (target[0] - s.p.x) / d,
          dy = (target[1] - s.p.y) / d;
        detour = {
          point: [s.p.x - dy * side * 3.1 - dx * 0.55, s.p.y + dx * side * 3.1 - dy * 0.55],
          until: s.ms + 1450,
        };
        console.log('sidestep', label, s.ms, s.enterName);
      }
      return walkStep(s, detour?.point ?? target, 0.3, true, attempts > 1 && !s.enterName && !detour);
    },
  );
}
