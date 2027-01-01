// Drive the original mission through both switches from the Catalyst save.
// Coordinates are in script space. Read positions and health, then use the
// touch controls even for aiming. No placement or mission state writes.
export async function reachForklift({
  page,
  watch,
  until,
  dist,
  wait,
  board,
  walk,
  drive,
  read,
  input,
  shot,
}) {
  await watch(
    'RYDER2',
    'opening-complete',
    'ryder2a',
    4,
    719,
    20000,
    (s) => s.target && s.control && !s.fade && !s.scene,
  );
  await board('mule');

  const gate = [2699.29, -2395.01];
  const path = [
    [2474, -1659],
    [2343, -1659],
    [2257, -1659],
    [2230, -1652],
    [2220, -1692],
    [2216, -1732],
    [2216, -1894],
    [2214, -1972],
    [2214, -2002],
    [2220, -2017],
    [2305, -2102],
    [2369, -2166],
    [2476, -2273],
    [2553, -2350],
    [2599, -2396],
    [2615, -2405],
    [2673, -2405],
    [2686, -2400],
    gate,
  ];
  await drive('to-gate', path, (s) => !s.control && dist(s, gate) < 7, false, true);
  const state = await until(
    'dock-intro',
    (s) => s.control && !s.fade && s.ground && !s.ride && s.brief === 'RY2_59',
    undefined,
    120000,
  );

  if (state.missionStage !== 3 || state.passenger !== state.target?.id) throw Error('Missing dock handoff');
  await shot('at-gate');
  let nextTap = 0;
  await until(
    'select-rifle',
    (s) => s.weapon === 31,
    async (s) => {
      if (s.labels.includes('Aim') && s.ms >= nextTap) {
        await page.locator('.weapon-slot').tap({ timeout: 2500 });
        nextTap = s.ms + 520;
      }
    },
    10000,
  );
  // The takeoff animation carries CJ another metre before the ledge scan.
  await walk('back-from-wall', [2713.4, -2396], 0.7);
  await walk('approach-wall', [2717.55, -2396], 0.65);
  await wait(480);
  await input.hold('Jump', () =>
    page.waitForFunction(
      () => {
        const g = window.__game,
          p = g.missionForProfiling().runtime.world.pedPosition(1);
        return g.sim.player.grounded && p.x > 2720 && p.z > 15 && !g.sim.climbing;
      },
      undefined,
      { timeout: 12000 },
    ),
  );
  await wait(300);
  const atop = await read('climbed');
  if (atop.p.x < 2720 || atop.p.z < 15) throw Error('missed wall');
  await shot('wall');
  await walk('yard', [2725, -2399], 0.8, true);
  const observe = (guard) =>
    page.evaluate((guard) => {
      const g = window.__game,
        r = g.missionForProfiling().runtime,
        t = r.active.find((a) => a.thread.name === 'RYDER2')?.thread,
        w = r.world;
      if (!t) throw Error('Lost RYDER2');
      const v = (i) => t.locals.getInt32(i * 4, true);
      const h = guard && v(guard);
      return {
        aim: g.weapons().aiming,
        switches: [v(133), v(132)],
        target: h > 1 && w.pedExists(h) && w.pedHealth(h) > 0 ? w.pedPosition(h) : undefined,
      };
    }, guard);
  const dockStage = async () => (await observe()).switches;
  const shootGuard = async (i) => {
    for (let n = 0; n <= 10; n++) {
      const { aim, target } = await observe(i);
      if (!target) {
        if (aim) await input.tap('Aim');
        return;
      }
      if (n === 10) throw Error('Guard ' + i + ' survived');
      if (!aim) {
        await input.tap('Aim');
        await wait(350);
      }
      for (let j = 0; j < 5; j++) {
        const s = await read('aim' + i),
          a = Math.atan2(target.x - s.p.x, target.y - s.p.y) + s.camera,
          diff = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(diff) < 0.055) break;
        await input.look(Math.max(-240, Math.min(172, diff / 0.0048)), 0);
      }
      await wait(490);
      await shot('aim-' + i + '-' + n);
      await input.hold('Fire', () => wait(520));
      await wait(125);
    }
  };
  // Project the keypad into the aiming camera. The native free-aim sight
  // is at 53% across, 40% down. Each correction is a real touch drag.
  const align = async (target) => {
    if (!(await page.evaluate(() => window.__game.weapons().aiming))) {
      await input.tap('Aim');
      await wait(400);
    }
    for (let i = 0; i < 8; i++) {
      if (await input.aimAt(target, 0.006)) return;
      await wait(90);
    }
  };
  async function openDoor(target, index) {
    for (let i = 0; i < 4; i++) {
      await align(target);
      await shot('aligned-' + index + '-' + i);
      await input.hold('Fire', () => wait(310));
      await wait(340);
      const switches = await dockStage();
      console.log('hit', index, JSON.stringify(switches));
      if (switches[index] > 0) {
        await input.tap('Aim');
        return;
      }
    }
    throw Error('missed switch ' + index);
  }
  await shootGuard(103);
  await walk('face-gate', [2727.5, -2412.1], 0.85, true);
  await wait(510);
  await openDoor([2720.475, -2411.856, 14.025], 0);
  await until('open-gate', (s) => s.missionStage === 4, undefined, 15000);
  await wait(2900);
  await shootGuard(102);
  await walk('approach-warehouse', [2751, -2421], 1, true);
  await walk('around-truck', [2753, -2410], 0.85, true);
  await shootGuard(106);
  await walk('warehouse', [2767, -2423.2], 0.85, true);
  await wait(500);
  await openDoor([2774.148, -2423.23, 14.435], 1);
  await wait(1400);
  await walk('doorstep', [2773.1, -2418], 0.8);
  await shootGuard(104);
  await shootGuard(105);
  await walk('into-aisle', [2789.8, -2416.95], 0.8, true);
  await wait(460);
  await input.tap('Enter');
  await until('forklift', (s) => s.labels.includes('Lift') && s.control, undefined, 18000);
  const ready = await read('ready');
  if (ready.missionStage !== 5 || !(ready.passengerHealth > 0) || !(await dockStage()).every((v) => v === 2))
    throw Error('Missing loading objective');
  console.log('forklift', ready.ms, ready.ride, ready.hp, ready.passengerHealth);
}

