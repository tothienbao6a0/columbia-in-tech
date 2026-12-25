import { describe, expect, it } from 'vitest';
import { council, fellowship, pastSpeakers, portraits } from '@/data/site';
import { room } from '@/lib/people';
import { sceneOf, onPage, whoIsAt } from './event';

const guests = room([council.members, pastSpeakers, fellowship.mentors], portraits).map((p) => p.photo.replace(/^.*\/|\.\w+$/g, '')).sort();
const screens = { wide: { width: 1440, height: 900 }, tall: { width: 390, height: 844 } };

describe.each(['wide', 'tall'] as const)('the %s picture', (name) => {
  const scene = sceneOf(name), box = screens[name];
  // Someone new on the list? They need a figure, a place in CAST and a new picture (docs/design.md).
  it('has every guest in it once, and nobody who is not on the list', () => {
    expect(scene.spots.map((s) => s.slug).sort()).toEqual(guests);
  });
  it('has them all on the screen', () => {
    for (const { head } of scene.spots) {
      const at = onPage(head, scene, box);
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(box.width);
      expect(at.y).toBeGreaterThan(72); // the header
      expect(at.y).toBeLessThan(box.height);
    }
  });
  it('knows who is pointed at, head to chest, and when it is nobody', () => {
    for (const { slug, head, foot } of scene.spots) {
      const a = onPage(head, scene, box), b = onPage(foot, scene, box);
      expect(whoIsAt(a.x + (b.x - a.x) * 0.1, a.y + (b.y - a.y) * 0.1, scene, box)).toBe(slug);
    }
    expect(whoIsAt(2, box.height - 2, scene, box)).toBeUndefined();
  });
});

it('covers the page from the middle, whatever its shape', () => {
  const scene = { width: 200, height: 100, spots: [] };
  expect(onPage([0.5, 0.5], scene, { width: 100, height: 100 })).toEqual({ x: 50, y: 50 });
  expect(onPage([0, 0], scene, { width: 100, height: 100 })).toEqual({ x: -50, y: 0 });
  expect(onPage([1, 1], scene, { width: 400, height: 100 })).toEqual({ x: 400, y: 150 });
});
