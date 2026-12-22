import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSoundscape } from './sound';

/** An audio graph that only remembers what every gain was last told to be. */
function fakeAudio() {
  const gains: { gain: { value: number } }[] = [];
  const param = () => {
    const p: Record<string, unknown> = { value: 0 };
    for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[k] = (v: number) => ((p.value = v), p);
    p.cancelScheduledValues = () => p;
    return p as { value: number };
  };
  const node = (extra: object = {}) => ({ connect: (n: unknown) => n, disconnect() {}, start() {}, stop() {}, onended: null, ...extra });
  class Ctx {
    state = 'running';
    currentTime = 0;
    sampleRate = 100;
    destination = node();
    createGain() {
      const g = node({ gain: param() }) as unknown as { gain: { value: number } };
      gains.push(g);
      return g;
    }
    createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
    createBufferSource = () => node({ playbackRate: param() });
    createOscillator = () => node({ frequency: param(), detune: param() });
    createBiquadFilter = () => node({ frequency: param(), Q: param(), gain: param() });
    createStereoPanner = () => node({ pan: param() });
    createConvolver = () => node();
    createDynamicsCompressor = () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
    resume = async () => {};
    suspend = async () => {};
    close = async () => {};
  }
  return { gains, Ctx };
}

afterEach(() => vi.unstubAllGlobals());

describe('the soundscape', () => {
  it('is heard once started even if the page never updates it (reduced motion draws one frame)', async () => {
    const { gains, Ctx } = fakeAudio();
    vi.stubGlobal('window', { AudioContext: Ctx, setInterval: () => 1, setTimeout: () => 1 });
    vi.stubGlobal('AudioBufferSourceNode', class {});
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} });
    const s = createSoundscape({ zone: 'square', offset: 0, s: 0, moving: 0, time: 0 });
    // Everything built before the mix is applied is a channel at 0; after start the square's layers are up.
    await s.start();
    expect(s.playing).toBe(true);
    // Channels, in build order after master and space: input, dry, wet for birds first.
    const birds = gains[2];
    expect(birds.gain.value).toBeGreaterThan(0.3);
    s.dispose();
  });
});
