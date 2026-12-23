import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TONES, box, sphere } from './kit';
import {
  BEND_GLSL,
  FOLIAGE,
  MAT,
  RAMP,
  SHADOW_INTENSITY,
  SURFACE,
  bendFor,
  buildParts,
  contactShade,
  courseFade,
  framePoint,
  geometryFor,
  materialId,
  partMatrix,
  partsShader,
  patchToon,
  rampTexel,
  type CanopyPart,
  type PlacedPart,
} from './render';
import { LOOP, R, propFrame } from './world';

/** GLSL ES 3.0 reserved words (that are not also keywords we mean to use). */
const GLSL_RESERVED = [
  'flat', 'smooth', 'sample', 'patch', 'input', 'output', 'filter', 'active', 'common', 'partition', 'centroid', 'invariant', 'precise',
  'coherent', 'volatile', 'restrict', 'readonly', 'writeonly', 'resource', 'atomic_uint', 'noperspective', 'subroutine', 'superp', 'buffer',
  'shared', 'asm', 'class', 'union', 'enum', 'typedef', 'template', 'this', 'goto', 'inline', 'noinline', 'public', 'static', 'extern',
  'external', 'interface', 'long', 'short', 'double', 'half', 'fixed', 'unsigned', 'sizeof', 'cast', 'namespace', 'using', 'packed',
];

