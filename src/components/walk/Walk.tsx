'use client';

/*
 * "Morning on Morningside": the hero's world. A tiny planet that is the
 * neighbourhood around Columbia, seen from eye level the way Abeto's
 * Messenger is: College Walk with Low Library and Butler, out the gate onto
 * Broadway, along Riverside, Morningside Park and Amsterdam, and back, with
 * the city over the rest of the planet. A lion walks it: steer, run, jump,
 * climb anything. With no one steering it does its rounds from Low's steps.
 * The hero opens on the planet as an orb under the headline (stage.ts).
 *
 * Pure, tested: world.ts (street plan), layout.ts (what stands where),
 * kit.ts + props/ (the props), game.ts (rules), render.ts (matrices). Look:
 * toon shading (render.ts), ink lines (ink.ts), painted sky and ground
 * (sky.ts). This file sets up light and camera, reads input, runs the loop.
 */
import { HORIZON_ALT, LANDINGS, STAGE, diveMix, easeOutBack, fogAt, landingFor, landingPose, lerpLog, orbLife, orbitDistance, orbitS, sunToward, type Stage } from './stage';
import { keyAction } from './controls';
import { BODY, airPhase, createBody, stepInWorld, wallAt } from './climb';
import { buildTerrain } from './terrain';
import { CAM, FEEL, PORTRAIT, bankStep, clearance, createPerch, perchRig, swayAt, tallness, yawRate } from './camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { heroGame } from '@/data/site';
import { fabricBlocked, fabricParts } from './fabric';
import { RULES, createGame, stepGame, type Input } from './game';
import { INK_LAYER, createInk } from './ink';
import { TONES, type Tone } from './kit';
import { HUB, TOUR, buildWorld, isBlocked } from './layout';
import { createLife } from './life';
import { marginBlocked, marginParts } from './margin';
import { createLion } from './lion';
import { createSoul } from './soul';
import { SHADOW_INTENSITY, buildParts, toonRamp } from './render';
import { createGround } from './ground';
import { createHorizon } from './horizon';
import { createSigns } from './signs';
import { createSky } from './sky';
import SoundToggle from './SoundToggle';
import { createSoundscape, type Soundscape } from './sound';
import { K, R, onLoop, toStreet, zoneAt, type Vec3 } from './world';

export const CONVERGE_EVENT = 'cit:converge';

const LION = 1.6;
const IDLE_INPUT = { forward: 0, turn: 0 } as const;
const REVEAL_SECONDS = 1.2;

