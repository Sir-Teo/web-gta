import { expect, test } from '@playwright/test';
import { endStoryMission } from './freeRoam';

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
