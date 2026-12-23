/*
 * How sharp a picture this machine can keep up with. Fed the time each frame
 * took, it lowers the resolution a step when frames come late. If that does
 * not help (a screen or a battery saver that holds to 30 frames), the picture
 * goes back to being sharp and stays so.
 */
const FRAMES = 45, LATE = 1 / 48, STEP = 0.8, LEAST = 0.5;

export class Thrift {
  /** What to multiply the resolution by. */
  level = 1;
  private times: number[] = [];
  private before = 0;
  private done = false;

  /** Seconds the last frame took. */
  feed(dt: number) {
    // A long gap is a hidden tab or the page loading, not a slow picture.
    if (this.done || dt <= 0 || dt > 0.09) return;
    this.times.push(dt);
    if (this.times.length < FRAMES) return;
    const usual = this.times.sort((a, b) => a - b)[FRAMES >> 1]!;
    this.times = [];
    if (this.before && usual > this.before * 0.93) {
      this.level = Math.min(1, this.level / STEP);
      this.done = true;
    } else if (usual > LATE && this.level * STEP >= LEAST) {
      this.level *= STEP;
      this.before = usual;
    } else this.before = 0;
  }
}
