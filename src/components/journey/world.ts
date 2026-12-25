/*
 * What About's flight goes through, for demo 3's engine: the campus, then demo
 * 3's own New York, mountains and bridge in the same air. No DOM.
 */
import { type Vec3, clamp, mix, smooth, wayAt } from '../demo3/flight';
import { LANDFALL, bridgeAt, cityAt, cloudAround, lightAt, rockiesAt, thingAt } from '../demo3/light';
import { CLOUDS } from '../demo3/shaders/clouds';
import { CITY, CITY_DEPTH, CITY_VERTEX } from '../demo3/shaders/city';
import { MOUNTAIN, MOUNTAIN_VERTEX } from '../demo3/shaders/mountains';
import { PICTURE } from '../demo3/shaders/picture';
import { CROSSING, SCREEN, type Moment, type Scene, type World } from '../demo3/sky';
import { STRIDE } from '../demo3/skyline';
import { campusMesh } from './campus';
import { altitudeAt, cameraHeight, dipAt } from './flight';
import { ringMesh } from './ring';
import { AIR, CAMPUS, RING, RING_VERTEX, ours, picture } from './shaders';

/** Where the light on the campus comes from: over our left shoulder, so that it rakes across Low's front. */
const EARLY = { bearing: -2.25, height: 0.42 };
const CAMPUS_SUN: Vec3 = [Math.sin(EARLY.bearing) * Math.cos(EARLY.height), Math.sin(EARLY.height), Math.cos(EARLY.bearing) * Math.cos(EARLY.height)];

/** Where Low's columns stand on the way: to the right of it, so that its dome goes by beside us. */
export function campusAt(aspect: number) {
  const wide = clamp((aspect - 0.46) / 1.14);
  return { x: mix(0.12, 1.5, wide), z: mix(-0.9, -1.75, wide) };
}
/** Sunlight above the air. */
const SUNWARD: Vec3 = [15, 14.2, 13];
/** The light at the bridge, and what becomes of it as we leave the air behind. */
function upHere(light: ReturnType<typeof lightAt>, day: number): ReturnType<typeof lightAt> {
  const out = smooth(7.1, 8.3, day);
  if (!out) return light;
  const to = (a: Vec3, b: Vec3) => a.map((x, i) => mix(x, b[i]!, out)) as Vec3;
  return {
    ...light,
    sunlight: to(light.sunlight, [9, 8.2, 7.2]),
    exposure: mix(light.exposure, 9, out),
    haze: mix(light.haze, 0.8, out),
    skyLow: to(light.skyLow, [1.05, 0.95, 1]),
    skyHigh: to(light.skyHigh, [0.95, 0.97, 1.05]),
    horizon: to(light.horizon, [0, 0, 0]),
    filter: mix(light.filter, 1, out),
    saturation: mix(light.saturation, 1.15, out),
  };
}

/** The last of the campus is behind us by now. */
const GONE = 0.6;
/** From here on the bridge is lost in the light below, and the ring comes out of it above. */
const ALOFT = 7.72;
/** Where the ring's framework crosses our way, and how far over us its deck stays. */
const RING_AT = { x: 11.2, z: wayAt(9) + 20.5 }, OVER = 2.2;
/** What the sun is to the ring: a little higher and further round than where it stands, as it is for the mountains, so that one side of each tower is lit. */
const RING_SUN: Vec3 = [0.78, 0.2, 0.593];
let ring: Float32Array | null = null;
/** Works the ring out. Called while the page loads, when nothing moves yet: later it would hold up a frame. */
export function prepare() {
  if (ring) return ring;
  const mesh = ringMesh(), high = cameraHeight(9) + OVER;
  for (let i = 1; i < mesh.length; i += STRIDE) mesh[i]! += high;
  return (ring = mesh);
}

export const JOURNEY: World = {
  ...CROSSING,
  name: 'about',
  shaders: {
    ...CROSSING.shaders,
    air: [SCREEN, AIR],
    picture: [SCREEN, picture(PICTURE)],
    clouds: [SCREEN, ours(CLOUDS)],
    city: [CITY_VERTEX, ours(CITY)],
    mountains: [MOUNTAIN_VERTEX, ours(MOUNTAIN)],
    campus: [CITY_VERTEX, CAMPUS],
    ring: [RING_VERTEX(CITY_VERTEX), RING],
    cityDepth: [CITY_VERTEX, CITY_DEPTH],
  },
  air: [160, 256],
  meshes: { ...CROSSING.meshes, campus: { build: campusMesh, sun: CAMPUS_SUN }, ring: { build: prepare, sun: RING_SUN } },
  ahead: ['mountains', 'ring'],
  at({ day, intro, camera }: Scene, aspect: number, drift: number): Moment {
    const around = cloudAround(day, intro, false), thing = day > ALOFT ? 2 : thingAt(day);
    // Where things stand on the way west; while nobody scrolls the air carries us a little, and they with it.
    const carried = Math.max(0, drift - 0.8), city = cityAt(day, aspect), z = wayAt(day) + city.ahead + carried, span = bridgeAt(day, aspect, false);
    const altitude = altitudeAt(day);
    const low = campusAt(aspect), here = day < GONE, up = day > ALOFT;
    return {
      light: upHere(lightAt(day, camera), day), around, thing, land: LANDFALL + carried, bridge: span,
      glow: [0.98, 0.9, 0.86].map((x) => x * around.white * 1.25) as Vec3,
      shown: up ? smooth(ALOFT, ALOFT + 0.3, day) : thing === 2 ? city.shown : thing === 3 ? rockiesAt(day, false) : 1 - smooth(7.35, ALOFT, day),
      meshes: up ? [{ name: 'ring', x: RING_AT.x, z: RING_AT.z + carried }] : thing === 2 ? [...(here ? [{ name: 'campus', x: low.x, z: low.z + carried }] : []), { name: 'city', x: city.x, z }] : [],
      middle: thing === 2 ? city.ahead + 1 : Math.max(3, LANDFALL + 6 - camera.z),
      clearing: thing === 2 && !up ? [city.x + 1.5, z + 2, 11] : [0, 0, 0],
      more: {
        uAltitude: altitude, uDip: dipAt(altitude) - dipAt(2.2), uHigh: smooth(7.25, 7.75, day), uCloudy: 1 - smooth(7.5, 8.0, day),
        uLift: 34 * (1 - smooth(ALOFT - 0.25, 8.4, day)) ** 2, uSunward: SUNWARD, uRolled: 0.9 + (day - 7) * 0.05 + drift * 0.02,
        uCampus: here ? [low.x, low.z + carried + 0.2, 3.4] : [0, 0, 0],
      },
    };
  },
};
