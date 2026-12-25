/* Who stands where on Home's roof, and the cameras it is seen through, for roof.py: out/roof.json. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { BAR, DECK, DEN, FOOD, guests, seat } from '../../src/components/roof/plan';
import { VIEWS } from '../../src/components/roof/view';

it('writes the roof out', () => {
  const here = new URL('out/', import.meta.url);
  mkdirSync(here, { recursive: true });
  writeFileSync(new URL('roof.json', here), JSON.stringify({ DECK, BAR, DEN, FOOD, guests, views: VIEWS, seats: { wide: seat(VIEWS.wide), tall: seat(VIEWS.tall) } }));
});
