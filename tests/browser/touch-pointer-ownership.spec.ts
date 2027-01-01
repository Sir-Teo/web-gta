import { hudPointer } from './hudPointer';
import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

test.beforeEach(async ({ page }) => {
  await page.route('**/touch-ownership-test', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/style.css"><main class="game-ui"><canvas></canvas><button class="weapon-slot"></button></main>',
  }));
  await page.goto('/touch-ownership-test');
  await page.evaluate(async () => {
    const inputPath = '/src/input/Input.ts', touchPath = '/src/input/TouchControls.ts';
    const [{ Input }, { TouchControls }] = await Promise.all([import(inputPath), import(touchPath)]);
    const input = new Input(document.querySelector('canvas'), () => {});
    const calls = { arsenal: 0 };
    const controls = new TouchControls(input, document.querySelector('main'), { pause() {}, arsenal() { calls.arsenal++; } });
    (window as any).touchOwnership = { input, controls, calls };
  });
});

test('a Vortex uses the steering stick for pitch and leaves road steering unchanged', async ({ page }) => {
  for (const steering of ['arrows', 'tilt']) {
    await page.evaluate(steering => {
      const { controls } = (window as any).touchOwnership;
      controls.apply({ ...controls.settings, steering, steeringChosen: steering === 'tilt' });
      controls.setMode('vehicle', true);
    }, steering);
    const root = page.locator('.touch-controls');
    await expect(root).toHaveAttribute('data-steering', 'stick');
    await expect(page.locator('.touch-steering-choice')).toBeHidden();
    await expect(page.locator('.steer-left')).toBeHidden();
    const stick = page.locator('.touch-stick-zone');
    await expect(stick).toBeVisible();
    const value = await stick.evaluate(zone => {
      const { controls, input } = (window as any).touchOwnership;
      const send = (type: string, y: number) => zone.dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: 5, clientX: 100, clientY: y, bubbles: true,
      }));
      send('pointerdown', 220);
      send('pointermove', 320);
      const pitch = input.activeStick?.y;
      const tilt = input.tilt;
      controls.setMode('vehicle');
      return { pitch, tilt, released: !input.activeStick, restored: controls.settings.steering };
    });
    expect(value).toEqual({ pitch: -1, tilt: undefined, released: true, restored: steering });
    await expect(root).toHaveAttribute('data-steering', steering);
    if (steering === 'arrows') {
      await expect(page.locator('.steer-left')).toBeVisible();
      await expect(page.locator('.touch-steering-choice')).toBeVisible();
    }
  }
});

test('focus loss cancels held gestures and permits a fresh stick and aim gesture', async ({ page }) => {
  const states = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    const root: HTMLElement = controls.element;
    const stick = root.querySelector<HTMLElement>('.touch-stick-zone')!;
    const aim = root.querySelector<HTMLElement>('.touch-button.aim')!;
    const send = (target: HTMLElement, type: string, id: number, x = 70, y = 290) =>
      target.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, bubbles: true }));
    send(stick, 'pointerdown', 1);
    send(stick, 'pointermove', 1, 70, 290 - Number(stick.dataset.travel));
    send(aim, 'pointerdown', 2);
    window.dispatchEvent(new Event('blur'));
    const afterBlur = { movement: input.axes().y, aim: input.down('MouseAim'), highlighted: aim.classList.contains('on') };
    send(stick, 'pointerdown', 3);
    send(stick, 'pointermove', 3, 70, 290 - Number(stick.dataset.travel));
    send(aim, 'pointerdown', 4);
    const fresh = { movement: input.axes().y, aim: input.down('MouseAim'), highlighted: aim.classList.contains('on') };
    return { afterBlur, fresh };
  });
  expect(states).toEqual({ afterBlur: { movement: 0, aim: false, highlighted: false }, fresh: { movement: 1, aim: true, highlighted: true } });
});

test('leaving the shooting stand releases touch aim and fire without canceling the gamepad', async ({ page }) => {
  const result = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    const aim = controls.element.querySelector('.touch-button.aim');
    const fire = controls.element.querySelector('.touch-button.fire');
    const send = (element: HTMLElement, type: string, pointerId: number) =>
      element.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId, bubbles: true }));
    const read = () => [input.heldBy('MouseAim', 'touch'), input.heldBy('ControlLeft', 'touch'),
      aim.classList.contains('on'), fire.classList.contains('on')];
    controls.setRangeAttached(true);
    send(aim, 'pointerdown', 1);
    send(aim, 'pointerup', 1);
    send(fire, 'pointerdown', 2);
    input.hold('ControlLeft', 'gamepad');
    controls.setRangeAttached(true);
    const mounted = read();
    controls.setRangeAttached(false);
    send(fire, 'pointerup', 2);
    const outside = read(), pad = input.down('ControlLeft');
    input.release('ControlLeft', 'gamepad');
    send(aim, 'pointerdown', 3);
    controls.setRangeAttached(false);
    return { mounted, outside, pad, fresh: read() };
  });
  expect(result).toEqual({ mounted: [true, true, true, true], outside: [false, false, false, false],
    pad: true, fresh: [true, false, true, false] });
});

