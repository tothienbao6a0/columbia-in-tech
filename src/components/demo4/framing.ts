/*
 * Every portrait framed alike: about the same size of face, near the same
 * height, everyone cut off along one line at the bottom.
 */
import faces from './faces.json';

/** A place's width for its height. */
export const ASPECT = 0.78;

const FACE = 0.34; // the face's height in the frame
const LINE = 0.42; // where its middle sits
const LOWEST = 0.65; // or as low as this, for a photo cropped close
const CLOSEST = 1.6; // past this a small photo goes soft

/** The middle of the face, its height and where the body ends. */
type Measured = [x: number, y: number, height: number, floor: number];
const known = faces as unknown as Record<string, Measured>;

const nameOf = (photo: string) => photo.replace(/^.*\/|\.\w+$/g, '');
export const measured = (photo: string) => nameOf(photo) in known;
/** The person without their background; the photo itself until someone runs `bake/`. */
export const cutOut = (photo: string) => (measured(photo) ? `/demo-4/${nameOf(photo)}.webp` : photo);

export type Frame = { size: number; left: number; top: number };

/** A square picture in the frame, all in fractions of the frame's height. */
export function frame(photo: string): Frame {
  const [x, y, height, floor] = known[nameOf(photo)] ?? [0.5, 0.45, 0.4, 1];
  const size = Math.max(Math.min(FACE / height, CLOSEST), (1 - LOWEST) / (floor - y), ASPECT);
  const top = Math.max(LINE - y * size, 1 - floor * size); // the body always reaches the bottom
  return { size, left: Math.min(0, Math.max(ASPECT - size, ASPECT / 2 - x * size)), top };
}
