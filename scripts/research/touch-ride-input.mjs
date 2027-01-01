// Drive through Chrome's touch input pipeline. Only house() stages the
// journey to the first contact. The full replay uses the street route.
import { appendFileSync, writeFileSync } from 'node:fs';
export async function touchRideInput(page, dir, { motorcycle = false } = {}) {
  const session = await page.context().newCDPSession(page);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const tap = (name) => button(name).tap({ timeout: 8000 });
  const labels = {
    KeyW: 'Gas',
    ControlLeft: 'Bunny hop',
    KeyS: 'Brake',
    Space: 'H-brake',
    KeyH: 'Horn',
    ArrowLeft: 'Steer left',
    ArrowRight: 'Steer right',
  };
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const shot = (name) => page.screenshot({ path: dir + '/' + name + '.jpg' });
  let active = '';
  async function drive(keys, mounted) {
    // There is no separate Shift button on the phone. The gas pedal cycles the bike.
    const names = keys.filter((k) => k !== 'ShiftLeft');
    const next = names.length ? [mounted, ...names].join(',') : '';
    // The tutorial asks the player to tap Gas repeatedly to pedal faster.
    const pedal = mounted && keys.includes('ShiftLeft') && names.includes('KeyW');
    if (active === next && !pedal) return;
    // CDP lifts every finger when the set of buttons changes. Completing
    // Gas as a tap on each correction would trigger the 330 ms wheelie
    // gesture. Cancel that chord when riding with neutral weight.
    if (active) await touch(motorcycle && mounted ? 'touchCancel' : 'touchEnd', []);
    active = '';
    if (!next) return;
    if (!mounted) {
      const from = { x: 110, y: page.viewportSize().height - 94, id: 1 };
      const dx = Number(names.includes('KeyD')) - Number(names.includes('KeyA'));
      const dy = Number(names.includes('KeyS')) - Number(names.includes('KeyW'));
      await touch('touchStart', [from]);
      await touch('touchMove', [{ x: from.x + dx * 50, y: from.y + dy * 50, id: 1 }]);
    } else {
      const targets = await page.evaluate(
        (labels) =>
          labels.map((name, id) => {
            const el = document.querySelector('.touch-controls button[aria-label="' + name + '"]');
            const b = el?.getBoundingClientRect();
            if (!b?.width) return null;
            const x = b.x + b.width / 2,
              y = b.y + b.height / 2;
            if (!el.contains(document.elementFromPoint(x, y))) return null;
            return { x, y, id: id + 1 };
          }),
        names.map((k) => labels[k]),
      );
      if (targets.some((p) => !p)) {
        console.log('Unavailable', next);
        return false;
      }
      await touch('touchStart', targets);
    }
    active = next;
  }
  // Keep the thumb down while steering. Eight directions can drift a full
  // road width on longer walks as the follow camera turns.
  let secondFinger;
  async function stick(angle, action, radius = 50) {
    const from = { x: 110, y: page.viewportSize().height - 94, id: 1 };
    const mode = action || 'stick';
    if (active !== mode) {
      await drive([], false);
      secondFinger = [];
      if (action) {
        const box = await button(action).boundingBox();
        if (!box) throw Error('No ' + action + ' control');
        secondFinger.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 });
      }
      await touch('touchStart', [from, ...secondFinger]);
      active = mode;
    }
    await touch('touchMove', [
      { x: from.x + Math.sin(angle) * radius, y: from.y - Math.cos(angle) * radius, id: 1 },
      ...secondFinger,
    ]);
  }
  // Drag across the world in the empty area above the movement and fire controls.
  async function look(dx, dy = 0, quick = false) {
    const { width, height } = page.viewportSize();
    const point = (t) => [{ x: width * 0.66 + dx * t, y: height * 0.36 + dy * t, id: 7 }];
    await touch('touchStart', point(0));
    try {
      // Short corrections while tracking a moving opponent use a faster swipe.
      const steps = quick ? 3 : 6;
      for (let i = 1; i <= steps; i++) {
        await touch('touchMove', point(i / steps));
        await page.waitForTimeout(quick ? 10 : 24);
      }
    } finally {
      await touch('touchEnd', []);
    }
  }
  // The free-aim sight is 53% across and 40% down. In first person
  // both the mounted rifle and the handheld camera use the centre
  // of the lens and scale both axes by FOV / 80.
  async function aimDelta(target, tolerance) {
    const [dx, dy, scale] = await page.evaluate(([x, y, z]) => {
      const render = window.__game.render(),
        cam = render.camera,
        p = cam.position.clone().set(x, z, -y).applyMatrix4(cam.matrixWorldInverse),
        v = render.firstPerson ? 0 : Math.tan((cam.fov * Math.PI) / 360);
      return [
        Math.atan2(p.x, -p.z) - Math.atan(0.06 * v * cam.aspect),
        Math.atan(0.2 * v) - Math.atan2(p.y, Math.hypot(p.z, p.x)),
        render.firstPerson ? render.zoom.fov / 80 : 0,
      ];
    }, target);

    if (Math.abs(dx) < tolerance && Math.abs(dy) < tolerance) return;
    const yaw = scale ? 0.012 * scale : 0.0048;
    const pitch = scale ? 0.0096 * scale : 0.0032;
    return { x: dx / yaw, y: dy / pitch };
  }
  async function aimAt(target, tolerance, quick = false) {
    const delta = await aimDelta(target, tolerance);
    if (!delta) return true;
    await look(Math.max(-240, Math.min(172, delta.x)), Math.max(-95, Math.min(110, delta.y)), quick);
    return false;
  }
  // Fire accepts swipes on both the foot and scope pads. Track with the
  // same thumb until it disappears or we need to lift at the screen edge.
  async function trackFire(target, duration) {
    const box = await button('Fire').boundingBox();
    if (!box) throw Error('Missing Fire control');
    const { width, height } = page.viewportSize();
    const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 4 };
    await touch('touchStart', [finger]);
    try {
      const end = Date.now() + duration;
      while (Date.now() < end) {
        await page.waitForTimeout(76);
        const point = await target();
        if (!point) break;
        const delta = await aimDelta(point, 0.012);
        if (!delta) continue;
        finger.x += delta.x;
        finger.y += delta.y;
        if (finger.x < 8 || finger.y < 8 || finger.x > width - 8 || finger.y > height - 8) break;
        await touch('touchMove', [finger]);
      }
    } finally {
      await touch('touchEnd', []);
    }
  }
  async function hold(name, action) {
    const box = await button(name).boundingBox();
    if (!box) throw Error('Missing touch button ' + name);
    const { x, y, width, height } = box;
    await touch('touchStart', [{ x: x + width / 2, y: y + height / 2, id: 4 }]);
    try {
      await action();
    } finally {
      await touch('touchEnd', []);
    }
  }
  async function house() {
    await tap('Enter');
    await page.waitForFunction(() => window.__game?.fleet()?.occupiedBike != null, undefined, {
      timeout: 20000,
    });
    await tap('Arrows');
    await shot('tutorial');
    await tap('Exit');
    await page.waitForFunction(() => window.__game.missionForProfiling().runtime.world.pedVehicle(1) == null);
    await page.evaluate(() => {
      const r = window.__game.missionForProfiling().runtime;
      r.world.setPedCoordinates(1, ...[459, 460, 461].map((i) => r.globals.getFloat32(i * 4, true)));
    });
    await page.waitForFunction(
      () =>
        window.__game
          .missionForProfiling()
          .runtime.active.some(
            ({ thread }) => thread.name === 'INTRO1' && thread.thisMustBeTheOnlyMissionRunning,
          ),
      undefined,
      { timeout: 45000 },
    );
  }
  const captures = new Set();
  const tutorial = dir + '/tutorial.jsonl';
  async function sampleTutorial(s) {
    if (!captures.has('tutorial-start')) {
      writeFileSync(tutorial, '');
      captures.add('tutorial-start');
    }
    appendFileSync(tutorial, JSON.stringify(s) + '\n');
    const name = s.contacts.some((c) => c.startsWith('vehicle ')) ? 'tutorial-traffic' : 'tutorial-' + s.leg;
    if (!captures.has(name)) {
      captures.add(name);
      await shot(name);
    }
  }
  async function capture(s, leg, home) {
    const name =
      s.scene ||
      (!s.control
        ? 'scene-' + Math.floor(s.ip / 2000)
        : s.ip === 7051
          ? 'mount'
          : (home ? 'home-' : 'ride-') + leg);
    if (!captures.has(name)) {
      captures.add(name);
      await shot(name);
    }
  }
  return { drive, stick, aimAt, trackFire, house, tap, hold, look, capture, sampleTutorial };
}