test('hidden controls cancel an unfinished radio swipe and weapon hold', async ({ page }) => {
  await page.clock.install();
  const states = await page.evaluate(() => {
    const { input, controls, calls } = (window as any).touchOwnership;
    const send = (target: HTMLElement, type: string, id: number) =>
      target.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, bubbles: true }));
    controls.setMode('vehicle');
    controls.setOffered(['radio']);
    const radio = controls.element.querySelector('.touch-button.radio');
    send(radio, 'pointerdown', 10);
    controls.setVisible(false);
    controls.setVisible(true);
    send(radio, 'pointerup', 10);
    const staleRadio = input.down('KeyN');
    controls.setMode('foot');
    const weapon = document.querySelector<HTMLElement>('.weapon-slot')!;
    send(weapon, 'pointerdown', 11);
    controls.setVisible(false);
    controls.setVisible(true);
    return { staleRadio, calls: calls.arsenal };
  });
  await page.clock.fastForward(1000);
  const final = await page.evaluate(() => (window as any).touchOwnership.calls.arsenal);
  expect(states).toEqual({ staleRadio: false, calls: 0 });
  expect(final).toBe(0);
});

test('the three range scores clear the sight and status on landscape phones', async ({ page }) => {
  await page.evaluate(async () => {
    const path = '/src/ui/Hud.ts', { Hud } = await import(path);
    const { controls } = (window as any).touchOwnership;
    document.documentElement.classList.add('touch');
    const hud = new Hud(document.body, document.querySelector('canvas'), document.createElement('section'));
    hud.element.append(controls.element);
    controls.setOffered(['range-cancel']);
    hud.missionTimers({ counters: ['Booth1', 'Carl', 'Booth2'].map(label =>
      ({ label, type: 0, text: '19', value: 19, colour: [172, 203, 241] })) });
  });
  for (const [width, height] of [[568, 320], [667, 375], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const layout = await page.locator('.mission-timers').evaluate(scores => {
      const box = scores.getBoundingClientRect();
      const status = document.querySelector('.status')!.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, gap: status.left - box.right };
    });
    expect(layout.top).toBeGreaterThan(0);
    expect(layout.bottom).toBeLessThan(height * .4 - 20);
    expect(layout.gap).toBeGreaterThan(0);
  }
});

test('sliding off Quit cancels the release, and sliding back on restores it', async ({ page, browserName }) => {
  await page.evaluate(() => (window as any).touchOwnership.controls.setOffered(['range-cancel']));
  const quit = page.getByRole('button', { name: 'Quit shooting range' });
  const box = (await quit.boundingBox())!;
  const inside = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const outside = { ...inside, x: inside.x - box.width * 2 };
  const pointer = await hudPointer(page, browserName);
  const back = () => page.evaluate(() => (window as any).touchOwnership.input.scriptDown('MenuBack'));
  await pointer.down(inside.x, inside.y);
  await expect(quit).toHaveClass(/\bon\b/);
  expect(await back()).toBe(false);
  await pointer.move(outside.x, outside.y);
  await expect(quit).not.toHaveClass(/\bon\b/);
  await pointer.up();
  expect(await back()).toBe(false);
  await pointer.down(inside.x, inside.y);
  await pointer.move(outside.x, outside.y);
  await pointer.move(inside.x, inside.y);
  await expect(quit).toHaveClass(/\bon\b/);
  await pointer.up();
  expect(await back()).toBe(true);
  await page.evaluate(() => (window as any).touchOwnership.input.finishScriptFrame());
  expect(await back()).toBe(false);
  await pointer.detach();
});

