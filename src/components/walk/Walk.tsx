'use client';

/*
 * "Morning on Morningside": the hero's world. A tiny planet that is the
 * neighbourhood around Columbia, seen from eye level the way Abeto's
 * Messenger is: College Walk with Low Library and Butler, out the gate onto
 * Broadway, along Riverside, through the brownstone blocks and back. A lion
 * courier walks it; a letter from each alumni city waits on the loop; bring
 * each to Low Library's steps. With no one playing, it does the rounds.
 *
 * Pure, tested: world.ts (street plan), layout.ts (what stands where),
 * kit.ts + props/ (the props), game.ts (rules), render.ts (matrices). Look:
 * toon shading (render.ts), ink lines (ink.ts), painted sky and ground
 * (sky.ts). This file sets up light and camera, reads input, runs the loop.
 */
import { FEEL, bankStep, swayAt, yawRate } from './camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { heroGame } from '@/data/site';
import { RULES, createGame, stepGame, type Input } from './game';
import { INK_LAYER, createInk } from './ink';
import { TONES, type Tone } from './kit';
import { HUB, LETTERS, buildWorld, isBlocked } from './layout';
import { createLife } from './life';
import { createLion } from './lion';
import { createSoul } from './soul';
import { buildParts, toonRamp } from './render';
import { createGround } from './ground';
import { createHorizon } from './horizon';
import { createSigns } from './signs';
import { createSky } from './sky';
import SoundToggle from './SoundToggle';
import { createSoundscape, type Soundscape } from './sound';
import { R, onLoop, toStreet, zoneAt, type Vec3 } from './world';

export const CONVERGE_EVENT = 'cit:converge';

/** Third-person camera: metres behind and above the lion, and how far ahead it looks. */
const CAM = { back: 6.4, up: 1.4, ahead: 10, lookUp: 4.4, fov: 47 }; // low, worm's-eye: buildings loom

const LION = 1.6;
const REVEAL_SECONDS = 1.2;

type Hud = { done: number; total: number; carrying: string | null; playing: boolean; user: boolean; touch: boolean };