/** Every identifier a GLSL snippet uses (directives and comments stripped). */
function glslWords(src: string): Set<string> {
  const code = src
    .split('\n')
    .filter((l) => !l.trim().startsWith('#'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  return new Set(code.match(/[A-Za-z_]\w*/g) ?? []);
}

/** Brackets balance: a cheap syntax check where there is no GLSL compiler. */
function balanced(src: string): boolean {
  const open = '([{', close = ')]}';
  const stack: string[] = [];
  for (const ch of src) {
    if (open.includes(ch)) stack.push(ch);
    else if (close.includes(ch) && stack.pop() !== open[close.indexOf(ch)]) return false;
  }
  return stack.length === 0;
}

describe('toon light ramp', () => {
  it('is teal in shade, a thin half-tone at the terminator, warm in light', () => {
    const shade = rampTexel(0), lit = rampTexel(RAMP.size - 1);
    expect(shade[2]).toBeGreaterThan(shade[0]); // cool: more blue than red
    expect(lit[0]).toBeGreaterThan(lit[2]); // warm: more red than blue
    const halves = Array.from({ length: RAMP.size }, (_, i) => rampTexel(i)).filter((t) => t === RAMP.half).length;
    expect(halves).toBeGreaterThanOrEqual(1);
    expect(halves).toBeLessThanOrEqual(2);
    // Light on a face turned away from the sun (N·L = 0 → coord 0.5) falls in shade.
    expect(rampTexel(Math.floor(0.5 * RAMP.size))).toBe(RAMP.shade);
  });
  it('casts shadows at the shade band, not black (a shadowed road read as a navy slab)', () => {
    const luma = (c: readonly number[]) => (0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!) / 255;
    // three: direct light × mix(1, shadow, intensity). A lit face in full shadow keeps 1 − intensity of it.
    const inShadow = luma(RAMP.lit) * (1 - SHADOW_INTENSITY);
    expect(inShadow).toBeCloseTo(luma(RAMP.shade), 6);
    expect(SHADOW_INTENSITY).toBeGreaterThan(0.3);
    expect(SHADOW_INTENSITY).toBeLessThan(0.7);
  });
});

describe('walk renderer geometry', () => {
  it('winds the wedge so every face normal points outward', () => {
    const g = geometryFor(THREE, 'wedge');
    const pos = g.getAttribute('position');
    const centre = new THREE.Vector3(0, 0.35, 0.15);
    for (let i = 0; i < pos.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, i);
      const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
      const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
      const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      const mid = a.clone().add(b).add(c).divideScalar(3);
      expect(n.dot(mid.sub(centre))).toBeGreaterThan(0);
    }
  });

  it('keeps a rigid building in one piece: a high window stays on its wall', () => {
    const f = propFrame({ prop: 'x', s: 30, offset: 20 });
    const wall = new THREE.Vector3().setFromMatrixPosition(partMatrix(THREE, f, box(13.5, 0, 0, 1, 1, 1, 'brick'), new THREE.Matrix4()));
    const high = new THREE.Vector3().setFromMatrixPosition(partMatrix(THREE, f, box(13.5, 30, 0, 1, 1, 1, 'glass'), new THREE.Matrix4()));
    const along = high.clone().sub(wall);
    // Straight up the prop's own axis, 30 m, no outward fan.
    expect(along.length()).toBeCloseTo(30, 6);
    expect(along.normalize().dot(new THREE.Vector3(...f.y))).toBeCloseTo(1, 6);
  });

  it('bends a strip laid along the road onto the curve, upright at every part', () => {
    const f = { ...propFrame({ prop: 'x', s: 30, offset: 12 }), bent: true };
    const m = partMatrix(THREE, f, box(2, 3, 4, 1, 1, 1, 'limestone'), new THREE.Matrix4());
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    expect(p.length()).toBeCloseTo(R + 3, 4);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(m);
    expect(up.dot(p.clone().normalize())).toBeCloseTo(1, 4);
  });
});

describe('material ids', () => {
  it('maps glass, brick and brownstone to their own ids and everything else to plain', () => {
    expect(materialId('glass')).toBe(MAT.glass);
    expect(materialId('brick')).toBe(MAT.brick);
    expect(materialId('brownstone')).toBe(MAT.brownstone);
    for (const t of TONES) if (!['glass', 'brick', 'brownstone'].includes(t)) expect(materialId(t)).toBe(MAT.plain);
    expect(new Set(Object.values(MAT)).size).toBe(Object.keys(MAT).length);
  });
});

describe('surface treatments', () => {
  it('darkens to the contact floor at the ground and recovers by the contact height', () => {
    expect(contactShade(0)).toBeCloseTo(SURFACE.contactFloor, 6);
    expect(contactShade(-1)).toBeCloseTo(SURFACE.contactFloor, 6);
    expect(contactShade(SURFACE.contactHeight)).toBe(1);
    expect(contactShade(10)).toBe(1);
    for (let h = 0; h < 1.2; h += 0.1) expect(contactShade(h + 0.1)).toBeGreaterThanOrEqual(contactShade(h));
  });

  it('draws course lines at ~15% up close and none by 25 m', () => {
    expect(courseFade(5)).toBeCloseTo(0.15, 6);
    expect(courseFade(20)).toBeGreaterThan(0);
    expect(courseFade(20)).toBeLessThan(0.15);
    expect(courseFade(SURFACE.courseFadeFar)).toBe(0);
    expect(courseFade(60)).toBe(0);
  });
});

describe('foliage bend', () => {
  const tree = { ...propFrame({ prop: 'x', s: 40, offset: 11 }), scale: 1.2 };
  const clump: CanopyPart = { ...sphere(1, 8, -1, 3, 'leaf'), canopy: { centre: [0.5, 9, -0.5], radius: 4 } };

  it('maps a frame point exactly where partMatrix puts a part based there (rigid and bent)', () => {
    for (const frame of [tree, { ...tree, bent: true, scale: undefined }]) {
      const at: [number, number, number] = [2, 7, -3];
      const p = new THREE.Vector3().setFromMatrixPosition(partMatrix(THREE, frame, box(...at, 1, 1, 1, 'leaf'), new THREE.Matrix4()));
      const q = framePoint(frame, at);
      expect(p.distanceTo(new THREE.Vector3(...q))).toBeLessThan(1e-6);
    }
  });

  it('puts the crown centre in world space and its radius, scaled, in w; solids stay at zero', () => {
    const b = bendFor(tree, clump);
    expect(b[3]).toBeCloseTo(4 * 1.2, 9);
    expect(bendFor({ ...tree, bent: true }, clump)[3]).toBe(4);
    expect(new THREE.Vector3(b[0], b[1], b[2]).distanceTo(new THREE.Vector3(...framePoint(tree, clump.canopy!.centre)))).toBeLessThan(1e-9);
    expect(bendFor(tree, sphere(0, 2, 0, 0.4, 'leaf'))).toEqual([0, 0, 0, 0]);
  });

  it('keeps the rim jitter outward and about a tenth of the clump', () => {
    expect(FOLIAGE.jitter).toBeGreaterThan(0.05);
    expect(FOLIAGE.jitter).toBeLessThanOrEqual(0.15);
  });

  it('writes aBend and aMat per instance, one drawn mesh per shape', () => {
    const placed: PlacedPart[] = [
      { frame: tree, part: clump },
      { frame: tree, part: box(0, 0, 0, 4, 10, 4, 'brick') },
      { frame: tree, part: box(0, 3, -2.1, 1, 1.5, 0.1, 'glass') },
      { frame: tree, part: sphere(0, 0, 0, 1, 'granite') },
    ];
    const tones = Object.fromEntries(TONES.map((t) => [t, new THREE.Color()])) as Record<(typeof TONES)[number], THREE.Color>;
    const { group, dispose } = buildParts(THREE, placed, tones, new THREE.Texture());
    const meshes = (group.children as THREE.InstancedMesh[]).filter((m) => m.visible);
    expect(meshes.map((m) => m.count).sort()).toEqual([2, 2]);
    const material = meshes[0].material;
    expect(meshes.every((m) => m.material === material)).toBe(true);
    const bySphere = meshes.find((m) => m.geometry.type === 'SphereGeometry')!;
    const bend = bySphere.geometry.getAttribute('aBend') as THREE.InstancedBufferAttribute;
    expect(bend.itemSize).toBe(4);
    expect(bend.getW(0)).toBeCloseTo(4 * 1.2, 5);
    expect(bend.getW(1)).toBe(0);
    const byBox = meshes.find((m) => m.geometry.type === 'BoxGeometry')!;
    const mat = byBox.geometry.getAttribute('aMat') as THREE.InstancedBufferAttribute;
    expect(mat.itemSize).toBe(1);
    expect([mat.getX(0), mat.getX(1)]).toEqual([MAT.brick, MAT.glass]);
    dispose();
  });
});

describe('culling behind the limb', () => {
  const tones = Object.fromEntries(TONES.map((t) => [t, new THREE.Color()])) as Record<(typeof TONES)[number], THREE.Color>;
  const here = propFrame({ prop: 'x', s: 0, offset: 10 });
  const across = propFrame({ prop: 'x', s: LOOP / 2, offset: 10 }); // the far side of the planet
  const build = () => buildParts(THREE, [{ frame: across, part: box(0, 0, 0, 2, 8, 2, 'glass') }, { frame: here, part: box(0, 0, 0, 2, 8, 2, 'brick') }], tones, new THREE.Texture());
  const eyeAt = (f: typeof here, alt: number) => new THREE.Vector3(...f.origin).setLength(R + alt);

  it('draws only what clears the horizon, still in one mesh, its attributes packed together', () => {
    const { group, cull, dispose } = build();
    const mesh = group.children[0] as THREE.InstancedMesh;
    expect(group.children.length).toBe(1);
    expect(mesh.count).toBe(2);
    const aMat = mesh.geometry.getAttribute('aMat') as THREE.InstancedBufferAttribute;
    const placedAt = () => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, 0));
    cull(eyeAt(here, 2.3));
    expect(mesh.count).toBe(1);
    expect(aMat.getX(0)).toBe(MAT.brick);
    expect(placedAt().distanceTo(new THREE.Vector3(...here.origin))).toBeLessThan(3);
    cull(eyeAt(across, 2.3));
    expect(mesh.count).toBe(1);
    expect(aMat.getX(0)).toBe(MAT.glass);
    expect(placedAt().distanceTo(new THREE.Vector3(...across.origin))).toBeLessThan(3);
    // From orbit, side on to both, each shows over its own limb.
    const side = new THREE.Vector3(...here.origin).cross(new THREE.Vector3(0, 1, 0)).setLength(800);
    cull(side.lengthSq() > 0 ? side : new THREE.Vector3(800, 0, 0));
    expect(mesh.count).toBe(2);
    dispose();
  });

  it('uploads only when the set of tiles changes, and only the part drawn', () => {
    const { group, cull, dispose } = build();
    const mesh = group.children[0] as THREE.InstancedMesh;
    const v0 = mesh.instanceMatrix.version;
    cull(eyeAt(here, 2.3));
    const v1 = mesh.instanceMatrix.version;
    expect(v1).toBeGreaterThan(v0);
    expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 }]);
    cull(eyeAt(here, 2.5));
    expect(mesh.instanceMatrix.version).toBe(v1);
    // One prop seen from the far side of the planet: nothing to draw, so nothing to upload.
    const empty = buildParts(THREE, [{ frame: here, part: box(0, 0, 0, 2, 8, 2, 'brick') }], tones, new THREE.Texture());
    const lone = empty.group.children[0] as THREE.InstancedMesh;
    const v2 = lone.instanceMatrix.version;
    empty.cull(eyeAt(across, 2.3));
    expect(lone.count).toBe(0);
    expect(lone.instanceMatrix.version).toBe(v2);
    empty.dispose();
    dispose();
  });
});

