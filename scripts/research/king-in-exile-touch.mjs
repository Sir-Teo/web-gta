// node scripts/research/king-in-exile-touch.mjs PORT harvest-autosave.json OUTPUT [--stage | --drive]
// Resume verifies the mission handoff. --stage isolates the trailer
// contact by placing CJ outside the marker, then walking in on touch.
// Both travel modes check the cabin unlock again after a disc save.
import { writeFileSync } from 'node:fs';
import { replayFromSlot, saveAtPine } from './ryder-replay.mjs';
import { park, toTrailer } from './angel-pine-roads.mjs';

async function returnToPine(ctx) {
  const { getRide, drive, dist, walk } = ctx;
  const ride = await getRide([478]);
  const parked = await drive(
    'return',
    toTrailer,
    (s) => dist(s, toTrailer.at(-1)) < 4,
    false,
    true,
    ride.ride,
  );
  console.log('return', parked.ms, parked.p, parked.car?.health);
  await park(ctx);
  await walk('gate', [-2044, -2503], 1.25, true, true);
  await walk('row', [-2053, -2511], 1.25, true, true);
  await walk('trailers', [-2052, -2526], 1.25, true, true);
}

function countryside(page) {
  return page.evaluate(() => {
    const g = window.__game,
      r = g.missionForProfiling().runtime;
    const at = (n) => r.globals.getInt32(n, true),
      { stats, radar, carGenerators, pickups } = r.game;
    const marker = (n) => {
      const t = radar.traces[radar.index(at(n))];
      return t?.tracking ? { sprite: t.sprite, ...t.position } : undefined;
    };
    const count = (name) => r.active.filter(({ thread }) => thread.name === name).length;
    return {
      progress: stats.get(0),
      respect: stats.get(224),
      jobs: at(256),
      truth: at(1964),
      stage: at(2876),
      cabin: at(8652),
      saves: at(3540),
      trailer: marker(1936),
      cat: marker(1932),
      save: marker(6924),
      pine: pickups.at(at(3512))?.position,
      disc: pickups.at(at(3516))?.position,
      trucking: count('TRUCKS'),
      completed: at(32636),
      income: stats.get(162),
      contact: count('CAT'),
      combines: Array.from({ length: 8 }, (_, i) => carGenerators.at(at(11460 + 4 * i)).generateCount),
    };
  });
}

await replayFromSlot(
  {
    resume: true,
    passes: 30,
    last: 'TRUTH_1',
    bindings: { log: 'exile', vehicle: 0, passenger: 0, localStage: 35 },
  },
  async (ctx) => {
    const { page, until, read, before, shot, walkStep } = ctx;
    const start = await countryside(page);
    console.log('resume', before.p, before.hp, before.money, start);
    await shot('resume');
    const valid = (s) =>
      s.progress === 30 &&
      s.jobs === 1 &&
      s.truth === 1 &&
      s.trucking === 1 &&
      s.contact === 1 &&
      s.completed === 1 &&
      s.income === 1000 &&
      s.combines.every((x) => x === 65535);
    const auto = await page.evaluate(() => JSON.parse(localStorage.getItem('web-gta.progress.v1.autosave')));
    if (
      !valid(start) ||
      start.stage !== 1 ||
      start.trailer?.sprite !== 13 ||
      start.cabin !== 0 ||
      before.hp !== auto.auto.health ||
      before.money !== auto.money ||
      before.respect !== start.respect
    )
      throw Error('Farm or trucking state missing after Resume');
    const { x, y } = start.trailer;
    // The save disc east of the trailer can open its menu first.
    if (process.argv.includes('--drive')) await returnToPine(ctx);
    else if (process.argv.includes('--stage')) {
      console.log('staging travel to Angel Pine', x, y);
      await page.evaluate(
        ([x, y]) => window.__game.missionForProfiling().runtime.world.setPedCoordinates(1, x - 9, y, -100),
        [x, y],
      );
      await until('arrival', (s) => s.control && s.ground && Math.abs(s.p.x - x + 9) < 1, undefined, 30000);
    } else return;
    await until(
      'contact',
      (s) => s.mission === 'CATCUT',
      (s) => walkStep(s, [x, y], 0.2),
      30000,
    );
    let scene = 0;
    const lines = new Set();
    await until(
      'trailer',
      (s) => {
        if (s.scene?.toLowerCase() === 'bcesar2') scene = Math.max(scene, s.time);
        if (s.mission === 'CATCUT' && /^MCAT01[A-H]$/.test(s.brief)) lines.add(s.brief);
        return !s.mission && !s.busy && s.control && !s.fade;
      },
      undefined,
      210000,
    );
    const after = await countryside(page),
      end = await read('unlocked');
    console.log('cabin', end.p, end.passes, scene, [...lines], after);
    const unlocked = (s) =>
      valid(s) &&
      s.respect === start.respect &&
      s.stage === 2 &&
      s.cabin === 1 &&
      s.saves === 15 &&
      s.pine &&
      s.disc &&
      s.cat?.sprite === 12 &&
      !s.trailer &&
      s.save?.sprite === 35 &&
      Math.hypot(s.save.x - s.disc.x, s.save.y - s.disc.y) < 0.15;
    if (
      !unlocked(after) ||
      end.last !== 'TRUTH_1' ||
      end.passes !== 30 ||
      scene <= 0 ||
      [...lines].map((line) => line.at(-1)).join('') !== 'ABCDEFGH'
    )
      throw Error('Missing cabin handoff');
    const slot = await saveAtPine(ctx, after.pine, end);
    const restored = await countryside(page);
    if (!unlocked(restored)) throw Error('Missing cabin or trucking state after disc reload');
    writeFileSync(ctx.dir + '/after-exile.json', slot);
  },
);
