import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { endStoryMission, stageGroveStreet } from './freeRoam';

test('a lagging follow target leaves the street visible when the player crosses the camera', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.waitForFunction(() => {
    const g = (window as any).__game;
    return g.sim.player.grounded && g.render().nativeCharacter;
  });
  const cases = await page.evaluate(async () => {
    const path = '/src/input/Input.ts';
    const { Input } = await import(path);
    const g = (window as any).__game, renderer = g.render(), player = renderer.nativeCharacter.root;
    const input = new Input(renderer.canvas, () => {});
    const p = g.sim.player.position;
    const originalDistance = g.sim.cameraDistance, originalDraw = renderer.renderer.render;
    const drawVisibility: boolean[] = [];
    renderer.renderer.render = function (scene: any, camera: any) {
      if (scene === renderer.scene && camera === renderer.camera) drawVisibility.push(player.visible);
      return originalDraw.call(this, scene, camera);
    };
    try {
      // Keep the smoothed target behind the player for this frame, with a full boom in empty space.
      g.sim.cameraDistance = () => 2.9;
      renderer.yaw = renderer.pitch = 0;
      renderer.boomLength = renderer.distance = 2.9;
      for (const height of [1.3, 4]) {
        renderer.target.set(p.x, p.y + height, p.z - 2.9);
        renderer.update(0, 1, input, renderer.lastElapsed);
      }
      return { drawVisibility, restored: player.visible };
    } finally {
      renderer.renderer.render = originalDraw;
      g.sim.cameraDistance = originalDistance;
      input.dispose();
    }
  });
  expect(cases).toEqual({ drawVisibility: [false, true], restored: true });
});

test('a fall can clear a thin obstruction but a blocked sightline still shortens the view', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.waitForFunction(() => (window as any).__game.sim.player.grounded);
  const results = await page.evaluate(async () => {
    const path = '/src/input/Input.ts';
    const { Input } = await import(path);
    const g = (window as any).__game, view = g.render(), sim = g.sim;
    const input = new Input(view.canvas, () => {});
    const original = sim.cameraDistance, knockdown = sim.knockdown;
    const p = sim.player.position;
    const cars = g.fleet().cars, iterator = cars[Symbol.iterator];
    let scans = 0;
    cars[Symbol.iterator] = function () { scans++; return iterator.call(this); };
    try {
      for (let i = 0; i < 120; ++i) sim.cameraCollisionFilter().body({ handle: -1 });
      const walkingScans = scans;
      const check = (falling: boolean, wall: boolean) => {
        const filters = new Set();
        let casts = 0;
        sim.cameraDistance = (origin: any, _direction: any, _length: number, filter: any) => {
          casts++;
          if (filter) filters.add(filter);
          return wall || Math.abs(origin.z - p.z) > .1 ? .6 : 2.9;
        };
        sim.knockdown = falling ? 2 : 0;
        view.target.set(p.x, p.y + 1.3, p.z - 1);
        view.boomLength = view.distance = 2.9;
        view.updateCamera(1 / 30, input, view.lastElapsed, false);
        return { distance: view.followDistance, casts, filters: filters.size };
      };
      return { walkingScans, walking: check(false, false), clear: check(true, false), wall: check(true, true) };
    } finally {
      delete cars[Symbol.iterator];
      sim.knockdown = knockdown;
      sim.cameraDistance = original;
      input.dispose();
    }
  });
  expect(results).toEqual({
    walkingScans: 0,
    walking: { distance: .6, casts: 1, filters: 1 },
    clear: { distance: 2.9, casts: 2, filters: 1 },
    wall: { distance: .6, casts: 3, filters: 1 },
  });
});

