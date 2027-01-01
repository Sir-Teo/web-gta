// Reuniting the Families from the Lowrider Race house slot. Drive and fight
// with HUD input. Read script handles and project visible targets to guide aim.
// Usage: node scripts/research/reuniting-touch.mjs PORT after-race.json OUTPUT [--save]
import { appendFileSync, writeFileSync } from 'node:fs';
import { replayFromHouse } from './ryder-replay.mjs';
import { cars, getOut } from './og-loc-travel.mjs';
await replayFromHouse(
  {
    passes: 25,
    last: 'CESAR_1',
    bindings: { log: 'family', vehicle: 136, passenger: 131, localSeats: false, localStage: 128 },
  },
  async (context) => {
    const { page, input, until, before, watch, drive, board, walkStep } = context;
    await armour(context);
    console.log(
      'back at Grove',
      await page.evaluate(() => [window.__game.sim.player.health, window.__game.sim.player.armour]),
    );
    const vars = await page.evaluate(() => {
      const r = window.__game.missionForProfiling().runtime;
      const gs = [452, 453, 454, 455, 456, 457, 458].map((i) => r.globals.getInt32(i * 4, true));
      return gs;
    });
    if (vars.join(',') !== '9,3,4,5,2,1,0')
      throw Error('Expected all the Los Santos contacts before Reuniting the Families');
    console.log('contacts', vars, before.counter);
    let answered = 0;
    await until(
      'contact',
      (s) => s.mission === 'DRUGS4',
      async (s) => {
        if (s.busy) {
          await input.drive([], false);
          if (s.help?.startsWith('ANSWER') && s.labels.includes('Action') && s.ms - answered > 4000) {
            await input.tap('Action');
            answered = s.ms;
          }
          return;
        }
        return walkStep(s, s.counter, 0.45);
      },
      180000,
    );
    const ready = await watch(
      'DRUGS4',
      'greenwood',
      'final1a',
      5,
      687,
      51000,
      (s) => s.mission === 'DRUGS4' && s.target && !s.scene && s.control && !s.fade && !s.loading && s.ground,
    );
    console.log('car', ready.target, ready.p);
    await board('greenwood');
    const boarded = await until('boarded', (s) => s.missionStage === 1 && s.control);
    const seated = await page.evaluate(() => {
      const r = window.__game.missionForProfiling().runtime;
      return r.world.vehiclePassengerCount(r.world.pedVehicle(1));
    });
    console.log('seats', seated, boarded.ride);
    if (seated !== 3 || boarded.ride !== ready.target.id)
      throw Error('Greenwood left the house without the full party');
    const road = [
      [2497, -1674],
      [2497, -1659],
      [2481, -1659],
      [2354, -1659],
      [2343, -1659],
      [2342, -1571],
      [2342, -1454],
      [2342, -1384],
      [2304, -1384],
      [2303, -1260],
      [2304, -1152],
      [2256.2, -1146.9],
    ];
    await drive('motel', road, (s) => s.missionStage > 1 || !s.control);
    const entry = await until(
      'portal',
      (s) => s.control && !s.fade && s.missionStage === 24,
      undefined,
      145000,
    );
    console.log('portal', entry.p);
    await until(
      'door',
      (s) => s.area === 15,
      (s) => walkStep(s, [2232.87, -1159.71], 0.25),
      29000,
    );
    await rescue(context);
    await roof(context);
    const passed = await escape(context);
    if (process.argv.includes('--save')) await home(context, passed);
  },
);

async function armour(context) {
  const { page, walk, shot, drive, getRide, dist } = context;
  const car = await getRide(cars);
  const road = [
    [2481, -1659],
    [2355, -1659],
    [2343, -1659],
    [2343, -1732],
    [2216, -1732],
    [2216, -1780],
    [2218, -1894],
    [2307, -1894],
    [2314, -1899],
    [2314, -1944],
  ];
  await drive('south', road, (s) => s.car?.speed < 1.6 && dist(s, road.at(-1)) < 4, false, true, car.ride);
  const foot = await getOut(context);
  if (foot.p.x < 2314) {
    await walk('rear', [2311, -1952], 1, true, true);
    await walk('across', [2319, -1952], 1, true, true);
  }
  await walk('station', [2339, -1944], 0.8, true, true);
  await shot('vest');
  console.log('vest', await page.evaluate(() => window.__game.sim.player.armour));

  if ((await page.evaluate(() => window.__game.sim.player.armour)) < 100) throw Error('Missed body armour');
  const path = [
    [2320, -1952],
    [2320, -1933],
    [2321.6, -1903],
    [2314, -1899],
    [2307, -1894],
    [2218, -1894],
    [2216, -1765],
    [2216, -1732],
    [2343, -1732],
    [2343, -1659],
    [2481, -1659],
    [2495, -1675],
  ];
  for (const pt of path) await walk('return-' + pt.join('_'), pt, 1.7, true, true);
}

