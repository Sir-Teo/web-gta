import { expect, test } from '@playwright/test';

// Isolate a pending post-tagging call at the station. The full story run
// separately starts at New Game, without this checkpoint or positioning.
test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });
test('the first station visit keeps all four instructions, then offers the pending call', async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.addInitScript(() =>
    localStorage.setItem(
      'web-gta.progress.v1',
      JSON.stringify({
        version: 1,
        money: 498,
        savedLocation: {
          x: 1535,
          y: -1675,
          z: 13.3,
          heading: 0,
          timeMinutes: 600,
          intro: { stage: 3, tutorial: 3, passes: 3, progress: 3, respect: 9 },
        },
      }),
    ),
  );
  await page.goto('/?direct-play&touch=1');
  await page.getByRole('button', { name: 'Explore San Andreas', exact: true }).tap({ timeout: 60000 });
  await page.waitForFunction(
    () => {
      const g = (window as any).__game,
        s = g?.state();
      return (
        s?.player.grounded &&
        !s.terrainHold &&
        s.fadeAlpha === 0 &&
        s.tags?.total === 100 &&
        g.missionForProfiling()?.runtime.active.some((a: any) => a.thread.name === 'SWEET')
      );
    },
    undefined,
    { timeout: 45000 },
  );
  // Load the block first, then stand on the station pickup from MAIN +56428.
  await page.evaluate(() => {
    const g = (window as any).__game, r = g.missionForProfiling().runtime;
    const {x,y,z} = r.game.pickups.at(r.globals.getInt32(2684,true)).position;
    const floor = g.groundAt(x,-y,z+1);
    if (floor === null) throw new Error('Missing floor at the station pickup');
    g.placePlayer(x,floor,-y);
    // Hold only the first ringtone's readiness check through a short tap.
    // MAIN +192975 cannot read Action until the first ring has started.
    const audio = r.game.missionAudio, ready = audio.hasLoaded;
    audio.hasLoaded = function(slot:number){
      if(slot===3 && this.slots[2].audioEvent===23000)return false;
      return ready.call(this,slot);
    };
    (window as any).releaseRingtone = () => { audio.hasLoaded=ready; };
  });
  const read = () =>
    page.evaluate(() => {
      const g = (window as any).__game,
        m = g.missionForProfiling(),
        r = m.runtime;
      return {
        control: m.playerControl,
        help: r.game.help.message,
        done: r.globals.getInt32(126 * 4, true),
        time: g.gameTimeMs(),
      };
    });
  const prompts: string[] = [];
  const start = Date.now();
  while (Date.now() - start < 65000) {
    const s = await read();
    if (!s.control && s.help && prompts.at(-1) !== s.help) {
      prompts.push(s.help);
      console.log(s.time, s.help);
    }
    if (s.control && s.done === 1) break;
    await page.waitForTimeout(150);
  }
  expect(prompts).toEqual(['BUST_1', 'BUST_2', 'BUST_3', 'BUST_4']);
  expect(await read()).toMatchObject({ control: true, done: 1 });
  await expect.poll(read, { timeout: 35000 }).toMatchObject({ control: true, help: 'ANSWER' });
  await page.getByRole('button', { name: 'Action', exact: true }).tap();
  const tapped = await read();
  await page.waitForFunction(t => (window as any).__game.gameTimeMs() >= t + 250, tapped.time);
  const rings = await page.evaluate(()=>{
    const r=(window as any).__game.missionForProfiling().runtime;
    (window as any).releaseRingtone();
    return r.globals.getInt32(5636,true);
  });
  expect(rings).toBe(0);
  await expect.poll(read, { timeout: 12000 }).toMatchObject({ help: 'CELSKIP' });
  const enter=page.getByRole('button',{name:'Enter',exact:true});
  await expect(enter).toBeVisible();
  await expect(enter).toHaveAttribute('aria-description','End call');
  await expect(page.locator('.help-box .help-key .widget-art')).toHaveAttribute('data-art','hud_Cellphone');
  await expect(enter.locator('.widget-art')).toHaveAttribute('data-art','hud_Cellphone');
});
