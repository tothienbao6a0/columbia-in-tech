import { expect, it } from 'vitest';
import { headerOver } from './opening';

const at = (top: number, more = {}) => ({ top, bottom: top + 2200, ...more });

it('is bare over the picture, white where the picture is dark, and on paper after it', () => {
  expect(headerOver(at(0))).toEqual({ over: true, light: false });
  expect(headerOver(at(-900, { tone: 'light' }))).toEqual({ over: true, light: true });
  expect(headerOver(at(-2150, { tone: 'light' }))).toEqual({ over: false, light: false });
  expect(headerOver(null)).toEqual({ over: false, light: false });
});