// The first flight is north of reception. The second turns east before the hall.

async function rescue(context) {
  const { page, input, until, dist, walkStep, wait, shot, dir } = context;

  const path = [
    [2221, -1147],
    [2221, -1139],
    [2226.65, -1139],
    [2226.65, -1144],
    [2226, -1150.6],
    [2229.59, -1150.65],
    [2240.8, -1151.2],
    [2240.8, -1164.5],
    [2241.34, -1188.78],
    [2232.7, -1188.84],
    [2217.6, -1189.5],
    [2213, -1189.32],
    [2208, -1188.65],
    [2204.65, -1187.58],
    [2193.41, -1186.85],
    [2193.4, -1173.53],
    [2193.12, -1161.86],
    [2193.4, -1157],
    [2200.5, -1156.9],
  ];
  let detour = false,
    waitAtDoorUntil = 0,
    i = 0,
    last = 0,
    skip = new Map(),
    shots = 0,
    misses = new Map();
  const observe = async () => {
    const f = await page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        n = (i) => r.missionLocals.getInt32(i * 4, true),
        p = w.pedPosition(1),
        enemies = [];
      for (const i of [51, 52, 53, 54, ...Array.from({ length: 14 }, (_, i) => i + 68)]) {
        const h = n(i);
        if (h <= 1 || !w.pedExists(h) || w.pedHealth(h) <= 0) continue;
        const e = m.peds.entity(h),
          a = w.pedPosition(h),
          head = e?.view?.bonePosition(5);
        const aim = head ? [head.x, -head.z, head.y] : [a.x, a.y, a.z + 0.42];
        const dx = aim[0] - p.x,
          dy = aim[1] - p.y,
          dz = aim[2] - p.z - 0.55,
          d = Math.hypot(dx, dy, dz);
        if (d > 33) continue;
        const ray = g.sim.world.castRay(
          new g.RAPIER.Ray({ x: p.x, y: p.z + 0.55, z: -p.y }, { x: dx / d, y: dz / d, z: -dy / d }),
          d,
          true,
          g.RAPIER.QueryFilterFlags.ONLY_FIXED,
        );
        enemies.push({
          i,
          h,
          hp: w.pedHealth(h),
          a,
          aim,
          d,
          clear: !ray || ray.timeOfImpact > d - 0.3,
          anim: e?.view?.reactionName,
          order: e?.order?.kind,
          attacker: g.sim.lastDamageSource?.ped === e,
        });
      }
      return {
        ms: g.gameTimeMs(),
        p,
        health: w.pedHealth(1),
        armour: g.sim.player.armour,
        attacker: g.sim.lastDamageSource?.ped?.handle,
        lastWeapon: g.sim.lastWeaponDamage,
        aid: n(174),
        helper: n(82) > 1 && w.pedExists(n(82)) && w.pedHealth(n(82)) > 0 ? w.pedPosition(n(82)) : undefined,
        crouching: g.sim.player.crouched,
        roof: n(171),
        aiming: g.weapons().aiming,
        weapon: g.weapons().inventory.selected,
        enemies: enemies.sort((a, b) => a.d - b.d),
      };
    });
    appendFileSync(dir + '/hall.jsonl', JSON.stringify({ ...f, i }) + '\n');
    return f;
  };
  const end = await until(
    'sweep',
    (s) => s.missionStage === 25 && s.area === 0 && s.control && !s.fade,
    async (s) => {
      if (s.mission !== 'DRUGS4') throw Error('Rescue failed at the motel');
      if (!s.control || s.loading || s.fade || s.scene || s.area !== 15) return input.drive([], false);
      const f = await observe();
      if (s.ms - last > 2500) {
        last = s.ms;
        console.log(
          'corridor',
          i,
          f.roof,
          f.weapon,
          f.health,
          JSON.stringify(f.enemies.map((a) => [a.i, Math.round(a.d), a.clear, a.hp])),
        );
        await shot('hall-' + i);
      }
      if (f.health <= 0) throw Error('Player died in the motel');
      if (f.weapon !== 31 && s.labels.includes('Aim')) {
        await input.drive([], false);
        if (f.aiming) await input.tap('Aim');
        else await page.locator('.weapon-slot').tap({ timeout: 1500 });
        await wait(200);
        return;
      }
      // Officer 70 covers the first turn. At the west stairwell a column
      // can block the muzzle even with a clear view from the camera. Clear
      // the corner before looking north, and wait for the vent drops to land.
      const target = f.enemies
        .sort((a, b) => Number(b.i === 70) - Number(a.i === 70))
        .find(
          (e) =>
            e.clear &&
            !(e.i >= 77 && s.p.x > 2193.85 && s.p.y < -1185) &&
            (![75, 76].includes(e.i) || e.a.z - f.p.z < 2) &&
            e.d < 32 &&
            (skip.get(e.h) || 0) < s.ms,
        );
      // Local 174 tracks the west recovery scene. Take cover inside
      // while the helper crosses the hall. Waiting in the hall until
      // she stops adds two exposed trips past the west stairs.
      const recover =
        !detour &&
        i >= 14 &&
        f.health < 84 &&
        f.aid === 2 &&
        f.helper &&
        s.p.x > 2192 &&
        s.p.y < -1184 &&
        s.p.x < 2213;
      const shelter = detour && s.p.y < -1194 && f.aid === 2 && f.helper;
      if (!target || recover || shelter) {
        if (f.aiming) {
          await input.tap('Aim');
          await wait(120);
          return;
        }
        if (recover) {
          path.splice(i, 0, [2209.58, -1189.95], [2209.7, -1196.3], [2209.58, -1190.1]);
          detour = true;
          waitAtDoorUntil = s.ms + 14500;
        }
        // If she gets stuck or dies, the scene cannot start.
        if (shelter && s.ms < waitAtDoorUntil && dist(s, [2209.7, -1196.3]) < 0.9)
          return input.drive([], false);
        if (path[i] && dist(s, path[i]) < 1) i++;
        if (!path[i]) return input.drive([], false);
        return walkStep(s, path[i], 0.35, false);
      }
      await input.drive([], false);
      if (!f.aiming) {
        if (s.labels.includes('Aim')) await input.tap('Aim');
        await wait(65);
        return;
      }
      if (!s.labels.includes('Fire')) return;
      for (let j = 0; j < 3; j++) {
        const b = (await observe()).enemies.find((e) => e.h === target.h);
        if (!b?.clear) return;
        if (await input.aimAt(b.aim, 0.012, true)) break;
      }
      await input.hold('Fire', async () => {
        for (let k = 0; k < 4; k++) {
          await wait(82);
          const b = (await observe()).enemies.find((e) => e.h === target.h && e.clear);
          if (!b || Math.hypot(...b.aim.map((x, j) => x - target.aim[j])) > 0.38) break;
        }
      });
      if ((await observe()).enemies.some((e) => e.h === target.h && e.hp === target.hp)) {
        const n = (misses.get(target.h) || 0) + 1;
        misses.set(target.h, n);
        if (n % 2 === 0) skip.set(target.h, s.ms + 1900);
      } else misses.delete(target.h);
      if (++shots % 5 === 1) await shot('guard-' + shots);
    },
    225000,
  );
  console.log('roof', end.p);
}

