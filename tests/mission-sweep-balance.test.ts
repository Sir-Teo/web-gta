import { expect, test } from 'vitest';
import { expectedRyderBalance } from './browser/missionBot';

test.each([[0, 98], [49, 147], [50, 148], [51, 149], [52, 150], [149, 247], [150, 98], [350, 298]])(
  'Ryder tutorial starting with $%i leaves $%i after the first haircut and meal',
  (start, balance) => {
    expect(expectedRyderBalance(start, 50, 2)).toBe(balance);
  },
);

test.each([[150, 8], [159, 17], [160, 8]])(
  'Ryder checks food assistance against the remaining cash after a $150 haircut starting with $%i',
  (start, balance) => {
    expect(expectedRyderBalance(start, 150, 2)).toBe(balance);
  },
);
