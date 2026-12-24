import { expect, it } from 'vitest';
import config from '../../next.config';

it('sends the old pages on, and lets a link to one initiative keep its place', async () => {
  const to = Object.fromEntries((await config.redirects!()).map((r) => [r.source, r.destination]));
  // As a browser follows it: a fragment in the redirect wins over the one the visitor came with.
  const follow = (path: string, fragment: string) => (to[path]!.includes('#') ? to[path]! : to[path]! + fragment);
  expect(follow('/membership', '#join')).toBe('/#join');
  for (const id of ['#fellowship', '#grants', '#council', '#events']) expect(follow('/initiatives', id)).toBe(`/about${id}`);
});
