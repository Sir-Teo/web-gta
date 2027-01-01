// First Date's third marker. Stay on foot from the parked car to the pumps.
import { appendFileSync, writeFileSync } from 'node:fs';

export async function takeTanker(ctx, marks, deliver = false) {
  const { input, walk, walkStep, until } = ctx;
  const { x, y } = marks[2];
  if (Math.hypot(x - 652.17, y + 559.75) > 3) throw Error('Unexpected gas station marker');
  await input.tap('Exit');
  await until('leave-car', (s) => !s.ride && s.ground && s.control, undefined, 26000);
  await walk('sidewalk', [675, -495], 1.2, false, true);
  await walk('cross', [675, -529], 1.1, false, true);
  await walk('west', [644, -529], 1.3, false, true);
  await walk('entrance', [644, -556], 1.3, false, true);
  await until(
    'forecourt',
    (s) => !s.control || s.mission !== 'CATALIN',
    (s) => walkStep(s, [x, y], 0.22),
    26000,
  );
  await until('robbery', (s) => s.mission === 'CAT3', undefined, 20000);
  // First Date releases its follower when CAT3 takes over. No copy of
  // that actor may still be eligible to board through the street roster.
  const oldFollowers = await ctx.page.evaluate(() =>
    window.__game
      .pedestrians()
      .streetGroupMembers()
      .map((p) => p.modelRef),
  );
  console.log('street followers after First Date', oldFollowers);
  if (oldFollowers.includes('cat')) throw Error('Catalina still follows as a street recruit');
  const rig = await hookUpTanker(ctx);
  if (deliver) await deliverTanker(ctx, rig);
}

// Read the tow points on the mission vehicles in the native world plane.
// The cab starts facing south, one lane west of the trailer.
export async function hookUpTanker({ page, dir, until, input, board, shot }) {
  const rig = () =>
    page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime,
        w = r.world;
      const i = (n) => r.missionLocals.getInt32(n * 4, true),
        cab = i(327),
        tank = i(334),
        c = m.vehicles.entity(cab),
        t = m.vehicles.entity(tank);
      if (!t || !c) return;
      const hitch = t.towHitchPos(true, c),
        bar = c.towBarPos(true, t);
      return {
        ms: g.gameTimeMs(),
        cab,
        tank,
        tractor: c.modelId,
        trailer: t.modelId,
        p: w.vehiclePosition(cab),
        q: w.vehiclePosition(tank),
        a: w.vehicleHeading(cab),
        b: w.vehicleHeading(tank),
        hitch,
        bar,
        step: i(35),
        link: t.towingVehicle === c && c.towedVehicle === t,
      };
    });
  await until(
    'petro',
    (s) => s.control && !s.ride && s.target?.door && !s.fade && s.ground,
    undefined,
    140000,
  );
  // Catalina can still be walking to the cab. Approach the driver's
  // door to avoid pulling her out from the other side. MAIN 1286085
  // checks her seat after hookup and 1286150 seats her if necessary.
  await board('petro', { driverSide: true, waitForPassenger: false });
  const start = await rig();
  if (start?.tractor !== 514 || start.trailer !== 584 || start.link)
    throw Error('Missing the separate cab and tanker');

  // Turn across the forecourt. Let the steering settle before reversing.
  // Positive along means the hitch is still behind the cab. Predict the
  // remaining lateral movement from the yaw rate while straightening.
  let stage = 'turn',
    attempts = 0,
    linked = false;
  await until(
    'hitch',
    () => linked,
    async (s) => {
      if (s.mission !== 'CAT3') throw Error('CAT3 ended during hookup at ' + s.ms);
      const a = await rig();
      if (!a) throw Error('Lost the rig during hookup');
      if (a.link) {
        appendFileSync(dir + '/maneuver.jsonl', JSON.stringify({ ...a, stage: 'linked', keys: [] }) + '\n');
        linked = true;
        return input.drive([], false);
      }
      if (!s.car || !s.control || s.fade || s.scene) return input.drive([], false);
      const { fx, fy, speed, rate } = s.car;
      const gx = a.hitch.x - a.bar.x,
        gy = a.hitch.y - a.bar.y;
      const gap = Math.hypot(gx, gy),
        lat = fx * gy - fy * gx,
        along = -(fx * gx + fy * gy);
      if (stage === 'turn' && s.p.x > 667.8) stage = 'align';
      // A short shunt cannot unwind steering before the bar passes the
      // hitch. Pull clear even if the predicted lateral error crosses zero.
      if (
        stage === 'align' &&
        ((along >= 12 && Math.abs(lat + rate * (along + 6) * 0.26) < 0.68) || s.p.y < -610)
      )
        stage = 'brake';
      if (stage === 'brake' && speed < 0.36) {
        stage = 'reverse';
        await shot('before-reverse');
      }
      const rev = stage === 'reverse',
        angle = Math.atan2(lat, along);
      const turn =
        stage === 'turn' ? 1 : stage === 'align' ? -angle - 0.26 * rate : rev ? angle + 0.24 * rate : 0;
      const dead = rev ? 0.022 : 0.026;
      const keys = turn > dead ? ['ArrowLeft'] : turn < -dead ? ['ArrowRight'] : [];
      const limit = rev
        ? Math.min(3.7, Math.max(1.45, gap * 0.7))
        : stage === 'brake'
          ? 0
          : stage === 'turn'
            ? 4
            : Math.abs(angle) > 0.18
              ? 3.7
              : 2.1;
      if (stage === 'brake' || speed > limit + 0.62) keys.push('Space');
      else if (speed < limit) keys.push(rev ? 'KeyS' : 'KeyW');
      appendFileSync(
        dir + '/maneuver.jsonl',
        JSON.stringify({ ...a, stage, speed, along, lat, angle, turn, gap, keys }) + '\n',
      );
      if (rev && (along < -0.4 || (gap < 1.4 && speed < 0.18 && Math.abs(lat) > 0.4))) {
        if (++attempts > 3) throw Error('Missed hitch by ' + gap);
        stage = 'align';
      }
      await input.drive(keys, true);
    },
    86000,
  );
  // The departure plays recording 188 before stage 4 gives control back.
  let ready = false;
  const departure = await until(
    'pursuit',
    (s) =>
      s.control &&
      !s.fade &&
      s.ride === start.cab &&
      s.passenger === s.ride &&
      s.labels.includes('Gas') &&
      !s.scene &&
      ready,
    async (s) => {
      if (s.mission !== 'CAT3') throw Error('CAT3 ended before the pursuit');
      ready = (await rig())?.step === 4;
    },
    120000,
  );
  const loaded = await rig();
  if (!loaded?.link || loaded.step !== 4 || departure.passes !== 28) throw Error('Invalid tanker handoff');
  console.log('towing', loaded, departure.passengerHealth, departure.passes);
  return loaded;
}

