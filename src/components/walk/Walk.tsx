'use client';

/*
 * The two cities: the hero's world. A tiny planet that is
 * half New York and half San Francisco, seen from eye level the way Abeto's
 * Messenger is: the square under the Flatiron, down Broadway to the water,
 * along the Embarcadero, up past the painted ladies and back, side streets
 * off both, and the town over the rest of the planet. A lion has the run of it:
 * sprint, pounce, climb anything and leap off it, bounce, roar, knock things
 * flying (toys.ts). Nothing counts any of it. With no one steering it does its
 * rounds from the Flatiron.
 * The hero opens on the planet as an orb under the headline (stage.ts).
 *
 * Pure, tested: world.ts (street plan), layout.ts (what stands where),
 * kit.ts + props/ (the props), game.ts (its rounds), prowl.ts (the lion you
 * play: run.ts + climb.ts), toys.ts (what it plays with), cables.ts (the
 * bridges), render.ts (matrices). Look:
 * toon shading (render.ts), ink lines (ink.ts), painted sky and ground
 * (sky.ts). This file sets up light and camera, reads input, runs the loop.
 */
import { HORIZON_ALT, OPENING, STAGE, diveMix, easeOutBack, fogAt, landingFor, landingPose, lerpLog, orbLife, orbitDistance, orbitS, sunToward, type Stage } from './stage';
import { keyAction } from './controls';
import { ARM, CAM, FEEL, MEET, PORTRAIT, SCALE, bankStep, chaseRig, clearance, createArm, createPerch, BREATH, LINE, LINES, breathAt, pickCheek, pickLine, turnToHold, fadeShake, hangFor, soarRig, knockArm, lagAt, meetAt, perchRig, shakeAt, stepArm, swayAt, tallness, tempoAt, yawRate } from './camera';
import { NOTHING, createProwl, poseOf, stepProwl, type Command, type Ground } from './prowl';
import { stepFlow } from './flow';
import { QUIET, SHOCK, carries, passed, slam, type Shock } from './roar';
import { liftAt, stepHydrants, stepToys, type Hydrant, type Knock, type Player, type Plop } from './toys';
import { edgeFor } from './fx-motion';
import { overWater } from './ground';
import { WATER, bigSplash, pawSplash, printSize } from './water';
import { signedAngle, tangent } from './navigation';
import Hud, { type Verb } from './Hud';
import { ROAR } from './lion-motion';
import type { Span } from './terrain';
import { useCallback, useEffect, useRef, useState } from 'react';
import { heroGame } from '@/data/site';
import { RULES, createGame } from './game';
import { nearAt } from './cull';
import { entranceStep } from './loading';
import type { Extra, Feel, Play } from './play/play';
import SoundToggle from './SoundToggle';
import type { SoundState, Soundscape } from './sound';
import { K, R, loopGap, onEquator, onLoop, toStreet, zoneAt, type Vec3 } from './world';

export const CONVERGE_EVENT = 'cit:converge';

/** Touch steering, CSS pixels from where the thumb came down: full lock, and how far out it sprints or (pulled back) brakes. */
const STICK = { lock: 70, sprint: 58, brake: 46 } as const;
const REVEAL_SECONDS = 1.2;