test('only the original finger can confirm a release and radio swipes can finish outside', async ({ page }) => {
  const result = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    const gesture = (name: string) => {
      const button = controls.element.querySelector('.touch-button.' + name + ':not([hidden])');
      const box = button.getBoundingClientRect();
      return (type: string, id: number, outside = false) => button.dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: id, bubbles: true,
        clientX: box.x + box.width * (outside ? -1 : .5), clientY: box.y + box.height / 2,
      }));
    };
    controls.setOffered(['pool-quit']);
    const quit = gesture('pool-quit');
    quit('pointerdown', 1);
    quit('pointerdown', 2);
    quit('pointerup', 2);
    const second = input.scriptDown('PoolQuit');
    input.finishScriptFrame();
    // The last coordinates matter even when the browser coalesced the move.
    quit('pointerup', 1, true);
    const outside = input.scriptDown('PoolQuit');
    controls.setMode('vehicle');
    controls.setOffered(['radio']);
    const radio = gesture('radio');
    radio('pointerdown', 3);
    radio('pointerup', 3, true);
    return { second, outside, previous: input.scriptDown('RadioBack'), next: input.scriptDown('KeyN') };
  });
  expect(result).toEqual({ second: false, outside: false, previous: true, next: false });
});

test('a hidden release button loses its press and a fresh tap still works', async ({ page }) => {
  for (const [name, code] of [['Stinger', 'DropStinger'], ['Confirm export', 'ConfirmExport']]) {
    await page.evaluate(code => {
      const { controls } = (window as any).touchOwnership;
      controls.setMode(code === 'DropStinger' ? 'vehicle' : 'cutscene');
      controls.setPrompts(code === 'DropStinger' ? ['DROP_STINGER'] : []);
      controls.setOffered(['export-confirm']);
    }, code);
    const button = page.getByRole('button', { name, exact: true });
    const stale = await button.evaluate((el, code) => {
      const { controls, input } = (window as any).touchOwnership;
      const box = el.getBoundingClientRect();
      const send = (type: string) => el.dispatchEvent(new PointerEvent(type, {
        pointerId: 1, pointerType: 'touch', clientX: box.x + box.width / 2, clientY: box.y + box.height / 2,
      }));
      send('pointerdown');
      controls.setVisible(false);
      controls.setVisible(true);
      send('pointerup');
      return input.scriptDown(code);
    }, code);
    expect(stale).toBe(false);
    await button.tap();
    expect(await page.evaluate(code => (window as any).touchOwnership.input.scriptDown(code), code)).toBe(true);
  }
});

test('a second weapon-icon finger does not orphan the first hold timer', async ({ page }) => {
  await page.clock.install();
  await page.evaluate(() => {
    const weapon = document.querySelector<HTMLElement>('.weapon-slot')!;
    const send = (type: string, id: number) =>
      weapon.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, bubbles: true }));
    send('pointerdown', 11);
    send('pointerdown', 12);
    send('pointerup', 12);
  });
  await page.clock.fastForward(1000);
  const states = await page.evaluate(() => {
    const { input, calls } = (window as any).touchOwnership;
    document.querySelector('.weapon-slot')!.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', pointerId: 11, bubbles: true }));
    return { arsenal: calls.arsenal, changedWeapon: input.consume('KeyE') };
  });
  expect(states).toEqual({ arsenal: 1, changedWeapon: false });
});

test('a hidden page cancels an active touch before the page resumes', async ({ page }) => {
  const states = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    const stick = controls.element.querySelector('.touch-stick-zone') as HTMLElement;
    const send = (type: string, id: number, y: number) =>
      stick.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, clientX: 70, clientY: y, bubbles: true }));
    send('pointerdown', 21, 290);
    send('pointermove', 21, 290 - Number(stick.dataset.travel));
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as any).hidden;
    const afterHidden = input.axes().y;
    send('pointerdown', 22, 290);
    send('pointermove', 22, 290 - Number(stick.dataset.travel));
    return { afterHidden, fresh: input.axes().y };
  });
  expect(states).toEqual({ afterHidden: 0, fresh: 1 });
});

test('canceling a loader drag clears its axis and unconsumed keypad press', async ({ page }) => {
 const states = await page.evaluate(() => {
   const { input, controls } = (window as any).touchOwnership;
   controls.setMode('vehicle');
   controls.setOffered(['hydraulics']);
   const root: HTMLElement = controls.element;
   const lift = root.querySelector<HTMLElement>('.touch-button.hydraulics')!;
   const send = (type: string, y: number) => lift.dispatchEvent(new PointerEvent(type, {
     pointerType: 'touch', pointerId: 41, clientX: 700, clientY: y, bubbles: true,
   }));
   send('pointerdown', 200);
   send('pointermove', 400);
   const before = { axis: input.carGunStick?.y, held: input.down('Numpad2') };
   send('pointercancel', 400);
   const after = { axis: input.carGunStick, held: input.down('Numpad2'), pressed: input.consume('Numpad2') };
   return { before, after };
 });
 expect(states).toEqual({ before: { axis: 1, held: true }, after: { axis: undefined, held: false, pressed: false } });
});