async function roof(context) {
  const { page, input, until, dist, walkStep, wait, shot, dir } = context;
  const observe = async () => {
    const f = await page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        n = (i) => r.missionLocals.getInt32(i * 4, true),
        p = w.pedPosition(1),
        car = n(40),
        sweet = r.globals.getInt32(131 * 4, true);
      const heli = car > 0 && m.vehicles.entity(car) ? w.vehiclePosition(car) : undefined;
      return {
        ms: g.gameTimeMs(),
        p,
        health: w.pedHealth(1),
        roof: n(171),
        aiming: g.weapons().aiming,
        weapon: g.weapons().inventory.selected,
        heli,
        body: heli && w.vehicleHealth(car),
        sweet: w.pedExists(sweet) ? w.pedPosition(sweet) : undefined,
        ally: w.pedExists(sweet) ? w.pedHealth(sweet) : undefined,
      };
    });
    appendFileSync(dir + '/roof.jsonl', JSON.stringify(f) + '\n');
    return f;
  };
  // The fire escape starts at the east end of the roof. SCM advances
  // as soon as either CJ or Sweet reaches the foot of the stairs.
  const stairs = [
    [2195.8, -1179.5],
    [2199, -1185.9],
    [2212, -1186.8],
    [2227, -1187.7],
    [2235.4, -1189.6],
    [2235.4, -1194.05],
    [2231, -1194.1],
    [2211, -1194.1],
    [2197.78, -1194],
  ];
  let last = -1,
    nextStep = 0;
  const chase = await until(
    'roof-run',
    (s) => last === 23 && s.labels.includes('Fire') && s.control && s.mission === 'DRUGS4',
    async (s) => {
      if (s.mission !== 'DRUGS4') throw Error('Rescue failed on the rooftop');
      const f = await observe(),
        r = f.roof;
      if (r !== last) {
        console.log('roof', r, f.health, f.ally, f.body, f.p, s.labels);
        await shot('roof-' + r);
        last = r;
      }
      if (!s.control || s.loading || s.fade || s.scene || s.area !== 0) return input.drive([], false);
      if (r >= 20 || !f.heli) {
        if (f.aiming && s.labels.includes('Aim')) {
          await input.tap('Aim');
          await wait(115);
          return;
        }
        if (r === 21 && f.sweet) return walkStep(s, [f.sweet.x, f.sweet.y], 1.5);
        if (r === 22) {
          while (
            nextStep < stairs.length - 1 &&
            (dist(s, stairs[nextStep]) < 1.05 || (nextStep < 4 && s.p.x > stairs[nextStep][0] + 1))
          )
            nextStep++;
          return walkStep(s, stairs[nextStep], 0.45, nextStep < 4);
        }
        return input.drive([], false);
      }
      if (f.weapon !== 38 && s.labels.includes('Aim')) {
        await input.drive([], false);
        if (f.aiming) await input.tap('Aim');
        else await page.locator('.weapon-slot').tap({ timeout: 1500 });
        await wait(150);
        return;
      }
      const pt =
        r === 11
          ? [2194, -1175]
          : r === 12
            ? [2194, -1181.5]
            : r < 15
              ? [2198, -1186]
              : r < 17
                ? [2201, -1188]
                : r < 19
                  ? [2209, -1185]
                  : [2220, -1188];
      if (dist(s, pt) > 2) {
        if (f.aiming) {
          await input.tap('Aim');
          await wait(115);
          return;
        }
        return walkStep(s, pt, 0.5, true);
      }
      await input.drive([], false);
      if (!f.aiming) {
        if (s.labels.includes('Aim')) await input.tap('Aim');
        await wait(125);
        return;
      }
      if (!s.labels.includes('Fire')) return;
      for (let i = 0; i < 4; i++) {
        const b = await observe();
        if (!b.heli || b.roof !== r) return;
        if (await input.aimAt([b.heli.x, b.heli.y, b.heli.z], 0.055, true)) break;
      }
      // DRUGS4 checks for less than 1250 at 1133510. Stop when the
      // helicopter breaks away. A sustained burst can bring it down on Sweet.
      await input.hold('Fire', async () => {
        for (let i = 0; i < 14; i++) {
          await wait(48);
          const b = await observe();
          if (b.roof >= 20 || !b.heli || b.body < 1250) break;
        }
      });
    },
    180000,
  );
  console.log('chase', chase.labels, chase.p);
}

