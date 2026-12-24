import { expect, it } from 'vitest';
import { headerOver } from './opening';

const at = (top: number, more = {}) => ({ top, bottom: top + 2200, screenOnly: false, ...more });

it('is bare over the picture, white where the picture is dark, and on paper after it', () => {
  expect(headerOver(at(0), 800)).toEqual({ over: true, light: false });
  expect(headerOver(at(-900, { tone: 'light' }), 800)).toEqual({ over: true, light: true });
  expect(headerOver(at(-2150, { tone: 'light' }), 800)).toEqual({ over: false, light: false });
  expect(headerOver(null, 800)).toEqual({ over: false, light: false });
});

it('takes its paper after one screen when only the first screen is a picture', () => {
  expect(headerOver(at(0, { screenOnly: true }), 800).over).toBe(true);
  expect(headerOver(at(-900, { screenOnly: true }), 800).over).toBe(false);
});