// Take the east exit, pass through the junctions west of Dillimore and
// swing into the depot from the highway. Leave room for the trailer.
const flint = [
  [669, -599],
  [678, -605],
  [680, -658],
  [617.89, -651.57],
  [494.14, -607.99],
  [407.83, -583.09],
  [291.06, -563.29],
  [264.66, -566.84],
  [248.17, -577.84],
  [186.25, -667.25],
  [167.22, -679.29],
  [146.55, -681.28],
  [106.25, -677.79],
  [44, -651],
  [33, -648],
  [24, -650],
  [17, -660],
  [12, -689],
  [-50.7, -838.44],
  [-104.43, -948.29],
  // Round the corner before the lip at the ramp. A stationary cab
  // can balance on two wheels at the junction after a sideswipe.
  [-119, -974],
  [-119, -984],
  [-110, -1000],
  [-91.11, -1034.1],
  [-82.31, -1058.47],
  [-84.32, -1093.59],
  [-95, -1119],
  [-87, -1128],
  [-62, -1133],
  [-43.76, -1141.8],
];

// Fight the pursuing car on foot with the ammunition carried in the save.
// Aim through the touch pad at the car's fuel cap, tracking it during each burst.
async function defendCab({ input, page, until, walk, wait, shot }, away) {
  await walk('clear', [672, -603], 1.3, true, true);
  await walk('flank', [658, -606], 1.3, true, true);
  const target = () =>
    page.evaluate(() => {
      const g = window.__game,
        m = g.missionForProfiling(),
        r = m.runtime;
      const mission = r.active.find((a) => a.thread.thisMustBeTheOnlyMissionRunning)?.thread;
      if (mission?.name !== 'CAT3') return;
      const handle = mission.locals.getInt32(340 * 4, true);
      if (!m.vehicles.exists(handle)) return;
      const car = m.vehicles.entity(handle);
      if (!car) return;
      const cap = car.car.nativeFramePosition('petrolcap');
      const p = cap ? car.worldPoint(cap) : car.car.body.translation();
      const gun = g.weapons(),
        { clip, reserve } = gun.inventory.snapshot();
      return { hp: car.health, point: [p.x, -p.z, p.y], aim: gun.aiming, clip, reserve };
    });
  let tries = 0,
    shooting = false,
    done = false;
  const result = await until(
    'defend',
    () => done,
    async (s) => {
      if (s.mission !== 'CAT3') throw Error('Lost the mission at the pumps');
      const car = await target();
      if (
        !car ||
        car.hp < 250 ||
        s.ms - away.ms > 25000 ||
        s.hp < 42 ||
        (shooting && (s.weapon !== 28 || (!car.clip && !car.reserve)))
      ) {
        done = true;
        return;
      }
      if (s.weapon !== 28) {
        if (car.aim) await input.tap('Aim');
        else await page.locator('.weapon-slot').tap();
        await wait(180);
        return;
      }
      if (!car.aim) {
        if (s.labels.includes('Aim')) await input.tap('Aim');
        await wait(160);
        return;
      }
      if (!s.labels.includes('Fire') || !car.clip) return;
      if (!(await input.aimAt(car.point, 0.025, true)) && ++tries < 12) return;
      if (!shooting) await shot('flank-aim');
      shooting = true;
      await input.trackFire(async () => {
        const car = await target();
        return car?.hp >= 250 && car.clip > 0 ? car.point : undefined;
      }, 720);
    },
    35000,
  );
  if (await page.evaluate(() => window.__game.weapons().aiming)) {
    await input.tap('Aim');
    await wait(160);
  }
  console.log('exchange', result.hp, result.wanted, await target());
  await walk('cover', [675, -605], 1.2, true, true);
  await wait(550);
}