export default function Walk({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<Soundscape | null>(null);
  const getSound = useCallback(() => (soundRef.current ??= createSoundscape()), []);
  const [ready, setReady] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);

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
        renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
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
      const sky = createSky(THREE, { top: hex('#4aa6b6'), horizon: hex('#cfe8e2'), cloud: hex('#eef6f1'), cloudShade: hex('#a3d0cc') });
      scene.add(sky.mesh);
      scene.fog = new THREE.Fog(hex('#cfe6e2'), 70, 220);

      const camera = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 700);

      // ── Light: a morning sun and sky that travel with you ──────
      const hemi = new THREE.HemisphereLight(hex('#bfe3e6'), hex('#b89a78'), 0.45) // cool sky, warm bounce off stone and brick;
      const sun = new THREE.DirectionalLight(hex('#ffd6a0'), 2.6) // a low morning sun;
      sun.castShadow = true;
      sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
      Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 });
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.04;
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
      const parts = buildParts(THREE, buildWorld(), tones, ramp);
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

      // ── Letters ────────────────────────────────────────────────
      const letterDirs = LETTERS.map((l) => onLoop(l.s, l.offset).dir);
      const hubDir = onLoop(HUB.s, HUB.offset).dir;
      const hubV = new THREE.Vector3(...hubDir);
      // Each letter: an envelope standing on its edge (body, folded flap, a Columbia-blue stamp),
      // turning slowly over a soft blue ring on the ground so it can be found from afar.
      const envelopeGeo = new THREE.BoxGeometry(0.66, 0.44, 0.05);
      const flapGeo = new THREE.ConeGeometry(0.47, 0.24, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.08);
      const stampGeo = new THREE.BoxGeometry(0.12, 0.14, 0.02);
      const ringGeo = new THREE.RingGeometry(0.75, 1.05, 48).rotateX(-Math.PI / 2);
      const envelopeMat = new THREE.MeshToonMaterial({ color: tones.cream, gradientMap: ramp });
      const flapMat = new THREE.MeshToonMaterial({ color: tones.cream.clone().multiplyScalar(0.93), gradientMap: ramp });
      const stampMat = new THREE.MeshToonMaterial({ color: tones.columbia, gradientMap: ramp });
      const ringMat = new THREE.MeshBasicMaterial({ color: tones.columbia, transparent: true, opacity: 0.45, depthWrite: false });
      const yAxis = new THREE.Vector3(0, 1, 0);
      const envelopes = letterDirs.map((d) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(envelopeGeo, envelopeMat);
        const flap = new THREE.Mesh(flapGeo, flapMat);
        flap.position.set(0, 0.1, 0.035);
        flap.rotation.z = Math.PI;
        const stamp = new THREE.Mesh(stampGeo, stampMat);
        stamp.position.set(0.22, 0.11, 0.035);
        for (const m of [body, flap, stamp]) {
          m.castShadow = true;
          m.layers.enable(INK_LAYER);
          g.add(m);
        }
        g.userData.dir = new THREE.Vector3(...d);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.renderOrder = 1;
        g.userData.ring = ring;
        scene.add(g, ring);
        return g;
      });
      // The delivery pulse: a ring that spreads across the paving at Low's steps.
      const pulseMat = ringMat.clone();
      const pulse = new THREE.Mesh(ringGeo, pulseMat);
      pulse.renderOrder = 1;
      pulse.visible = false;
      scene.add(pulse);

      // ── The lion ───────────────────────────────────────────────
      const lion = createLion(THREE, ramp, { coat: hex('#d9b07a'), mane: hex('#a8592c'), paper: tones.cream });
      lion.group.traverse((o) => o.layers.enable(INK_LAYER));
      lion.group.matrixAutoUpdate = false;
      scene.add(lion.group);
      // Open on the iconic shot: on College Walk, facing Low Library's steps and dome.
      // Mid-walk, so the camera sits clear of the benches and hoop fence; a step off the axis so Alma Mater shows.
      const start = onLoop(HUB.s - 1.6, 0);
      const game = createGame(start.dir, start.right, LETTERS.length);
      game.idleFor = 0; // hold the Low Library shot for a beat before the courier sets off
      const blocked = (p: Vec3) => isBlocked(p);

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
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // ── Input ──────────────────────────────────────────────────
      const keys = new Set<string>();
      // Arrow keys steer only once the visitor has steered with WASD, and stop
      // doing so as soon as the page scrolls: they must keep scrolling the page.
      let engaged = false, heroVisible = true, userPlayed = false;
      const onScroll = () => {
        if (window.scrollY > 24) engaged = false;
      };
      const steerKey = (k: string) => ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k);
      const onKeyDown = (e: KeyboardEvent) => {
        const k = e.key.toLowerCase();
        if (reduced || !heroVisible || !steerKey(k) || e.metaKey || e.ctrlKey || e.altKey) return;
        const t = e.target as HTMLElement | null;
        if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
        if (k.startsWith('arrow') && !engaged) return;
        if (!k.startsWith('arrow')) engaged = true;
        e.preventDefault();
        keys.add(k);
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
        if (reduced) return;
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
        if (forward || turn) userPlayed = true;
        return { forward, turn };
      };

      // ── Rise when "converge" lands ─────────────────────────────
      let clock = 0, last = performance.now(), raf = 0, revealAt = -1;
      const hero = host.closest<HTMLElement>('[data-intro]');
      const rise = () => {
        if (revealAt < 0) revealAt = clock;
        canvas.style.opacity = '1';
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
      const place = new THREE.Matrix4(), lionScale = new THREE.Vector3(LION, LION, LION);
      let hudKey = '';
      let first = true;
      let backEase: number = CAM.back;
      let roll = 0;
      const lastFwd: [number, number, number] = [0, 0, 0];
      const touch = window.matchMedia('(hover: none)').matches;
      const pushHud = () => {
        if (reduced) return;
        const next: Hud = {
          done: game.delivered.filter(Boolean).length,
          total: LETTERS.length,
          carrying: game.carrying >= 0 ? LETTERS[game.carrying].city : null,
          playing: game.idleFor < RULES.idle,
          user: userPlayed,
          touch,
        };
        const key = JSON.stringify(next);
        if (key !== hudKey) {
          hudKey = key;
          setHud(next);
        }
      };

      const frameStep = (now: number) => {
        raf = 0;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        clock += dt;
        const reveal = revealAt < 0 ? 0 : reduced ? 1 : Math.min(1, (clock - revealAt) / REVEAL_SECONDS);
        if (reveal > 0.2 && !reduced) stepGame(game, readInput(), dt, letterDirs, hubDir, blocked);

        up.set(...game.pos);
        fwd.set(...game.heading);
        right.crossVectors(fwd, up).normalize();
        pos.copy(up).multiplyScalar(R);
        // Lion stands at pos, facing its heading (its +z is forward).
        // A little hop of joy when a letter lands.
        const c = game.celebrate ?? -1;
        const hop = c >= 0 && c < 0.7 ? Math.sin((c / 0.7) * Math.PI) * 0.55 : 0;
        place.makeBasis(right.clone().negate(), up, fwd).scale(lionScale).setPosition(pos.x + up.x * hop, pos.y + up.y * hop, pos.z + up.z * hop);
        lion.group.matrix.copy(place);
        lion.group.matrixWorldNeedsUpdate = true;
        lion.update(game.stride, game.moving, game.carrying >= 0, clock);
        if (soundRef.current) {
          const st = toStreet(game.pos);
          soundRef.current.update({ zone: zoneAt(st.s), s: st.s, offset: st.offset, moving: game.moving, stride: game.stride, time: clock });
        }
        life.update(clock, dt, game.pos);
        soul.update(clock, dt, game.pos);

        // Camera: behind and above, easing after the lion; it rises out of the ground as the world reveals.
        const lift = (1 - reveal) * 6;
        // Pull in when a building is behind the lion, so the camera never ends up inside a wall.
        let back = CAM.back;
        while (back > 2.5 && isBlocked(pos.clone().addScaledVector(fwd, -back).normalize().toArray() as Vec3)) back -= 0.75;
        backEase += (back - backEase) * Math.min(1, dt * 6);
        // Over the shoulder, with a small bob at the stride.
        wantPos.copy(pos).addScaledVector(fwd, -backEase).addScaledVector(up, CAM.up + lift + swayAt(game.stride, game.moving)).addScaledVector(right, FEEL.shoulder);
        wantLook.copy(pos).addScaledVector(fwd, CAM.ahead).addScaledVector(up, CAM.lookUp).addScaledVector(right, FEEL.lookShoulder);
        // Bank into turns.
        if (!first) roll = bankStep(roll, yawRate(lastFwd, game.heading, game.pos, dt), dt);
        lastFwd[0] = game.heading[0]; lastFwd[1] = game.heading[1]; lastFwd[2] = game.heading[2];
        const k = first ? 1 : 1 - Math.exp(-dt * 4);
        first = false;
        camPos.lerp(wantPos, k);
        camLook.lerp(wantLook, k);
        camera.position.copy(camPos);
        camera.up.copy(up).addScaledVector(right, -roll).normalize();
        camera.lookAt(camLook);
        const fov = baseFov + FEEL.fovOpen * (game.speed01 ?? game.moving); // the view opens a little at a run
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        horizon.update(clock, dt, camera, up);
        ground.update?.(clock);
        sky.mesh.position.copy(camera.position);
        sky.uniforms.uUp.value.copy(up);
        sky.uniforms.uTime.value = clock;

        // The sun rides with you, low (~22°) from the left and a little behind: what you face stays lit (N·L ≈ 0.3),
        // left faces glow, right faces fall to teal shade, and long shadows stripe across the road.
        sun.position.copy(pos).addScaledVector(up, 26).addScaledVector(fwd, -22).addScaledVector(right, -58);
        sun.target.position.copy(pos);
        hemi.position.copy(up);

        envelopes.forEach((g, i) => {
          const d = g.userData.dir as import('three').Vector3;
          const ring = g.userData.ring as import('three').Mesh;
          g.visible = ring.visible = !game.delivered[i] && game.carrying !== i;
          g.position.copy(d).multiplyScalar(R + 1.05 + Math.sin(clock * 2 + i) * 0.1);
          g.quaternion.setFromUnitVectors(yAxis, d);
          g.rotateY(clock * 0.8 + i);
          ring.position.copy(d).multiplyScalar(R + 0.03);
          ring.quaternion.setFromUnitVectors(yAxis, d);
          ring.scale.setScalar(1 + 0.08 * Math.sin(clock * 2.4 + i));
        });
        const since = game.celebrate ?? -1;
        pulse.visible = since >= 0 && since < 1.4;
        if (pulse.visible) {
          const k = since / 1.4;
          pulse.position.copy(hubV).multiplyScalar(R + 0.04);
          pulse.quaternion.setFromUnitVectors(yAxis, hubV);
          pulse.scale.setScalar(1 + k * 5);
          pulseMat.opacity = 0.55 * (1 - k) * (1 - k);
        }

        inkPass.render(renderer, scene, camera);
        pushHud();
        if (!reduced) loop();
      };
      redraw = () => loop(true);
      const loop = (resume = false) => {
        if (raf || disposed || revealAt < 0 || !visible || document.visibilityState !== 'visible') return;
        if (resume) last = performance.now();
        raf = requestAnimationFrame(frameStep);
      };

      if (process.env.NODE_ENV === 'development') Object.assign(window, { __walk: { scene, camera, game, lion } });

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        watchDone.disconnect();
        window.removeEventListener(CONVERGE_EVENT, rise);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('scroll', onScroll);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        document.removeEventListener('visibilitychange', onVis);
        [envelopeGeo, flapGeo, stampGeo, ringGeo].forEach((g) => g.dispose());
        [envelopeMat, flapMat, stampMat, ringMat, pulseMat].forEach((m) => m.dispose());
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
      {hud && (
        <p
          className="pointer-events-none absolute bottom-5 left-4 z-10 w-max max-w-[calc(100%-6rem)] rounded-full sm:bottom-6 sm:left-6 bg-white/75 px-4 py-1.5 text-left text-[0.8125rem] font-medium text-balance text-[#13284b] shadow-[0_1px_2px_rgb(19_40_75/0.12),0_6px_20px_-8px_rgb(19_40_75/0.3)] backdrop-blur-md"
          // Announce only the visitor's own play, never the autopilot's endless rounds.
          aria-live={hud.user ? 'polite' : 'off'}
          aria-hidden={hud.user ? undefined : true}
        >
          {!hud.user
            ? hud.touch
              ? heroGame.inviteTouch
              : heroGame.invite
            : hud.done === hud.total
              ? heroGame.finished
              : hud.carrying
                ? heroGame.carrying(hud.carrying)
                : heroGame.progress(hud.done, hud.total)}
        </p>
      )}
      {ready && <SoundToggle sound={getSound} label={heroGame.sound} className="absolute right-4 bottom-[19px] z-10 sm:right-6 sm:bottom-[23px]" />}
    </div>
  );
}