test('the accelerator releases when its pointer capture ends before the finger lifts', async ({ page, browserName }) => {
  await page.evaluate(() => (window as any).touchOwnership.controls.setMode('vehicle'));
  const gas = page.getByRole('button', { name: 'Gas', exact: true });
  await gas.evaluate(button => {
    button.addEventListener('gotpointercapture', event => { button.dataset.capture = String((event as PointerEvent).pointerId); });
    button.addEventListener('lostpointercapture', () => { button.dataset.captureLost = 'true'; });
  });
  const box = (await gas.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const pointer = await hudPointer(page, browserName);
  await pointer.down(point.x, point.y);
  try {
    await pointer.move(point.x - 2, point.y);
    await expect(gas).toHaveAttribute('data-capture', /\d+/);
    const pedals = () => page.evaluate(() => (window as any).touchOwnership.input.vehiclePedals());
    expect(await pedals()).toEqual({ accelerate: 1, reverse: 0 });

    await page.keyboard.down('w');
    await gas.evaluate(button => button.releasePointerCapture(Number(button.dataset.capture)));
    await pointer.move(420, 180);
    await expect(gas).toHaveAttribute('data-capture-lost', 'true');
    expect(await pedals()).toEqual({ accelerate: 1, reverse: 0 });
    await page.keyboard.up('w');
    expect(await pedals()).toEqual({ accelerate: 0, reverse: 0 });
    await expect(gas).not.toHaveClass(/\bon\b/);
  } finally {
    await pointer.up();
    await pointer.detach();
  }
});

test('a script menu releases hidden controls while a visible button keeps ownership of its action', async ({ page }) => {
  const snapshot = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    const root: HTMLElement = controls.element;
    const send = (element: HTMLElement, type: string, pointerId: number, x = 0, y = 0) => {
      element.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId, clientX: x, clientY: y, bubbles: true }));
    };
    const stick = root.querySelector<HTMLElement>('.touch-stick-zone')!;
    const travel = Number(stick.dataset.travel);
    send(stick, 'pointerdown', 3, 70, 290);
    send(stick, 'pointermove', 3, 70, 290 - travel);
    const beforeMenu = input.axes().y;
    send(root.querySelector<HTMLElement>('.touch-button.aim')!, 'pointerdown', 5);
    const aimBeforeMenu = input.down('MouseAim');
    controls.setPrompts(['MENU_SELECT', 'MENU_BACK']);
    const duringMenu = input.axes().y;
    controls.setPrompts([]);
    const afterMenu = input.axes().y;
    const aimAfterMenu = input.down('MouseAim');
    send(stick, 'pointerup', 3);

    controls.setPrompts(['GROUP_CONTROL_FWD', 'GANG_RECRUIT']);
    const recruit = [...root.querySelectorAll<HTMLButtonElement>('button[data-code=KeyG]')]
      .find(button => button.textContent === 'Recruit')!;
    send(recruit, 'pointerdown', 4);
    controls.setPrompts(['GANG_RECRUIT']);
    const recruitHeld = input.down('KeyG');
    const recruitHighlighted = recruit.classList.contains('on');
    send(recruit, 'pointercancel', 4);
    const recruitCanceled = !input.down('KeyG') && !input.consume('KeyG');
    return { beforeMenu, duringMenu, afterMenu, aimBeforeMenu, aimAfterMenu, recruitHeld, recruitHighlighted, recruitCanceled };
  });
  expect(snapshot).toEqual({ beforeMenu: 1, duringMenu: 0, afterMenu: 0, aimBeforeMenu: true, aimAfterMenu: false, recruitHeld: true, recruitHighlighted: true, recruitCanceled: true });
});

test('one finger leaving a shared pedal preserves the other finger and a short tap reaches one frame', async ({ page }) => {
  const states = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    controls.setMode('vehicle');
    const gas = controls.element.querySelector('.touch-button.gas:not([hidden])');
    const send = (type: string, pointerId: number) => gas.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true }));
    send('pointerdown', 11);
    send('pointerdown', 12);
    send('lostpointercapture', 11);
    const remainingFinger = { gas: input.vehiclePedals().accelerate, on: gas.classList.contains('on') };
    send('pointerup', 12);
    input.frameStart();
    const firstFrame = input.vehiclePedals().accelerate;
    input.frameStart();
    const secondFrame = input.vehiclePedals().accelerate;
    return { remainingFinger, firstFrame, secondFrame };
  });
  expect(states).toEqual({ remainingFinger: { gas: 1, on: true }, firstFrame: 1, secondFrame: 0 });
});