export default function Walk({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<Soundscape | null>(null);
  const getSound = useCallback(() => (soundRef.current ??= createSoundscape()), []);
  const [ready, setReady] = useState(false);
  const [stageView, setStageView] = useState<Stage>('orb');
  const [hasOrb, setHasOrb] = useState(false);
  const leaveRef = useRef<() => void>(() => {});

  useEffect(() => {
    const host = hostRef.current!;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import('three');
      if (disposed) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const small = window.matchMedia('(max-width: 767px)').matches;

      let renderer: import('three').WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
      } catch {
        return; // No WebGL: the headline stands on the paper alone.
      }
      const pixel = Math.min(window.devicePixelRatio || 1, 1.5); // 4× MSAA at 2× cost more than it showed
      renderer.setPixelRatio(pixel);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap; // crisp cel shadow shapes
      const canvas = renderer.domElement;
      Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', opacity: '0', touchAction: 'pan-y' });
      canvas.style.transition = 'opacity 900ms ease';
      host.appendChild(canvas);

      // ── Palette: muted, warm stone and cool sky, one Columbia-blue accent ──
      const hex = (h: string) => new THREE.Color(h);
      const tones: Record<Tone, import('three').Color> = {
        limestone: hex('#e8decb'),
        granite: hex('#b4b6b2'),
        brick: hex('#9a6656'),
        brownstone: hex('#8a5e4c'),
        copper: hex('#86b3a1'),
        bronze: hex('#6e5b45'),
        iron: hex('#38423f'),
        slate: hex('#76818c'),
        paving: hex('#cfc8b8'),
        asphalt: hex('#7c8783'), // warm, lighter: the road read as a flat slate slab
        leaf: hex('#8fb08e'),
        leafDeep: hex('#5e8a78'),
        grass: hex('#9dbb94'),
        bark: hex('#7b6250'),
        water: hex('#78aab8'),
        columbia: hex('#8fc0e0'),
        cream: hex('#f1e9d6'),
        glass: hex('#566874'),
        red: hex('#c9604f'),
      };
      if (Object.keys(tones).length !== TONES.length) throw new Error('tone palette out of date');
      const inkColor = hex('#2a3236');
      const ramp = toonRamp(THREE);

      const scene = new THREE.Scene();
      const sky = createSky(THREE, { top: hex('#5eb2bb'), horizon: hex('#cfe8e2'), cloud: hex('#eef6f1'), cloudShade: hex('#a3d0cc') });
      scene.add(sky.mesh);
      const fog = new THREE.Fog(hex('#cfe6e2'), 70, 220);
      scene.fog = fog;

      const camera = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 700);

      // ── Light: a morning sun and sky that travel with you ──────
      const hemi = new THREE.HemisphereLight(hex('#bfe3e6'), hex('#b89a78'), 0.45) // cool sky, warm bounce off stone and brick;
      const sun = new THREE.DirectionalLight(hex('#ffd6a0'), 2.6) // a low morning sun;
      sun.castShadow = true;
      sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
      Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 });
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.04;
      sun.shadow.intensity = SHADOW_INTENSITY; // a cast shadow is the shade band, not a hole in the light
      scene.add(hemi, sun, sun.target);

      // ── World ──────────────────────────────────────────────────
      const ground = createGround(THREE, ramp, {
        paving: tones.paving,
        joint: hex('#c9bfae'),
        lawn: tones.grass,
        lawnDeep: hex('#90b177'),
        asphalt: tones.asphalt,
        marking: hex('#ece6d6'),
        sidewalk: hex('#d4cdbf'),
        kerb: hex('#b9b4aa'),
        gravel: hex('#cfc3a8'),
        water: tones.water,
      });
      ground.mesh.layers.enable(INK_LAYER);
      scene.add(ground.mesh);
      const horizon = createHorizon(THREE, { small });
      scene.add(horizon.group);
      // The streets of the loop, the blocks behind them (margin.ts) and the city over the rest of the planet (fabric.ts), in the same draws.
      const placed = [...buildWorld(), ...marginParts({ small }), ...fabricParts({ small })];
      const parts = buildParts(THREE, placed, tones, ramp);
      // Heights of everything solid, for climbing (terrain.ts): the same parts the renderer draws.
      const terrain = buildTerrain(THREE, placed);
      const life = createLife(THREE, ramp, { small });
      scene.add(life.group);
      const soul = createSoul(THREE, ramp, { small });
      scene.add(soul.group);
      parts.group.traverse((o) => o.layers.enable(INK_LAYER));
      scene.add(parts.group);
      // Hand-painted signs (banners, street blades, the subway plate, ghost signs): one atlas, one draw.
      const signs = createSigns(THREE, ramp, { anisotropy: renderer.capabilities.getMaxAnisotropy() });
      signs.group.traverse((o) => o.layers.enable(INK_LAYER));
      scene.add(signs.group);


      // ── The lion ───────────────────────────────────────────────
      const lion = createLion(THREE, ramp, { coat: hex('#d9b07a'), mane: hex('#a8592c'), paper: tones.cream });
      lion.group.traverse((o) => o.layers.enable(INK_LAYER));
      lion.group.matrixAutoUpdate = false;
      scene.add(lion.group);
      // Open on the iconic shot (the first of the dive's landings, stage.ts): Low Library across College Walk.
      const start = landingPose(LANDINGS[0]);
      // With no one steering, the lion does its rounds: out to each stop on the loop and home to Low.
      const tourDirs = TOUR.map((l) => onLoop(l.s, l.offset).dir);
      const hubDir = onLoop(HUB.s, HUB.offset).dir;
      const game = createGame(start.pos, start.heading, TOUR.length);
      game.idleFor = RULES.idle; // the courier is already on its rounds, so the orb turns from the start
      // The lion's body in the vertical (climb.ts). While you play, or once it is up off the street, what
      // stops it is real height: steps are walked up, walls climbed. The autopilot keeps its street plan.
      const body = createBody();
      let climbable = false, climbStride = 0;
      const streetBlocked = (p: Vec3) => isBlocked(p) || marginBlocked(p) || fabricBlocked(p);
      const blocked = (p: Vec3) => (climbable ? wallAt(terrain, p, body.alt) : streetBlocked(p));

      // ── Ink and sizing ─────────────────────────────────────────
      const inkPass = createInk(THREE, inkColor, small ? 2 : 4);
      let redraw = () => {}; // the loop is defined below; resize may run before it exists
      let baseFov: number = CAM.fov; // set by resize (portrait widens it); before resize, which runs at once
      const resize = () => {
        const w = host.clientWidth || 1, h = host.clientHeight || 1;
        renderer.setSize(w, h, false);
        inkPass.setSize(w, h, pixel);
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
      let engaged = false, heroVisible = true, jumpAt = -Infinity, jumpLaunched = true;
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
          typing: !!t && (t.isContentEditable || /^(input|textarea|select|button)$/i.test(t.tagName)),
          modifier: e.metaKey || e.ctrlKey || e.altKey,
        });
        if (act.action === 'ignore') return;
        if (act.claim) e.preventDefault();
        if (act.engage) engaged = true;
        if (act.action === 'jump') {
          if (!e.repeat && !body.airborne && jumpLaunched) {
            jumpAt = clock; // crouch first; it leaves the ground BODY.crouch later
            jumpLaunched = false;
          }
          return;
        }
        keys.add(e.key.toLowerCase());
      };
      const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
      const onBlur = () => keys.clear();
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('scroll', onScroll, { passive: true });
      let pointer: { x: number; y: number } | null = null;
      const pointerAt = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      };
      const onDown = (e: PointerEvent) => {
        if (reduced || stage !== 'play') return;
        pointer = pointerAt(e);
        canvas.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent) => void (pointer && (pointer = pointerAt(e)));
      const onUp = () => (pointer = null);
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      const readInput = (): Input => {
        let forward = 0, turn = 0;
        if (keys.has('w') || keys.has('arrowup')) forward += 1;
        if (keys.has('s') || keys.has('arrowdown')) forward -= 0.5;
        if (keys.has('a') || keys.has('arrowleft')) turn += 1;
        if (keys.has('d') || keys.has('arrowright')) turn -= 1;
        if (pointer) {
          // The camera looks the way the lion faces: steer by how far left or right you hold.
          turn = Math.max(-1, Math.min(1, -(pointer.x - 0.5) * 3));
          forward = 1;
        }
        return { forward, turn, sprint: keys.has('shift') };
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
        if (next !== 'play') keys.clear();
        loop(true);
      };
      const enter = () => {
        if (stage !== 'orb' && stage !== 'rise') return;
        measureOrb();
        const from = toStreet(game.pos).s;
        swingFrom = swingTo = from;
        if (stage === 'orb') {
          // Land on a composed shot: the nearest landing (stage.ts). The globe turns there as the camera falls
          // (orbitS); the lion waits there, facing the place, until RULES.idle passes or a key takes over.
          // (Caught mid-rise, the dive just falls back to where the lion is: a jump there would show.)
          const landing = landingFor(from), pose = landingPose(landing);
          game.pos = pose.pos;
          game.heading = pose.heading;
          game.idleFor = 0;
          game.speed01 = 0;
          if (game.nav) Object.assign(game.nav, { vel: 0, turnRate: 0, path: null, aim: null });
          Object.assign(body, { alt: 0, vAlt: 0, airborne: false, climbing: 0 });
          swingTo = landing.s * K;
          first = true; // the follow camera starts behind the lion where it lands
        } else game.idleFor = RULES.idle; // the courier keeps walking as you arrive; any key takes over
        setStage('dive');
      };
      const leave = () => {
        if (stage !== 'play' && stage !== 'dive') return;
        measureOrb();
        engaged = false;
        setStage('rise');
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
      let clock = 0, last = performance.now(), raf = 0, revealAt = -1;
      const hero = host.closest<HTMLElement>('[data-intro]');
      const rise = () => {
        if (revealAt < 0) revealAt = clock;
        canvas.style.opacity = '1';
        // Only the orb flow stages the hero: with reduced motion the line and its Join button stay as they are.
        if (hero && orbEl && !reduced && !hero.dataset.stage) hero.dataset.stage = stage;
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
      const lionX = new THREE.Vector3(), lionF = new THREE.Vector3(), lionU = new THREE.Vector3(), place = new THREE.Matrix4(), lionScale = new THREE.Vector3(LION, LION, LION);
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
      const centre = new THREE.Vector3();
      const loopAxis = new THREE.Vector3(), orbitDir = new THREE.Vector3(), orbitUp = new THREE.Vector3(), diveDir = new THREE.Vector3(), diveLook = new THREE.Vector3();
      let lastText = '';
      const loopFwd = new THREE.Vector3();
      // The sun: the street sun, or over the viewer's shoulder from orbit (sunToward in stage.ts).
      const SUN = { up: 26, back: 22, left: 58 };
      const SUN_DIST = Math.hypot(SUN.up, SUN.back, SUN.left);
      const streetSun: [number, number, number] = [0, 0, 0], viewDir: [number, number, number] = [0, 0, 0], viewUp: [number, number, number] = [0, 0, 0], sunDir: [number, number, number] = [0, 0, 0];
      const sunAt = new THREE.Vector3();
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
      const touch = window.matchMedia('(hover: none)').matches;

      const frameStep = (now: number) => {
        raf = 0;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        clock += dt;
        const reveal = revealAt < 0 ? 0 : reduced ? 1 : Math.min(1, (clock - revealAt) / REVEAL_SECONDS);
        const input = stage === 'play' ? readInput() : IDLE_INPUT;
        climbable = (stage === 'play' && (input.forward !== 0 || input.turn !== 0 || game.idleFor < RULES.idle)) || body.alt > 0.3;
        if (reveal > 0.2 && !reduced) stepGame(game, input, dt, tourDirs, hubDir, blocked);
        // Up and down: stairs, roofs, the wall in front, a jump.
        const launch = !jumpLaunched && clock - jumpAt >= BODY.crouch;
        if (launch) jumpLaunched = true;
        stepInWorld(body, terrain, game.pos, game.heading, climbable, input.forward > 0, launch, dt);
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
        // The rig shapes a jump: crouch, air, landing.
        const jp = !jumpLaunched ? (Math.min(1, (clock - jumpAt) / BODY.crouch) * 0.15) : airPhase(body);
        // Climbing, the legs keep going though the ground does not move under them (110 stride units ≈ 1 rad of arc).
        if (body.climbing > 0.5 && input.forward > 0) climbStride += (BODY.climb * dt * 110) / R;
        lion.update({
          stride: game.stride + climbStride,
          speed: Math.max(game.speed01 ?? 0, body.climbing * 0.5),
          moving: Math.max(game.moving, body.climbing * 0.5),
          turn: -(game.nav?.turnRate ?? 0), // game.ts counts left as positive
          jump: jp,
          carrying: false,
          time: clock,
          dt,
        });
        // A jump is the body's altitude, already in pos; the rig only shapes the crouch, stretch and landing.
        const rigLift = 0;
        // Climbing: nose up the wall, belly to the stone.
        const kc = body.climbing;
        lionF.copy(fwd).multiplyScalar(1 - kc).addScaledVector(up, kc).normalize();
        lionU.copy(up).multiplyScalar(1 - kc).addScaledVector(fwd, -kc).normalize();
        lionX.crossVectors(lionU, lionF);
        place.makeBasis(lionX, lionU, lionF).scale(lionScale).setPosition(pos.x + up.x * rigLift, pos.y + up.y * rigLift, pos.z + up.z * rigLift);
        lion.group.matrix.copy(place);
        lion.group.matrixWorldNeedsUpdate = true;
        if (soundRef.current) {
          const st = toStreet(game.pos);
          soundRef.current.update({ zone: zoneAt(st.s), s: st.s, offset: st.offset, moving: game.moving, stride: game.stride, time: clock });
        }
        life.update(clock, dt, game.pos, game.heading);
        soul.update(clock, dt, game.pos);

        // Camera: behind and above, easing after the lion; it rises out of the ground as the world reveals.
        const lift = orbEl ? 0 : (1 - reveal) * 6;
        // Pull in when a building is behind the lion, so the camera never ends up inside a wall.
        // Off the street (a roof, a wall it is climbing) the camera rises, backs off and looks down (camera.ts).
        perchRig(body.alt, body.climbing, perch);
        let back = CAM.back + perch.back;
        // Off the street, first rise over whatever is behind (a dome, a parapet) rather than crowd the mane.
        let rise = 0;
        if (climbable) {
          const r = clearance(terrain.spansAt(probe.copy(pos).addScaledVector(fwd, -back).normalize().toArray(probeDir)), body.alt + CAM.up + perch.up);
          if (r !== null) rise = r;
        }
        riseEase += (rise - riseEase) * Math.min(1, dt * 4);
        const camUp = CAM.up + perch.up + riseEase;
        const camBlocked = (d: Vec3) => (climbable ? terrain.spansAt(d).some((s) => s.bottom < body.alt + camUp + 0.5 && s.top > body.alt + camUp - 0.5) : streetBlocked(d));
        while (back > 2.5 && camBlocked(probe.copy(pos).addScaledVector(fwd, -back).normalize().toArray(probeDir))) back -= 0.75;
        backEase += (back - backEase) * Math.min(1, dt * 6);
        // Over the shoulder, with a small bob at the stride.
        // Portrait screens show far more sky than street: there the camera comes closer, rises a little and tips down.
        const tall = tallness(camera.aspect);
        wantPos.copy(pos).addScaledVector(fwd, -backEase * (1 - PORTRAIT.closer * tall)).addScaledVector(up, camUp + PORTRAIT.up * tall + lift + swayAt(game.stride, game.moving)).addScaledVector(right, FEEL.shoulder * (1 - tall));
        wantLook.copy(pos).addScaledVector(fwd, CAM.ahead + perch.ahead).addScaledVector(up, CAM.lookUp + perch.lookUp - PORTRAIT.lookDown * tall).addScaledVector(right, FEEL.lookShoulder * (1 - tall));
        // Bank into turns.
        if (!first) roll = bankStep(roll, yawRate(lastFwd, game.heading, game.pos, dt), dt);
        lastFwd[0] = game.heading[0]; lastFwd[1] = game.heading[1]; lastFwd[2] = game.heading[2];
        const k = first ? 1 : 1 - Math.exp(-dt * 4);
        first = false;
        camPos.lerp(wantPos, k);
        camLook.lerp(wantLook, k);
        camera.position.copy(camPos);
        camera.up.copy(up).addScaledVector(right, -roll).normalize();
        let lookAt = camLook;
        if (stage === 'orb') measureOrb(); // fonts and layout can still move it
        const mix = diveMix(stageT);
        const w = host.clientWidth || 1, h = host.clientHeight || 1;
        // The orb arrives alive (orbLife in stage.ts): it springs up from nothing while it spins into place.
        const appearT = revealAt < 0 ? 0 : reduced ? 1 : Math.min(1, (clock - revealAt) / STAGE.appearSeconds);
        const appear = easeOutBack(appearT);
        if (stageT < 1) {
          // From orbit: along the loop's axis from the sunny side, so the street is the planet's rim and the lion on top.
          const ol = orbLife(clock, appearT, tilt.x, tilt.y);
          const d = orbitDistance(R, Math.max(24, orb.r * STAGE.fill), h, baseFov) / Math.max(0.02, appear);
          // The loop's axis, not the lion's heading: at the start it faces Low, across the loop.
          // While diving, the globe turns the short way to the landing (stage.ts orbitS).
          const lf = onLoop(stage === 'dive' ? orbitS(swingFrom, swingTo, stageT) : toStreet(game.pos).s, 0);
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
        const fov = baseFov + FEEL.fovOpen * (stage === 'play' ? game.speed01 ?? game.moving : 0); // the view opens a little at a run
        const far = Math.max(700, camera.position.length() + R + 60);
        // Off-centre while it is the orb: the planet sits where the orb is on the page.
        const ox = (orb.x - w / 2) * (1 - mix.open), oy = (orb.y - h / 2) * (1 - mix.open);
        const offset = stageT < 1 && (Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5);
        if (Math.abs(camera.fov - fov) > 0.01 || camera.far !== far || offset || camera.view?.enabled) {
          camera.fov = fov;
          camera.far = far;
          if (offset) camera.setViewOffset(w, h, -ox, -oy, w, h);
          else camera.clearViewOffset();
          camera.updateProjectionMatrix();
        }
        const alt = camera.position.length() - R;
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
          const text = mix.text.toFixed(3);
          if (text !== lastText) {
            heroEl.style.setProperty('--hero-text', text);
            heroEl.style.setProperty('--orb-appear', appearT.toFixed(3));
            lastText = text;
          } else if (appearT < 1) heroEl.style.setProperty('--orb-appear', appearT.toFixed(3));
        }
        horizon.update(clock, dt, camera, up);
        ground.update?.(clock);
        sky.mesh.position.copy(camera.position);
        sky.uniforms.uUp.value.copy(up);
        sky.uniforms.uTime.value = clock;

        // The sun rides with you, low (~22°) from the left and a little behind: what you face stays lit (N·L ≈ 0.3),
        // left faces glow, right faces fall to teal shade, and long shadows stripe across the road.
        // From orbit it comes over the viewer's shoulder instead, and swings round to this as the dive turns.
        sunAt.copy(up).multiplyScalar(SUN.up).addScaledVector(fwd, -SUN.back).addScaledVector(right, -SUN.left).divideScalar(SUN_DIST).toArray(streetSun);
        sunToward(sunDir, viewDir, viewUp, streetSun, sunW); // at w = 1 the view's own terms drop out
        sun.position.set(sunDir[0], sunDir[1], sunDir[2]).multiplyScalar(SUN_DIST).add(pos);
        sun.target.position.copy(pos);
        hemi.position.copy(up);

        // Development only: hold the camera on a set pose (to render stills of the world, e.g. the footer art).
        if (devPose) {
          camera.position.set(...devPose.pos);
          camera.up.set(...devPose.up);
          camera.lookAt(...devPose.look);
          camera.fov = devPose.fov;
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
        parts.cull(devCull ? camera.position : centre); // tiles behind the planet's limb draw in no pass (cull.ts); from the centre, all show
        inkPass.render(renderer, scene, camera);
        if (devGrab) {
          const grab = devGrab;
          devGrab = null;
          grab(canvas.toDataURL('image/webp', 0.9));
        }
        if (!reduced) loop();
      };
      redraw = () => loop(true);
      const loop = (resume = false) => {
        if (raf || disposed || revealAt < 0 || !visible || document.visibilityState !== 'visible') return;
        if (resume) last = performance.now();
        raf = requestAnimationFrame(frameStep);
      };

      if (process.env.NODE_ENV === 'development')
        Object.assign(window, {
          __walk: {
            scene,
            camera,
            game,
            lion,
            body,
            /** Hold the camera on a pose (null releases it). */
            pose: (p: typeof devPose) => {
              devPose = p;
              loop(true);
            },
            /** Turn the horizon culling off (false) or on, to compare frames or time them (cull.ts). */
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
        ramp.dispose();
        sky.dispose();
        horizon.dispose();
        ground.dispose();
        parts.dispose();
        signs.dispose();
        life.dispose();
        soul.dispose();
        lion.dispose();
        inkPass.dispose();
        sun.shadow.dispose();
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
