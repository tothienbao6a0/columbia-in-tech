/*
 * The party, alive: the plan's roof standing in demo 1's New York after dark,
 * drawn through the same toon light and ink as the footer. Loaded by
 * Gathering.tsx over a still of itself; draws only while it is on screen.
 */
import { INK_LAYER } from '../walk/ink';
import { mulberry32 } from '../walk/kit';
import { WHO, pickAppearance, type Appearance } from '../walk/person';
import { buildParts, type PropFrame } from '../walk/render';
import { createRenderer, createWorld, streetSun } from '../walk/scene';
import { K, R, onLoop, type Vec3 } from '../walk/world';
import { createCrowd, type Member } from './crowd';
import { LOOKS } from './looks';
import { BAR, DECK, LION, guests, parts, seat } from './plan';
import { VIEWS, type Shape, fovFor } from './view';

/** Where the building stands, and how the roof is turned. */
const SITE = { s: 0, offset: 46, turn: 0 };

export type Party = { pause(on: boolean): void; end(): void };

/** Mount the party into `host`, fading in on its first frame; `slugs` are the people on the list. Null without WebGL: the still stays. */
export async function mountParty(host: HTMLElement, slugs: readonly string[], shape: Shape): Promise<Party | null> {
  const THREE = await import('three');
  const small = shape === 'tall' && innerWidth < 768, view = VIEWS[shape];
  const pixel = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
  const renderer = createRenderer(THREE, pixel);
  if (!renderer) return null;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: '0', transition: 'opacity 700ms ease', pointerEvents: 'none' });
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const world = await createWorld(THREE, renderer, { small, night: true });

  const f = onLoop(SITE.s * K, SITE.offset), V = (v: readonly number[]) => new THREE.Vector3(v[0], v[1], v[2]);
  const y = V(f.dir), z = V(onLoop(SITE.s * K, SITE.offset + 5).dir).sub(y);
  z.addScaledVector(y, -z.dot(y)).normalize().applyAxisAngle(y, SITE.turn);
  const x = new THREE.Vector3().crossVectors(y, z), o = y.clone().multiplyScalar(R + DECK.up);
  const frame: PropFrame = { origin: o.toArray() as Vec3, x: x.toArray() as Vec3, y: y.toArray() as Vec3, z: z.toArray() as Vec3 };
  const F = new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
  const at = (X: number, Y: number, Z: number) => new THREE.Vector3(-X, Y, Z).applyMatrix4(F);

  // The roof's own stone is cooler and darker than the street's, so that people are what is bright on it.
  const own = { paving: new THREE.Color('#8891a3'), granite: new THREE.Color('#808a9c'), asphalt: new THREE.Color('#4b5a6e'), limestone: new THREE.Color('#c9bfb4'), columbia: new THREE.Color('#79b4e0') };
  const deck = buildParts(THREE, parts.map((part) => ({ frame, part })), { ...world.tones, ...own }, world.ramp);
  deck.group.traverse((m) => m.layers.enable(INK_LAYER));
  world.scene.add(deck.group);

  // ── The guests
  const r = mulberry32(5), who = Object.values(WHO) as Partial<Appearance>[], listed = new Map(seat(slugs, view).map((p) => [p.at, p.slug]));
  const crowd = createCrowd(THREE, world, guests.map((g, i): Member => {
    const slug = listed.get(i), own = pickAppearance(r, { hands: false, back: false }), look: Partial<Appearance> = slug ? { bottom: 'trousers', long: false, ...LOOKS[slug] } : { ...who[(i * 5) % who.length] };
    if (!slug && (look.top ?? own.top) === 'coat') look.top = i % 3 ? 'blazer' : 'shirt'; // it is a warm night
    if ((look.hairStyle ?? own.hairStyle) === 'beanie') look.hairStyle = 'crop';
    return { at: new THREE.Matrix4().makeRotationY(-g.face).setPosition(-g.x, 0.02, g.z).premultiply(F), look: { ...own, ...look }, seed: r() * 40, sit: g.sit, talk: g.talk, glass: g.glass, lean: g.lean };
  }));

  // ── The light: one warm lamp high over the deck, and the moon
  const lamp = new THREE.SpotLight(0xffcf9a, 4, 0, 0.66, 1, 0);
  lamp.position.copy(at(-6, 20, -7));
  lamp.target.position.copy(at(0, 0, 1));
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(4096, 4096);
  lamp.shadow.camera.near = 5;
  lamp.shadow.camera.far = 60;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.intensity = 0.62;
  world.scene.add(lamp, lamp.target);
  // The bar has its own.
  const bar = new THREE.PointLight(0xffb870, 2.2, 7, 0.6);
  bar.position.copy(at(BAR.x, 2.3, BAR.z + 0.5));
  world.scene.add(bar);

  const camera = new THREE.PerspectiveCamera(view.fov, 1, 0.5, 700);
  camera.position.copy(at(...view.eye));
  camera.up.copy(y);
  camera.lookAt(at(...view.look));
  world.aimSun(streetSun(frame.y, frame.z, x.clone().negate().toArray() as Vec3), o, y);
  world.fog.near = 45;
  world.fog.far = 190;
  world.inkPass.setSkyAlpha(1);

  const lionFwd = new THREE.Vector3(Math.sin(-LION.face), 0, Math.cos(-LION.face)).transformDirection(F), lionAt = at(LION.x, 0.02, LION.z);
  let raf = 0, last = 0, clock = 0, seen = false, shown = false, paused = false, gone = false;
  const draw = (dt: number) => {
    clock += dt;
    crowd.update(clock);
    world.lion.update({ travel: 0, time: clock, dt } as Parameters<typeof world.lion.update>[0]);
    world.placeLion(lionAt, lionFwd, y, 0);
    world.life.update(clock, dt, f.dir, frame.z);
    world.soul.update(clock, dt, f.dir);
    world.frameSky(clock, dt, camera, y);
    world.render(camera);
    if (shown) return;
    shown = true;
    canvas.style.opacity = '1';
  };
  const tick = (now: number) => {
    raf = 0;
    draw(last ? Math.min(0.05, (now - last) / 1000) : 0);
    last = now;
    go();
  };
  const go = () => {
    if (!raf && !gone && seen && !document.hidden && !(paused && shown)) raf = requestAnimationFrame(tick);
  };
  const halt = () => {
    cancelAnimationFrame(raf);
    raf = last = 0;
    go();
  };
  const size = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    world.setSize(w, h, pixel);
    camera.aspect = w / h;
    camera.fov = fovFor(view, camera.aspect);
    camera.updateProjectionMatrix();
    if (shown) draw(0); // a canvas that changes size is blank until it is drawn again
  };
  size();
  const ro = new ResizeObserver(size), io = new IntersectionObserver((e) => {
    seen = e[e.length - 1]!.isIntersecting;
    halt();
  });
  ro.observe(host);
  io.observe(host);
  document.addEventListener('visibilitychange', halt);
  if (process.env.NODE_ENV === 'development') Object.assign(window, { __roof: { world, camera, canvas, draw, ready: true } });
  return {
    pause(on) {
      paused = on;
      halt();
    },
    end() {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', halt);
      deck.dispose();
      crowd.dispose();
      lamp.dispose();
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
