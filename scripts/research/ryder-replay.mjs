import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { storyTouch } from './story-touch.mjs';
import { touchRideInput } from './touch-ride-input.mjs';

// The campaign tests export Playwright storage. Import just the save,
// leaving cookies, browser settings and other origins out of the replay.
function readSlot(save) {
  const raw = readFileSync(save, 'utf8');
  const data = JSON.parse(raw);
  if (!Array.isArray(data.origins)) return raw;
  const entries = data.origins.flatMap((origin) =>
    origin.localStorage.filter((item) => item.name === 'web-gta.progress.v1'),
  );
  if (entries.length !== 1) throw Error('Expected one saved campaign in ' + save);
  return entries[0].value;
}

async function loadStorySlot(page, number, area) {
  await page.reload();
  const actions =
    number === 'resume'
      ? ['Resume']
      : ['Start Game', 'Load Game', new RegExp('^Slot ' + number + ' '), 'Load selected game'];
  for (const name of actions) await page.getByRole('button', { name, exact: true }).tap({ timeout: 45000 });
  await page.waitForFunction(
    (area) => {
      const g = window.__game,
        s = g?.state();
      return (
        s?.player.grounded &&
        g.missionForProfiling()?.playerControl &&
        s.fadeAlpha === 0 &&
        s.lighting.area === area &&
        !s.terrainHold &&
        !s.entryExits.loading
      );
    },
    area,
    { timeout: 80000 },
  );
}

export function replayFromHouse(options, play) {
  return replayFromSlot({ ...options, area: 3 }, async (context) => {
    const { page, dir, read, leaveHouse } = context;
    await leaveHouse();
    // Keep the input in slot 1. Check slot 2 in the house and again after
    // leaving it, then export only the saved campaign for the next replay.
    async function saveRyderProgress(filename, result, checkPass) {
      await context.saveAtHouse(2);
      await loadStorySlot(page, 2, 3);
      for (const label of ['reloaded', 'outside-after-save']) {
        if (label === 'outside-after-save') await leaveHouse();
        const state = await read(label);
        await checkPass(state);
        if (state.money !== result.money) throw Error('Incorrect balance at ' + label);
        await context.shot(label);
      }
      const slot = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.slot2'));
      if (!JSON.parse(slot)?.savedLocation?.campaign) throw Error('Missing campaign snapshot');
      writeFileSync(dir + '/' + filename, slot);
    }
    await play({ ...context, saveRyderProgress });
  });
}

export async function replayFromSlot(
  { passes, last, bindings, alternatives = [], area = 0, motorcycle = false, resume = false },
  play,
) {
  const [, , port, save, dir] = process.argv;
  if (!/^\d+$/.test(port) || !save || !dir)
    throw Error('Expected server port, save path and output directory');
  const slot = readSlot(save);
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });
    const input = await touchRideInput(page, dir, { motorcycle });
    const controls = storyTouch(page, input, dir, { localSeats: true, coords: [462, 463, 464], ...bindings });
    const { read } = controls;
    await page.goto('http://127.0.0.1:' + port + '/?touch=1' + (resume ? '&campaign' : ''));
    const key = resume ? 'web-gta.progress.v1.autosave' : 'web-gta.progress.v1';
    await page.evaluate(({ key, slot }) => localStorage.setItem(key, slot), { key, slot });
    await loadStorySlot(page, resume ? 'resume' : 1, area);
    const before = await read('loaded');
    const starts = [{ passes, last }, ...alternatives];
    if (!starts.some((s) => s.passes === before.passes && s.last === before.last))
      throw Error('Expected ' + starts.map((s) => `${s.passes} passes after ${s.last}`).join(' or '));
    await play({ page, input, dir, before, ...controls });
  } finally {
    try {
      await page?.screenshot({ path: dir + '/end.jpg' });
    } finally {
      await browser.close();
    }
  }
}

export async function replayFromGrove({ mission, ...options }, play) {
  return replayFromHouse(options, async (context) => {
    const { walk, until, walkStep, collectPistol } = context;
    if (mission === 'RYDER3') {
      const hasRifle = await context.page.evaluate(() => {
        const inventory = window.__game.weapons().inventory;
        const rounds = inventory.ammo.get(31);
        return inventory.owned.has(31) && rounds && rounds.clip + rounds.reserve > 0;
      });
      if (!hasRifle) {
        await collectPistol();
        await walk('returnstreet', [2496, -1676], 1, true);
      }
    }
    for (const pt of [
      [2474, -1675],
      // Turn north on the road before reaching the lamp at the west curb.
      [2473, -1670],
      [2465, -1665],
      [2459, -1664],
      [2456, -1676],
      [2454, -1686],
    ])
      await walk('ryder-' + pt.join('_'), pt, 0.85);
    await until(
      mission,
      (s) => s.mission === mission,
      (s) => walkStep(s, [2459.55, -1687.75], 0.18),
      59000,
    );
    await play(context);
  });
}

// Approach Smoke's marker on foot from the Johnson house. Stay on
// the west side of the road until level with the drive.
export async function walkToSmoke({ walk, walkStep, until }, mission) {
  for (const pt of [
    [2481, -1674],
    [2450, -1654],
    [2337, -1654],
    [2229, -1654],
    [2110, -1618],
    [2086, -1618],
    [2086, -1699],
  ])
    await walk('smoke-' + pt.join('_'), pt, 1.45, true, true);
  await until(
    'contact',
    (s) => s.mission === mission,
    (s) => walkStep(s, [2070.87, -1703.01], 0.2),
    35000,
  );
}

// Both countryside handoffs use the outdoor disc next to the trailers.
export async function saveAtPine({ page, input, walkStep, wait, read, shot }, { x, y }, result) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const slot = button('Slot 2 Empty');
  const started = (await read('disc-start')).ms,
    stop = Date.now() + 110000;
  let prev = started;
  try {
    while (!(await slot.isVisible())) {
      const s = await read('to-disc');
      if (s.mission) throw Error('New mission before saving');
      if (s.ms - started > 52000 || Date.now() > stop) throw Error('No disc at ' + x + ',' + y);
      if (s.ms - prev > 2800) {
        prev = s.ms;
        console.log('disc', s.p, x, y, s.help, s.labels);
      }
      await walkStep(s, [x, y], 0.14, false, s.ms - started > 16000 && s.ground);
      await wait(100);
    }
  } finally {
    await input.drive([], false);
    await shot('disc');
  }
  await slot.tap();
  await button('Save checkpoint').tap();
  await wait(1000);
  const saved = await page.evaluate(() => localStorage.getItem('web-gta.progress.v1.slot2'));
  if (JSON.parse(saved)?.savedLocation?.campaign?.passed !== result.last)
    throw Error('Missing Angel Pine campaign');
  await loadStorySlot(page, 2, 0);
  const s = await read('restored');
  await shot('restored');
  console.log('restored', s.p, s.last, s.money, s.respect, s.passes, s.hp, s.wanted);
  if (
    s.last !== result.last ||
    s.money !== result.money ||
    s.respect !== result.respect ||
    s.passes !== result.passes ||
    s.wanted ||
    Math.hypot(s.p.x + 2039.78, s.p.y + 2529.1) > 1
  )
    throw Error('Incorrect Angel Pine save');
  return saved;
}