test('one rapid slide transfers the pedal or steering key before the next physics and script ticks', async ({ page }) => {
  const result = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    controls.apply({ ...controls.settings, steering: 'arrows', steeringChosen: true });
    controls.setMode('vehicle');
    const button = (name: string) => controls.element.querySelector('.touch-button.' + name + ':not([hidden])');
    const send = (name: string, type: string, id: number, over = name) => {
      const box = button(over).getBoundingClientRect();
      button(name).dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: id, bubbles: true,
        clientX: box.x + box.width / 2, clientY: box.y + box.height / 2,
      }));
    };
    send('gas', 'pointerdown', 1);
    send('steer-left', 'pointerdown', 2);
    send('gas', 'pointermove', 1, 'reverse');
    send('steer-left', 'pointermove', 2, 'steer-right');
    input.frameStart();
    const first = {
      pedals: input.bicycleControls().pedals, car: input.vehiclePedals(), steer: input.axes().x,
      script: ['KeyW', 'KeyS', 'KeyA', 'KeyD'].map(key => input.scriptDown(key)),
    };
    send('gas', 'pointerup', 1);
    send('steer-left', 'pointerup', 2);
    input.finishScriptFrame();
    input.frameStart();
    const released = input.bicycleControls().pedals;
    // A different finger still owns Gas when its neighbour moves.
    send('gas', 'pointerdown', 3);
    send('gas', 'pointerdown', 4);
    send('gas', 'pointermove', 4, 'reverse');
    const both = input.bicycleControls().pedals;
    send('gas', 'pointercancel', 4);
    const remaining = input.bicycleControls().pedals;
    send('gas', 'pointerup', 3);
    input.frameStart();
    const tap = input.bicycleControls().pedals;
    return { first, released, both, remaining, tap };
  });
  const brake = { accelerate: 0, reverse: 1 }, gas = { accelerate: 1, reverse: 0 };
  expect(result).toEqual({
    first: { pedals: brake, car: brake, steer: 1, script: [false, true, false, true] },
    released: { accelerate: 0, reverse: 0 }, both: { accelerate: 1, reverse: 1 }, remaining: gas, tap: gas,
  });
});

test('a released pedal cannot become an on-foot step and a hidden Skip cannot carry into another scene', async ({ page }) => {
  const states = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    const tap = (name: string) => {
      const button = controls.element.querySelector('.touch-button.' + name + ':not([hidden])');
      for (const type of ['pointerdown', 'pointerup']) {
        button.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 1, bubbles: true }));
      }
    };
    controls.setMode('vehicle');
    tap('gas');
    controls.setMode('foot');
    input.frameStart();
    const onFoot = [input.axes().y, input.consume('KeyW'), input.scriptDown('KeyW')];
    controls.setMode('cutscene');
    controls.setOffered(['skip']);
    tap('skip');
    controls.setVisible(false);
    controls.setVisible(true);
    const hidden = [input.consume('SceneSkip'), input.scriptDown('SceneSkip')];
    tap('skip');
    const fresh = input.consume('SceneSkip');
    return { onFoot, hidden, fresh };
  });
  expect(states).toEqual({ onFoot: [0, false, false], hidden: [false, false], fresh: true });
});

test('two quick Gas taps each reach the bicycle while the other thumb keeps steering', async ({ page }) => {
  const samples = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    controls.apply({ ...controls.settings, steering: 'arrows', steeringChosen: true });
    controls.setMode('vehicle');
    const send = (name: string, type: string, pointerId: number) =>
      controls.element.querySelector('.touch-button.' + name + ':not([hidden])').dispatchEvent(
        new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true }),
      );
    const sample = () => {
      input.frameStart();
      const result = [input.axes().x, input.bicycleControls().pedals.accelerate, input.consume('KeyW'), input.scriptDown('KeyW')];
      input.finishScriptFrame();
      return result;
    };
    send('steer-right', 'pointerdown', 1);
    const taps = [2, 3].map(id => {
      send('gas', 'pointerdown', id);
      send('gas', 'pointerup', id);
      return sample();
    });
    send('steer-right', 'pointerup', 1);
    return [...taps, sample()];
  });
  expect(samples).toEqual([[1, 1, true, true], [1, 1, true, true], [0, 0, false, false]]);
});