export async function loadMule({ page, read, shot, until }) {
  // The first pair of boxes blocks the pair behind it. Take both
  // outdoor boxes from the east, returning backwards through the gap.
  const route = [68, 66, 69, 67, 82, 75];
  await page.waitForFunction(
    () => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        t = r.active.find((a) => a.thread.name === 'RYDER2')?.thread;
      if (!t) return false;
      const v = (i) => t.locals.getInt32(i * 4, true);
      return (
        v(196) === 1 &&
        v(34) === 5 &&
        r.world.pedIsSittingInCar(1, v(99)) &&
        !!g.scriptObjectViews().bodyOf(v(93))
      );
    },
    undefined,
    { timeout: 18000 },
  );
  const before = await read('fork-ready');
  const log = (msg) => {
    if (msg.text().startsWith('cargo ')) console.log(msg.text());
  };
  page.on('console', log);
  try {
    const result = await page.evaluate(async (route) => {
      const { loadRyderCargo } = await import('/tests/browser/ryder2Loading.ts');
      return loadRyderCargo({ campaign: true, full: true, route });
    }, route);
    console.log('load', JSON.stringify(result));
    if (
      result.collision.toUpperCase() !== 'FAKE_MULE_COL' ||
      result.faults.length ||
      result.count !== 6 ||
      result.required !== 6 ||
      result.delivered.some(
        (d, i) =>
          !d.freed ||
          !d.seated ||
          d.index !== route[i] - 62 ||
          !d.lifted.attached ||
          d.lifted.crate.z - d.before.crate.z < 0.7,
      )
    )
      throw Error('Incomplete physical load');
  } finally {
    page.off('console', log);
  }
  const takeover = await until(
    'take-mule',
    (s) => s.missionStage === 6 && s.control && !s.fade && s.brief === 'RY2_67',
    undefined,
    30000,
  );
  if (takeover.ride !== before.ride) throw Error('Missing Mule prompt');
  // Stay seated until the Mule would have risen clear of the yard
  // with the old suspension bug. Sample before and after the exit.
  const at = before.target.z;
  await until(
    'held-mule',
    (s) => {
      if (Math.abs(s.target.z - at) > 0.05) throw Error('Mule moved inside the temporary collision model');
      return s.ms - takeover.ms >= 1800;
    },
    undefined,
    4000,
  );
  await shot('loaded');
}