test('the walking camera stays in front of a parked tow truck at body clearance', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await stageGroveStreet(page);
  const result = await page.evaluate(async () => {
    const path = '/src/input/Input.ts';
    const { Input } = await import(path);
    const g = (window as any).__game, view = g.render(), sim = g.sim;
    const x = 2499, z = 1680, y = g.groundAt(x, z, 30);
    const truck = await g.fleet().spawnTrafficCar(525, { x, y, z }, 0);
    g.missionForProfiling().world.setScriptVehicleFrozen(truck, true);
    const body = truck.car.body, centre = body.translation();
    const origin = { x: centre.x + 4, y: y + 1.325, z: centre.z - .65 };
    const dir = { x: -1, y: 0, z: 0 };
    let hit = Infinity;
    for (let i = 0; i < body.numColliders(); ++i) {
      const c = body.collider(i);
      if (!c.isEnabled() || c.isSensor()) continue;
      const d = c.castRay({ origin, dir }, 5, true);
      if (d >= 0) hit = Math.min(hit, d);
    }
    if (!Number.isFinite(hit)) throw Error('Missing tow truck cab');
    const side = origin.x - hit;
    const input = new Input(view.canvas, () => {});
    try {
      const check = (gap: number, lag: number) => {
        g.placePlayer(side + gap, y + .025, origin.z);
        const p = sim.player.position;
        view.yaw = -Math.PI / 2;
        view.pitch = 0;
        view.target.set(p.x - lag, p.y + 1.3, p.z);
        view.boomLength = view.distance = 2.9;
        view.update(0, 1, input, view.lastElapsed);
        return { distance: view.followDistance, clearance: view.camera.position.x - side, yaw: view.viewYaw };
      };
      const open = check(4, 0), close = check(.36, 0), moving = check(.36, .48);
      return { open, close, moving, frame: view.canvas.toDataURL('image/jpeg') };
    } finally {
      input.dispose();
    }
  });
  const { frame, ...samples } = result;
  console.log('Tow truck clearance', samples);
  const path = info.outputPath('tow-truck.jpg');
  await writeFile(path, Buffer.from(frame.split(',')[1], 'base64'));
  await info.attach('tow-truck', { path, contentType: 'image/jpeg' });
  expect(samples.open.distance).toBeCloseTo(2.9);
  for (const sample of [samples.close, samples.moving]) {
    expect(sample.distance).toBeGreaterThan(0);
    expect(sample.clearance).toBeGreaterThan(.18);
    expect(sample.yaw).toBeCloseTo(-Math.PI / 2);
  }
});

test('an obstructed walking camera turns like the same stick movement in the open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.waitForFunction(() => (window as any).__game.sim.player.grounded);
  const samples = await page.evaluate(async () => {
    const path = '/src/input/Input.ts';
    const { Input } = await import(path);
    const g = (window as any).__game, view = g.render(), sim = g.sim;
    const input = new Input(view.canvas, () => {});
    const player = sim.player, p = player.position;
    const original = { distance: sim.cameraDistance, speed: player.speed, heading: player.heading, x: p.x };
    Object.defineProperty(input, 'activeStick', { get: () => ({ x: 1, y: 0 }) });
    try {
      const turn = (limit: number) => {
        sim.cameraDistance = (_o: unknown, _d: unknown, length: number) => Math.min(limit, length);
        p.x = original.x;
        player.speed = 0;
        player.heading = Math.PI / 2;
        view.lastLook = -Infinity;
        view.target.set(p.x, p.y + 1.3, p.z);
        view.pitch = view.yaw = 0;
        view.distance = view.boomLength = 2.9;
        view.updateCamera(.04, input, view.lastElapsed, false);
        const distance = view.followDistance;
        player.speed = 8;
        p.x += .32;
        view.updateCamera(.04, input, view.lastElapsed + .04, false);
        return { distance, yaw: view.yaw };
      };
      return { open: turn(2.9), wall: turn(.18) };
    } finally {
      p.x = original.x;
      player.speed = original.speed;
      player.heading = original.heading;
      sim.cameraDistance = original.distance;
      input.dispose();
    }
  });
  expect(samples.open.distance).toBeCloseTo(2.9);
  expect(samples.wall.distance).toBeCloseTo(.18);
  // Outdoor history is 4 m away. At 25 fps the heading correction
  // reaches its .04 rad cap and BetaSpeed retains .8² of its old value.
  expect(samples.open.yaw).toBeCloseTo((Math.atan2(-.32, 4) - .04) * (1 - .8 ** 2), 6);
  expect(samples.wall.yaw).toBeCloseTo(samples.open.yaw, 6);
});
