// From the race and rescue route's Johnson house save. Run on a fresh profile.
// node scripts/research/green-sabre-touch.mjs PORT after-reuniting.json OUTPUT
// Read mission actors for navigation and target selection. All actions use the HUD.
import { appendFileSync, writeFileSync } from 'node:fs';
import { replayFromHouse, saveAtPine } from './ryder-replay.mjs';
await replayFromHouse(
  { passes: 26, last: 'LA1FIN1', bindings: { log: 'sabre', vehicle: 40, passenger: 238, localStage: 100 } },
  async (context) => {
    const { page, input, until, walkStep, getRide, drive, watch, dist, shot } = context;
    const armed = await page.evaluate(() => {
      const inv = window.__game.weapons().inventory;
      const rounds = inv.ammo.get(38);
      return inv.owned.has(38) && rounds && rounds.clip + rounds.reserve > 0;
    });
    if (!armed) throw Error('This route uses the minigun carried through the rescue save');
    await until(
      'return',
      (s) => s.mission === 'LA1FIN2',
      async (s) => {
        if (s.busy) {
          await input.drive([], false);
          if (s.help?.startsWith('ANSWER') && s.labels.includes('Action')) await input.tap('Action');
          return;
        }
        return walkStep(s, s.counter, 0.45);
      },
      140000,
    );
    const start = await watch(
      'LA1FIN2',
      'final2a',
      'final2a',
      7,
      688,
      64300,
      (s) => s.mission === 'LA1FIN2' && !s.scene && s.control && !s.fade && s.brief === 'LA1_33' && s.ground,
    );
    console.log('outside', start.p, start.target);
    const rider = await getRide([405, 492, 600, 466, 467, 536, 566, 567, 475, 551]);
    const path = [
      [2481, -1659],
      [2355, -1659],
      [2343, -1659],
      [2343, -1732],
      [2216, -1732],
      [2185, -1732],
      [2185, -1744],
      [2176, -1752],
      [1823, -1752],
      [1822, -1732],
      [1690, -1732],
      [1690, -1841],
      [1681, -1863],
      [1669, -1872],
      [1632, -1867.2],
    ];
    await drive('meeting', path, (s) => !s.control || dist(s, path.at(-1)) < 3.5, false, true, rider.ride);
    const meet = await until(
      'walk',
      (s) => !s.ride && s.control && s.target && s.ground,
      (s) => (s.ride ? input.drive(['KeyS'], true) : input.drive([], false)),
      17000,
    );
    console.log('meeting', meet.p, meet.target);
    await shot('underpass');
    await context.walk('alley', [1624, -1864], 0.5);
    await until(
      'cesar',
      (s) => s.scene === 'final2b' || s.missionStage === 3,
      async (s) => {
        if (!s.target || s.ride || s.entryPhase) return input.drive([], false);
        if (s.target.selected && s.labels.includes('Enter') && dist(s, [s.target.x, s.target.y]) < 4.4) {
          await input.drive([], false);
          await input.tap('Enter');
          return;
        }
        return walkStep(s, s.p.y < -1862 ? [1624, -1860] : (s.target.door ?? [s.target.x, s.target.y]));
      },
      25000,
    );
    const after = await watch(
      'LA1FIN2',
      'final2b',
      'final2b',
      13,
      689,
      73400,
      (s) => s.missionStage === 4 && s.control && !s.fade && !s.scene,
    );
    console.log('car', after.ride, after.p, after.target, after.labels);
    await shot('deadline');

    await until('free', (s) => !s.ride && s.control && s.ground && !s.entryPhase, undefined, 7000);
    // TASK_LEAVE_ANY_CAR at 1171402 puts CJ on foot after the meeting.
    const away = await getRide([401]);
    // Keep to the paved ramp at x=1715. Mission routing can include
    // switched-off links through the stairwell at x=1786.
    const via = [
      [1624, -1870],
      [1664, -1872],
      [1687, -1854],
      [1687, -1594],
      [1661, -1594],
      [1660, -1441],
      [1715, -1441],
      [1715, -1161],
      [1638, -1161],
      [1641, -1084],
      [1654, -1066],
      [1654, -1052],
      [1649, -1050],
    ];
    let logAt = 0;
    await drive(
      'sweet',
      via,
      (s) => !s.control || s.missionStage === 5 || dist(s, via.at(-1)) < 3.4,
      false,
      true,
      away.ride,
      async (s, keys) => {
        if (s.mission !== 'LA1FIN2') throw Error('Lost Sweet before reaching the intersection');
        // Use the straights between turns. Brake early for the narrow
        // ramp entrance, then carry speed past the parked cars at the end.
        const north =
          s.car.fy > 0.99 &&
          ((s.p.y < -1636 && s.p.y > -1790 && s.p.x > 1680) ||
            (s.p.y > -1576 && s.p.y < -1480 && s.p.x < 1662) ||
            (s.p.y > -1430 && s.p.y < -1208 && s.p.x > 1700));
        const approach = s.p.x < 1655 && s.p.y > -1110 && s.p.y < -1063 && s.car.fy > 0.8;
        if ((north && s.car.speed < 25) || (approach && s.car.speed < 12)) {
          if (keys.includes('Space')) keys.splice(keys.indexOf('Space'), 1);
          if (!keys.includes('KeyW')) keys.push('KeyW');
        }
        if (s.ms > logAt) {
          logAt = s.ms + 4600;
          console.log(
            'deadline',
            s.ms,
            await page.evaluate(() =>
              window.__game.missionForProfiling().runtime.globals.getInt32(27856, true),
            ),
            s.car?.health,
            s.hp,
          );
        }
      },
    );
    const ready = await until('arrival', (s) => s.control && s.missionStage === 6, undefined, 60000);
    console.log('defence', ready.ride, ready.p, ready.weapon, ready.labels);
    await defend(context);
    await pine(context);
  },
);

