import { expect, test } from '@playwright/test';
import { endStoryMission } from './freeRoam';

test('the sniper scope consumes the entry tap and fires once on a fresh press', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.keyboard.press('Backquote');
  await page.locator('[data-weapon="34"]').click();
  await page.waitForFunction(() => {
    const g = (window as any).__game;
    return g.sim.player.grounded && g.weapons().inventory.selected === 34 && g.weapons().ready && !!g.pedestrians() && !g.state().terrainHold;
  });
  const entry = await page.evaluate(() => {
    const g = (window as any).__game, w = g.weapons(), renderer = g.render();
    const fire = w.fire;
    const shots: { offset: number; heading: number }[] = [];
    g.scopeEntryShots = shots;
    const crowd = g.pedestrians(), gunShot = crowd.gunShot;
    const eventLines: { range: number; heading: number }[] = [];
    g.scopeEntryEventLines = eventLines;
    crowd.gunShot = function (start: {x:number;y:number;z:number}, silent: boolean, shooter?: number, end?: typeof start) {
      if (end && shooter === undefined) {
        const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
        eventLines.push({ range: Math.hypot(dx, dy, dz), heading: Math.atan2(dx, dz) });
      }
      return gunShot.call(this, start, silent, shooter, end);
    };
    w.fire = function (camera: any, ...rest: any[]) {
      const accepted = fire.call(this, camera, ...rest);
      const p = g.sim.player.position;
      if (accepted) shots.push({ offset: Math.hypot(camera.origin.x - p.x, camera.origin.z - p.z),
        heading: Math.atan2(camera.direction.x, camera.direction.z) });
      return accepted;
    };
    const canvas = document.querySelector('canvas')!;
    g.turnPlayer(.7);
    renderer.yaw += Math.PI / 2;
    canvas.focus();
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }));
    // The two inputs reach the first scope step together. The trigger is a tap, not a hold.
    for (const type of ['keydown', 'keyup']) canvas.dispatchEvent(new KeyboardEvent(type, { code: 'ControlLeft', bubbles: true }));
    return g.gameTimeMs() as number;
  });
  // ProcessPlayerWeapon returns after SetNewPlayerWeaponMode (0x68a1ac–1fc).
  await page.waitForFunction(entry => {
    const g = (window as any).__game;
    return g.render().firstPersonReady && g.gameTimeMs() - entry >= 500;
  }, entry);
  expect(await page.evaluate(() => {
    const g = (window as any).__game;
    return [g.scopeEntryShots.length, g.scopeEntryEventLines.length];
  })).toEqual([0, 0]);
  await page.keyboard.press('ControlLeft');
  await page.waitForFunction(() => (window as any).__game.scopeEntryEventLines.length > 0, undefined, { timeout: 10000 });
  const { shots, eventLines } = await page.evaluate(() => {
    const g = (window as any).__game;
    return { shots: g.scopeEntryShots, eventLines: g.scopeEntryEventLines };
  });
  expect(shots).toHaveLength(1);
  expect(shots[0].offset).toBeLessThan(.6);
  expect(Math.cos(shots[0].heading - .7)).toBeCloseTo(1, 5);
  expect(eventLines).toHaveLength(1);
  // FireSniper normalizes the velocity before creating CEventGunShotWhizzedBy (0x6fbd54).
  expect(eventLines[0].range).toBeCloseTo(40, 5);
  expect(eventLines[0].heading).toBeCloseTo(shots[0].heading, 5);
  expect(errors).toEqual([]);
});