test('a timed thumb slide steers on the correct side of each physics tick', async ({ page }) => {
  const samples = await page.evaluate(() => {
    const { input, controls } = (window as any).touchOwnership;
    controls.apply({ ...controls.settings, steering: 'arrows', steeringChosen: true });
    controls.setMode('vehicle');
    const button = (name: string) => controls.element.querySelector('.touch-button.steer-' + name + ':not([hidden])');
    const send = (type: string, time: number, over: string) => {
      const box = button(over).getBoundingClientRect();
      const event = new PointerEvent(type, {
        pointerType: 'touch', pointerId: 1, bubbles: true,
        clientX: box.x + box.width / 2, clientY: box.y + box.height / 2,
      });
      Object.defineProperty(event, 'timeStamp', { value: time });
      button('left').dispatchEvent(event);
    };
    const sample = (ms: number) => { input.frameStart(ms); return input.vehicleSteering(); };
    send('pointerdown', 19, 'left');
    const first = [16, 33].map(sample);
    send('pointermove', 58, 'right');
    send('pointerup', 86, 'right');
    return [...first, ...[50, 66, 83, 100].map(sample)];
  });
  expect(samples).toEqual([0, -1, -1, 1, 1, 0]);
});

test('an interrupted steering choice cannot select a layout on a later lift', async ({ page }) => {
  const values = await page.evaluate(() => {
    const { controls } = (window as any).touchOwnership;
    controls.setMode('vehicle');
    const popup = document.querySelector<HTMLElement>('.touch-steering-choice')!;
    const press = (type: string, pointerId: number) => popup.querySelector('[data-steering=arrows]')!
      .dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true }));
    press('pointerdown', 5);
    window.dispatchEvent(new Event('blur'));
    press('pointerup', 5);
    const afterBlur = popup.hidden;
    press('pointerdown', 6);
    controls.setMode('cutscene');
    controls.setMode('vehicle');
    press('pointerup', 6);
    const afterScene = popup.hidden;
    press('pointerdown', 7);
    press('pointercancel', 7);
    press('pointerup', 7);
    const afterCancel = popup.hidden;
    press('pointerdown', 8);
    controls.setOddJobResult(true);
    const duringPayout = popup.hidden;
    controls.setOddJobResult(false);
    press('pointerup', 8);
    const afterPayout = popup.hidden;
    press('pointerdown', 9);
    press('pointerup', 9);
    return { afterBlur, afterScene, afterCancel, duringPayout, afterPayout, fresh: popup.hidden };
  });
  expect(values).toEqual({ afterBlur: false, afterScene: false, afterCancel: false, duringPayout: true, afterPayout: false, fresh: true });
});

test('turning the phone and resuming wait for a fresh tilt reading', async ({ page }) => {
  const read = () => page.evaluate(() => (window as any).touchOwnership.input.axes().x);
  const tilt = () => page.evaluate(() => {
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 45, gamma: 45 }));
  });
  await page.evaluate(() => {
    const { controls } = (window as any).touchOwnership;
    controls.apply({ ...controls.settings, steering: 'tilt', steeringChosen: true });
    controls.setMode('vehicle');
  });
  await tilt();
  expect(Math.abs(await read())).toBeGreaterThan(.5);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect.soft(await read()).toBe(0);
  await tilt();
  await page.evaluate(() => (window as any).touchOwnership.controls.setVisible(false));
  await tilt();
  await page.evaluate(() => (window as any).touchOwnership.controls.setVisible(true));
  expect.soft(await read()).toBe(0);
  await tilt();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  expect.soft(await read()).toBe(0);
  await tilt();
  expect(Math.abs(await read())).toBeGreaterThan(.5);
});

test('an older motion prompt cannot overwrite a second steering choice', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as any;
    w.touchOwnership.controls.setMode('vehicle');
    Object.defineProperty(window, 'DeviceOrientationEvent', { configurable: true, value: {
      requestPermission: () => new Promise(resolve => { w.respond = resolve; }),
    } });
  });
  const popup = page.locator('.touch-steering-choice');
  await popup.getByRole('button', { name: 'Tilt' }).tap();
  await popup.getByRole('button', { name: 'Arrows' }).tap();
  await page.evaluate(() => (window as any).respond('granted'));
  expect(await page.locator('.touch-controls').getAttribute('data-steering')).toBe('arrows');
});

