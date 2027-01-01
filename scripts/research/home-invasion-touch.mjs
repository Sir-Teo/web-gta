// Replay an earned evening save in a fresh Chrome context. No mission staging.
import { replayFromGrove } from './ryder-replay.mjs';

await replayFromGrove(
  {
    passes: 9,
    last: 'SWEET_6',
    alternatives: [{ passes: 16, last: 'CRASH_3' }],
    mission: 'GUNS1',
    bindings: { vehicle: 102, passenger: 98, log: 'home' },
  },
  async ({
    page,
    saveRyderProgress,
    input,
    before,
    walk,
    walkStep,
    settled,
    until,
    board,
    drive,
    dist,
    wait,
    shot,
    watch,
  }) => {
    await watch(
      'GUNS1',
      'ryder1a',
      'ryder1a',
      3,
      718,
      60000,
      (s) => s.control && !s.scene && !s.fade && s.target,
    );
    if (await page.getByRole('button', { name: 'Arrows', exact: true }).isVisible())
      await input.tap('Arrows');
    await wait(550);
    const path = [
      [2474, -1659],
      [2343, -1659],
      [2343, -1564],
      [2363, -1565],
      [2392, -1581],
      [2415, -1588],
      [2444, -1594],
      [2472, -1604],
      [2581, -1604],
      [2674, -1610],
      [2723, -1610],
      [2723, -1508],
      [2738, -1488],
      [2873, -1488],
      [2875, -1405],
      [2871, -1364],
      [2855, -1280],
      [2842, -1192],
      [2840, -1175],
      [2820, -1182],
    ];
    await drive('to-burg', path, (s) => !s.control && dist(s, [2819.9, -1181.7]) < 8, false, true);
    await until('leave-truck', (s) => s.control && !s.ride && !s.fade, undefined, 90000);
    await until(
      'enter-house',
      (s) => s.area === 8,
      (s) => walkStep(s, [2807.96, -1176.24], 0.16),
      35000,
    );
    await until('burglary', (s) => s.control && !s.fade && s.area === 8 && s.ground, undefined, 90000);
    const travel = await page.evaluate(
      () => +document.querySelector('.touch-stick-zone')?.dataset.travel || 55,
    );
    const quiet = (label, pt, r = 0.77) =>
      until(
        label,
        (s) => dist(s, pt) < r,
        async (s) => {
          if (!s.control || s.fade || s.loading) return input.drive([], false);
          const x = pt[0] - s.p.x,
            z = s.p.y - pt[1];
          await input.stick(
            Math.atan2(
              x * Math.cos(s.camera) - z * Math.sin(s.camera),
              -x * Math.sin(s.camera) - z * Math.cos(s.camera),
            ),
            undefined,
            travel * 0.44,
          );
        },
        9200,
      );
    async function lift() {
      // Let the proximity lift finish on the animation clock before moving.
      const held = await page.waitForFunction(() => {
        const g = window.__game, r = g.missionForProfiling().runtime;
        const view = g.render().nativeCharacter;
        if (view?.reactionName || view?.carryPoseName !== 'crry_prtial') return;
        const crate = [...r.game.objects.values()].find((o) => o.stealable && o.heldBy?.ped === 1);
        if (crate) return { crate: crate.handle, masked: r.game.clothes.wearingBalaclava };
      }, undefined, { timeout: 12000 });
      const state = await held.jsonValue();
      await held.dispose();
      if (!state.masked) throw Error('Missing burglary mask');
      console.log('holding', state.crate);
    }
    async function descend() {
      await quiet('descend', [2804.38, -1168.91], 0.27);
      await quiet('foot', [2807.25, -1168.94], 0.27);
    }
    let loaded = 0;
    async function loadTruck() {
      await quiet('hall-back', [2807.7, -1170.8], 0.42);
      await until(
        'house-exit',
        (s) => s.area === 0,
        async (s) => {
          const x = 2807.62 - s.p.x,
            z = s.p.y + 1174.1;
          if (s.control && !s.fade && Math.hypot(x, z) > 0.12)
            return input.stick(
              Math.atan2(
                x * Math.cos(s.camera) - z * Math.sin(s.camera),
                -x * Math.sin(s.camera) - z * Math.cos(s.camera),
              ),
              undefined,
              travel * 0.44,
            );
          await input.drive([], false);
        },
        22000,
      );
      await until('unload-out', settled(0), undefined, 26000);
      await walk('rear', [2808.16, -1181.73], 0.67);
      await wait(620);
      await shot('rear-ready-' + loaded);
      // Walking to the rear of the truck triggers the delivery.
      await wait(2100);
      loaded++;
      const count = await page.evaluate(() => {
        const t = window.__game
          .missionForProfiling()
          .runtime.active.find((a) => a.thread.name === 'GUNS1')?.thread;
        return t?.locals.getInt32(35 * 4, true) - 1;
      });
      if (count !== loaded) throw Error('Expected ' + loaded + ' crates, saw ' + count);
    }
    async function upstairs() {
      await until(
        'repeat-door',
        (s) => s.area === 8,
        (s) => walkStep(s, [2807.96, -1176.24], 0.16),
        18000,
      );
      await until('return-home', (s) => s.control && !s.fade && s.area === 8 && s.ground, undefined, 23000);
      await quiet('landing', [2807.3, -1169.07], 0.3);
      await quiet('climb', [2804.3, -1168.92], 0.26);
      await quiet('climb-more', [2804.39, -1161.89], 0.32);
    }
    // First the crate downstairs, then the landing and the far end of the balcony.
    await quiet('approach1', [2809, -1170.7], 0.34);
    await quiet('around1', [2812.55, -1170.85], 0.4);
    await quiet('pick1', [2812.61, -1172.73], 1.05);
    await wait(550);
    await lift();
    await quiet('reverse1', [2812.25, -1170.68], 0.4);
    await loadTruck();
    await upstairs();
    await lift();
    await descend();
    await loadTruck();
    await upstairs();
    await quiet('balcony', [2812.15, -1162.19], 0.33);
    await quiet('lastcrate', [2812.39, -1168.58], 1.06);
    await wait(350);
    await lift();
    await quiet('returnbalcony', [2812.15, -1162.17], 0.34);
    await quiet('top', [2804.42, -1162.18], 0.32);
    await descend();
    await loadTruck();
    await walk('beside-truck', [2810.25, -1180.4], 0.6);
    await board('boxville');
    const bay = [2741.24, -2011.27];
    // Start the Boxville's turn east of the bay. Steering from the marker
    // itself carries the truck past the opening to the closed garages.
    const entrance = [[2747, -1996], [bay[0], -2002], [bay[0], -2005], bay];
    const route = [
      [2838, -1179],
      [2845, -1195],
      [2857, -1286],
      [2875, -1405],
      [2873, -1488],
      [2865, -1529],
      [2852, -1570],
      [2836, -1598],
      [2825, -1624],
      [2823, -1657],
      [2875, -1662],
      [2860, -1723],
      [2847, -1800],
      [2838, -1891],
      [2770, -1891],
      [2770, -1994],
      ...entrance,
    ];
    const junction = [2770, -1891];
    const corner = route.findIndex(([x, y]) => x === junction[0] && y === junction[1]);
    const approach = await drive(
      'south',
      [...route.slice(0, corner), [2802, -1891], [2783, -1891], junction],
      (s) => dist(s, junction) < 4 && s.car.speed < 5,
      false,
      true,
    );
    let final = route.slice(corner + 1);
    if (approach.wanted) {
      // BURG_LK stays closed while wanted. Follow the mission's Pay 'n' Spray marker.
      await drive(
        'repair',
        [
          [2730, -1891],
          [2694, -1884],
          [2666, -1864],
          [2648, -1833],
          [2643, -1799],
          [2643, -1732],
          [2414, -1732],
          [2185, -1732],
          [2179, -1752],
          [2092, -1752],
          [2082, -1795],
          [2082, -1828],
          [2072, -1831],
          [2064, -1831.4],
        ],
        (s) => dist(s, [2066, -1831]) < 4 && (!s.control || s.wanted === 0 || s.car.speed < 0.45),
        false,
        true,
      );
      await until(
        'repaired',
        (s) => s.control && s.ride && !s.wanted && !s.fade && s.car.health >= 970,
        undefined,
        37000,
      );
      await drive(
        'leave-repair',
        [
          [2082, -1831],
          [2082, -1894],
          [2314, -1894],
          [2314, -1972],
          [2414, -1972],
          [2414, -1932],
          [2602, -1932],
          [2714, -1932],
          [2714, -1994],
        ],
        (s) => dist(s, [2714, -1994]) < 6,
        true,
        true,
      );
      final = [[2741, -1995], bay];
    }
    const parked = (s) => dist(s, bay) < 8 && !s.control;
    // A short reverse at the jamb leaves the Boxville too close to turn.
    // Back straight across the street and brake before steering forward.
    const blocked = (s) => s.control && s.car?.speed < 0.55 &&
      s.ride === s.target?.id && s.passenger === s.ride &&
      Math.abs(s.p.x - bay[0]) < 4 && s.p.y < -2000 && s.p.y > -2005;
    for (let attempt = 0; ; attempt++) {
      const stop = await drive('to-bay', final, (s) => parked(s) || blocked(s), false, true);
      if (parked(stop)) break;
      if (attempt === 2) throw Error('Boxville blocked at the lockup');
      await until(
        'align-bay',
        (s) => s.p.y > -1993 && s.car?.speed < 1,
        async (s) => {
          if (!s.control || !s.car || s.loading || s.fade || s.scene) return input.drive([], false);
          if (s.ride !== stop.ride || s.passenger !== s.ride) throw Error('Lost the crew at the lockup');
          await input.drive([s.p.y > -1993 ? 'Space' : 'KeyS'], true);
        },
        9000,
      );
      final = [[bay[0], -2004], bay];
    }
    const result = await until(
      'home-invasion-pass',
      (s) => s.passes === before.passes + 1 && !s.mission && s.control && !s.fade && s.ground,
      undefined,
      150000,
    );
    const checkPass = async (s) => {
      const stage = await page.evaluate(() =>
        window.__game.missionForProfiling().runtime.globals.getInt32(453 * 4, true),
      );
      if (s.last !== 'RYDER_1' || s.passes !== before.passes + 1 ||
          s.respect !== before.respect + 3 || stage !== 1 || s.wanted !== 0)
        throw Error('Unexpected Home Invasion result ' + JSON.stringify({ stage, ...s }));
    };
    await checkPass(result);
    await shot('complete');
    if (!process.argv.includes('--save')) return;

    // Follow the street from the lockup back to Grove. Use a second slot so
    // the original handoff remains available after the menu reload.
    const home = [
      [2741, -1994],
      [2768, -1994],
      [2769, -1940],
      [2769, -1891],
      [2711, -1889],
      [2679, -1876],
      [2655, -1850],
      [2644, -1816],
      [2643, -1732],
      [2510, -1732],
      [2414, -1732],
      [2343, -1732],
      [2343, -1659],
      [2468, -1659],
      [2484, -1667],
      [2495, -1675],
    ];
    for (const pt of home) await walk('grove-' + pt.join('_'), pt, 1.5, true);
    await saveRyderProgress('after-home-invasion.json', result, checkPass);
  },
);
