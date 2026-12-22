'use client';

/*
 * The two cities: the hero's world. A tiny planet that is
 * half New York and half San Francisco, seen from eye level the way Abeto's
 * Messenger is: the square under the Flatiron, down Broadway to the water,
 * along the Embarcadero, up past the painted ladies and back, side streets
 * off both, and the town over the rest of the planet. A lion has the run of it:
 * sprint, pounce, climb and vault anything, roar, and bring letters in against
 * the clock (rush.ts). With no one steering it does its rounds from the Flatiron.
 * The hero opens on the planet as an orb under the headline (stage.ts).
 *
 * Pure, tested: world.ts (street plan), layout.ts (what stands where),
 * kit.ts + props/ (the props), game.ts (its rounds), prowl.ts (the lion you
 * play: run.ts + climb.ts), rush.ts (the letter run), render.ts (matrices). Look:
 * toon shading (render.ts), ink lines (ink.ts), painted sky and ground
 * (sky.ts). This file sets up light and camera, reads input, runs the loop.
 */
import { HORIZON_ALT, OPENING, STAGE, diveMix, easeOutBack, fogAt, landingFor, landingPose, lerpLog, orbLife, orbitDistance, orbitS, sunToward, type Stage } from './stage';
import { keyAction } from './controls';
import { CAM, FEEL, PORTRAIT, bankStep, chaseRig, clearance, createPerch, fadeShake, perchRig, shakeAt, swayAt, tallness, yawRate } from './camera';
import { NOTHING, createProwl, poseOf, stepProwl, type Command, type Ground } from './prowl';
import { RUSH, alongWay, clock as mmss, createRush, endRush, readBest, startRush, stepRush } from './rush';
import { SHOCK, type Shock } from './roar';
import { signedAngle, tangent } from './navigation';
import Hud, { NO_HUD, type HudView } from './Hud';
import type { Span } from './terrain';
import { useCallback, useEffect, useRef, useState } from 'react';
import { heroGame } from '@/data/site';
import { RULES, createGame } from './game';
import { nearAt } from './cull';
import { entranceStep } from './loading';
import SoundToggle from './SoundToggle';
import type { SoundState, Soundscape } from './sound';
import { K, R, onEquator, onLoop, toStreet, zoneAt, type Vec3 } from './world';

export const CONVERGE_EVENT = 'cit:converge';

