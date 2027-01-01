// node scripts/research/flint-income-touch.mjs PORT after-truck.json OUTPUT
// Use the eighth delivery slot. Stage travel to the depot and back to the
// disc. Approach the pickup from the west to stay clear of the job marker.
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { replayFromSlot, saveAtPine } from './ryder-replay.mjs';

await replayFromSlot({ passes: 61, last: 'DESERT4', bindings: { log: 'income' } }, async (ctx) => {
  const { page, before, dir, until, walkStep, shot } = ctx;
  const report = () =>
    page.evaluate(() => {
      const g = window.__game,
        state = g.state(),
        r = g.missionForProfiling().runtime;
      const at = (i) => r.globals.getInt32(i, true);
      const handle = at(7732),
        pickup = r.game.pickups.at(handle);
      const current = state.pickups.scripted.find((p) => p.id === 'script:' + handle);
      return {
        ms: g.gameTimeMs(),
        money: g.sim.money,
        balance: current?.balance,
        handle,
        site: pickup?.position,
        rate: pickup?.moneyPerDay,
        cap: pickup?.price,
        jobs: at(32636),
        complete: at(5968),
        stats: [147, 0, 161, 162].map((i) => r.game.stats.get(i)),
        disc: r.game.pickups.at(at(3512))?.position,
        faults: state.subsystemFaults,
      };
    });
  const initial = await report();
  const verify = (s) => {
    assert.deepEqual(s.site, { x: -82.25, y: -1135.5, z: 0.5 });
    assert.deepEqual([s.jobs, s.complete, s.rate, s.cap], [8, 1, 2000, 2000]);
    assert.deepEqual(s.stats, initial.stats);
    assert.deepEqual(s.faults, []);
    assert.ok(Number.isFinite(s.balance));
  };
  console.log('loaded', initial);
  verify(initial);
  const place = async (phase, { x, y, z }, offset) => {
    await page.evaluate(
      ({ x, y, z }) => window.__game.missionForProfiling().runtime.world.setPedCoordinates(1, x, y, z),
      { x: x + offset, y, z },
    );
    await until(
      phase,
      (s) => s.ground && s.control && !s.loading && !s.fade && Math.hypot(s.p.x - x - offset, s.p.y - y) < 2,
      undefined,
      35000,
    );
  };
  async function visit(phase) {
    const { x, y } = initial.site;
    await place(phase + '-west', initial.site, -5);
    const start = await report();
    await until(phase + '-wait', (s) => s.ms > start.ms + 1800);
    const ready = await report();
    verify(ready);
    console.log(phase, 'ready', ready);
    const expected = ready.balance >= 10 ? Math.floor(ready.balance) : 0;
    const stop = await until(
      phase,
      (s) => {
        assert.ok(!s.mission && !s.busy);
        return Math.hypot(s.p.x - x, s.p.y - y) < 0.65;
      },
      (s) => walkStep(s, [x, y], 0.25),
      14000,
    );
    const settled = await until(phase + '-settled', (s) => s.ms > stop.ms + 2000);
    const result = await report();
    console.log(phase, 'paid', result);
    verify(result);
    assert.equal(result.money, ready.money + expected);
    assert.equal(result.balance, expected ? 0 : ready.balance);
    await shot(phase + '-collected');
    return { expected, settled, result };
  }
  assert.ok(initial.balance >= 10, 'Use a slot with at least $10 of uncollected depot income');
  const first = await visit('first');
  assert.ok(first.expected >= Math.floor(initial.balance));
  assert.equal(first.result.money, before.money + first.expected);
  await place('pine', initial.disc, 5);
  const saved = await saveAtPine(ctx, initial.disc, first.settled);
  writeFileSync(dir + '/after-income.json', saved);
  const restored = await report();
  verify(restored);
  assert.equal(restored.money, first.result.money);
  const { site } = initial;
  const key = [site.x, site.y, site.z].map((coordinate) => coordinate * 8).join(',');
  const savedBalance = JSON.parse(saved).assetRevenue?.find(([id]) => id === key)?.[1] ?? 0;
  assert.equal(restored.balance, savedBalance);
  console.log('restored', restored);
  await visit('second');
});