export async function deliverTanker(ctx, rig) {
  const { input, until, page, walk, board, drive, read, dir, wait } = ctx;
  // Cash dropped at the pumps can be collected on the way back to the
  // truck. Compare ADD_SCORE at 1297008 with the last driving balance.
  let arrivalMoney = (await read('departure')).money;
  const observe = async () => {
    const sample = await page.evaluate(
      ({ cab, tank }) => {
        const g = window.__game,
          m = g.missionForProfiling(),
          r = m.runtime;
        const mission = r.active.find((a) => a.thread.thisMustBeTheOnlyMissionRunning)?.thread;
        if (mission?.name !== 'CAT3') return;
        const chase = mission.locals.getInt32(340 * 4, true);
        const c = m.vehicles.entity(cab),
          t = m.vehicles.entity(tank),
          car = m.vehicles.entity(chase);
        if (!c || !t) return;
        const chassis = (v) => ({
          wheels: v.wheelGround.map((p) => p?.material ?? null),
          states: v.audio.states,
          pedals: [v.gasPedal, v.audio.brakePedal, v.audio.handbrake],
          input: [v.input.pedals.accelerate, v.input.pedals.brake, v.input.pedals.handbrake],
          steering: v.steerAngle,
          gear: v.gear,
          engine: v.engineOn,
          rotation: v.body.rotation(),
          velocity: v.body.linvel(),
          contacts: [...v.stepBodyContacts].map((id) => v.otherCar?.(id)?.modelId ?? id),
        });
        return {
          ms: g.gameTimeMs(),
          tractor: chassis(c),
          trailer: chassis(t),
          p: r.world.vehiclePosition(cab),
          cab: c.health,
          tank: t.health,
          link: c.towedVehicle === t && t.towingVehicle === c,
          pursuer: car?.health,
          chase: car && r.world.vehiclePosition(chase),
          gunner: m.peds.entity(mission.locals.getInt32(310 * 4, true))?.health,
          weapon: t.lastWeaponDamage,
        };
      },
      { cab: rig.cab, tank: rig.tank },
    );
    if (!sample) throw Error('Lost the rig');
    appendFileSync(dir + '/pursuit.jsonl', JSON.stringify(sample) + '\n');
    return sample;
  };
  // On foot CJ draws the pursuer away from Catalina. Sometimes the
  // pursuer crashes in the forecourt. Police or gunfire can end the run.
  if (!process.argv.includes('--direct')) {
    await input.tap('Exit');
    const away = await until(
      'away',
      (s) => !s.ride && !s.entryPhase && s.ground && s.control,
      undefined,
      16000,
    );
    if (process.argv.includes('--defend')) await defendCab(ctx, away);
    else {
      await walk('clear', [683, -590], 1.1, true, true);
      const waitMs = process.argv.includes('--short-wait') ? 17000 : 45000;
      let stopped = false;
      await until(
        'wait-out',
        (s) => stopped || s.ms - away.ms > waitMs || s.hp < 45,
        async (s) => {
          if (s.mission !== 'CAT3') throw Error('Lost the mission at the pumps');
          stopped = !(await observe()).pursuer;
        },
        52000,
      );
    }
    await walk('back', [674, -599], 1.5, true, true);
    await board('again', { driverSide: true, waitForPassenger: false });
    // If the cab stopped with its only passenger door blocked, pull forward
    // a few metres and let Catalina's next group boarding attempt run.
    const start = await read('reboard');
    let moving = false;
    await until(
      'again-passenger',
      (s) => s.passenger && s.passenger === s.ride,
      (s) => {
        if (!s.ride || !s.car || !s.control) return input.drive([], true);
        if (s.ms - start.ms > 4000 && s.boarding?.available === null && !s.boarding.occupied) moving = true;
        if (!moving) return input.drive([], true);
        const moved = Math.hypot(s.p.x - start.p.x, s.p.y - start.p.y);
        return input.drive(moved < 3 && s.car.speed < 2 ? ['KeyW'] : ['Space'], true);
      },
      20000,
    );
  }
  const depart = await observe();
  if (!depart.link) throw Error('Trailer detached before departure');
  console.log('leaving', depart);
  let last = 0;
  const finish = await drive(
    'depot',
    flint,
    (s) => {
      if (s.passes === 28 && s.control) arrivalMoney = s.money;
      if (s.brief === 'CAT3_07' || s.prompt === 'CAT3_07') throw Error('Trailer destroyed at ' + s.ms);
      if (s.mission !== 'CAT3' && s.passes !== 29) throw Error('Delivery failed at ' + s.ms);
      return s.passes === 29 || (s.p.x < 0 && s.p.y < -1110 && !s.control);
    },
    false,
    true,
    undefined,
    async (s, keys) => {
      if (s.ms - last >= 500) {
        last = s.ms;
        const state = await observe();
        if (!state.link || state.tank <= 0) throw Error('Lost the trailer on the road at ' + s.ms);
      }
      // Hold the accelerator through the long straights.
      if (
        (s.p.x > 676 && s.p.y > -642 && s.car.fy < -0.91) ||
        (s.p.x > 292 && s.p.x < 635 && s.p.y > -675 && s.car.fx < -0.88) ||
        (s.p.x > 62 && s.p.x < 140 && s.car.fx < -0.85) ||
        (s.p.x < 26 && s.p.y > -925 && s.car.fy < -0.78)
      ) {
        if (keys.includes('Space')) keys.splice(keys.indexOf('Space'), 1);
        if (!keys.includes('KeyW')) keys.push('KeyW');
      }
    },
  );
  console.log('depot', finish.p, finish.hp);
  const pass = await until(
    'debrief',
    (s) => s.passes === 29 && s.control && !s.busy && !s.fade,
    undefined,
    150000,
  );
  await wait(1500);
  const report = await page.evaluate(() => {
    const g = window.__game,
      m = g.missionForProfiling(),
      r = m.runtime,
      at = (i) => r.globals.getInt32(4 * i, true);
    const radar = r.game.radar;
    return {
      jobs: at(64),
      tanker: at(716),
      progress: r.game.stats.get(0),
      trucks: r.active.filter(({ thread }) => thread.name === 'TRUCKS').length,
      marker: radar.traces[radar.index(at(22))]?.sprite,
      call: at(1412),
      faults: g.state().subsystemFaults,
      errors: m.gaveUp,
      skipped: [...m.skipped.values()],
    };
  });
  console.log('delivered', pass.p, pass.money, pass.hp, pass.passes, pass.last, report);
  if (
    pass.last !== 'CAT_3' ||
    pass.money !== arrivalMoney + 5000 ||
    pass.wanted ||
    report.jobs !== 1 ||
    report.tanker !== 1 ||
    report.progress !== 29 ||
    report.trucks !== 1 ||
    report.marker !== 51 ||
    report.faults.length ||
    report.errors.length ||
    report.skipped.length
  )
    throw Error('Incorrect first robbery result');
  const auto = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.autosave'));
  if (JSON.parse(auto)?.savedLocation?.campaign?.passed !== 'CAT_3') throw Error('Missing CAT3 autosave');
  writeFileSync(dir + '/tanker-autosave.json', auto);
}
