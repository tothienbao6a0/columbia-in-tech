import { ASPECT, cutOut, frame } from './framing';

const pct = (n: number) => `${n * 100}%`;

/** One person, set in a place `ASPECT` wide for its height. */
export default function Cutout({ photo, lazy }: { photo: string; lazy?: boolean }) {
  const f = frame(photo);
  return (
    /* Cut to the size they are shown at. */
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={cutOut(photo)}
      alt=""
      draggable={false}
      loading={lazy ? 'lazy' : undefined}
      style={{ height: pct(f.size), left: pct(f.left / ASPECT), top: pct(f.top) }}
    />
  );
}