// Locals 238–241 are the injured leader and his three defenders.
// The script reuses 243–248 as the reinforcement vehicles arrive.
async function defend({ dir, page, input, shot, wait, walkStep, until }) {
  const observe = async () => {
    const result = await page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world,
        n = (i) => r.missionLocals.getInt32(i * 4, true),
        p = w.pedPosition(1),
        allies = [],
        enemies = [];
      for (let i = 238; i < 249; i++) {
        const h = n(i);
        if (h <= 1 || !w.pedExists(h) || w.pedHealth(h) <= 0) continue;
        const a = w.pedPosition(h),
          e = m.peds.entity(h),
          v = w.pedVehicle(h);
        const car = v && w.vehiclePosition(v);
        const head = e?.view?.bonePosition(5),
          aim = car
            ? [car.x, car.y, car.z + 0.1]
            : head
              ? [head.x, -head.z, head.y - 0.19]
              : [a.x, a.y, a.z + 0.45];
        const dx = aim[0] - p.x,
          dy = aim[1] - p.y,
          dz = aim[2] - p.z - 0.5,
          d = Math.hypot(dx, dy, dz);
        const ray = g.sim.world.castRay(
          new g.RAPIER.Ray({ x: p.x, y: p.z + 0.5, z: -p.y }, { x: dx / d, y: dz / d, z: -dy / d }),
          d,
          true,
          g.RAPIER.QueryFilterFlags.ONLY_FIXED,
        );
        (i < 243 ? allies : enemies).push({
          i,
          h,
          v,
          a,
          aim,
          hp: w.pedHealth(h),
          attacker: g.sim.lastDamageSource?.ped === e,
          sourceType: e?.scriptPedType,
          foe: e?.foe?.id,
          playerRelation: i < 242 && e?.view ? g.pedestrians().relationshipTo(e) : undefined,
          clear: !ray || ray.timeOfImpact > d - 0.3,
          d,
        });
      }
      const a = g.sim.lastDamageSource?.ped;
      return {
        wanted: r.game.wanted.level,
        chaos: r.game.wanted.chaos,
        crimes: r.game.wanted.crimes.filter(Boolean).map((c) => [c.type, c.id, c.dontCare]),
        hit: a && [a.modelRef, a.id, a.actor?.player?.position],
        crouch: g.sim.player.crouched,
        ms: g.gameTimeMs(),
        p,
        hp: w.pedHealth(1),
        aiming: g.weapons().aiming,
        weapon: g.weapons().inventory.snapshot(),
        allies,
        enemies: enemies.sort((a, b) => a.d - b.d),
        stage: n(100),
        wave: n(101),
      };
    });
    appendFileSync(dir + '/defend.jsonl', JSON.stringify(result) + '\n');
    return result;
  };
  let last = 0,
    blocked;
  const ignore = new Map(),
    misses = new Map();
  // A visible head may be occluded at muzzle height by the defenders' cars.
  // Step outside the barricade after two unsuccessful bursts.
  const flanks = [
    [1649.7, -1045.3],
    [1638, -1038],
    [1625, -1044],
    [1631, -1058],
    [1640, -1065],
    [1654, -1065],
  ];
  let next = 0,
    moveUntil = 0,
    moveAt = 0;
  const result = await until(
    'defence',
    (s) => s.missionStage >= 7,
    async (s) => {
      if (s.mission !== 'LA1FIN2') throw Error('Lost the defence');
      if (!s.control || s.scene || s.fade || s.loading) return input.drive([], false);
      if (s.ride) {
        if (s.labels.includes('Exit')) await input.tap('Exit');
        return;
      }
      const f = await observe();
      if (f.ms - last > 2800) {
        last = f.ms;
        console.log(
          'defend',
          f.hp,
          s.passengerHealth,
          f.wave,
          f.weapon.id,
          JSON.stringify(f.enemies.map((e) => [e.i, e.hp, Math.round(e.d), !!e.v, e.clear])),
        );
        await shot('gun-' + f.wave + '-' + last);
      }

      if (f.weapon.id !== 38) {
        if (f.aiming) await input.tap('Aim');
        else if (s.labels.includes('Aim')) await page.locator('.weapon-slot').tap({ timeout: 1500 });
        await wait(150);
        return;
      }
      if (moveUntil) {
        const point = flanks[next % flanks.length];
        if (s.ms > moveUntil || Math.hypot(s.p.x - point[0], s.p.y - point[1]) < 1.5) {
          moveUntil = 0;
          next++;
          misses.clear();
        } else {
          if (f.aiming) {
            await input.tap('Aim');
            await wait(100);
            return;
          }
          return walkStep(s, point, 0.4, true, s.ms - moveAt > 1800 && s.ground);
        }
      }
      const acrossFriend = (e) =>
        f.allies.some((a) => {
          const dx = e.aim[0] - s.p.x,
            dy = e.aim[1] - s.p.y,
            ax = a.a.x - s.p.x,
            ay = a.a.y - s.p.y;
          const t = (dx * ax + dy * ay) / (dx * dx + dy * dy);
          return t > 0 && t < 1.1 && Math.hypot(ax - dx * t, ay - dy * t) < 0.8;
        });
      const target = f.enemies
        .sort((a, b) => Number(b.attacker) - Number(a.attacker) || Number(a.i === 247) - Number(b.i === 247))
        .find(
          (e) => e.clear && !acrossFriend(e) && e.d < 56 && (!e.v || e.d > 12) && !(ignore.get(e.h) > s.ms),
        );
      if (!target) {
        if (f.aiming) {
          await input.tap('Aim');
          await wait(120);
          return;
        }
        const e = f.enemies[0];
        if (e && !e.v && e.d < 65) {
          // The barricade can also block the approach to an unseen opponent.
          // If a jump fails, circle around the parked car.
          if (!blocked || e.h !== blocked.h || e.d < blocked.d - 0.8) blocked = { h: e.h, d: e.d, ms: s.ms };
          const stalled = s.ms - blocked.ms;
          if (stalled > 1700) {
            moveAt = s.ms;
            moveUntil = s.ms + 3200;
            blocked = undefined;
            return input.drive([], false);
          }
          const vault = stalled > 850 && stalled < 1250 && s.ground;
          const point = acrossFriend(e) ? [s.p.x > 1640 ? 1632 : 1652, -1044] : [e.a.x, e.a.y];
          return walkStep(s, point, 2.5, false, vault);
        }
        return input.drive([], false);
      }
      blocked = undefined;
      await input.drive([], false);
      if (!f.aiming) {
        if (s.labels.includes('Aim')) await input.tap('Aim');
        await wait(85);
        return;
      }
      if (!s.labels.includes('Fire') || f.weapon.reloading) return;
      const update = async () =>
        (await observe()).enemies.find((e) => e.h === target.h && e.clear && e.v === target.v);
      for (let k = 0; k < 3; k++) {
        const e = await update();
        if (!e) return;
        if (await input.aimAt(e.aim, 0.011, true)) break;
      }
      await input.hold('Fire', async () => {
        for (let k = 0; k < 4; k++) {
          await wait(75);
          const fresh = await update();
          if (!fresh || Math.hypot(...fresh.aim.map((v, i) => v - target.aim[i])) > (fresh.v ? 0.95 : 0.45))
            break;
        }
      });
      if (!target.v && (await update())?.hp === target.hp) {
        const count = (misses.get(target.h) || 0) + 1;
        ignore.set(target.h, s.ms + 1600);
        misses.set(target.h, count);
        if (count >= 2) {
          moveAt = s.ms;
          moveUntil = s.ms + 4400;
        }
      } else misses.delete(target.h);
    },
    150000,
  );
  console.log('secured', result.p, result.hp, result.passengerHealth);
}