describe('parts shader', () => {
  const toon = THREE.ShaderLib.toon;
  const { vertexShader, fragmentShader } = patchToon(toon.vertexShader, toon.fragmentShader);

  it('declares and uses aBend and aMat', () => {
    expect(vertexShader).toMatch(/attribute vec4 aBend;/);
    expect(vertexShader).toMatch(/attribute float aMat;/);
    expect(vertexShader).toContain('aBend.w > 0.0');
    expect(vertexShader).toContain('aBend.xyz');
    expect(vertexShader).toContain('vPartMat = aMat;');
    expect(fragmentShader).toContain('varying float vPartMat;');
    expect(fragmentShader).toContain('int(vPartMat + 0.5)');
  });

  it('jitters before projecting and swaps the normal after, and shades before output', () => {
    const at = (s: string, x: string) => s.indexOf(x);
    expect(at(vertexShader, '#include <begin_vertex>')).toBeLessThan(at(vertexShader, 'foliageJitter(transformed'));
    expect(at(vertexShader, 'foliageJitter(transformed')).toBeLessThan(at(vertexShader, '#include <project_vertex>'));
    expect(at(vertexShader, '#include <project_vertex>')).toBeLessThan(at(vertexShader, 'vNormal = normalize(mix(crownN'));
    // Crowns take cast shadows on their bounding shell, set before three computes the shadow coordinates.
    expect(at(vertexShader, '#include <worldpos_vertex>')).toBeLessThan(at(vertexShader, 'worldPosition.xyz = aBend.xyz'));
    expect(at(vertexShader, 'worldPosition.xyz = aBend.xyz')).toBeLessThan(at(vertexShader, '#include <shadowmap_vertex>'));
    expect(at(fragmentShader, 'outgoingLight *= mix(')).toBeLessThan(at(fragmentShader, '#include <opaque_fragment>'));
    expect(fragmentShader).toContain(`length(vPartWorld) - ${R.toFixed(1)}`);
  });

  it('feeds its uniforms through onBeforeCompile with its own program key', () => {
    const tones = Object.fromEntries(TONES.map((t) => [t, new THREE.Color()])) as Record<(typeof TONES)[number], THREE.Color>;
    const { group, dispose } = buildParts(THREE, [{ frame: propFrame({ prop: 'x', s: 0, offset: 10 }), part: box(0, 0, 0, 1, 1, 1, 'glass') }], tones, new THREE.Texture());
    const material = (group.children[0] as THREE.InstancedMesh).material as THREE.MeshToonMaterial;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: toon.vertexShader, fragmentShader: toon.fragmentShader };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(Object.keys(shader.uniforms).sort()).toEqual(['uCall', 'uCallReach', 'uCourseInk', 'uPrey', 'uPreyEye', 'uSkyHorizon', 'uSkyZenith']);
    expect(shader.fragmentShader).toContain('uniform vec3 uSkyHorizon;');
    expect(material.customProgramCacheKey()).toBe('morningside-parts');
    dispose();
  });

  it('answers him in a program of its own, and gives the page’s own back', () => {
    const tones = Object.fromEntries(TONES.map((t) => [t, new THREE.Color()])) as Record<(typeof TONES)[number], THREE.Color>;
    const built = buildParts(THREE, [{ frame: propFrame({ prop: 'x', s: 0, offset: 10 }), part: box(0, 0, 0, 1, 1, 1, 'glass') }], tones, new THREE.Texture());
    const mesh = built.group.children[0] as THREE.InstancedMesh, own = mesh.material as THREE.MeshToonMaterial;
    expect(own.defines).not.toHaveProperty('PLAYED');
    built.play(true);
    expect((mesh.material as THREE.MeshToonMaterial).defines).toMatchObject({ TOON: '', PLAYED: '' });
    built.play(false);
    expect(mesh.material).toBe(own);
    built.dispose();
    // Without PLAYED the compiler is not told a word of him.
    const { vertexShader, fragmentShader } = patchToon(toon.vertexShader, toon.fragmentShader);
    for (const src of [vertexShader, fragmentShader]) expect(src.replace(/#ifndef PLAYED([^#]*)#else[^#]*#endif/g, '$1').replace(/#ifdef PLAYED[^#]*#endif/g, '')).not.toMatch(/uPrey|uCall/);
  });

  it('throws if three moves a chunk it hooks', () => {
    expect(() => patchToon(toon.vertexShader.replace('#include <project_vertex>', ''), toon.fragmentShader)).toThrow(/project_vertex/);
  });

  it('uses no GLSL reserved word as an identifier, and its brackets balance', () => {
    const g = partsShader();
    for (const src of [BEND_GLSL, ...Object.values(g)]) {
      const words = glslWords(src);
      for (const w of GLSL_RESERVED) expect(words.has(w), `"${w}" in ${src.slice(0, 60)}`).toBe(false);
      expect(balanced(src)).toBe(true);
    }
  });
});