test('the pause menu and the first ride keep one steering choice across denied and late permissions', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/input/TouchControls.ts';
    const { touchSettingsPanel } = await import(path);
    const { controls } = (window as any).touchOwnership;
    let respond!: (answer: string) => void;
    Object.defineProperty(window, 'DeviceOrientationEvent', { configurable: true, value: {
      requestPermission: () => new Promise<string>(resolve => { respond = resolve; }),
    } });
    controls.setMode('vehicle');
    controls.setVisible(false);
    const panel = touchSettingsPanel(() => controls.settings, (s: any) => controls.apply(s));
    const select = panel.element.querySelector('.touch-steering') as HTMLSelectElement;
    const change = (value: string) => {
      select.value = value;
      return select.onchange!.call(select, new Event('change'));
    };
    await change('arrows');
    const refusal = change('tilt');
    respond('denied');
    await refusal;
    const shown = select.value;
    const pending = change('tilt');
    await change('stick');
    respond('granted');
    await pending;
    controls.setVisible(true);
    return { shown, selected: controls.settings.steering, prompt: !controls.steeringPopup.hidden };
  });
  expect(result).toEqual({ shown: 'arrows', selected: 'stick', prompt: false });
});

test('refreshing the pause menu during motion permission keeps the pending choice', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/input/TouchControls.ts';
    const { touchSettingsPanel } = await import(path);
    const { controls } = (window as any).touchOwnership;
    const panel = touchSettingsPanel(() => controls.settings, (s: any) => controls.apply(s));
    const select = panel.element.querySelector('.touch-steering') as HTMLSelectElement;
    const gyro = panel.element.querySelector('.touch-gyro') as HTMLInputElement;
    let respond!: (answer: string) => void;
    for (const sensor of ['DeviceOrientationEvent', 'DeviceMotionEvent']) {
      Object.defineProperty(window, sensor, { configurable: true, value: {
        requestPermission: () => new Promise<string>(resolve => { respond = resolve; }),
      } });
    }
    select.value = 'tilt';
    const turn = select.onchange!.call(select, new Event('change'));
    panel.refresh();
    respond('granted');
    await turn;
    gyro.checked = true;
    const enable = gyro.onchange!.call(gyro, new Event('change'));
    panel.refresh();
    respond('granted');
    await enable;
    return { shown: select.value, checked: gyro.checked, steering: controls.settings.steering, gyro: controls.settings.gyroAim };
  });
  expect(result).toEqual({ shown: 'tilt', checked: true, steering: 'tilt', gyro: true });
});

