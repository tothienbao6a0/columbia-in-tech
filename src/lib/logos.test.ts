import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { companyLogos, memberCompanies } from '@/data/site';
import { logoSize } from './logos';

describe('logoSize', () => {
  it('gives every logo the same area and keeps its shape', () => {
    for (const logo of [{ width: 400, height: 100 }, { width: 30, height: 20 }]) {
      const { width, height } = logoSize(logo, 9, 10);
      expect(width * height).toBeCloseTo(9, 1);
      expect(width / height).toBeCloseTo(logo.width / logo.height, 1);
    }
  });
  it('stops a compact mark at the height limit, shape kept', () => {
    expect(logoSize({ width: 30, height: 20 }, 9, 2)).toEqual({ width: 3, height: 2 });
  });
});

describe('companyLogos', () => {
  it('names only member companies, spelled as they are listed', () => {
    expect(Object.keys(companyLogos).filter((name) => !memberCompanies.includes(name))).toEqual([]);
  });
  it.each(Object.entries(companyLogos))('%s: the file exists at the stated size', (_, logo) => {
    const path = `public${logo.src}`;
    expect(existsSync(path)).toBe(true);
    const box = readFileSync(path, 'utf8').match(/viewBox="([^"]+)"/)?.[1].split(' ').map(Number);
    expect(box?.slice(2)).toEqual([logo.width, logo.height]);
  });
});