export async function returnMule({ page, input, until, dist, walk, drive, shot, before, saveRyderProgress }) {
  await input.tap('Exit');
  const out = await until('dismount', (s) => !s.ride && s.control && s.ground && !s.fade, undefined, 16000);
  await walk('around-mule', [2768.2, -2420.2], 0.85, true);
  const atDoor = await until(
    'loaded-door',
    (s) => s.target?.selected && s.labels.includes('Enter'),
    undefined,
    4500,
  );
  if (Math.abs(out.target.z - atDoor.target.z) > 0.3) throw Error('Unstable Mule on exit');
  let nextEntry = 0;
  // Ryder stands in the cargo bay using ATTACH_CHAR_TO_CAR (828095).
  // pedVehicle is empty for this part of the mission.
  const ready = await until(
    'getaway',
    (s) => s.ride && s.ride === s.target.id && s.car && s.labels.includes('Gas') && s.control,
    async (s) => {
      // A running approach can end at the door without opening it.
      // Never press Enter a second time during an active entry task.
      if (
        s.ms < nextEntry ||
        s.ride ||
        s.entryPhase ||
        !s.control ||
        !s.ground ||
        !s.target?.selected ||
        !s.labels.includes('Enter')
      )
        return;
      console.log('board loaded Mule', s.ms, s.entryCancelled);
      await input.tap('Enter');
      nextEntry = s.ms + 1800;
    },
    20000,
  );
  // Each waypoint is a braking point. Keep a continuous line across
  // the bridge instead of slowing at every straight road node.
  const path = [
    [2737, -2405.5],
    [2616, -2405],
    [2599, -2396],
    // Start turning before reaching the junction. A narrow service
    // alley leads to the south entrance. The west face is a wall.
    [2231, -2023],
    [2244, -2017],
    // The loading platform starts at x=2370 on the south side.
    // Shift north after the corner at 2335 and keep all four wheels
    // on the alley floor instead of trying to climb its lip.
    [2334, -2014.5],
    [2361, -2010.6],
    [2450.5, -2010],
    [2453.7, -1999],
    [2453.7, -1984],
    [2454.63, -1972.53],
  ];
  let nextHorn = 0;
  const signal = async (s, keys) => {
    // The pursuers can fire over the length of the straight. Keep
    // accelerating on a clear heading until the next bend is close.
    const straight =
      (s.p.x > 2655 && s.p.x < 2721 && Math.abs(s.p.y + 2405) < 2) ||
      (s.p.x < 2590 && s.p.x > 2254 && Math.abs(s.p.x + s.p.y - 206) < 4.2);
    if (straight && s.car.speed < 26 && !keys.some((key) => key.startsWith('Arrow'))) {
      keys.splice(0, keys.length, 'KeyW');
    }
    // The two 22-degree bends onto the bridge are close together.
    // Braking for each as a separate corner lets the second truck
    // get alongside and pin the Mule. Carry speed through the curve.
    if (s.p.x < 2655 && s.p.x >= 2590 && s.p.y < -2380 && s.car.fx < -0.62) {
      const target = s.p.x > 2638 ? 19 : 13;
      if (s.car.speed < target + 1) {
        const brake = keys.indexOf('Space');
        if (brake >= 0) keys.splice(brake, 1);
        if (s.car.speed < target && !keys.includes('KeyW')) keys.push('KeyW');
      }
    }
    // Use the same frame as steering. A second evaluation can observe
    // different throw and pursuit states while the last input is held.
    if (
      s.ms < nextHorn ||
      !s.labels.includes('Horn') ||
      !s.canThrow ||
      // Pickup consumes a reserve at 835364, before Ryder throws it.
      !(s.throwStage === 3 ? s.cargo[0]?.held : s.remaining > 0) ||
      ![0, 3].includes(s.throwStage)
    )
      return;
    const linedUp = s.pursuers.some((truck) => {
      if (!truck || truck.health <= 0) return false;
      const dx = truck.x - s.p.x,
        dy = truck.y - s.p.y;
      // The ramming driver sometimes runs parallel, about 2.4 m
      // off centre. The throw then clears the jeep on every pass.
      const behind = -(dx * s.car.fx + dy * s.car.fy);
      const across = dx * s.car.fy - dy * s.car.fx;
      return behind > 2 && behind < 42 && Math.abs(across) < 1.65;
    });
    if (linedUp || s.throwStage === 0) {
      console.log('horn', s.ms, s.remaining, s.throwStage, s.car.health);
      keys.push('KeyH');
      nextHorn = s.ms + 950;
    }
  };
  await drive(
    'emmet',
    path,
    (s) => dist(s, path.at(-1)) < 7 && (!s.control || s.missionStage > 6 || !s.mission),
    false,
    true,
    ready.ride,
    signal,
  );
  const passed = await until(
    'finished',
    (s) => !s.mission && s.passes === 19 && s.control && !s.fade,
    undefined,
    100000,
  );
  if (passed.recoveries !== before.recoveries) throw Error('Unexpected vehicle recovery');
  async function checkPass(s) {
    const [stage, complete] = await page.evaluate(() => {
      const r = window.__game.missionForProfiling().runtime;
      return [r.globals.getInt32(453 * 4, true), r.game.stats.get(310)];
    });
    if (
      stage !== 3 ||
      complete !== 1 ||
      s.passes !== before.passes + 1 ||
      s.last !== 'RYDER_2' ||
      s.respect !== before.respect + 5 ||
      s.wanted
    )
      throw Error('Unexpected Ryder pass ' + JSON.stringify({ stage, complete, ...s }));
  }
  await checkPass(passed);
  console.log('passed', JSON.stringify(passed));
  await shot('passed');
  if (process.argv.includes('--save')) {
    for (const pt of [
      [2453.6, -1979],
      [2454, -1985],
      // Turn along the building as soon as the gate opens out. The
      // remaining pursuit vehicle can block the middle of the junction.
      [2454, -2001],
      [2445, -2002],
      [2437, -2010],
      [2414, -2009],
      [2414, -1880],
      [2414, -1732],
      [2343, -1732],
      [2343, -1659],
      [2474, -1659],
      [2474, -1675],
      [2495, -1675],
    ])
      await walk('home-' + pt.join('_'), pt, 0.9, true, true);
    await saveRyderProgress('after-uncle.json', passed, checkPass);
  }
}
