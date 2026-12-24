/*
 * About's flight, drawn: demo 1's planet (walk/scene.ts) with the campus at a
 * pole and a ship over it, seen from wherever flight.ts puts the camera. Journey.tsx
 * loads this over the pictures and asks for each frame; nothing here listens to the page.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER } from '../walk/ink';
import { mulberry32, sphere, type Part, type Tone } from '../walk/kit';
import { pickAppearance } from '../walk/person';
import { planeTree, bench, lampPost } from '../walk/props/street';
import { buildParts, type CanopyPart, type PlacedPart, type PropFrame } from '../walk/render';
import { createRenderer, createWorld, streetSun } from '../walk/scene';
import { HORIZON_ALT, fogAt } from '../walk/stage';
import { R, norm, type Vec3 } from '../walk/world';
import { createCrowd } from '../roof/crowd';
import { PLANTED, campus } from './campus';
import { CAMPUS, type Pose, SHIP, type Site, axes, clamp, inSite, isCleared, lensFor, poseAt, shiftFor, smooth, spaceAt } from './flight';
import { LION, LOTS, TABLE, placeIn, table } from './people';
import { CREW, TUGS, ship, suit, tug } from './ship';

const DUSK = { top: '#2f6fae', horizon: '#8cc1de' }, NIGHT = { top: '#060a1c', horizon: '#101b3d' };
const on = (site: Site, x: number, y: number, z: number, turn = 0, scale = 1): PropFrame => {
  const c = Math.cos(turn), s = Math.sin(turn), mix = (a: number, b: number) => [0, 1, 2].map((i) => site.x[i]! * a + site.z[i]! * b) as Vec3;
  return { origin: inSite(site, x, y, z), x: mix(c, -s), y: site.y, z: mix(s, c), scale };
};

export type Flight = { size(w: number, h: number): void; draw(s: number, dt: number, lean: readonly [number, number], pose?: Pose): void; canvas: HTMLCanvasElement; end(): void };

/** The world, ready to draw into its own canvas. Null without WebGL. */
export async function createFlight(small: boolean): Promise<Flight | null> {
  const THREE = await import('three');
  const pixel = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
  const renderer = createRenderer(THREE, pixel);
  if (!renderer) return null;
  const world = await createWorld(THREE, renderer, { small, replan: { name: 'campus', keep: (p) => !isCleared(p.frame.origin) } });
  const { scene, tones, ramp } = world, V = new THREE.Vector3();
  const matrixOf = (f: PropFrame, k = 1) => new THREE.Matrix4().makeBasis(V.set(...f.x).clone(), V.set(...f.y).clone(), V.set(...f.z).clone()).scale(new THREE.Vector3(k, k, k)).setPosition(...f.origin);
  const made: { dispose(): void }[] = [];
  const put = (placed: readonly PlacedPart[], own: Partial<Record<Tone, string>> = {}, inked = true) => {
    const paint = Object.fromEntries(Object.entries(own).map(([k, v]) => [k, new THREE.Color(v)]));
    const built = buildParts(THREE, placed, { ...tones, ...paint }, ramp);
    if (inked) built.group.traverse((o) => o.layers.enable(INK_LAYER));
    scene.add(built.group);
    made.push(built);
    return built.group;
  };
  const all = (frame: PropFrame, parts: readonly (Part | CanopyPart)[]): PlacedPart[] => parts.map((part) => ({ frame, part }));

  // ── The campus, and what grows and stands on it
  const props = { tree: (i: number) => planeTree(i + 3).parts, lamp: () => lampPost().parts, bench: () => bench().parts };
  const lowStone = { limestone: '#efe3cc', cream: '#f8efdc', granite: '#c3bfb6', brick: '#a5624e', brownstone: '#a8705c', paving: '#ddd3c0', copper: '#7fb3a0' };
  const lowGroup = put([
    ...all(on(CAMPUS, 0, 0, 0, 0, CAMPUS.scale), campus),
    ...PLANTED.flatMap((p, i) => all(on(CAMPUS, ...p.at, p.turn ?? i * 1.7, (p.size ?? 1) * (p.prop === 'tree' ? 0.8 : 1)), props[p.prop](i))),
  ], lowStone);
  const tableGroup = put(all(on(TABLE, 0, 0, 0), table));

  // ── The people
  const r = mulberry32(29);
  const lots = LOTS.map((lot) => ({
    ...lot,
    crowd: createCrowd(THREE, world, lot.people.map((p) => {
      const look = pickAppearance(r, { hands: false, back: false });
      if (look.hairStyle === 'beanie') look.hairStyle = 'crop';
      if (look.top === 'coat') look.top = 'sweater';
      if (p.sit && look.top === 'dress') look.top = 'shirt';
      return { at: matrixOf(on(p.site, p.x, p.y, p.z, p.face)), look, seed: r() * 40, sit: p.sit, talk: p.talk, glass: p.glass };
    })),
  }));

  // ── The ship, her crew, the tugs, a torch or two
  const hull = { cream: '#f3efe6', granite: '#b9c0cb', limestone: '#e4dccb', slate: '#43597d', iron: '#3a4456', glass: '#2c4a73', columbia: '#8fc4ea', copper: '#e0a94f', red: '#d9704f', bronze: '#d6a45c' };
  const yard = new THREE.Group(), shipFrame = on(SHIP, 0, 0, 0), shipM = matrixOf(shipFrame);
  yard.add(put(all(shipFrame, ship), hull));
  scene.add(yard);
  const FLAT: PropFrame = { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const loose = (parts: readonly Part[]) => {
    const g = put(all(FLAT, parts), hull);
    g.matrixAutoUpdate = false;
    yard.add(g);
    return g;
  };
  const crew = CREW.map((c) => ({ ...c, body: loose(suit) })), tugs = TUGS.map((t) => ({ ...t, body: loose(tug) }));
  const spark = new THREE.MeshBasicMaterial({ color: '#dff1ff', fog: false }), dot = new THREE.IcosahedronGeometry(0.2, 1);
  made.push(spark, dot);
  const torches = CREW.filter((c) => c.sparks).map((c) => {
    const m = new THREE.Mesh(dot, spark);
    const front = -Math.cos(c.turn), side = -Math.sin(c.turn);
    m.position.set(...inSite(SHIP, c.at[0] + side * 0.95, c.at[1] + 0.02, c.at[2] + front * 0.95));
    yard.add(m);
    return m;
  });

  // ── Clouds under way round the planet, the air it keeps, the stars
  const puffs: PlacedPart[] = [];
  const end = norm(SHIP.origin);
  for (let i = 0; i < 30; i++) {
    const y = norm([r() * 2 - 1, (r() * 2 - 1) * 0.92, r() * 2 - 1]);
    if (y[0] * end[0] + y[1] * end[1] + y[2] * end[2] > 0.62) continue; // the ship has her own sky
    const x = norm([y[2], 0, -y[0]]), z: Vec3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const frame: PropFrame = { origin: y.map((v) => v * (R + 58 + r() * 16)) as Vec3, x, y, z }, n = 5 + Math.floor(r() * 4), long = 5 + r() * 5;
    for (let k = 0; k < n; k++) {
      const u = (k / (n - 1)) * 2 - 1, d = (1 - u * u * 0.7) * (4.4 + r() * 2.4);
      puffs.push({ frame, part: { ...sphere(u * long, -d * 0.18, (r() - 0.5) * 3.4, d, 'cream', 0.62), canopy: { centre: [0, -1, 0], radius: long + 2 } } });
    }
  }
  const clouds = put(puffs, { cream: '#ffffff' }, false);
  clouds.traverse((o) => (o.castShadow = o.receiveShadow = false));
  const airMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uOn: { value: 0 } },
    vertexShader: 'varying vec3 vN, vP; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float uOn; varying vec3 vN, vP; void main() { float g = max(0.0, dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vec3(0.36, 0.62, 0.95), uOn * (pow(g, 1.6) * 1.5)); }',
  });
  const airGeo = new THREE.SphereGeometry(R * 1.13, 96, 64), air = new THREE.Mesh(airGeo, airMat);
  const starGeo = new THREE.BufferGeometry(), at = new Float32Array(2600 * 3), bright = new Float32Array(2600 * 3);
  for (let i = 0; i < 2600; i++) {
    const h = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - h * h), b = 0.25 + 0.75 * r() ** 3;
    at.set([q * Math.cos(a) * 280, h * 280, q * Math.sin(a) * 280], i * 3);
    bright.set([b, b * 0.97, b * 0.92], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(bright, 3));
  const starMat = new THREE.PointsMaterial({ size: small ? 1.3 : 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(air, stars);
  made.push(airMat, airGeo, starGeo, starMat);

  // ── The day it is, and the night over it
  const sky = world.sky.uniforms, day = { top: sky.uTop.value.clone(), horizon: sky.uHorizon.value.clone(), cloud: sky.uCloud.value.clone(), shade: sky.uCloudShade.value.clone(), fog: world.fog.color.clone(), hemi: world.hemi.intensity };
  const tint = (c: { top: string; horizon: string }) => ({ top: new THREE.Color(c.top), horizon: new THREE.Color(c.horizon) }), dusk = tint(DUSK), dark = tint(NIGHT);
  // Clouds are weather: out there the painted ones go.
  const skyMat = world.sky.mesh.material as THREE_NS.ShaderMaterial, clear = { value: 1 };
  skyMat.uniforms.uWeather = clear;
  skyMat.fragmentShader = skyMat.fragmentShader.replace('uniform float uTime;', 'uniform float uTime, uWeather;').replace('float band =', 'float band = uWeather *').replace('float streak =', 'float streak = uWeather *');
  skyMat.needsUpdate = true;
  // A clearer morning than the footer's: on so much pale stone its low orange sun is too much.
  world.sun.color.set('#ffeed6');
  const shadow = world.sun.shadow.intensity;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 900), up = new THREE.Vector3(), ground = new THREE.Vector3(), lionAt = new THREE.Vector3(), lionTo = new THREE.Vector3(), lionUp = new THREE.Vector3();
  const spin = new THREE.Matrix4(), tip = new THREE.Matrix4(), nod = new THREE.Quaternion(), tilt = new THREE.Euler();
  world.inkPass.setSkyAlpha(1);
  let clock = 0;
  const draw = (s: number, dt: number, lean: readonly [number, number], { eye, turn, alt }: Pose = poseAt(s)) => {
    clock += dt;
    const { to } = axes(turn), space = spaceAt(s);
    camera.position.set(...eye);
    // A held camera breathes a little, and leans after the pointer.
    tilt.set(lean[1] + 0.004 * Math.sin(clock * 0.41), -lean[0] + 0.006 * Math.sin(clock * 0.29 + 1), 0);
    camera.quaternion.set(...turn).multiply(nod.setFromEuler(tilt));
    up.set(...norm(eye));

    // The sun is behind our left shoulder all the way, higher as we climb.
    const u = up.toArray() as Vec3, rise = to[0] * u[0] + to[1] * u[1] + to[2] * u[2];
    const flat = norm(to.map((v, i) => v - u[i]! * rise) as Vec3), right: Vec3 = [flat[1] * u[2] - flat[2] * u[1], flat[2] * u[0] - flat[0] * u[2], flat[0] * u[1] - flat[1] * u[0]];
    const low = streetSun(u, flat, right), high = clamp((alt - 12) / 90), sun = norm(low.map((v, i) => v + u[i]! * high * 1.1) as Vec3);
    ground.set(...eye).addScaledVector(V.set(...flat), 12 + Math.min(20, alt)).normalize().multiplyScalar(R + 2);
    world.aimSun(sun, ground, up);
    world.sun.shadow.intensity = shadow * (1 - smooth(26, 60, alt));

    const fog = fogAt(alt);
    world.fog.near = fog.near;
    world.fog.far = fog.far;
    world.horizon.group.visible = alt < HORIZON_ALT;
    // Up through a deeper blue: straight from the pale to the dark it would go grey.
    const deep = smooth(0, 0.5, space), out = smooth(0.35, 1, space);
    sky.uTop.value.copy(day.top).lerp(dusk.top, deep).lerp(dark.top, out);
    sky.uHorizon.value.copy(day.horizon).lerp(dusk.horizon, deep).lerp(dark.horizon, out);
    sky.uCloud.value.copy(day.cloud).lerp(dark.horizon, space);
    sky.uCloudShade.value.copy(day.shade).lerp(dark.top, space);
    world.fog.color.copy(day.fog).lerp(dark.horizon, space * 0.8);
    clear.value = 1 - smooth(0, 0.6, space);
    starMat.opacity = out;
    airMat.uniforms.uOn!.value = space;
    stars.position.copy(camera.position);
    clouds.rotation.y = clock * 0.004;

    lowGroup.visible = s < 5.95;
    tableGroup.visible = s > 1.2 && s < 4.4;
    for (const lot of lots) if ((lot.crowd.group.visible = s > lot.from && s < lot.to)) lot.crowd.update(clock);
    yard.visible = s > 5.95;
    if (yard.visible) {
      crew.forEach((c, i) => {
        const q = clock * 0.5 + i * 2.1;
        c.body.matrix.copy(shipM).multiply(spin.makeTranslation(c.at[0] + 0.12 * Math.sin(q), c.at[1] + 0.16 * Math.sin(q * 0.8), c.at[2] + 0.1 * Math.cos(q))).multiply(tip.makeRotationY(c.turn + 0.12 * Math.sin(q * 0.6))).multiply(tip.makeRotationX(c.tip + 0.08 * Math.sin(q * 0.7)));
        c.body.matrixWorldNeedsUpdate = true;
      });
      for (const t of tugs) {
        const a = t.from + (clock / t.every) * Math.PI * 2;
        t.body.matrix.copy(shipM).multiply(spin.makeTranslation(t.at[0] + t.rx * Math.cos(a), t.at[1] + t.bob * Math.sin(a * 2), t.at[2] + t.rz * Math.sin(a))).multiply(tip.makeRotationY(-Math.atan2(t.rz * Math.cos(a), -t.rx * Math.sin(a))));
        t.body.matrixWorldNeedsUpdate = true;
      }
      torches.forEach((m, i) => {
        const work = Math.sin(clock * 0.7 + i * 2.4) > -0.35, k = work ? 0.6 + 0.9 * Math.abs(Math.sin(clock * 23 + i) * Math.sin(clock * 37.7)) : 0.001;
        m.scale.setScalar(k);
      });
    }

    const here = LION.filter((l) => s >= l.from).pop()!, stand = on(here.site, here.x, here.y, here.z, here.face);
    world.lion.update({ travel: 0, time: clock, dt } as Parameters<typeof world.lion.update>[0]);
    world.placeLion(lionAt.set(...placeIn(here)), lionTo.set(...stand.z), lionUp.set(...stand.y), 0);
    world.life.update(clock, dt, norm(ground.toArray() as Vec3), flat);
    world.soul.update(clock, dt, norm(ground.toArray() as Vec3));
    world.frameSky(clock, dt, camera, up);
    // The sky is painted to the window, not to the ground: looking down from up here there would be none of its blue.
    sky.uUp.value.set(0, 1, 0).applyQuaternion(camera.quaternion).addScaledVector(V.set(...to), 0.16).normalize();
    world.render(camera);
  };
  return {
    canvas: renderer.domElement,
    draw,
    size(w, h) {
      world.setSize(w, h, pixel);
      camera.aspect = w / h;
      camera.fov = lensFor(camera.aspect);
      const [x, y] = shiftFor(camera.aspect);
      camera.setViewOffset(w, h, -x * w, -y * h, w, h);
    },
    end() {
      for (const lot of lots) lot.crowd.dispose();
      for (const m of made) m.dispose();
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