test('the seated wager uses script-only buttons and restores vehicle controls', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.evaluate(async () => {
    const { controls } = (window as any).touchOwnership;
    const path = '/src/input/lowriderControls.ts';
    const { lowriderWagerActions } = await import(path);
    controls.setMode('vehicle');
    controls.setOffered(['hydraulics']);
    controls.setPrompts(lowriderWagerActions('S6_37'), 'wager');
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (const name of ['Gas', 'Brake', 'H-brake', 'Hydraulics', 'Steer left', '◀ Look', 'Look ▶', 'Jump', 'Fire', 'Sprint', 'Forfeit wager'])
    await expect(button(name)).toBeHidden();
  const pointer = await hudPointer(page, browserName);
  for (const [name, field] of [['Increase wager', 'square'], ['Decrease wager', 'circle'], ['Place bet', 'cross']]) {
    const box = await button(name).boundingBox();
    expect(box).toBeTruthy();
    await pointer.down(box!.x + box!.width / 2, box!.y + box!.height / 2);
    const value = await page.evaluate(async field => {
      const padsPath = '/src/engine/ScmPads.ts', statePath = '/src/input/nativePadState.ts';
      const { ScmPads } = await import(padsPath), { updateScriptPad } = await import(statePath);
      const pads = new ScmPads();
      updateScriptPad(pads, (window as any).touchOwnership.input, 'thirdPerson', false, false, false);
      return pads.pads[0][field];
    }, field);
    await pointer.up();
    expect(value).toBe(255);
  }
  await pointer.detach();
  await page.evaluate(() => (window as any).touchOwnership.controls.setPrompts(['VEHICLE_LOOKLEFT', 'VEHICLE_LOOKRIGHT'], 'lowrider'));
  for (const name of ['Gas', 'Steer left', 'Fire', 'Sprint', '◀ Look', 'Look ▶', 'Increase wager', 'Decrease wager', 'Place bet']) await expect(button(name)).toBeHidden();
  for (const name of ['Hydraulics', 'Exit']) await expect(button(name)).toBeVisible();
  await page.evaluate(() => (window as any).touchOwnership.controls.setPrompts(['VEHICLE_LOOKLEFT', 'VEHICLE_LOOKRIGHT']));
  for (const name of ['Gas', 'Brake', 'Hydraulics', '◀ Look', 'Look ▶']) await expect(button(name)).toBeVisible();
  await expect(button('Sprint')).toBeHidden();
});

test('only successive taps on the same Sprint or Swim button jump', async ({ page }) => {
  const result = await page.evaluate(() => {
    const { controls, input } = (window as any).touchOwnership;
    controls.setMode('foot');
    const root: HTMLElement = controls.element;
    const stick = root.querySelector<HTMLElement>('.touch-stick-zone')!;
    const sprint = root.querySelector<HTMLElement>('[aria-label="Sprint"]')!;
    const swim = root.querySelector<HTMLElement>('[aria-label="Swim"]')!;
    const send = (el: HTMLElement, type: string, pointerId: number, time: number, y=180) => {
      const e = new PointerEvent(type,{pointerType:'touch',pointerId,clientX:65,clientY:y,bubbles:true});
      Object.defineProperty(e,'timeStamp',{value:time});
      el.dispatchEvent(e);
    };
    const tap = (el: HTMLElement,time: number) => {
      send(el,'pointerdown',2,time);send(el,'pointerup',2,time+10);
    };
    const read = (time: number) => controls.sprintJump.read(time)??null;
    send(stick,'pointerdown',1,0);send(stick,'pointermove',1,40,75);
    send(sprint,'pointerdown',2,100);send(sprint,'pointerdown',3,130);
    send(sprint,'pointerup',2,150);send(sprint,'pointerup',3,160);
    const pair = read(165);
    tap(sprint,200);
    const running = [read(215),read(220),input.climbStick(true),input.down('Space')];
    send(stick,'pointerup',1,250);
    const released = [read(260),input.activeStick??null];
    controls.setMode('swim');tap(swim,280);
    const transition = read(300);
    tap(swim,350);
    const stroke = read(370);
    controls.setKeyboard(true);controls.setKeyboard(false);
    const hidden = read(380);
    input.hold('ShiftLeft','gamepad');input.release('ShiftLeft','gamepad');
    input.hold('ShiftRight','gamepad');input.release('ShiftRight','gamepad');
    tap(swim,415);
    const pad = read(430);
    return {pair,running,released,transition,stroke,hidden,pad};
  });
  expect(result).toEqual({pair:null,running:['press','held','pull',false],released:['held',null],
    transition:null,stroke:'press',hidden:null,pad:null});
});

test('the first steering choice leaves the drive-by buttons clear on small phones', async ({ page }) => {
  for (const [width, height, buttonScale] of [[844,390,1], [568,320,1], [480,270,1.3], [375,320,1.3], [390,844,1]]) {
    await page.setViewportSize({ width, height });
    const brake = await page.evaluate(buttonScale => {
      const { controls } = (window as any).touchOwnership;
      controls.apply({ ...controls.settings, steeringChosen: false, buttonScale });
      controls.setMode('vehicle');
      controls.setPrompts(['VEHICLE_LOOKLEFT', 'VEHICLE_LOOKRIGHT']);
      controls.setOffered(['enter', 'radio', 'nitro']);
      controls.setVisible(true);
      // Read the first layout synchronously. A later ResizeObserver pass
      // can otherwise hide a stale landscape hit target in portrait.
      const pedal = document.querySelector('.touch-controls [aria-label="Brake"]:not([hidden])')!;
      const { right, top, bottom } = pedal.getBoundingClientRect();
      return { right, top, bottom };
    }, buttonScale);
    expect(brake.right).toBeLessThanOrEqual(width);
    expect(brake.top).toBeGreaterThan(height * .65);
    expect(brake.bottom).toBeLessThanOrEqual(height);
    const popup = page.getByRole('dialog', { name: 'Choose steering' });
    await expect(popup).toBeVisible();
    const blocked = await popup.evaluate(choice => {
      const p = choice.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.touch-controls .touch-button:not([hidden])')]
        .filter(button => !choice.contains(button) && button.offsetWidth)
        .filter(button => {
          const b = button.getBoundingClientRect();
          return b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top;
        }).map(button => button.getAttribute('aria-label'));
    });
    expect(blocked, width + '×' + height).toEqual([]);
  }
});
