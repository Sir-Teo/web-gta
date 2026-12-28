import { expect, test } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { arrestOpensDriverDoor } from '../src/police/nativeArrest';

// CTaskComplexArrestPed::CreateFirstSubTask: a suspect's car upside down or on its side is destroyed, not opened.
test('cops open the door of an upright car only', () => {
  const roll = (angle: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle);
  expect(arrestOpensDriverDoor(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 2))).toBe(true);
  expect(arrestOpensDriverDoor(roll(.5))).toBe(true);
  expect(arrestOpensDriverDoor(roll(Math.PI / 2))).toBe(false);
  expect(arrestOpensDriverDoor(roll(-Math.PI / 2))).toBe(false);
  expect(arrestOpensDriverDoor(roll(Math.PI))).toBe(false);
});
