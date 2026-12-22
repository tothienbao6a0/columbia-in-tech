/*
 * The footer's view of the Flatiron, alive: the hero's world (scene.ts) from a held
 * pose (still.ts FOOTER_VIEW), with the people, traffic, birds and the lion
 * on its rounds going on in it. Loaded only when the footer comes near
 * (FooterWorld.tsx); draws only while it is on screen and the tab is shown.
 */
import { RULES, createGame } from './game';
import { NOTHING, createProwl, poseOf, stepProwl } from './prowl';
import { HUB, TOUR } from './layout';
import { createRenderer, createWorld, streetSun } from './scene';
import { HORIZON_ALT, LANDINGS, fogAt, landingPose } from './stage';
import { FOOTER_VIEW, heldPose, type HeldView } from './still';
import { R, onLoop } from './world';

/** Mount the live view into `host` (positioned), fading in over what is there on its first frame. Returns the teardown. */
export async function mountFooterWorld(host: HTMLElement): Promise<() => void> {
  const THREE = await import('three');
  const small = window.matchMedia('(max-width: 767px)').matches;
  const pixel = Math.min(window.devicePixelRatio || 1, 1.5);
  const renderer = createRenderer(THREE, pixel);
  if (!renderer) return () => {}; // No WebGL: the still stays.
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', inset: '0', display: 'block', width: '100%', height: '100%', opacity: '0', transition: 'opacity 900ms ease' });
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const world = await createWorld(THREE, renderer, { small });
  const camera = new THREE.PerspectiveCamera(FOOTER_VIEW.fov, 1, 0.1, 700);
  const up = new THREE.Vector3();
  const hold = (v: HeldView) => {
    const pose = heldPose(v);
    camera.position.set(...pose.pos);
    camera.up.set(...pose.up);
    camera.lookAt(...pose.look);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    up.set(...pose.up);
    const alt = camera.position.length() - R;
    const fg = fogAt(alt);
    world.fog.near = fg.near;
    world.fog.far = fg.far;
    world.horizon.group.visible = alt < HORIZON_ALT;
    world.aimSun(streetSun(pose.up, pose.fwd, pose.right), new THREE.Vector3(...pose.ground), up);
  };
  hold(FOOTER_VIEW);
  world.inkPass.setSkyAlpha(1);

  // The lion starts where the hero opens, by the square, already on its rounds.
  const start = landingPose(LANDINGS[0]);
  const tourDirs = TOUR.map((l) => onLoop(l.s, l.offset).dir);
  const hubDir = onLoop(HUB.s, HUB.offset).dir;
  const game = createGame(start.pos, start.heading, TOUR.length);
  game.idleFor = RULES.idle;
  const prowl = createProwl(), rounds = { letters: tourDirs, hub: hubDir }, land = { terrain: world.terrain, ready: false, streets: world.streetBlocked }; // it never climbs here
  const lionUp = new THREE.Vector3(), lionFwd = new THREE.Vector3(), lionPos = new THREE.Vector3();

  const resize = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    world.setSize(w, h, pixel);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(() => {
    resize();
    loop();
  });
  ro.observe(host);

  let clock = 0, last = 0, raf = 0, visible = false, shown = false, disposed = false;
  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    stepProwl(prowl, game, NOTHING, 0, land, rounds, dt);
    lionUp.set(...game.pos);
    lionFwd.set(...game.heading);
    lionPos.copy(lionUp).multiplyScalar(R);
    world.lion.update({ travel: game.travel, ...poseOf(prowl, game), carrying: game.carrying >= 0, time: clock, dt });
    world.placeLion(lionPos, lionFwd, lionUp, 0);
    world.life.update(clock, dt, game.pos, game.heading);
    world.soul.update(clock, dt, game.pos);
    world.frameSky(clock, dt, camera, up);
    world.render(camera);
    if (!shown) {
      shown = true;
      canvas.style.opacity = '1';
    }
    loop();
  };
  const loop = () => {
    if (raf || disposed || !visible || document.visibilityState !== 'visible') return;
    raf = requestAnimationFrame(frame);
  };
  const io = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting; // the latest, if several changes queued
    last = 0; // no catch-up jump after a pause
    loop();
  });
  io.observe(host);
  const onVis = () => {
    last = 0;
    loop();
  };
  document.addEventListener('visibilitychange', onVis);

  // Development only: re-frame the view live (to compose it, or re-shoot the still: __walk.capture on the hero).
  if (process.env.NODE_ENV === 'development') Object.assign(window, { __footer: { camera, world, view: (v: HeldView) => (hold(v), loop()) } });

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    world.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