const BEST = 'cit:walk-best';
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
  const [hud, setHud] = useState<HudView>(NO_HUD);
  const [touch, setTouch] = useState(false);
  const hudRef = useRef<HTMLDivElement>(null);
  const playRef = useRef({ again() {}, leap(_down: boolean) {}, roar() {} });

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
      game.idleFor = RULES.idle; // the courier is already on its rounds, so the orb turns from the start
      const rounds = { letters: tourDirs, hub: hubDir };
      // What stands in its way: everything the world draws, and the cars that drive by.
      const spans: Span[] = [], car: Span = { bottom: 0, top: 0 };
      const terrain = {
        count: 0,
        spansAt(dir: Vec3, margin = 0) {
          const roof = world.life.carAt(dir, margin);
          if (!roof) return world.terrain.spansAt(dir, margin);
          spans.length = 0;
          spans.push(...world.terrain.spansAt(dir, margin));
          car.top = roof;
          spans.push(car);
          return spans;
        },
      };
      const land: Ground = { terrain, ready: false, streets: streetBlocked, sprung: (p) => world.life.carAt(p, 0.3) > 0 };
      const prowl = createProwl(), body = prowl.body;
      const place = (): SoundState => {
        const st = toStreet(game.pos);
        return { zone: zoneAt(st.s), s: st.s, offset: st.offset, moving: game.moving, time: clock };
      };
      makeSound.current = () => createSoundscape(place());

      // ── The letter run (rush.ts) ───────────────────────────────
      const saved = () => {
        try {
          return window.localStorage.getItem(BEST);
        } catch {
          return null; // private mode or blocked storage
        }
      };
      const rush = createRush(Math.random, readBest(saved()));
      const solid = (p: Vec3, h: number) => terrain.spansAt(p, 0.5).some((sp) => sp.bottom < h + 0.6 && sp.top > h - 0.6);
      const unused = new Set<HudView['keys'][number]>(['run', 'sprint', 'pounce', 'roar']);
      let result: HudView['result'] = null, shownHud = '', flowShown = 0;
      const showHud = () => {
        const view: HudView = { on: rush.state === 'on', reached: rush.reached, of: RUSH.addresses, letters: rush.delivered + rush.carried, streak: rush.streak, keys: stage === 'play' ? [...unused] : [], result: stage === 'play' ? result : null };
        const key = JSON.stringify(view);
        if (key !== shownHud) (shownHud = key), setHud(view);
      };
      const beginRush = () => {
        result = null;
        startRush(rush, game.pos, game.heading, solid);
      };

      // ── Sizing ─────────────────────────────────────────────────
      let redraw = () => {}; // the loop is defined below; resize may run before it exists
      let baseFov: number = CAM.fov; // set by resize (portrait widens it); before resize, which runs at once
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
      let engaged = false, heroVisible = true, leapPressed = false, leapHeld = false, roarPressed = false;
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
        if (act.action === 'roar') return void (e.repeat || (roarPressed = true));
        keys.add(e.key.toLowerCase());
      };
      const leap = (down: boolean, repeat = false) => {
        if (down && !repeat) leapPressed = true;
        leapHeld = down;
      };
      const letGo = () => {
        keys.clear();
        leapPressed = leapHeld = roarPressed = false;
        pointer = null;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === ' ') leap(false);
        keys.delete(e.key.toLowerCase());
      };
      const onBlur = () => letGo();
      playRef.current = { again: () => (beginRush(), showHud()), leap, roar: () => (roarPressed = true) };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('scroll', onScroll, { passive: true });
      // A mouse steers by where it is held across the view; a thumb by how far it has moved from where it came down.
      let pointer: { id: number; thumb: boolean; x: number; y: number; x0: number; y0: number } | null = null;
      const onDown = (e: PointerEvent) => {
        if (reduced || stage !== 'play' || pointer) return;
        engaged = true;
        pointer = { id: e.pointerId, thumb: e.pointerType === 'touch', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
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
        if (pointer) {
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
        Object.assign(command, { forward, turn, sprint, leap: leapPressed, held: leapHeld, roar: roarPressed });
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
        // In the world a thumb steers; on the page it scrolls.
        canvas.style.touchAction = next === 'play' ? 'none' : 'pan-y';
        if (next === 'play' && orbEl) greet = 0.35;
        loop(true);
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
          game.heading = pose.heading;
          game.idleFor = RULES.idle - STAGE.diveSeconds - STAGE.restSeconds;
          game.speed01 = 0;
          if (game.nav) Object.assign(game.nav, { vel: 0, turnRate: 0, path: null, aim: null });
          Object.assign(prowl, createProwl(), { body: Object.assign(body, createProwl().body) });
          swingTo = landing.s * K;
          first = true; // the follow camera starts behind the lion where it lands
        } else game.idleFor = RULES.idle; // the courier keeps walking as you arrive; any key takes over
        setStage('dive');
      };
      const leave = () => {
        if (stage !== 'play' && stage !== 'dive') return;
        measureOrb();
        engaged = false;
        endRush(rush);
        result = null;
        setStage('rise');
        showHud();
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
      const loopUp = new THREE.Vector3();
      let backEase: number = CAM.back, riseEase = 0;
      const perch = createPerch(), probe = new THREE.Vector3(), probeDir: Vec3 = [0, 0, 0];
      let roll = 0;
      // Development only (see __walk below): a held camera pose and a pending frame grab.
      let devPose: { pos: [number, number, number]; look: [number, number, number]; up: [number, number, number]; fov: number; sky: number } | null = null;
      let devGrab: ((url: string) => void) | null = null;
      let devCull = true;
      let climbLoaded = false;
      let greet = -1; // seconds until it roars at whoever has just landed beside it
      const shock: Shock = { age: -1, s: 0, o: 0 };
      const chase = { back: 0, up: 0, lookUp: 0, fov: 0 }, jolt = { x: 0, y: 0 };
      let shake = 0, chaseSpeed = 0, footed = [1, 1, 1, 1], skidPuff = 0, aimIn = 0, aimTo: Vec3 | null = null;
      const view = new THREE.Vector3(), viewRight = new THREE.Vector3(), paw = new THREE.Vector3(), kick = new THREE.Vector3(), zero = new THREE.Vector3();
      let camAlt = 0;
      const cue = (...a: Parameters<Soundscape['play']>) => soundRef.current?.play(...a);
      /** Where something on the street is heard from, −1 left to 1 right. */
      const panOf = (s: number, o: number) => {
        const d = onLoop(s, o).dir;
        return Math.max(-0.9, Math.min(0.9, ((d[0] * right.x + d[1] * right.y + d[2] * right.z) * R) / 12));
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
        const dt = Math.min(0.05, (now - last) / 1000);
        shown = entranceStep(shown, now - last);
        last = now;
        clock += dt;
        const reveal = reduced ? 1 : Math.min(1, shown / REVEAL_SECONDS);
        const input = stage === 'play' ? readCommand() : NOTHING;
        const playing = stage === 'play';
        land.ready = world.terrainReady();
        if (greet >= 0 && (greet -= dt) < 0 && playing) prowl.due = true;
        if (reveal > 0.2 && !reduced) stepProwl(prowl, game, input, rush.flow, land, rounds, dt, playing);
        const climbable = land.ready && (prowl.played || body.alt > 0.3);
        if (stage === 'dive') {
          stageT = Math.min(1, stageT + dt / STAGE.diveSeconds);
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
        // Lion stands at pos (on whatever it has climbed), facing its heading (its +z is forward).
        const speed = prowl.played ? Math.hypot(prowl.run.v, prowl.run.slip) : 0;
        world.lion.update({ travel: game.travel, ...poseOf(prowl, game), carrying: prowl.played ? rush.carried > 0 : game.carrying >= 0, time: clock, dt });
        // Climbing: nose up the wall, belly to the stone. (A leap is the body's altitude, already in pos.)
        world.placeLion(pos, fwd, up, body.climbing, body.sideLean);

        // ── The letter run ──
        if (playing && prowl.played && land.ready && rush.state === 'idle' && (input.forward || input.turn)) beginRush();
        else if (rush.state === 'on' && !prowl.played) endRush(rush); // left alone, it is on its rounds again
        stepRush(rush, { pos: game.pos, heading: game.heading, alt: body.alt, speed, beats: prowl.beats, roars: prowl.roars }, solid, dt);
        for (const e of rush.beats) {
          if (e.kind === 'catch') cue('catch', e.run);
          else if (e.kind === 'late') cue('late');
          else if (e.kind === 'deliver') {
            cue('deliver', e.streak);
            fx.ring(pos, up, 22, 0.6);
            fx.puff(pos, up, zero, 10, 1.6, 2);
            shake = Math.max(shake, 0.35);
          } else if (e.kind === 'finish') {
            cue('finish');
            const best = rush.best;
            result = { letters: rush.delivered, time: mmss(rush.time), best: e.best ? heroGame.newBest : best && heroGame.best(best.letters, mmss(best.time)) };
            try {
              if (e.best) window.localStorage.setItem(BEST, JSON.stringify(best));
            } catch {
              /* private mode or blocked storage: the best lasts this visit only */
            }
          }
        }
        if (playing) {
          if (input.forward || input.turn) unused.delete('run');
          if (input.sprint && input.forward) unused.delete('sprint');
          if (input.roar) unused.delete('roar');
        }

        // ── What it does to the street, and what that looks and sounds like ──
        if (prowl.roars) {
          const st = toStreet(game.pos);
          Object.assign(shock, { age: 0, s: st.s, o: st.offset });
          cue('roar');
          shake = Math.max(shake, 0.55);
        } else if (shock.age >= 0 && (shock.age += dt) > SHOCK.reach / SHOCK.speed + SHOCK.brace) shock.age = -1;
        // The ring leaves with the voice, not the breath before it.
        if (prowl.roared >= 0.2 && prowl.roared - dt < 0.2) {
          fx.ring(pos, up, 40, 0.75);
          fx.puff(pos, up, zero, 14, 1.3, 5);
        }
        world.life.update(clock, dt, game.pos, game.heading, speed, shock);
        world.soul.update(clock, dt, game.pos, shock);
        for (const b of prowl.beats) {
          if (b.kind === 'pounce') {
            unused.delete('pounce');
            cue('pounce', b.chain);
            fx.puff(pos, up, kick.copy(fwd).multiplyScalar(-3), 6, 1 + 0.25 * b.chain);
          } else if (b.kind === 'vault' || b.kind === 'crest') cue('pounce', 1);
          else if (b.kind === 'kick') {
            cue('pounce', 2);
            fx.puff(pos, up, kick.copy(fwd).multiplyScalar(-3), 7, 1.3);
            shake = Math.max(shake, 0.25);
          } else if (b.kind === 'wall' || b.kind === 'wallrun') {
            cue('wall');
            fx.puff(paw.copy(pos).addScaledVector(up, 0.8), up, zero, 5, 1);
          } else if (b.kind === 'bounce') {
            world.life.landOn(game.pos, 0.6);
            shake = Math.max(shake, 0.3);
          } else if (b.kind === 'land') {
            const hard = Math.min(1, Math.max(0, (b.speed - 4) / 14));
            if (hard > 0.1) {
              cue('land', hard);
              fx.puff(pos, up, zero, 5 + Math.round(9 * hard), 0.8 + 0.9 * hard, 1.5);
              if (hard > 0.55) fx.ring(pos, up, 16, 0.4);
              shake = Math.max(shake, hard * 0.7);
            }
          }
        }
        for (const h of world.life.honks) cue('honk', Math.round(h.s), panOf(h.s, h.o));
        // Paws: a sound for each that comes down, and dust from them once it is running.
        let landedPaws = 0, side: 0 | 1 = 0;
        world.lion.group.updateWorldMatrix(true, true);
        for (let i = 0; i < 4; i++) {
          const on = world.lion.contacts[i];
          if (on && !footed[i] && game.moving > 0.08) {
            landedPaws++;
            side = (i & 1) as 0 | 1;
            if (speed > 9) fx.puff(world.lion.paws[i].getWorldPosition(paw), up, kick.copy(fwd).multiplyScalar(-1.5), 1, 0.55 + 0.02 * speed);
          }
          footed[i] = on;
        }
        const skidding = prowl.run.skid > 0.35 && !body.airborne && speed > 3;
        if (skidding && skidPuff <= 0) {
          for (const i of [0, 1]) fx.puff(world.lion.paws[i].getWorldPosition(paw), up, kick.copy(fwd).multiplyScalar(prowl.run.v * 0.35), 1, 1.2);
          if (skidPuff > -1) cue('skid');
          skidPuff = 0.03;
        } else skidPuff = skidding ? skidPuff - dt : 0;
        soundRef.current?.update({ ...place(), paws: landedPaws, side });
        fx.update(clock, dt, rush, { pos, fwd, right, up, speed, gone: game.travel }, camera.position);

        // Camera: behind and above, easing after the lion; it rises out of the ground as the world reveals.
        const lift = orbEl ? 0 : (1 - reveal) * 6;
        // Pull in when a building is behind the lion, so the camera never ends up inside a wall.
        // Off the street (a roof, a wall it is climbing) the camera rises, backs off and looks down (camera.ts).
        perchRig(body.alt, body.climbing, perch);
        chaseSpeed += (speed - chaseSpeed) * Math.min(1, dt * 3.5);
        chaseRig(chaseSpeed, rush.flow, chase);
        shake = fadeShake(shake, dt);
        shakeAt(shake, clock, jolt);
        // The camera comes round after the lion rather than with it, in its own frame: at speed the lion swings
        // across the view in a turn but never runs away from it.
        if (first) view.copy(fwd);
        else {
          const round = signedAngle(game.pos, tangent(game.pos, view.toArray(probeDir)), game.heading);
          view.addScaledVector(up, -view.dot(up)).normalize().applyAxisAngle(up, round * (1 - Math.exp(-dt * (prowl.played ? 5.5 : 4))));
        }
        viewRight.crossVectors(view, up).normalize();
        camAlt = first ? body.alt : camAlt + (body.alt - camAlt) * (1 - Math.exp(-dt * (body.alt < camAlt ? 9 : 6)));
        let back = CAM.back + perch.back + chase.back + (prowl.played ? 0.8 : 1.4 * game.moving);
        // Off the street, first rise over whatever is behind (a dome, a parapet) rather than crowd the mane.
        let rise = 0;
        if (climbable) {
          const r = clearance(terrain.spansAt(probe.copy(up).multiplyScalar(R).addScaledVector(view, -back).normalize().toArray(probeDir)), body.alt + CAM.up + perch.up);
          if (r !== null) rise = r;
        }
        riseEase += (rise - riseEase) * Math.min(1, dt * 4);
        // Squeezed against something behind it, it looks over the lion's back instead of into it.
        const squeeze = prowl.played ? Math.max(0, 4.2 - backEase) : 0;
        const camUp = CAM.up + perch.up + chase.up + riseEase + 0.8 * squeeze;
        const camBlocked = (d: Vec3) => (climbable ? terrain.spansAt(d).some((s) => s.bottom < body.alt + camUp + 0.5 && s.top > body.alt + camUp - 0.5) : streetBlocked(d));
        while (back > 2.5 && camBlocked(probe.copy(up).multiplyScalar(R).addScaledVector(view, -back).normalize().toArray(probeDir))) back -= 0.75;
        backEase += (back - backEase) * Math.min(1, dt * (back < backEase ? 12 : 4));
        // Over the shoulder, with a small bob at the stride.
        // Portrait screens show far more sky than street: there the camera comes closer, rises a little and tips down.
        const tall = tallness(camera.aspect);
        const drop = camAlt - body.alt;
        wantPos.copy(pos).addScaledVector(view, -backEase * (1 - PORTRAIT.closer * tall)).addScaledVector(up, drop + camUp + PORTRAIT.up * tall + lift + swayAt(game.travel / 1.2, Math.min(1, game.moving)) + jolt.y).addScaledVector(viewRight, FEEL.shoulder * (1 - tall) + jolt.x);
        wantLook.copy(pos).addScaledVector(view, CAM.ahead + perch.ahead).addScaledVector(up, drop + CAM.lookUp + perch.lookUp + chase.lookUp - PORTRAIT.lookDown * tall - 0.3 * squeeze + jolt.y).addScaledVector(viewRight, FEEL.lookShoulder * (1 - tall));
        // Bank into turns.
        if (!first) roll = bankStep(roll, yawRate(lastFwd, game.heading, game.pos, dt) * (1 - body.climbing), dt);
        lastFwd[0] = game.heading[0]; lastFwd[1] = game.heading[1]; lastFwd[2] = game.heading[2];
        first = false;
        camPos.copy(wantPos);
        camLook.copy(wantLook);
        camera.position.copy(camPos);
        camera.up.copy(up).addScaledVector(right, -roll).normalize();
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
          diveLook.set(0, 0, 0).lerp(camLook, mix.look);
          lookAt = diveLook;
          orbitDir.toArray(viewDir);
          orbitUp.toArray(viewUp);
          sunW = mix.turn;
        } else sunW = 1;
        camera.lookAt(lookAt);
        const fov = baseFov + (playing ? chase.fov : 0); // the view opens with speed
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
        world.frameSky(clock, dt, camera, up);

        // ── The few words over it ──
        if (hudRef.current && playing) {
          const css = hudRef.current.style;
          flowShown += (rush.flow - flowShown) * Math.min(1, dt * 8);
          css.setProperty('--flow', flowShown.toFixed(3));
          css.setProperty('--left', (rush.left / rush.limit).toFixed(3));
          // The arrow points along the streets to the address, looked up a few times a second.
          if (rush.address && (aimIn -= dt) <= 0) {
            aimIn = 0.2;
            const next = alongWay(toStreet(game.pos), rush.address).at(12 + 0.4 * speed);
            aimTo = onLoop(next.s, next.offset).dir;
          }
          if (rush.address && aimTo) css.setProperty('--aim', (-signedAngle(game.pos, tangent(game.pos, view.toArray(probeDir)), tangent(game.pos, aimTo))).toFixed(3));
        }
        showHud();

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
            rush,
            fx,
            street: toStreet,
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
      <div ref={hudRef}>
        {ready && hasOrb && stageView === 'play' && <Hud view={hud} touch={touch} onAgain={() => playRef.current.again()} onLeap={(down) => playRef.current.leap(down)} onRoar={() => playRef.current.roar()} />}
      </div>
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
