import { afterEach, expect, test, vi } from 'vitest';
import { Input } from '../src/input/Input';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const target = Object.assign(new EventTarget(), {
    isContentEditable: false,
    closest: (selector: string) => selector.includes('textarea') && editing ? {} : null,
  });
  let editing = false;
  vi.stubGlobal('window', target);
  const pause = vi.fn();
  const input = new Input(new EventTarget() as HTMLCanvasElement, pause);
  const letter = input.onLetter = vi.fn();
  function key(code: string, options: Partial<KeyboardEvent> = {}, type = 'keydown') {
    const event = Object.assign(new Event(type, { cancelable: true }), { code }, options);
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { target, input, key, pause, letter, edit: (value: boolean) => { editing = value; } };
}

test.each(['blur', 'pagehide'])('%s clears steering and ignores held-key repeats until a fresh press', type => {
  const { input, target, key, letter } = setup();
  key('KeyW');
  input.tilt = .8;
  target.dispatchEvent(new Event(type));
  key('KeyW', { repeat: true });
  expect(input.axes()).toMatchObject({ x: 0, y: 0 });
  expect(input.consume('KeyW')).toBe(false);
  expect(letter).toHaveBeenCalledTimes(1);
  key('KeyW', {}, 'keyup');
  key('KeyW');
  expect(input.consume('KeyW')).toBe(true);
  expect(letter).toHaveBeenCalledTimes(2);
});

test('text editing and composition keep shortcuts, letters and Escape', () => {
  const { target, edit, key, input, pause, letter } = setup();
  for (const mode of ['textarea', 'editable', 'composition']) {
    edit(mode === 'textarea');
    target.isContentEditable = mode === 'editable';
    const options = { isComposing: mode === 'composition' };
    expect(key('Space', options)).toBe(false);
    expect(key('KeyS', { ...options, ctrlKey: true })).toBe(false);
    expect(key('AltLeft', options, 'keyup')).toBe(false);
    key('Escape', options);
  }
  expect(letter).not.toHaveBeenCalled();
  expect(pause).not.toHaveBeenCalled();
  expect(input.down('KeyS')).toBe(false);
  expect(key('Space')).toBe(true);
  key('Escape');
  expect(pause).toHaveBeenCalledTimes(1);
});

test('a release in an editor still ends a hold started on the canvas', () => {
  const { edit, input, key } = setup();
  key('KeyW');
  edit(true);
  key('KeyW', {}, 'keyup');
  expect(input.down('KeyW')).toBe(false);
});
