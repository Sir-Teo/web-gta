// Observe the running mission. All movement and interaction go through touch.
import { appendFileSync, writeFileSync } from 'node:fs';
export function storyTouch(page, phone, dir, bindings, sampleMs = 92) {
  const file = dir + '/' + bindings.log + '.jsonl';
  writeFileSync(file, '');
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = (label) => page.screenshot({ path: dir + '/' + label + '.jpg' });
  const dist = (s, [x, y]) => Math.hypot(x - s.p.x, y - s.p.y);
  const release = () => phone.drive([], false);
  let pageError;
  page.on('pageerror', (error) => {
    pageError ??= error;
  });
  async function read(phase = 'manual') {
    if (pageError) throw new Error('Browser error during ' + phase, { cause: pageError });
    const sample = await page.evaluate(
      ({
        phase,
        vehicle,
        passenger,
        coords,
        tags,
        localSeats,
        localStage,
        globalPassenger,
        pursuitVehicle,
      }) => {
        const g = window.__game,
          s = g.state(),
          m = g.missionForProfiling(),
          r = m.runtime,
          w = r.world,
          c = g.cutscene();
        const id = w.pedVehicle(1),
          car = id ? m.vehicles.entity(id) : null;
        const body = car?.car?.body,
          q = body?.rotation(),
          v = body?.linvel();
        const p = w.pedPosition(1);
        // Read the mission vehicle, passenger and objective from the running scripts.
        const mission = r.active.find((a) => a.thread.thisMustBeTheOnlyMissionRunning)?.thread;
        const seats = localSeats ? mission?.locals : r.globals;
        const h = seats?.getInt32(vehicle * 4, true) ?? -1;
        const truck = m.vehicles.entity(h);
        const localDoor = truck?.car && !g.fleet().bikes.has(truck) && g.carEntry()?.doorPoint(truck, 'left');
        const pursued = pursuitVehicle !== undefined && mission?.locals.getInt32(pursuitVehicle * 4, true);
        const driverDoor = localDoor && truck.worldPoint(localDoor);
        const labels = [...document.querySelectorAll('.touch-controls button')]
          .filter((e) => e.offsetWidth)
          .map((e) => e.getAttribute('aria-label') || e.textContent.trim());
        const counter = coords.map((i) => r.globals.getFloat32(i * 4, true));
        const rider = (globalPassenger ? r.globals : seats)?.getInt32(passenger * 4, true) ?? -1;
        const doors = g
          .entryExits()
          .pool.filter((e) => e.area === s.lighting.area && ['BARBERS', 'FDPIZA'].includes(e.name))
          .map((e) => [e.name, (e.rect[0] + e.rect[2]) / 2, (e.rect[1] + e.rect[3]) / 2]);
        return {
          ...(localSeats && {
            weapon: g.weapons().inventory.selected,
            resprays: r.game.stats.get(138),
            repairBudget: r.game.stats.get(16),
            recoveries: g.scriptCars().unstuck,
          }),
          ...(tags && {
            tags: g.tagsNear(p.x, p.y, 80),
            // SWEET1 stores the two men at the alley in locals 54 and 55.
            guards:
              mission?.name === 'SWEET1'
                ? [54, 55].map((i) => {
                    const handle = mission.locals.getInt32(i * 4, true);
                    return handle > 0 && w.pedExists(handle) ? (m.peds.entity(handle)?.health ?? 0) : 0;
                  })
                : [],
            ammo: g.weapons().inventory.ammo.get(41),
            weapon: g.weapons().inventory.weapon?.id,
            count: s.progression.tags,
            playerTask: m.world.playerHasScriptTask(),
          }),
          prompt: document.querySelector('.prompt')?.textContent,
          ms: g.gameTimeMs(),
          clockMinutes: g.sim.timeMinutes,
          busy: r.playerOnAMission(),
          phase,
          p,
          control: m.playerControl,
          area: s.lighting.area,
          transition: s.entryExits.state,
          loading: s.entryExits.loading,
          fade: s.fadeAlpha,
          camera: s.camera.yaw,
          pitch: s.camera.pitch,
          ground: s.player.grounded,
          heading: g.sim.player.heading,
          climbing: !!g.sim.climbing,
          down: g.sim.knockdown > 0,
          hp: g.sim.player.health,
          wanted: s.wanted.level,
          passes: r.game.stats.get(147),
          last: r.game.missionPassedKey,
          respect: r.game.stats.get(224),
          money: g.sim.money,
          scene: c?.name,
          cast: c?.cast.length,
          time: c?.timeMs,
          skipped: r.game.cutscene.wasSkipped,
          track: s.audio.trackPlaying && r.game.cutsceneTrack.trackId,
          speech: s.audio.speechPlayed,
          loadProblem: c?.error,
          mission: mission?.name,
          offset: mission?.ip - mission?.base,
          help: r.game.help.message,
          brief: r.game.messages.briefs[0]?.key,
          ride: id,
          car: q && {
            fx: -2 * (q.x * q.z + q.w * q.y),
            fy: 1 - 2 * (q.x * q.x + q.y * q.y),
            rate: body.angvel().y,
            speed: Math.hypot(v.x, v.z),
            health: car.health,
            visibleDamage: car.visiblyDamaged,
            lastWeapon: car.lastWeaponDamage,
            attacker:
              typeof car.lastDamagedBy?.ped?.model === 'string'
                ? car.lastDamagedBy.ped.model
                : car.lastDamagedBy?.ped?.id,
            driveBy: s.driveby?.units?.map(({ shooter, shots }) => [shooter, shots]),
            scriptDriven: car.scriptDriven,
            ...(phase === 'barn' && {
              tyres: car.damageState?.wheels,
              nearby: [...g.fleet().cars].flatMap((other) => {
                if (other === car || other.disposed || !other.car.body.isEnabled()) return [];
                const at = other.car.body.translation();
                const x = at.x - p.x,
                  y = -at.z - p.y;
                return x * x + y * y < 100 ? [{ model: other.modelId, x, y }] : [];
              }),
            }),
          },
          target: truck?.car
            ? {
                id: h,
                ...w.vehiclePosition(h),
                door: driverDoor && [driverDoor.x, -driverDoor.z],
                selected: g.touchEntryVehicle ? g.touchEntryVehicle() === truck : undefined,
              }
            : undefined,
          passengerHealth: rider > 0 && w.pedExists(rider) ? w.pedHealth?.(rider) : undefined,
          ...(phase.endsWith('-passenger') &&
            rider > 1 &&
            w.pedExists(rider) &&
            !w.pedVehicle(rider) && {
              boarding: (() => {
                const actor = m.peds.entity(rider),
                  order = actor?.order,
                  route = order?.detour ?? order?.doorRoute,
                  target = actor?.actor && truck?.car && g.pedestrians()?.resolveScriptVehicle?.(h),
                  from = actor?.actor?.player.position;
                const door = target && driverDoor && target.doorPoint(0, from);
                const seatPed = door && m.peds.occupantOf(h, 0);
                return {
                  position: w.pedPosition(rider),
                  action: order?.kind,
                  boardingVehicle: order?.boardingVehicle,
                  door: door && [door.x, -door.z, door.y],
                  available: door ? (target.seatFor(-1, from, actor) ?? null) : undefined,
                  occupied: door ? g.carEntry().passengerSeatTaken(truck, 1) : undefined,
                  seatPed,
                  seatModel: seatPed === undefined ? undefined : m.peds.entity(seatPed)?.modelRef,
                  street:
                    door && g.carEntry().passengerCar === truck
                      ? g
                          .carEntry()
                          .passengers.map(({ modelRef, seat, follow }) => ({ modelRef, seat, follow }))
                      : undefined,
                  busy: door ? g.carEntry().isSeatDoorInUse(truck, 0) : undefined,
                  approach: order?.approach?.point,
                  step: route?.at,
                  path: route?.points,
                  waiting: order?.waitingSeat,
                  clip: actor?.escapeBoarding?.phase,
                  blocked: actor?.blocked,
                  down: actor?.down,
                  group: m.playerGroup.isFollower(rider),
                  vehicle: m.groupCar,
                  request: m.groupBoarding.get(rider),
                };
              })(),
            }),
          ...(mission?.name === 'SMOKE2' && {
            runner: (() => {
              // CREATE_CHAR at 890440 assigns LSV1 to local 41. The
              // cutaway and the chase use the same nested sequence.
              const h = mission.locals.getInt32(41 * 4, true);
              if (h <= 1 || !w.pedExists(h)) return;
              const e = m.peds.entity(h);
              return {
                ...w.pedPosition(h),
                hp: w.pedHealth(h),
                order: e?.order?.kind,
                gait: e?.view.gaitClip?.name,
                speed: e?.actor.player.speed,
                rate: e?.view.snapshot()?.playbackSpeed,
                step: w.getSequenceProgressRecursive(h),
                climbing: !!e?.climb,
                late: mission.locals.getInt32(175 * 4, true),
              };
            })(),
          }),
          ...(mission?.name === 'RYDER2' &&
            phase === 'emmet' && {
              pursuers: [96, 97].map((i) => {
                const handle = mission.locals.getInt32(i * 4, true),
                  unit = handle > 0 && w.vehicleExists(handle) && m.vehicles.entity(handle);
                return unit && !unit.disposed ? { ...w.vehiclePosition(handle), health: unit.health } : null;
              }),
              // 281 is the hand. Slots 282..291 track the boxes in flight.
              cargo: Array.from({ length: 11 }, (_, i) => {
                const handle = mission.locals.getInt32((281 + i) * 4, true);
                if (!r.game.objects.exists(handle)) return null;
                const box = r.game.objects.at(handle);
                return { handle, held: box.heldBy?.ped, position: { ...box.position } };
              }),
              remaining: mission.locals.getInt32(304 * 4, true),
              throwStage: mission.locals.getInt32(279 * 4, true),
              canThrow:
                mission.locals.getInt32(293 * 4, true) === 0 &&
                mission.locals.getInt32(292 * 4, true) === 1 &&
                mission.locals.getInt32(280 * 4, true) === 0,
              wheels: car?.wheelsOnGround,
            }),
          pursued: pursued && m.vehicles.entity(pursued) ? w.vehiclePosition(pursued) : undefined,
          entryPhase: s.carEntry?.phase,
          entryCancelled: s.carEntry?.cancelReason,
          enterName: document
            .querySelector('.touch-controls [aria-label="Enter"]')
            ?.getAttribute('aria-description'),
          passenger: rider > 0 && w.pedExists(rider) ? w.pedVehicle(rider) : undefined,
          stage: r.globals.getInt32(448 * 4, true),
          missionStage: localStage === undefined ? undefined : mission?.locals.getInt32(localStage * 4, true),
          sweet: r.active.some((a) => a.thread.name === 'SWEET' && a.thread.base === 0),
          menu: r.game.menus.inUse.some(Boolean),
          hair: r.game.stats.get(31),
          food: r.game.stats.get(20),
          labels,
          counter,
          doors,
          abandoned: m.gaveUp,
          faults: s.subsystemFaults,
          unsupported: [...m.skipped.values()],
        };
      },
      { phase, ...bindings },
    );
    appendFileSync(file, JSON.stringify(sample) + '\n');
    if (
      sample.faults.length ||
      sample.abandoned.length ||
      sample.unsupported.length ||
      sample.skipped ||
      sample.loadProblem
    )
      throw Error('Story interruption ' + JSON.stringify(sample));
    return sample;
  }
  async function until(phase, done, action, timeout = 45000) {
    // Limit game time independently from the watchdog for a stalled renderer.
    const stop = Date.now() + timeout * 3;
    let started;
    let logged = -Infinity;
    try {
      while (Date.now() < stop) {
        const s = await read(phase);
        started ??= s.ms;
        if (s.ms - started > timeout) break;
        if (s.ms - logged >= 2500) {
          console.log(
            phase,
            s.ms,
            s.mission,
            s.offset,
            s.p.x.toFixed(2),
            s.p.y.toFixed(2),
            s.area,
            s.ride,
            s.control,
            s.car?.speed.toFixed(1),
            s.brief,
            s.help,
            s.money,
          );
          logged = s.ms;
        }
        if (done(s)) return s;
        if (s.hp <= 0) throw Error('Player died during ' + phase);
        if (s.brief === 'M_FAIL') throw Error('Mission failed during ' + phase);
        await action?.(s);
        await wait(sampleMs);
      }
      throw Error('Timeout during ' + phase);
    } finally {
      await release();
      await shot(phase);
    }
  }
  const walkStep = async (s, target, radius = 0.38, sprint = false, jump = false) => {
    if (!s.control || s.ride || s.fade || s.loading || s.scene || s.menu || !target) return release();
    const dx = target[0] - s.p.x,
      dz = s.p.y - target[1];
    if (Math.hypot(dx, dz) < radius) return release();
    const angle = Math.atan2(
      dx * Math.cos(s.camera) - dz * Math.sin(s.camera),
      -dx * Math.sin(s.camera) - dz * Math.cos(s.camera),
    );
    if (jump && s.labels.includes('Jump')) return phone.stick(angle, 'Jump');
    return phone.stick(angle, sprint && s.labels.includes('Sprint') ? 'Sprint' : undefined);
  };
  async function drive(phase, route, done, reverse = false, pursuit = false, soloRide, extraInput) {
    let i = 0,
      stuckAt,
      progress,
      backUntil = 0,
      escape = [],
      backups = 0,
      unjammedAt = -Infinity;
    return until(
      phase,
      (s) => {
        // A fatal explosion clears the vehicle in the same frame. Let
        // until() report the death even when the vehicle is already gone.
        if (s.hp <= 0) return false;
        if (done(s)) return true;
        if (!s.control || s.scene || s.fade || s.loading) return false;
        if (!s.car || s.ride !== (soloRide ?? s.target?.id))
          throw Error(`Lost the mission vehicle during ${phase} (${s.prompt || s.brief || 'no message'})`);
        if (soloRide === undefined && s.passenger !== s.ride)
          throw Error('Lost the passenger during ' + phase);
        return false;
      },
      async (s) => {
        if (!s.control || !s.car || s.loading || s.fade || s.scene) return release();
        const { fx, fy, rate, speed } = s.car;
        if (s.ms < backUntil) return phone.drive(escape, true);
        while (i < route.length - 1) {
          // Allow the wide turning circle in the farmyard. Keep the
          // original tolerance for the narrow crossing by the barn.
          const radius = phase === 'barn' && route[i][1] > -1400 ? 8 : 5.2;
          if (dist(s, route[i]) < radius) {
            i++;
            continue;
          }
          // A ram can push the cab across the waypoint without entering
          // its radius. Keep going when already on the outgoing stretch.
          if ((phase !== 'delivery' && phase !== 'barn') || reverse) break;
          const [x, y] = route[i],
            dx = route[i + 1][0] - x,
            dy = route[i + 1][1] - y,
            length = Math.hypot(dx, dy),
            px = s.p.x - x,
            py = s.p.y - y;
          if (
            !length ||
            fx * dx + fy * dy <= 0 ||
            px * dx + py * dy < 0 ||
            Math.abs(px * dy - py * dx) > 6 * length ||
            Math.hypot(px, py) > length + 5
          )
            break;
          i++;
        }
        let [tx, ty] = route[i],
          dx = tx - s.p.x,
          dy = ty - s.p.y;
        const distance = Math.hypot(dx, dy);
        // Wheels can keep turning while the car rocks against a fence. Bound
        // retries by progress toward this waypoint as well as by wheel speed.
        if (!progress || i !== progress.i || distance < progress.distance - 1)
          progress = { i, distance, ms: s.ms };
        else if (s.ms - progress.ms > (phase === 'barn' ? 32000 : 18000))
          throw Error('No progress toward ' + route[i] + ' during ' + phase);
        // Look along the current street on long straight sections. If
        // traffic stops the truck, reverse briefly and steer clear.
        if (i && distance > 15) {
          const ax = tx - route[i - 1][0],
            ay = ty - route[i - 1][1],
            len = Math.hypot(ax, ay);
          const back = Math.max(0, (dx * ax + dy * ay) / len - 14);
          dx -= (back * ax) / len;
          dy -= (back * ay) / len;
        }
        const rev = reverse && i === 0;
        const aligned = fx * dx + fy * dy;
        const angle = Math.atan2(fx * dy - fy * dx, rev ? -aligned : aligned);
        const steer = angle - rate * (rev ? -0.3 : 0.3);
        const keys = steer > 0.095 ? ['ArrowLeft'] : steer < -0.095 ? ['ArrowRight'] : [];
        let limit =
          Math.abs(angle) > 0.7 ? 4 : distance < 10 ? 5 : distance < 20 || Math.abs(angle) > 0.35 ? 7 : 11;
        // Avoid sitting at a police roadblock during the escape. Keep
        // intersection speeds and precision at the garage entrance unchanged.
        if (pursuit && limit === 11 && distance > 31 && Math.abs(angle) < 0.2) limit = 18;
        if (i === route.length - 1) limit = Math.min(limit, Math.max(0, distance - 1));
        if (speed > limit + 1.3) keys.push('Space');
        else if (speed < limit) keys.push(rev ? 'KeyS' : 'KeyW');
        // A tractor trapped across the cutter can drag the combine
        // sideways at walking speed. Back away before trying the turn again.
        if (
          s.car.nearby?.some((v) => v.model === 531 && v.x * fx + v.y * fy > 0) &&
          s.ms - progress.ms > 3500 &&
          s.ms - unjammedAt > 7000 &&
          speed < 6
        ) {
          unjammedAt = s.ms;
          escape = ['KeyS', steer > 0 ? 'ArrowRight' : 'ArrowLeft'];
          backUntil = s.ms + 2100;
          console.log('clear cutter', s.ms, s.p, route[i], s.car.nearby);
          return phone.drive(escape, true);
        }
        if (speed < 0.55 && limit > 1) {
          stuckAt ??= s.ms;
          if (s.ms - stuckAt > (pursuit ? 700 : 2000)) {
            if (++backups > (pursuit ? 12 : 6)) throw Error('Blocked during ' + phase);
            escape = [rev ? 'KeyW' : 'KeyS', steer > 0 ? 'ArrowRight' : 'ArrowLeft'];
            backUntil = s.ms + (pursuit ? 930 : 1250);
            stuckAt = undefined;
          }
        } else stuckAt = undefined;
        if (extraInput && (await extraInput(s, keys, i)) === 'recovered') {
          // Hitch recovery has its own progress window. Read the cab
          // again before steering toward the interrupted waypoint.
          progress = stuckAt = undefined;
          backUntil = 0;
          return release();
        }
        if ((await phone.drive(keys, true)) === false) {
          // A mission marker can take control between sampling the car
          // and pressing the next button. Verify the handoff on a fresh frame.
          const next = await read(phase);
          if (next.hp <= 0) throw Error('Player died during ' + phase);
          if (!next.control || next.scene || next.loading || next.fade) return release();
          throw Error('Unavailable driving control during ' + phase);
        }
      },
      Math.max(160000, route.length * 9000),
    );
  }
  const settled = (area) => (s) =>
    s.control && !s.fade && !s.scene && !s.loading && s.ground && s.area === area;
  async function getRide(models) {
    const door = await page.evaluate((models) => {
      const g = window.__game,
        p = g.missionForProfiling().runtime.world.pedPosition(1);
      return [...g.fleet().cars]
        .filter(
          (c) =>
            !c.disposed &&
            c.car.body.isEnabled() &&
            !c.locked &&
            c.health > 200 &&
            models.includes(c.modelId),
        )
        .map((c) => {
          const d = c.worldPoint(g.carEntry().doorPoint(c, 'left'));
          return [d.x, -d.z, Math.hypot(d.x - p.x, d.z + p.y)];
        })
        .sort((a, b) => a[2] - b[2])[0];
    }, models);
    if (!door || door[2] > 55) throw Error('no car');
    await until(
      'approach-car',
      (s) => s.labels.includes('Enter') && dist(s, door) < 3.3,
      (s) => walkStep(s, door, 0.2, true),
      16000,
    );
    await phone.tap('Enter');
    const seated = await until(
      'enter-car',
      (s) => s.ride && s.car && s.control && s.labels.includes('Gas'),
      undefined,
      22000,
    );
    if (seated.labels.includes('Arrows')) await phone.tap('Arrows');
    await wait(500);
    return seated;
  }
  async function board(label = 'truck', { driverSide = false, waitForPassenger = true } = {}) {
    const arrived = await until(
      label + '-approach',
      (s) =>
        s.ride ||
        (s.target &&
          s.target.selected !== false &&
          s.labels.includes('Enter') &&
          (!driverSide || (s.target.door && dist(s, s.target.door) < 1.7)) &&
          dist(s, [s.target.x, s.target.y]) < 5.8),
      (s) => (s.target ? walkStep(s, s.target.door ?? [s.target.x, s.target.y]) : release()),
    );
    if (!arrived.ride) await phone.tap('Enter');
    let retry = arrived.ms + 1800;
    await until(
      label + '-board',
      (s) => s.ride && s.ride === s.target?.id && s.car && s.control && s.labels.includes('Gas'),
      async (s) => {
        if (
          s.ms < retry ||
          s.entryCancelled !== 'blocked' ||
          s.entryPhase ||
          s.ride ||
          !s.control ||
          !s.ground ||
          !s.target?.selected ||
          !s.labels.includes('Enter')
        )
          return;
        await phone.tap('Enter');
        retry = s.ms + 1800;
      },
      24000,
    );
    if (await page.getByRole('button', { name: 'Arrows', exact: true }).isVisible())
      await phone.tap('Arrows');
    await wait(800);
    if (waitForPassenger)
      await until(label + '-passenger', (s) => s.passenger && s.passenger === s.ride, undefined, 20000);
  }

  const walk = (phase, target, r = 0.9, sprint = false, vault = false) => {
    let best = Infinity,
      jumpUntil = 0,
      attempts = 0,
      progress;
    return until(
      phase,
      (s) => dist(s, target) < r,
      (s) => {
        const d = dist(s, target);
        // A knockdown and get-up can outlast the blocked-path timer.
        // Resume steering when the player can move again. The overall
        // deadline still bounds repeated impacts or a blocked get-up.
        if (s.down) {
          progress = s.ms;
          best = d;
          jumpUntil = 0;
          attempts = 0;
          return release();
        }
        if (d < best - 0.32 || !s.control || s.playerTask || s.scene || s.fade || s.loading) {
          best = d;
          progress = s.ms;
        }
        // A parked car may block a clear route on the return walk.
        // Hold Jump with the second thumb. A wall approach may need
        // a second press after the previous input has been released.
        if (
          attempts < Number(vault) &&
          s.ms > jumpUntil + 300 &&
          s.ms - progress > 1500 &&
          s.ground &&
          s.labels.includes('Jump')
        ) {
          attempts++;
          jumpUntil = s.ms + 900;
          progress = s.ms;
          console.log('vault', phase, s.ms, s.enterName);
        }
        if (s.ms - progress > 3500)
          throw Error('Walking stalled during ' + phase + ' at ' + JSON.stringify(s.p));
        return walkStep(s, target, 0.38, sprint, s.ms < jumpUntil);
      },
    );
  };
  async function watch(mission, label, name, cast, track, duration, ready) {
    let played = false,
      heard = false;
    const end = await until(
      label,
      (s) => {
        if (s.scene === name && s.cast === cast) {
          heard ||= s.track === track;
          played ||= s.time >= duration;
        }
        return ready(s);
      },
      undefined,
      180000,
    );
    if (end.mission !== mission || !played || !heard) throw Error('Incomplete ' + name);
    return end;
  }
  async function saveAtHouse(slot) {
    await walk('sidewalk', [2495.3, -1684], 0.85);
    await until(
      'porch',
      (s) => s.area === 3,
      (s) => walkStep(s, [2495.33, -1690.75], 0.18),
    );
    await until('inside', settled(3), undefined, 75000);
    await until(
      'clear-door',
      (s) => s.transition === 0,
      (s) => walkStep(s, [2497.5, -1694.5], 0.18),
    );
    const disc = await page.evaluate(() =>
      [886, 904].map((i) => window.__game.missionForProfiling().runtime.globals.getFloat32(i * 4, true)),
    );
    await walk('hall', [2495.6, -1702.2], 0.55);
    await walk('room', [2495.6, -1705], 0.55);
    const button = (name) => page.getByRole('button', { name, exact: true });
    try {
      for (let i = 0; i < 80; i++) {
        if (await button(`Slot ${slot} Empty`).isVisible()) break;
        await walkStep(await read('disc'), disc, 0.15);
        await wait(95);
      }
    } finally {
      await release();
      await shot(`slot-${slot}`);
    }
    await button(`Slot ${slot} Empty`).tap({ timeout: 3000 });
    await button('Save checkpoint').tap();
    await wait(1000);
    await shot(`saved-slot-${slot}`);
    if (
      !(await page.evaluate(
        (n) => !!localStorage.getItem(n === 1 ? 'web-gta.progress.v1' : 'web-gta.progress.v1.slot' + n),
        slot,
      ))
    )
      throw Error(`No checkpoint in slot ${slot}`);

    await leaveHouse();
  }
  async function collectPistol() {
    const bullets = () =>
      page.evaluate(() => {
        const a = window.__game.weapons().inventory.ammo.get(22);
        return a.clip + a.reserve;
      });
    if (!(await bullets())) {
      await walk('across', [2506, -1664], 1, true);
      await walk('court', [2519, -1668], 0.8);
      await walk('court-east', [2531, -1669], 0.8);
      await walk('archway', [2534, -1669.8], 0.5);
      await walk('yard', [2538.6, -1669.6], 0.6);
      await walk('grass', [2538.1, -1630], 0.8, true);
      // The pickup pool is scanned over multiple frames after arrival.
      await wait(1600);
      const rounds = await bullets();
      if (rounds !== 35) throw Error(`Expected one 35-round pickup, got ${rounds}`);
      for (const pt of [
        [2536.2, -1666.0],
        [2536.3, -1669.6],
        [2534, -1669.6],
        [2530, -1669],
        [2522, -1669],
        [2516, -1667],
      ])
        await walk('back-' + pt[0], pt, 0.55);
    }
  }
  async function leaveHouse() {
    await walk('hall-return', [2495.6, -1702.2], 0.55);
    await walk('door-return', [2497.5, -1695]);
    await until(
      'leave',
      (s) => s.area === 0,
      (s) => walkStep(s, [2496.05, -1692.73], 0.15),
    );
    await until('outside', settled(0));
    await walk('street', [2495, -1676]);
  }
  return {
    wait,
    shot,
    dist,
    release,
    read,
    until,
    walkStep,
    walk,
    drive,
    settled,
    board,
    getRide,
    watch,
    saveAtHouse,
    collectPistol,
    leaveHouse,
  };
}
