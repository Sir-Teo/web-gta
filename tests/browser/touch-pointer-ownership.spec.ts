import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

test.beforeEach(async ({ page }) => {
  await page.route('**/touch-ownership-test', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/style.css"><main class="game-ui"><canvas></canvas></main>',
  }));
  await page.goto('/touch-ownership-test');
  await page.evaluate(async () => {
    const inputPath = '/src/input/Input.ts', touchPath = '/src/input/TouchControls.ts';
    const [{ Input }, { TouchControls }] = await Promise.all([import(inputPath), import(touchPath)]);
    const input = new Input(document.querySelector('canvas'), () => {});
    const controls = new TouchControls(input, document.querySelector('main'), { pause() {}, arsenal() {} });
    (window as any).touchOwnership = { input, controls };
  });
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
