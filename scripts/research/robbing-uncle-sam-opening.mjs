// Check the next Ryder marker from the exported Catalyst disc save.
import { replayFromGrove } from './ryder-replay.mjs';
import { loadMule, reachForklift, returnMule } from './ryder2-docks.mjs';

await replayFromGrove(
  {
    passes: 18,
    last: 'RYDER_3',
    mission: 'RYDER2',
    bindings: { vehicle: 95, passenger: 132, globalPassenger: true, localStage: 34, log: 'uncle' },
  },
  async (context) => {
    const { page, before, until, shot } = context;
    const stage = await page.evaluate(() =>
      window.__game.missionForProfiling().runtime.globals.getInt32(453 * 4, true),
    );
    if (stage !== 2 || before.respect !== 106 || before.money !== 300 || before.wanted !== 0)
      throw Error('Unexpected Catalyst reload ' + JSON.stringify({ stage, before }));
    const start = await until(
      'opening',
      (s) => s.mission === 'RYDER2' && s.scene === 'ryder2a' && s.time > 3500 && s.cast === 4 && s.track === 719,
      undefined,
      30000,
    );
    console.log('started', stage, start.ms, start.mission, start.cast, start.scene, start.time, start.track);
    await shot('uncle-start');
    const getaway = process.argv.includes('--getaway') || process.argv.includes('--save');
    const load = getaway || process.argv.includes('--load');
    if (load || process.argv.includes('--docks')) await reachForklift(context);
    if (load) await loadMule(context);
    if (getaway) await returnMule(context);
  },
);