async function escape(context) {
  const { page, until, shot, dir, before, input } = context;
  const sample = () =>
    page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        n = (i) => r.missionLocals.getInt32(i * 4, true),
        p = w.pedPosition(1),
        car = r.globals.getInt32(136 * 4, true),
        foes = [];
      for (const [idx, phase, done] of [
        [218, 308, 309],
        [219, 307, 310],
      ]) {
        const h = n(idx);
        if (n(phase) < 2 || n(phase) > 7 || n(done) || h <= 1 || !w.pedExists(h) || w.pedHealth(h) < 901)
          continue;
        const rider = m.peds.entity(h),
          cop = g
            .weapons()
            .attachedPeds()
            ?.find((a) => a.rider === rider);
        const point = cop?.hitSpheres()?.find((s) => s.piece === 3)?.center;
        if (point && Math.hypot(point.x - p.x, -point.z - p.y, point.y - p.z) < 15)
          foes.push({ idx, h, hp: w.pedHealth(h), target: [point.x, -point.z, point.y], d: 0 });
      }
      // The two boarding bikes are bulletproof. The riders have their
      // own health and attachment targets above. For a cruiser, line up
      // the armed passenger through the glass before switching to the body.
      const seats = g
        .weapons()
        .seatedPeds()
        ?.filter(
          (t) => t.kind === 'script' && t.rider?.driveBy && t.canBeShot !== false && t.rider.health > 0,
        );
      // Leave the scripted camera swing at the roadblock to SCM (1155084).
      for (const idx of [186, 187, 188, 189, 190, 191, 192, 193, 212, 213]) {
        const h = n(idx);
        if (
          h === car ||
          h <= 0 ||
          !m.vehicles.entity(h) ||
          w.vehicleIsDeadForScript(h) ||
          w.vehicleHealth(h) <= 250
        )
          continue;
        const q = w.vehiclePosition(h),
          d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
        if (d > 65) continue;
        const gunner = seats?.find((t) => t.car === m.vehicles.entity(h));
        const head = gunner?.head;
        const target = head && d < 30 ? [head.x, -head.z, head.y + 0.1] : [q.x, q.y, q.z + 0.25];
        foes.push({ idx, h, hp: w.vehicleHealth(h), target, d, gunner: gunner?.rider?.health });
      }
      return {
        p,
        ms: g.gameTimeMs(),
        hp: w.pedHealth(1),
        sortie: n(178),
        body: car > 0 && m.vehicles.entity(car) && w.vehicleHealth(car),
        weapon: g.weapons().inventory.snapshot(),
        aim: g.render().passengerAim || !!g.render().attachedAim,
        foes: foes.sort((a, b) =>
          a.d === 0 || b.d === 0 ? a.d - b.d : a.d - (a.gunner ? 19 : 0) - (b.d - (b.gunner ? 19 : 0)),
        ),
        play: r.game.vehicleRecordings.playbacks.filter(Boolean).map((p) => p.fileNumber),
      };
    });
  // The two road sequences use different recordings. Check both even if
  // the final cutscene briefly gives the player another weapon.
  const recordings = new Set(),
    fired = new Set();
  let last = 0,
    initial,
    shots = 0;
  const pass = await until(
    'getaway',
    (s) => !s.mission && s.control && !s.fade,
    async (s) => {
      const q = await sample();
      for (const id of q.play) recordings.add(id);
      appendFileSync(dir + '/pursuit.jsonl', JSON.stringify(q) + '\n');
      if (s.ms - last > 3900) {
        last = s.ms;
        console.log(
          'getaway',
          s.ms,
          q.sortie,
          q.hp,
          q.body,
          q.aim,
          q.weapon.id,
          q.weapon.shots,
          q.foes.map((f) => [f.idx, f.hp]),
        );
        await shot('escape-' + q.sortie);
      }
      if (q.weapon.id !== 30 || !s.control || !q.aim || s.fade || !s.labels.includes('Fire')) return;
      initial ??= q.weapon.shots;
      shots = q.weapon.shots - initial;
      const e = q.foes[0];
      if (!e || q.weapon.reloading) return;
      if (await input.aimAt(e.target, e.d === 0 ? 0.1 : 0.075, true)) {
        await input.trackFire(async () => {
          const live = await sample();
          if (!live.aim || live.weapon.id !== 30 || live.weapon.reloading) return;
          return live.foes.find((a) => a.h === e.h)?.target;
        }, 1700);
        const now = await sample();
        if (now.weapon.shots > q.weapon.shots) for (const id of q.play) fired.add(id);
        shots = now.weapon.shots - initial;
      }
    },
    370000,
  );
  console.log('recordings', [...recordings], 'fired', [...fired]);
  console.log('escape complete', pass.passes, pass.last, pass.respect, pass.money, pass.p, shots);
  if (
    pass.last !== 'LA1FIN1' ||
    pass.passes !== before.passes + 1 ||
    pass.respect !== before.respect + 15 ||
    !shots ||
    !fired.has(332) ||
    !fired.has(331)
  )
    throw Error('Incomplete rescue');
  return pass;
}
async function home(context, passed) {
  const { page, walk, saveRyderProgress, dir } = context;
  const autosave = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.autosave'));
  if (autosave && JSON.parse(autosave).savedLocation?.campaign?.passed === passed.last)
    writeFileSync(dir + '/rescue-autosave.json', autosave);
  // Take the street above the flood channel. The nearest road nodes
  // south of the exit are on the lower level.
  const route = [
    [2180, -1516],
    [2194, -1519],
    [2210, -1520],
    [2228, -1520],
    [2229, -1484],
    [2342, -1484],
    [2342, -1564],
    [2335, -1652],
    [2348, -1667],
    [2444, -1667],
    [2474, -1667],
    [2495, -1675],
  ];
  const check = async (s) => {
    const data = await page.evaluate(() => {
      const r = window.__game.missionForProfiling().runtime;
      return [r.globals.getInt32(458 * 4, true), r.game.stats.get(0)];
    });
    if (
      s.last !== 'LA1FIN1' ||
      s.passes !== 26 ||
      s.respect !== 159 ||
      s.wanted ||
      data[0] !== 1 ||
      data[1] !== 26
    )
      throw Error('Lost the rescue progress');
  };
  await check(passed);
  for (const pt of route) await walk('family-' + pt.join('_'), pt, 1.8, true, true);
  await saveRyderProgress('after-reuniting.json', passed, check);
}
