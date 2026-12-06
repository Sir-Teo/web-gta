import { expect, test } from '@playwright/test';
import { endStoryMission } from './freeRoam';

test('a fire tap as the sniper scope opens uses the new camera once', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).click({ timeout: 60000 });
  await endStoryMission(page);
  await page.keyboard.press('Backquote');
  await page.locator('[data-weapon="34"]').click();
  await page.waitForFunction(() => {
    const g = (window as any).__game;
    return g.sim.player.grounded && g.weapons().inventory.selected === 34 && g.weapons().ready && !g.state().terrainHold;
  });
  await page.evaluate(() => {
    const g = (window as any).__game, w = g.weapons(), renderer = g.render();
    const fire = w.fire;
    const shots: { offset: number; heading: number }[] = [];
    g.scopeEntryShots = shots;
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
  });
  await page.waitForFunction(() => (window as any).__game.scopeEntryShots.length > 0, undefined, { timeout: 10000 });
  const shots = await page.evaluate(() => (window as any).__game.scopeEntryShots);
  expect(shots).toHaveLength(1);
  expect(shots[0].offset).toBeLessThan(.6);
  expect(Math.cos(shots[0].heading - .7)).toBeCloseTo(1, 5);
  expect(errors).toEqual([]);
});