export default function Walk({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<Soundscape | null>(null);
  const makeSound = useRef<(() => Soundscape) | null>(null); // comes with the world; the button shows after it
  const getSound = useCallback(() => (soundRef.current ??= makeSound.current!()), []);
  const [ready, setReady] = useState(false);
  const [stageView, setStageView] = useState<Stage>('orb');
  const [hasOrb, setHasOrb] = useState(false);
  const leaveRef = useRef<() => void>(() => {});
  const [keysLeft, setKeysLeft] = useState<readonly Verb[]>([]);
  const [touch, setTouch] = useState(false);
  const playRef = useRef({ leap(_down: boolean) {}, roar(_down: boolean) {}, act(_down: boolean) {} });

  useEffect(() => {
    const host = hostRef.current!;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      // The world's modules come after the page: laying out the city as they load is work the headline should not wait for.
      const [THREE, { createRenderer, createWorld, streetSun }, { HUB, TOUR }, { createSoundscape }] = await Promise.all([import('three'), import('./scene'), import('./layout'), import('./sound')]);
      if (disposed) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const small = window.matchMedia('(max-width: 767px)').matches;

      const pixel = Math.min(window.devicePixelRatio || 1, 1.5); // 4× MSAA at 2× cost more than it showed
      const renderer = createRenderer(THREE, pixel);
      if (!renderer) return; // No WebGL: the headline stands on the paper alone.
      const canvas = renderer.domElement;
      Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', opacity: '0', touchAction: 'pan-y' });
      canvas.style.transition = 'opacity 900ms ease';
      host.appendChild(canvas);

      // The world (scene.ts): light, ground, sky, props, life, the lion, the ink pass.
      const world = await createWorld(THREE, renderer, { small });
      if (disposed) {
        world.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
        return;
      }
      const { scene, fog, sky, horizon, inkPass, streetBlocked, fx } = world;
      const camera = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 700);

      // Open on the seam between the cities, both on the rim of the orb (stage.ts OPENING).
      const start = landingPose(OPENING);
      // With no one steering, the lion does its rounds: out to each stop on the loop and home to the Flatiron.
      const tourDirs = TOUR.map((l) => onLoop(l.s, l.offset).dir);
      const hubDir = onLoop(HUB.s, HUB.offset).dir;
      const game = createGame(start.pos, start.heading, TOUR.length);
      game.idleFor = RULES.idle; // the lion is already on its rounds, so the orb turns from the start
      const rounds = { stops: tourDirs, hub: hubDir };
      // What stands in its way: everything the world draws, and the cars that drive by.
      const spans: Span[] = [], car: Span = { bottom: 0, top: 0, soft: true };
      const terrain = {
        count: 0,
        spansAt(dir: Vec3, margin = 0) {
          spans.length = 0;
          spans.push(...world.terrain.spansAt(dir, margin));
          const roof = world.life.carAt(dir, margin);
          if (roof) (car.top = roof), (car.soft = !fun || command.held), spans.push(car); // a roof springs him if he is still leaping; otherwise he rides it
          fun?.spansAt(dir, margin, spans);
          return world.play()?.cables.spansAt(dir, spans) ?? spans;
        },
      };
      const land: Ground = { terrain, ready: false, streets: streetBlocked };
      const prowl = createProwl(), body = prowl.body;
      const place = (): SoundState => {
        const st = toStreet(game.pos);
        return { zone: zoneAt(st.s), s: st.s, offset: st.offset, moving: game.moving, time: clock };
      };
      makeSound.current = () => createSoundscape(place());

      const unused = new Set<Verb>(['run', 'sprint', 'pounce', 'roar', 'greet', 'swipe', 'dodge']);
      let shownKeys = '';
      /** A key is worth a word once there is something to use it on. */
      const hinted = (v: Verb) => (v === 'greet' ? !!fun?.near() : v === 'swipe' || v === 'dodge' ? !!fun?.facing() : true);
      const showKeys = () => {
        const left = stage === 'play' ? [...unused].filter((v) => hinted(v)) : [], key = left.join();
        if (key !== shownKeys) (shownKeys = key), setKeysLeft(left);
      };

      // ── Sizing ─────────────────────────────────────────────────
      let redraw = () => {}; // the loop is defined below; resize may run before it exists
      let baseFov: number = CAM.fov; // set by resize (portrait widens it); before resize, which runs at once
      let fun: Play | null = null;
      const resize = () => {
        const w = host.clientWidth || 1, h = host.clientHeight || 1;
        world.setSize(w, h, pixel);
        camera.aspect = w / h;
        // Narrow screens keep a ~62° horizontal view (capped), so phones see the street, not just the lion.
        const hfov = 62 * (Math.PI / 180);
        baseFov = w >= h ? CAM.fov : Math.min(78, (2 * Math.atan(Math.tan(hfov / 2) / (w / h)) * 180) / Math.PI);
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
        // setSize clears the canvas; with reduced motion nothing else redraws it.
        if (reduced) redraw();
      };
      resize();
      const ro = new ResizeObserver(() => {
        resize();
        measureOrb();
      });
      ro.observe(host);

      // ── Input ──────────────────────────────────────────────────
      const keys = new Set<string>();
      // The world claims keys only while it has the visitor (controls.ts): at the top of the page, or once
      // they are playing. Space jumps there instead of scrolling; ArrowDown still leaves the hero.
      let engaged = false, heroVisible = true, leapPressed = false, leapHeld = false, roarPressed = false, roarHeld = false;
      const extra: Extra = { greet: false, swipe: false, dodge: false };
      const onScroll = () => {
        if (window.scrollY > 24) engaged = false;
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (stage !== 'play') return;
        if (e.key === 'Escape') {
          e.preventDefault();
          leave();
          return;
        }
        const t = e.target as HTMLElement | null;
        const act = keyAction(e.key, {
          engaged,
          atTop: window.scrollY <= 24,
          heroVisible,
          reduced,
          typing: !!t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName)),
          onButton: t?.tagName === 'BUTTON',
          modifier: e.metaKey || e.ctrlKey || e.altKey,
        });
        if (act.action === 'ignore') return;
        if (act.claim) e.preventDefault();
        if (act.engage) engaged = true;
        if (act.action === 'jump') return void leap(true, e.repeat);
        if (act.action === 'roar') return void roar(true, e.repeat);
        if (act.action === 'greet' || act.action === 'swipe' || act.action === 'dodge') return void (e.repeat || (extra[act.action] = true));
        keys.add(e.key.toLowerCase());
      };
      const leap = (down: boolean, repeat = false) => {
        if (down && !repeat) leapPressed = true;
        leapHeld = down;
      };
      const roar = (down: boolean, repeat = false) => {
        if (down && !repeat) roarPressed = true;
        roarHeld = down;
      };
      const letGo = () => {
        keys.clear();
        leapPressed = leapHeld = roarPressed = roarHeld = false;
        pointer = null;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === ' ') leap(false);
        if (e.key.toLowerCase() === 'e') roar(false);
        keys.delete(e.key.toLowerCase());
      };
      const onBlur = () => letGo();
      // One button on a touch screen: whoever is near is greeted, and otherwise it is a swipe.
      playRef.current = { leap, roar, act: (down) => void (down && (extra[fun?.near() || fun?.rider() ? 'greet' : 'swipe'] = true)) };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('scroll', onScroll, { passive: true });
      // A mouse steers by where it is held across the view; a thumb by how far it has moved from where it came down.
      let pointer: { id: number; thumb: boolean; x: number; y: number; x0: number; y0: number; since: number } | null = null;
      const onDown = (e: PointerEvent) => {
        if (reduced || stage !== 'play' || pointer) return;
        engaged = true;
        pointer = { id: e.pointerId, thumb: e.pointerType === 'touch', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, since: performance.now() };
        if (e.pointerType !== 'touch' && e.button === 0) extra.swipe = true; // a click is a blow; held, the mouse steers
        canvas.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (pointer?.id === e.pointerId) (pointer.x = e.clientX), (pointer.y = e.clientY);
      };
      const onUp = (e: PointerEvent) => {
        if (pointer?.id === e.pointerId) pointer = null;
      };
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      const command: Command = { ...NOTHING };
      /** What the visitor asks for this frame. */
      const readCommand = (): Command => {
        let forward = 0, turn = 0, sprint = keys.has('shift');
        if (keys.has('w') || keys.has('arrowup')) forward += 1;
        if (keys.has('s') || keys.has('arrowdown')) forward -= 1;
        if (keys.has('a') || keys.has('arrowleft')) turn += 1;
        if (keys.has('d') || keys.has('arrowright')) turn -= 1;
        if (pointer && (pointer.thumb || performance.now() - pointer.since > 260)) {
          // The camera looks the way the lion faces: steer by how far left or right you hold.
          forward = 1;
          if (pointer.thumb) {
            const dx = pointer.x - pointer.x0, dy = pointer.y - pointer.y0;
            turn = Math.max(-1, Math.min(1, -dx / STICK.lock));
            sprint = -dy > STICK.sprint || Math.abs(dx) > STICK.lock * 1.4;
            if (dy > STICK.brake && Math.abs(dx) < dy) forward = -1;
          } else {
            const box = canvas.getBoundingClientRect();
            turn = Math.max(-1, Math.min(1, -((pointer.x - box.left) / box.width - 0.5) * 3));
          }
        }
        Object.assign(command, { forward, turn, sprint, leap: leapPressed, held: leapHeld, roar: roarPressed, roarHeld });
        leapPressed = roarPressed = false;
        return command;
      };

      // ── Stages: the orb on the page, the dive in, play, the rise back out (stage.ts) ──
      const orbEl = host.closest<HTMLElement>('[data-intro]')?.querySelector<HTMLButtonElement>('[data-orb]') ?? null;
      // Without an orb to start from (or with reduced motion) the world is simply there, as before.
      let stage: Stage = orbEl && !reduced ? 'orb' : 'play';
      let stageT = stage === 'play' ? 1 : 0;
      const orb = { x: 0, y: 0, r: 0 };
      const measureOrb = () => {
        if (!orbEl) return;
        const a = orbEl.getBoundingClientRect(), b = host.getBoundingClientRect();
        Object.assign(orb, { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, r: a.width / 2 });
      };
      const setStage = (next: Stage) => {
        stage = next;
        const hero = host.closest<HTMLElement>('[data-intro]');
        if (hero && orbEl) hero.dataset.stage = next;
        // While you are in the world the site header steps aside (global.css): just the world and a ×.
        if (orbEl) document.documentElement.dataset.heroStage = next;
        setStageView(next);
        if (next !== 'play') letGo();
        if (next === 'orb') fun?.leave();
        // In the world a thumb steers; on the page it scrolls.
        canvas.style.touchAction = next === 'play' ? 'none' : 'pan-y';
        loop(true);
      };
      // The people he can greet and all there is to do to them (play/): fetched with the first dive, never for the page.
      let fetching = false;
      const bringPlay = async () => {
        if (fetching || fun) return;
        fetching = true;
        const { createPlay } = await import('./play/play');
        await new Promise((r) => setTimeout(r));
        if (disposed) return;
        const made = createPlay(THREE, world, terrain, seen, feel, { small, reduced });
        await Promise.race([renderer.compileAsync(made.group, camera, scene), new Promise((r) => setTimeout(r, 1500))]);
        if (disposed) return made.dispose();
        scene.add(made.group);
        fun = made;
        if (stage === 'dive' || stage === 'play') made.enter(game.pos, game.heading, stage === 'dive' && stageT < 0.7);
        else made.group.visible = false;
      };
      const enter = () => {
        if (stage !== 'orb' && stage !== 'rise') return;
        measureOrb();
        const from = toStreet(game.pos).s;
        swingFrom = swingTo = from;
        if (stage === 'orb') {
          // Land on a composed shot: the nearest landing (stage.ts). The globe turns there as the camera falls
          // (orbitS); the lion waits there a moment (STAGE.restSeconds), facing the place, until its rounds call or a key takes over.
          // (Caught mid-rise, the dive just falls back to where the lion is: a jump there would show.)
          const landing = landingFor(from), pose = landingPose(landing);
          game.pos = pose.pos;
          // Facing down the street, with room to run, not across it at the view.
          game.heading = tangent(pose.pos, onLoop(toStreet(pose.pos).s, 0).forward);
          void bringPlay();
          game.idleFor = RULES.idle - STAGE.diveSeconds - STAGE.restSeconds;
          game.speed01 = 0;
          if (game.nav) Object.assign(game.nav, { vel: 0, turnRate: 0, path: null, aim: null });
          Object.assign(prowl, createProwl(), { body: Object.assign(body, createProwl().body) });
          swingTo = landing.s * K;
          first = true; // the follow camera starts at the lion where it lands: in front of it, to be roared at
          fun?.enter(game.pos, game.heading, true);
          met = 0;
          roused = false;
          tookOver = Infinity;
        } else game.idleFor = RULES.idle; // the lion keeps walking as you arrive; any key takes over
        setStage('dive');
      };
      const leave = () => {
        if (stage !== 'play' && stage !== 'dive') return;
        measureOrb();
        engaged = false;
        setStage('rise');
        showKeys();
      };
      leaveRef.current = leave;
      const onOrb = (e: Event) => {
        e.preventDefault();
        enter();
      };
      orbEl?.addEventListener('click', onOrb);
      if (stage === 'play') setStageView('play');
      else setHasOrb(true);

      // ── Rise when "converge" lands ─────────────────────────────
      let clock = 0, last = performance.now(), raf = 0, revealed = false;
      let shown = -1; // seconds of the entrance played, from its first frame (loading.ts)
      const hero = host.closest<HTMLElement>('[data-intro]');
      const rise = () => {
        revealed = true;
        canvas.style.opacity = '1';
        // Only the orb flow stages the hero: with reduced motion the line and its Join button stay as they are.
        if (hero && orbEl && !reduced && !hero.dataset.stage) {
          // Before the first frame, so the play mark and the shadow never stand there without their planet.
          hero.style.setProperty('--orb-appear', '0');
          hero.dataset.stage = stage;
        }
        measureOrb();
        setReady(true);
        loop();
      };
      window.addEventListener(CONVERGE_EVENT, rise);
      const risen = () => !hero || reduced || hero.dataset.intro === 'done' || 'converged' in hero.dataset;
      if (risen()) queueMicrotask(rise);
      const watchDone = new MutationObserver(() => risen() && rise());
      if (hero) watchDone.observe(hero, { attributes: true, attributeFilter: ['data-intro', 'data-converged'] });
      let visible = true;
      const io = new IntersectionObserver(
        ([e]) => {
          visible = e.isIntersecting;
          // Keys steer only while most of the hero is on screen.
          heroVisible = e.intersectionRatio >= 0.5;
          if (!heroVisible) keys.clear();
          if (visible) loop(true);
        },
        { threshold: [0, 0.5] },
      );
      io.observe(host);
      const onVis = () => document.visibilityState === 'visible' && loop(true);
      document.addEventListener('visibilitychange', onVis);

      // ── Loop ───────────────────────────────────────────────────
      const up = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), pos = new THREE.Vector3();
      const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
      let first = true;
      let swingFrom = 0, swingTo = 0; // the dive's turn of the globe, s metres (stage.ts orbitS)
      const loopUp = new THREE.Vector3(), watched = new THREE.Vector3();
      let backEase: number = CAM.back, riseEase = 0;
      const perch = createPerch(), probe = new THREE.Vector3(), probeDir: Vec3 = [0, 0, 0];
      let roll = 0;
      // Development only (see __walk below): a held camera pose and a pending frame grab.
      let devPose: { pos: [number, number, number]; look: [number, number, number]; up: [number, number, number]; fov: number; sky: number } | null = null;
      let devGrab: ((url: string) => void) | null = null;
      let devCull = true;
      let climbLoaded = false;
      const shock: Shock = { ...QUIET };
      let answering = false; // are the parts drawn in the material that answers him (render.ts)?
      let bay = false, wade = 0, damp = 0, lap = 0; // is he over the bay; how deep his paws are in; wet prints still to leave; until the next ring round him standing
      const plops: Plop[] = [];
      let line = 0, calm = 0, hid = 0, pulled = 1, turned = 0, raised = 0; // the camera's place among the steel (camera.ts LINES), seconds the first has been clear and seconds it has not, how far it is pulled in, and how far round and up it has gone
      const heart: Vec3 = [0, 0, 0], tryAt: Vec3 = [0, 0, 0], wantAim = new THREE.Vector3(), toHim = new THREE.Vector3(), hinge = new THREE.Vector3();
      const player: Player = { dir: [0, 0, 1], alt: 0, v: [0, 0, 0], up: 0, landed: 0 }, knocks: Knock[] = [], bursts: Hydrant[] = [];
      const seenV = new THREE.Vector3();
      /** Could a spot on the street be on screen just now? Generous: things are only put back where they cannot. */
      const seen = (d: Vec3) => {
        const far = seenV.set(d[0], d[1], d[2]).multiplyScalar(R).distanceTo(camera.position);
        return far < 160 && seenV.project(camera).z < 1 && Math.abs(seenV.x) < 1.3 && Math.abs(seenV.y) < 1.4;
      };
      let flow = 0, stopped = 0, gust = 0, reply = -1; // a head of steam; the beat time holds on a hard landing; until the next gust; until he is answered
      const chase = { back: 0, up: 0, lookUp: 0, fov: 0 }, jolt = { x: 0, y: 0 };
      let shake = 0, chaseSpeed = 0, footed = [1, 1, 1, 1], skidPuff = 0;
      const view = new THREE.Vector3(), viewRight = new THREE.Vector3(), paw = new THREE.Vector3(), kick = new THREE.Vector3(), zero = new THREE.Vector3();
      let camAlt = 0;
      const view0 = new THREE.Vector3(), arm = createArm(), sprung = { dip: 0, lens: 0 };
      let sideOf = 1, swung = 0, lead = 0; // which way round it swings to look along a wall, how far it has, and how far into a turn it looks
      let roused = true; // has he roared at whoever is landing?
      let met = -1, tookOver = Infinity; // seconds since it met whoever landed (−1: not meeting anyone), and when they took the reins
      let burst = 0; // a moment's rush at the edge of the frame: a roar, a chained pounce
      let cheek = 0; // the side it comes round to for a roar: 1, -1, or 0 for no room beside him
      let chest = 0; // how far the camera has come round to see a roar coming
      let hung = 99, hangs = 0; // real seconds since he burst over a top, and how tall it was, 0..1
      const cue = (...a: Parameters<Soundscape['play']>) => soundRef.current?.play(...a);
      /** Where something on the street is heard from, −1 left to 1 right. */
      const panOf = (s: number, o: number) => {
        const d = onLoop(s, o).dir;
        return Math.max(-0.9, Math.min(0.9, ((d[0] * right.x + d[1] * right.y + d[2] * right.z) * R) / 12));
      };
      const feel: Feel = {
        shake: (k) => void (shake = Math.max(shake, reduced ? 0 : k)),
        stop: (s) => void (stopped = Math.max(stopped, reduced ? 0 : s)),
        knock: (a, down) => reduced || knockArm(arm, a, down),
        rush: (k) => void (burst = Math.max(burst, k)),
        cue(name, k, dir) {
          const st = dir && toStreet(dir);
          cue(name, k, st ? panOf(st.s, st.offset) : 0);
        },
      };
      const loopAxis = new THREE.Vector3(), orbitDir = new THREE.Vector3(), orbitUp = new THREE.Vector3(), diveDir = new THREE.Vector3(), diveLook = new THREE.Vector3();
      let lastText = '', lastAppeared = '';
      const loopFwd = new THREE.Vector3();
      // The sun: the street sun (scene.ts), or over the viewer's shoulder from orbit (sunToward in stage.ts).
      const streetSunDir: Vec3 = [0, 0, 0], viewDir: Vec3 = [0, 0, 0], viewUp: Vec3 = [0, 0, 0], sunDir: Vec3 = [0, 0, 0];
      const upV: Vec3 = [0, 0, 0], fwdV: Vec3 = [0, 0, 0], rightV: Vec3 = [0, 0, 0];
      let sunW = 1;
      const tilt = { x: 0, y: 0 }, tiltTo = { x: 0, y: 0 };
      // The globe leans toward the cursor while it is the orb.
      const onHover = (e: PointerEvent) => {
        if (stage !== 'orb' || !orb.r) return void Object.assign(tiltTo, { x: 0, y: 0 });
        const b = host.getBoundingClientRect();
        tiltTo.x = Math.max(-1, Math.min(1, (e.clientX - b.left - orb.x) / (orb.r * 3)));
        tiltTo.y = Math.max(-1, Math.min(1, (e.clientY - b.top - orb.y) / (orb.r * 3)));
      };
      window.addEventListener('pointermove', onHover, { passive: true });
      const lastFwd: [number, number, number] = [0, 0, 0];
      setTouch(window.matchMedia('(hover: none)').matches);

      const frameStep = (now: number) => {
        raf = 0;
        const real = Math.min(0.05, (now - last) / 1000), dt = real * tempoAt((hung += real), hangs) * ((stopped -= real) > 0 ? 0.08 : 1) * (fun?.tempo(real) ?? 1);
        shown = entranceStep(shown, now - last);
        last = now;
        clock += dt;
        const reveal = reduced ? 1 : Math.min(1, shown / REVEAL_SECONDS);
        const input = stage === 'play' ? readCommand() : NOTHING;
        const playing = stage === 'play';
        land.ready = world.terrainReady();
        const play = world.play();
        if (play && !land.lift) (land.lift = (p, alt) => liftAt(play.ground, p, alt)), (land.cables = play.cables);
        if (met >= 0) {
          if (playing) met += real;
          if (tookOver === Infinity && (input.forward || input.turn || input.leap)) tookOver = met;
          if (stage === 'rise' || (met > 0 && meetAt(met, tookOver) <= 0)) met = -1;
        }
        if (playing) {
          if (extra.greet && (fun?.near() || fun?.rider())) unused.delete('greet');
          if (extra.swipe) unused.delete('swipe');
          if (extra.dodge) unused.delete('dodge');
          fun?.before(prowl, game, command, extra, view, dt);
        }
        extra.greet = extra.swipe = extra.dodge = false;
        if (reveal > 0.2 && !reduced) stepProwl(prowl, game, input, flow, land, rounds, dt, playing);
        const climbable = land.ready && (prowl.played || body.alt > 0.3);
        if (stage === 'dive') {
          stageT = Math.min(1, stageT + dt / STAGE.diveSeconds);
          if (!roused && stageT > MEET.rouse) roused = prowl.due = true; // in the visitor's face as they land
          if (stageT >= 1) setStage('play');
        } else if (stage === 'rise') {
          stageT = Math.max(0, stageT - dt / STAGE.riseSeconds);
          if (stageT <= 0) {
            setStage('orb');
            orbEl?.focus({ preventScroll: true });
          }
        }

        up.set(...game.pos);
        fwd.set(...game.heading);
        right.crossVectors(fwd, up).normalize();
        pos.copy(up).multiplyScalar(R + body.alt);
        // In the bay his paws are under, and everything he throws up is water.
        bay = prowl.played && stage !== 'orb' && overWater(game.pos);
        const inWater = bay && !body.onWall && body.alt < WATER.touch;
        wade += ((inWater && !body.airborne ? WATER.wade : 0) - wade) * (1 - Math.exp(-WATER.ease * dt));
        const puff: typeof fx.puff = (at, normal, away, n, size, spread = 1) => (inWater ? world.water.spray(at, away, n + 2, 1.6 + 1.6 * size, 0.6 + 0.8 * spread, 0.7 + 0.4 * size) : fx.puff(at, normal, away, n, size, spread));
        // Lion stands at pos (on whatever it has climbed), facing its heading (its +z is forward).
        const speed = prowl.played ? Math.hypot(prowl.run.v, prowl.run.slip) : 0;
        world.lion.update({ travel: game.travel, ...poseOf(prowl, game), look: MEET.yaw - Math.PI * Math.sign(MEET.yaw), heed: met < 0 ? 0 : meetAt(met, tookOver), sleek: stage === 'orb' ? 0 : diveMix(stageT).fall, time: clock, dt, act: fun?.act });
        // Climbing: nose up the wall, belly to the stone. (A leap is the body's altitude, already in pos.)
        world.placeLion(wade > 0.002 ? hinge.copy(pos).addScaledVector(up, -wade) : pos, fwd, up, body.climbing, body.sideLean);

        flow = prowl.played ? stepFlow(flow, prowl.beats, speed, body.airborne || body.onWall, dt) : 0;
        if (playing) {
          if (input.forward || input.turn) unused.delete('run');
          if (input.sprint && input.forward) unused.delete('sprint');
          if (input.roar) unused.delete('roar');
        }

        // ── What it does to the street, and what that looks and sounds like ──
        const shakeStreet = (from: { reach: number; k: number }) => {
          const st = toStreet(game.pos);
          Object.assign(shock, { age: 0, s: st.s, o: st.offset, ...from });
        };
        if (shock.age >= 0 && (shock.age += dt) > shock.reach / SHOCK.speed + SHOCK.brace) shock.age = -1;
        const call = world.parts.call;
        if (call.uCall.value.w >= 0 && (call.uCall.value.w += dt) > 8) call.uCall.value.w = -1;
        if (prowl.roars) {
          const { power } = prowl, out = carries(power);
          shakeStreet(out);
          cue('roar', power);
          call.uCall.value.set(up.x * R, up.y * R, up.z * R, 0);
          call.uCallReach.value = out.reach * 2.5;
          for (const wait of [0, 0.1, 0.2, ...(power > 0.8 ? [0.32, 0.46] : [])]) fx.ring(pos, up, 36 + 16 * power, 0.7 + 0.2 * power, wait);
          burst = 1;
          knockArm(arm, 1.4 + power, 90 + 40 * power);
          puff(pos, up, zero, 14, 1.2 + 0.4 * power, 5);
          if (power > 1.4) reply = 2.4; // from up there it carries right round the world
        }
        if (reply > 0 && (reply -= dt) <= 0) cue('answer', 0, sideOf * 0.7);
        if (prowl.voice || (prowl.roared > ROAR.breaks && prowl.roared < ROAR.seconds * 0.75)) shake = Math.max(shake, 0.3 + 0.3 * Math.min(1, prowl.power)); // it goes on as long as he does
        else if (prowl.breath > 0.3) shake = Math.max(shake, 0.12 * Math.min(1, prowl.breath));
        if (stage !== 'orb') fun?.after(prowl, game, shock, clock, dt);
        world.life.update(clock, dt, game.pos, game.heading, speed, shock, playing && prowl.played && body.alt < 3 ? watched.copy(camera.position).normalize() : null);
        world.soul.update(clock, dt, game.pos, shock, stage === 'orb' ? null : camera.position);
        for (const b of prowl.beats) {
          if (b.kind === 'pounce') {
            knockArm(arm, ARM.leap * (0.6 + 0.4 * b.chain), 30 + 16 * b.chain);
            if (b.chain > 1) burst = Math.max(burst, 0.18 * b.chain);
            if (b.chain === 3) fx.ring(pos, up, 18, 0.45);
            unused.delete('pounce');
            cue('pounce', b.chain);
            if (body.off > 0 && body.alt > 8) burst = Math.max(burst, 0.3);
            puff(pos, up, kick.copy(fwd).multiplyScalar(-3), 6, 1 + 0.25 * b.chain);
          } else if (b.kind === 'vault' || b.kind === 'crest') {
            cue('pounce', 1);
            if (b.kind === 'crest' && (hangs = hangFor(body.alt)) > 0) hung = 0;
          }
          else if (b.kind === 'kick') {
            cue('pounce', 2);
            puff(pos, up, kick.copy(fwd).multiplyScalar(-3), 7, 1.3);
            shake = Math.max(shake, 0.25);
          } else if (b.kind === 'wall' || b.kind === 'wallrun') {
            cue('wall');
            puff(paw.copy(pos).addScaledVector(up, 0.8), up, zero, 5, 1);
          } else if (b.kind === 'bounce') {
            world.life.landOn(game.pos, 0.6 + 0.3 * b.run);
            cue('boing', b.run - 1);
            fx.ring(pos, up, 9 + 3 * b.run, 0.35);
            puff(pos, up, zero, 4, 1);
            burst = Math.max(burst, 0.12 + 0.12 * Math.min(4, b.run));
            shake = Math.max(shake, 0.25);
            knockArm(arm, 2.2, 20);
          } else if (b.kind === 'geyser') {
            cue('pounce', 3);
            burst = Math.max(burst, 0.75);
            knockArm(arm, 3, 70);
          } else if (b.kind === 'land') {
            const hard = Math.min(1, Math.max(0, (b.speed - 4) / 14));
            if (inWater) {
              const wet = Math.max(0.15, Math.min(1, b.speed / 24));
              world.water.splash(pos, bigSplash(wet), kick.copy(fwd).multiplyScalar(0.25 * speed), 1 + 0.5 * wet);
              cue('splash', wet);
            }
            if (hard > 0.1) {
              if (!inWater) cue('land', hard);
              puff(pos, up, zero, 5 + Math.round(9 * hard), 0.8 + 0.9 * hard, 1.5);
              if (hard > 0.55) fx.ring(pos, up, 16, 0.4);
              shake = Math.max(shake, hard * 0.55);
              knockArm(arm, ARM.land * hard);
            }
            const down = slam(b.speed, b.drop);
            if (down.hard > 0.08) {
              shakeStreet(down);
              if (inWater) world.water.splash(paw.copy(pos).addScaledVector(fwd, 0.8), bigSplash(0.3 + 0.5 * down.hard), zero, 1.4);
              else cue('slam', down.hard);
              stopped = 0.05 + 0.07 * down.hard;
              shake = Math.max(shake, 0.6 + 0.9 * down.hard);
              knockArm(arm, ARM.land * (1 + 0.6 * down.hard), 60 * down.hard);
              burst = Math.max(burst, 0.3 + 0.6 * down.hard);
              for (const wait of [0, 0.09]) fx.ring(pos, up, 22 + 16 * down.hard, 0.5 + 0.2 * down.hard, wait);
              puff(pos, up, zero, 22, 1 + 0.45 * down.hard, 5);
            }
          }
        }
        // ── What there is to play with (toys.ts) ──
        if (play && stage !== 'orb') {
          player.landed = 0;
          for (const b of prowl.beats) if (b.kind === 'land') player.landed = b.speed;
          Object.assign(player, { dir: game.pos, alt: body.alt, up: body.vAlt });
          for (let i = 0; i < 3; i++) player.v[i] = game.heading[i] * (prowl.played ? prowl.run.v * (body.onWall ? 0 : 1) : 0);
          stepToys(play.ground, player, shock, terrain, seen, knocks, dt, plops);
          let loudest = 0;
          for (const p of plops) {
            world.water.splash(paw.set(...p.dir).multiplyScalar(R), bigSplash(p.hard), zero, 0.7 + 0.6 * p.hard);
            if (p.hard > loudest) (loudest = p.hard), cue('splash', p.hard, panOf(toStreet(p.dir).s, toStreet(p.dir).offset));
          }
          stepHydrants(play.ground, player, bursts, dt);
          let loud = 0, from = 0;
          for (const k of knocks) if (k.hard > loud) (loud = k.hard), (from = panOf(toStreet(k.dir).s, toStreet(k.dir).offset));
          if (loud) {
            cue('clatter', loud, from);
            fx.puff(paw.copy(pos).addScaledVector(fwd, 0.8).addScaledVector(up, 0.4), up, kick.copy(fwd).multiplyScalar(4), 3, 0.7 + 0.3 * loud);
            shake = Math.max(shake, 0.3 * loud);
          }
          for (const h of bursts) {
            cue('burst');
            shake = Math.max(shake, 0.7);
            fx.ring(paw.set(...h.dir).multiplyScalar(R), up, 14, 0.4);
          }
          for (const tree of play.trees) {
            const d = shock.age < 0 ? 999 : Math.hypot(loopGap(tree.s, shock.s), tree.offset - shock.o), t = passed(shock.age, d, shock.reach);
            if (t > 0 && t - dt <= 0) fx.shed(paw.set(...tree.dir).multiplyScalar(R), kick.set(...tree.dir), tree.h, tree.wide, 14 + Math.round(10 * shock.k));
          }
          world.toys.update(play.ground, camera.position, clock);
        } else world.toys.hide();
        world.legs.visible = stage !== 'orb' && stageT > 0.4;
        if (body.soar > 0.25 && (gust -= dt) <= 0) (gust = 1.1), cue('wind', body.soar);
        else if (body.soar <= 0.25) gust = 0;
        for (const h of world.life.honks) cue('honk', Math.round(h.s), panOf(h.s, h.o));
        // Paws: a sound for each that comes down, and dust from them once it is running.
        let landedPaws = 0, side: 0 | 1 = 0;
        world.lion.group.updateWorldMatrix(true, true);
        for (let i = 0; i < 4; i++) {
          const on = world.lion.contacts[i];
          if (on && !footed[i] && game.moving > 0.08) {
            landedPaws++;
            side = (i & 1) as 0 | 1;
            world.lion.paws[i].getWorldPosition(paw);
            if (inWater) {
              world.water.splash(paw, pawSplash(speed), kick.copy(fwd).multiplyScalar(0.22 * speed), 1 + speed / 26);
              damp = WATER.prints;
            } else {
              if (damp > 0 && prowl.played && !bay) world.water.print(paw.setLength(R + body.alt), fwd, printSize(damp--));
              world.lion.paws[i].getWorldPosition(paw);
              if (speed > 9) fx.puff(paw, up, kick.copy(fwd).multiplyScalar(-1.5), 1, 0.55 + 0.02 * speed);
            }
          }
          footed[i] = on;
        }
        const skidding = prowl.run.skid > 0.35 && !body.airborne && speed > 3;
        if (skidding && skidPuff <= 0) {
          for (const i of [0, 1]) puff(world.lion.paws[i].getWorldPosition(paw), up, kick.copy(fwd).multiplyScalar(prowl.run.v * 0.35), 1, 1.2);
          if (skidPuff > -1) cue(inWater ? 'splash' : 'skid', 0.4);
          skidPuff = 0.03;
        } else skidPuff = skidding ? skidPuff - dt : 0;
        if (inWater && speed < 1 && (lap -= dt) <= 0) (lap = WATER.idle), world.water.ring(world.lion.paws[Math.floor(clock * 7) % 4].getWorldPosition(paw), 0.5);
        if (stage === 'orb') world.water.hide();
        else
          world.water.update(dt, game.pos, right.toArray(rightV), speed, inWater && !body.airborne, camera.position, (side) => {
            let d = 0;
            while (d < 3 && overWater(probe.copy(up).multiplyScalar(R).addScaledVector(right, side * (d + 0.5)).normalize().toArray(probeDir))) d += 0.5;
            return d;
          });
        soundRef.current?.update({ ...place(), paws: landedPaws, side, wet: prowl.played ? inWater : undefined });
        burst *= Math.exp(-2 * dt);
        fx.update(clock, dt, { pos, fwd, right, up, speed, gone: game.travel }, { amount: playing ? edgeFor(speed, flow, Math.max(burst, 0.4 * body.soar)) : 0, aspect: camera.aspect });

        // Camera: behind and above, easing after the lion; it rises out of the ground as the world reveals.
        const lift = orbEl ? 0 : (1 - reveal) * 6;
        // Pull in when a building is behind the lion, so the camera never ends up inside a wall.
        // Off the street (a roof, a wall it is climbing) the camera rises, backs off and looks down (camera.ts).
        perchRig(body.alt, body.climbing, body.onWall ? body.toTop : 0, perch);
        const meeting = met < 0 ? 0 : meetAt(met, tookOver);
        const tall = tallness(camera.aspect);
        const loud = chest > 0.2 && speed < 3 && prowl.roared < ROAR.seconds + 0.35; // it stays for the roar itself
        const breath = body.airborne || body.onWall || (loud && (fun?.tense() ?? 0) > 0.3) ? 0 : loud || fun?.tender() ? 1 : breathAt(prowl.breath, speed);
        if (breath > 0 && chest < 0.02) {
          const yaw = BREATH.yaw + BREATH.tall.yaw * tall, off = BREATH.back + BREATH.tall.back * tall + 0.6; // a little past the lens
          for (let i = 0; i < 3; i++) heart[i] = pos.getComponent(i) + up.getComponent(i);
          cheek = pickCheek((s) => {
            // All the way round, not only where it ends: it must not swing through a corner either.
            for (const k of [0.4, 0.7, 1])
              if (world.terrain.sight(heart, view.copy(view0).applyAxisAngle(up, s * yaw * k).multiplyScalar(-off).addScaledVector(up, BREATH.up).add(pos).toArray(tryAt)) < 1) return 0;
            return 1;
          }, sideOf);
          if (cheek) sideOf = cheek;
        }
        const wants = cheek ? breath : 0;
        chest += (wants - chest) * (1 - Math.exp(-real * 5));
        chaseSpeed += (speed - chaseSpeed) * Math.min(1, dt * 3.5);
        chaseRig(chaseSpeed, flow, chase);
        soarRig(body.soar, perch, chase);
        shake = fadeShake(shake, dt);
        shakeAt(shake, clock, jolt);
        stepArm(arm, dt, sprung);
        // The camera comes round after the lion rather than with it, in its own frame: at speed the lion swings
        // across the view in a turn but never runs away from it.
        if (first) view0.copy(fwd);
        else {
          const round = signedAngle(game.pos, tangent(game.pos, view0.toArray(probeDir)), game.heading);
          view0.addScaledVector(up, -view0.dot(up)).normalize().applyAxisAngle(up, round * (1 - Math.exp(-dt * (prowl.played ? 5.5 - 3.4 * (fun?.tense() ?? 0) : 4))));
        }
        // Up a wall it swings round to look along it, to whichever side has the room (or the one it is on).
        for (const b of prowl.beats)
          if (b.kind === 'wall' && Math.abs(swung) < 0.25) {
            const room = (side: number) => {
              let d = 2;
              view.copy(view0).applyAxisAngle(up, side * SCALE.yaw);
              while (d < 11 && !terrain.spansAt(probe.copy(up).multiplyScalar(R).addScaledVector(view, -d).normalize().toArray(probeDir)).some((sp) => sp.top > body.alt + 1.5)) d += 1;
              return d;
            };
            sideOf = room(1) >= room(-1) ? 1 : -1;
          }
        swung += (sideOf * perch.yaw - swung) * (1 - Math.exp(-dt * (body.onWall ? 4.5 : 3)));
        view.copy(view0).applyAxisAngle(up, swung + MEET.yaw * meeting + sideOf * (BREATH.yaw + BREATH.tall.yaw * tall) * chest * (1 - meeting));
        viewRight.crossVectors(view, up).normalize();
        camAlt = first ? body.alt : camAlt + (body.alt - camAlt) * (1 - Math.exp(-dt * (body.alt < camAlt ? 9 + 0.9 * Math.max(0, -body.vAlt) : 6)));
        let back = CAM.back + perch.back + chase.back + lagAt(speed, chaseSpeed) + (prowl.played ? 0.8 : 1.4 * game.moving) + 1.9 * (fun?.tense() ?? 0);
        back += (BREATH.back + BREATH.tall.back * tall - back) * chest;
        back += (MEET.back - back) * meeting;
        // Off the street, first rise over whatever is behind (a dome, a parapet) rather than crowd the mane.
        let rise = 0;
        if (climbable && !meeting) {
          const r = clearance(terrain.spansAt(probe.copy(up).multiplyScalar(R).addScaledVector(view, -back).normalize().toArray(probeDir)), body.alt + CAM.up + perch.up);
          if (r !== null) rise = r;
        }
        riseEase += (rise - riseEase) * Math.min(1, dt * 4);
        // Squeezed against something behind it, it looks over the lion's back instead of into it.
        const squeeze = prowl.played && !meeting ? Math.max(0, Math.min(4.2, back) - backEase) : 0;
        let camUp = CAM.up + perch.up + chase.up + riseEase + 0.8 * squeeze + 0.9 * (fun?.tense() ?? 0);
        camUp += (BREATH.up - camUp) * chest;
        camUp += (MEET.up - camUp) * meeting;
        const camBlocked = (d: Vec3) => (climbable ? terrain.spansAt(d).some((s) => s.bottom < body.alt + camUp + 0.5 && s.top > body.alt + camUp - 0.5) : streetBlocked(d));
        while (back > 2.5 && camBlocked(probe.copy(up).multiplyScalar(R).addScaledVector(view, -back).normalize().toArray(probeDir))) back -= 0.75;
        backEase = first ? back : backEase + (back - backEase) * Math.min(1, dt * (back < backEase ? 12 : 4));
        // Over the shoulder, with a small bob at the stride.
        // Portrait screens show far more sky than street: there the camera comes closer, rises a little and tips down.
        const shoulder = 1 - Math.max(tall, meeting, chest);
        const drop = camAlt - body.alt;
        // Into a turn it looks where he is going.
        const rate = first ? 0 : yawRate(lastFwd, game.heading, game.pos, dt) * (1 - body.climbing);
        lead += (Math.max(-FEEL.maxLead, Math.min(FEEL.maxLead, rate * FEEL.lead)) * Math.min(1, speed / 9) - lead) * Math.min(1, dt * 4);
        let gaze = CAM.lookUp + perch.lookUp + chase.lookUp - PORTRAIT.lookDown * tall - 0.3 * squeeze;
        gaze += (MEET.lookUp - gaze) * meeting;
        const arc = drop + sprung.dip + lift + jolt.y;
        wantPos.copy(pos).addScaledVector(view, -backEase * (1 - PORTRAIT.closer * tall * (1 - meeting))).addScaledVector(up, Math.max(0.45 - body.alt, arc + camUp + PORTRAIT.up * tall * (1 - meeting) + swayAt(game.travel / 1.2, Math.min(1, game.moving)))).addScaledVector(viewRight, FEEL.shoulder * shoulder + jolt.x);
        wantLook.copy(pos).addScaledVector(view, CAM.ahead + perch.ahead).addScaledVector(up, (drop > 0 ? 0.35 : 1) * drop + 0.5 * sprung.dip + jolt.y + gaze).addScaledVector(viewRight, FEEL.lookShoulder * shoulder + lead);
        // Bank into turns.
        roll = bankStep(roll, rate, dt);
        lastFwd[0] = game.heading[0]; lastFwd[1] = game.heading[1]; lastFwd[2] = game.heading[2];
        first = false;
        camPos.copy(wantPos);
        camLook.copy(wantLook);
        camera.position.copy(camPos);
        camera.up.copy(up).addScaledVector(viewRight, -roll).normalize();
        // It goes round what would hide him (the bridges' steel above all), and in past what it cannot go round. A trunk or a post going by is let go by.
        const among = climbable && playing && !meeting && chest < 0.05;
        pos.toArray(heart);
        for (let i = 0; i < 3; i++) heart[i] += up.getComponent(i);
        const lineTo = (yaw: number, high: number) => hinge.copy(wantPos).sub(pos).applyAxisAngle(up, yaw).addScaledVector(up, high).add(pos).toArray(tryAt);
        const open = (i: number) => (lineTo(LINES[i].yaw, LINES[i].up), hinge.length() < R + 0.5 ? 0 : world.terrain.sight(heart, tryAt));
        if (among) {
          const free = open(0) >= 1;
          calm = free ? calm + real : 0;
          hid = free ? 0 : hid + real;
          if (line || hid > LINE.blink) line = pickLine(open, line, calm);
        } else (line = 0), (calm = 0), (hid = 0);
        const swing = 1 - Math.exp(-LINE.ease * real);
        turned += (LINES[line].yaw - turned) * swing;
        raised += (LINES[line].up - raised) * swing;
        let clearWay = 1;
        if (among || Math.abs(turned) > 0.01 || Math.abs(raised) > 0.02 || pulled < 0.995) {
          lineTo(turned, raised);
          camera.position.copy(hinge);
          const long = toHim.set(heart[0], heart[1], heart[2]).distanceTo(hinge), way = climbable ? world.terrain.sight(heart, tryAt) : 1;
          if (way < 1 && (line || hid > LINE.blink)) clearWay = Math.max(LINE.near, way * long - LINE.off) / long;
          pulled = clearWay < pulled ? clearWay : pulled + (clearWay - pulled) * (1 - Math.exp(-LINE.out * real));
          camera.position.sub(toHim).multiplyScalar(pulled).add(toHim);
          const least = R + 0.4;
          if (camera.position.length() < least) camera.position.setLength(least);
          camLook.sub(pos).applyAxisAngle(up, turned).add(pos).lerp(toHim, 1 - Math.min(1, pulled * 1.1));
        }
        // And wherever it is, he stays in the picture.
        if (playing) {
          wantAim.copy(camLook).sub(camera.position).normalize();
          toHim.copy(pos).addScaledVector(up, 0.8).sub(camera.position).normalize();
          const half = (Math.min(camera.fov, 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * (180 / Math.PI)) * Math.PI) / 360, off = wantAim.angleTo(toHim), by = turnToHold(off, half);
          if (by > 0) camLook.copy(camera.position).add(wantAim.applyAxisAngle(hinge.crossVectors(wantAim, toHim).normalize(), by).multiplyScalar(10));
        }
        let lookAt = camLook;
        if (stage === 'orb') measureOrb(); // fonts and layout can still move it
        const mix = diveMix(stageT);
        const w = host.clientWidth || 1, h = host.clientHeight || 1;
        // The orb arrives alive (orbLife in stage.ts): it springs up from nothing while it spins into place.
        const appearT = reduced ? 1 : Math.min(1, shown / STAGE.appearSeconds);
        const appear = easeOutBack(appearT);
        if (stageT < 1) {
          // From orbit: along the loop's axis from the sunny side, so the street is the planet's rim and the lion on top.
          const ol = orbLife(clock, appearT, tilt.x, tilt.y);
          const d = orbitDistance(R, Math.max(24, orb.r * STAGE.fill), h, baseFov) / Math.max(0.02, appear);
          // The loop's axis, not the lion's heading: at a landing it may face across the loop.
          // While diving, the globe turns the short way to the landing (stage.ts orbitS).
          const lf = onEquator(stage === 'dive' ? orbitS(swingFrom, swingTo, stageT) : toStreet(game.pos).s);
          loopAxis.set(...lf.right);
          loopFwd.set(...lf.forward);
          loopUp.set(...lf.dir);
          orbitDir.copy(loopAxis).multiplyScalar(-Math.cos(STAGE.tilt + ol.pitch)).addScaledVector(loopUp, Math.sin(STAGE.tilt + ol.pitch)).addScaledVector(loopFwd, ol.yaw).normalize();
          orbitUp.copy(loopUp).addScaledVector(orbitDir, -loopUp.dot(orbitDir)).normalize();
          // The spin-in: a roll about the view axis that settles to nothing.
          if (ol.roll) orbitUp.applyAxisAngle(orbitDir, ol.roll);
          const followR = camPos.length();
          diveDir.copy(camPos).normalize().multiplyScalar(mix.turn).addScaledVector(orbitDir, 1 - mix.turn).normalize();
          camera.position.copy(diveDir).multiplyScalar(R + lerpLog(d - R, Math.max(0.5, followR - R), mix.fall));
          camera.up.lerp(orbitUp, 1 - mix.turn).normalize();
          diveLook.set(0, 0, 0).lerp(pos, mix.look).lerp(camLook, mix.look ** 4); // him, all the way down, then the shot
          lookAt = diveLook;
          orbitDir.toArray(viewDir);
          orbitUp.toArray(viewUp);
          sunW = mix.turn;
        } else sunW = 1;
        camera.lookAt(lookAt);
        const fov = baseFov + (playing ? chase.fov + sprung.lens : 0); // the view opens with speed
        const far = Math.max(700, camera.position.length() + R + 60);
        // Off-centre while it is the orb: the planet sits where the orb is on the page.
        const ox = (orb.x - w / 2) * (1 - mix.open), oy = (orb.y - h / 2) * (1 - mix.open);
        const offset = stageT < 1 && (Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5);
        const alt = camera.position.length() - R, near = nearAt(alt);
        if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== near || camera.far !== far || offset || camera.view?.enabled) {
          camera.fov = fov;
          camera.near = near;
          camera.far = far;
          if (offset) camera.setViewOffset(w, h, -ox, -oy, w, h);
          else camera.clearViewOffset();
          camera.updateProjectionMatrix();
        }
        const fg = fogAt(alt);
        fog.near = fg.near;
        fog.far = fg.far;
        horizon.group.visible = alt < HORIZON_ALT;
        // The planet floats on the page: the sky is see-through until you dive, then it blooms in around you.
        inkPass.setSkyAlpha(orbEl && !reduced ? mix.open : 1);
        sky.mesh.visible = !orbEl || reduced || mix.open > 0;
        // Ease the tilt toward the cursor.
        tilt.x += (tiltTo.x - tilt.x) * Math.min(1, dt * 4);
        tilt.y += (tiltTo.y - tilt.y) * Math.min(1, dt * 4);
        const heroEl = orbEl ? host.closest<HTMLElement>('[data-intro]') : null;
        if (heroEl) {
          const text = mix.text.toFixed(3), appeared = appearT.toFixed(3);
          if (text !== lastText) heroEl.style.setProperty('--hero-text', (lastText = text));
          if (appeared !== lastAppeared) heroEl.style.setProperty('--orb-appear', (lastAppeared = appeared));
        }
        // Trees make way for the view of him (render.ts), only while he is played.
        world.parts.call.uPrey.value.set(pos.x + up.x, pos.y + up.y, pos.z + up.z, playing && prowl.played ? 1 : 0);
        world.parts.call.uPreyEye.value.copy(camera.position);
        const answers = world.parts.call.uPrey.value.w > 0 || world.parts.call.uCall.value.w >= 0;
        if (answers !== answering) world.parts.play((answering = answers));
        world.frameSky(clock, dt, camera, up, stage === 'orb' ? 0 : diveMix(stageT).fall);

        showKeys();

        // The sun rides with you, low (~22°) from the left and a little behind: what you face stays lit (N·L ≈ 0.3),
        // left faces glow, right faces fall to teal shade, and long shadows stripe across the road.
        // From orbit it comes over the viewer's shoulder instead, and swings round to this as the dive turns.
        streetSun(up.toArray(upV), fwd.toArray(fwdV), right.toArray(rightV), streetSunDir);
        sunToward(sunDir, viewDir, viewUp, streetSunDir, sunW); // at w = 1 the view's own terms drop out
        world.aimSun(sunDir, pos, up);

        // Development only: hold the camera on a set pose (to render stills of the world, e.g. the footer art).
        if (devPose) {
          camera.position.set(...devPose.pos);
          camera.up.set(...devPose.up);
          camera.lookAt(...devPose.look);
          camera.fov = devPose.fov;
          camera.near = nearAt(camera.position.length() - R);
          camera.far = Math.max(700, camera.position.length() + R + 60);
          camera.clearViewOffset();
          camera.updateProjectionMatrix();
          const f = fogAt(camera.position.length() - R);
          fog.near = f.near;
          fog.far = f.far;
          horizon.group.visible = false;
          inkPass.setSkyAlpha(devPose.sky);
          sky.mesh.visible = devPose.sky > 0;
          // The sky dome rides with the camera; up is the pose's up.
          sky.mesh.position.copy(camera.position);
          sky.uniforms.uUp.value.copy(camera.up);
        }
        fun?.draw(dt, camera);
        world.render(camera, !devCull);
        if (devGrab) {
          const grab = devGrab;
          devGrab = null;
          grab(canvas.toDataURL('image/webp', 0.9));
        }
        if (!reduced) loop();
        // The planet is up: now the heights, for when the lion climbs.
        if (!climbLoaded) (climbLoaded = true), void world.loadTerrain();
      };
      redraw = () => loop(true);
      const loop = (resume = false) => {
        if (raf || disposed || !revealed || !visible || document.visibilityState !== 'visible') return;
        if (resume) last = performance.now();
        raf = requestAnimationFrame(frameStep);
      };

      if (process.env.NODE_ENV === 'development')
        Object.assign(window, {
          __walk: {
            scene,
            camera,
            game,
            lion: world.lion,
            body,
            prowl,
            play: () => world.play(),
            fun: () => fun,
            terrain,
            /** How much of the way between two points (metres, from the planet's middle) is clear, 0..1. */
            sight: (a: Vec3, b: Vec3) => world.terrain.sight(a, b),
            fx,
            street: toStreet,
            at: (s: number, offset: number) => onLoop(s, offset).dir,
            /** Put the lion somewhere on the street plan, facing along it (`turn` radians left of that). */
            put: (s: number, offset: number, turn = 0) => {
              const f = onLoop(s, offset);
              game.pos = f.dir;
              game.heading = tangent(f.dir, f.forward.map((v, i) => v * Math.cos(turn) - f.right[i] * Math.sin(turn)) as Vec3);
              first = true;
            },
            /** Hold the camera on a pose (null releases it). */
            pose: (p: typeof devPose) => {
              devPose = p;
              loop(true);
            },
            /** Turn the culling and level of detail off (false) or on, to compare frames or time them (cull.ts). */
            cull: (on: boolean) => {
              devCull = on;
              loop(true);
            },
            /** The next frame, as a WebP data URL (transparent where the sky is see-through). */
            capture: () => new Promise<string>((res) => (devGrab = res)),
          },
        });

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        watchDone.disconnect();
        window.removeEventListener(CONVERGE_EVENT, rise);
        orbEl?.removeEventListener('click', onOrb);
        window.removeEventListener('pointermove', onHover);
        delete document.documentElement.dataset.heroStage;
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('scroll', onScroll);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        document.removeEventListener('visibilitychange', onVis);
        fun?.dispose();
        world.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
      soundRef.current?.dispose();
      soundRef.current = null;
    };
  }, []);

  return (
    <div className={className}>
      <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />
      {ready && stageView === 'play' && <SoundToggle sound={getSound} label={heroGame.sound} className="absolute right-4 bottom-[19px] z-10 sm:right-6 sm:bottom-[23px]" />}
      {ready && hasOrb && stageView === 'play' && <Hud keys={keysLeft} touch={touch} onLeap={(down) => playRef.current.leap(down)} onRoar={(down) => playRef.current.roar(down)} onAct={(down) => playRef.current.act(down)} />}
      {ready && hasOrb && stageView === 'play' && (
        <button
          type="button"
          onClick={() => leaveRef.current()}
          aria-label={heroGame.leave}
          className="absolute top-4 right-4 z-[60] grid size-10 place-items-center rounded-full bg-white/75 text-[#13284b] shadow-[0_1px_2px_rgb(19_40_75/0.12),0_6px_20px_-8px_rgb(19_40_75/0.3)] backdrop-blur-md transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#13284b] sm:top-6 sm:right-6"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
}
