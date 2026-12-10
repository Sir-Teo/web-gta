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

test('the accelerator releases when its pointer capture ends before the finger lifts', async ({ page }) => {
  await page.evaluate(() => (window as any).touchOwnership.controls.setMode('vehicle'));
  const gas = page.getByRole('button', { name: 'Gas', exact: true });
  await gas.evaluate(button => {
    button.addEventListener('gotpointercapture', event => { button.dataset.capture = String((event as PointerEvent).pointerId); });
    button.addEventListener('lostpointercapture', () => { button.dataset.captureLost = 'true'; });
  });
  const box = (await gas.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, x: point.x - 2 }] });
    await expect(gas).toHaveAttribute('data-capture', /\d+/);
    const pedals = () => page.evaluate(() => (window as any).touchOwnership.input.vehiclePedals());
    expect(await pedals()).toEqual({ accelerate: 1, reverse: 0 });

    await page.keyboard.down('w');
    await gas.evaluate(button => button.releasePointerCapture(Number(button.dataset.capture)));
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, x: 420, y: 180 }] });
    await expect(gas).toHaveAttribute('data-capture-lost', 'true');
    expect(await pedals()).toEqual({ accelerate: 1, reverse: 0 });
    await page.keyboard.up('w');
    expect(await pedals()).toEqual({ accelerate: 0, reverse: 0 });
    await expect(gas).not.toHaveClass(/\bon\b/);
  } finally {
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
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