async function pine(context) {
  const { until, page, shot, dir, before } = context;
  const closing = new Map([
    ['bcras1', { cast: 6, track: 631, ms: 68500 }],
    ['bcras2', { cast: 8, track: 632, ms: 88000 }],
  ]);
  const result = await until(
    'angel-pine',
    (s) => s.last === 'LA1FIN2' && !s.mission && s.control && !s.fade && !s.loading && s.ground,
    async (s) => {
      const c = closing.get(s.scene);
      if (!c) return;
      c.length = Math.max(c.length || 0, s.time);
      c.actors = s.cast;
      c.heard ||= s.track === c.track;
      if (!c.seen && s.time > 12000) {
        await shot(s.scene);
        c.seen = true;
      }
    },
    275000,
  );
  const rec = await page.evaluate(() => {
    const g = window.__game,
      m = g.missionForProfiling(),
      r = m.runtime,
      at = (a) => r.globals.getInt32(a, true);
    const disc = r.game.pickups.at(at(3512))?.position;
    return {
      disc,
      discs: at(3540),
      counter: at(1832),
      badlands: at(1972),
      stats: [147, 146, 0, 224].map((j) => r.game.stats.get(j)),
      owned: [...g.weapons().inventory.owned],
      wars: g.gangWars().active,
      threads: r.active
        .map((a) => a.thread.name)
        .filter((n) => ['BCRASH', 'LA1FIN', 'TCASH', 'MOB_CAT'].includes(n)),
    };
  });
  const raw = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.autosave'));
  if (!raw || JSON.parse(raw).savedLocation?.campaign?.passed !== 'LA1FIN2')
    throw Error('Missing Angel Pine autosave');
  writeFileSync(dir + '/pine-autosave.json', raw);
  console.log(
    'ending',
    JSON.stringify([...closing]),
    result.p,
    result.passes,
    result.money,
    result.respect,
    JSON.stringify(rec),
  );
  if (
    result.passes !== before.passes + 1 ||
    rec.counter !== 2 ||
    rec.badlands !== 0 ||
    rec.owned.length !== 2 ||
    !rec.owned.includes(43) ||
    !rec.disc ||
    rec.discs !== 14 ||
    rec.wars ||
    rec.stats[2] !== 27
  )
    throw Error('Unexpected Angel Pine progression');
  for (const [name, c] of closing)
    if (!c.seen || !c.heard || c.actors !== c.cast || !(c.length >= c.ms)) throw Error('Incomplete ' + name);

  const saved = await saveAtPine(context, rec.disc, result);
  writeFileSync(dir + '/after-sabre.json', saved);
}
