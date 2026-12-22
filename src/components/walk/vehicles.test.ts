import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { VehicleShape } from './kit';
import { TRAFFIC, VEHICLE_WIDTH } from './life-motion';
import { placedProps } from './layout';
import { patchToon } from './render';
import { createTraffic } from './traffic';
import { withCoat } from './vehicle-mesh';
import { BUS, CAR, KERB, PARKED_KINDS, drivenFit, fitFor, sizeOf, vehicleMesh, vehicleParts, wheelOf, wheelTurn, type VehicleKind } from './vehicles';
import { cityAt } from './world';

const KINDS: VehicleKind[] = [...PARKED_KINDS, 'bus'];
/** A shape's mesh in metres. */
const metres = (kind: VehicleKind, coarse = false) => {
  const unit = vehicleParts(kind, 'slate')[0]!.size[1], mesh = vehicleMesh(`car:${kind}`, coarse);
  return { ...mesh, position: mesh.position.map((v) => v * unit) };
};
const bounds = (p: number[]) => [0, 1, 2].map((k) => [Math.min(...p.filter((_, i) => i % 3 === k)), Math.max(...p.filter((_, i) => i % 3 === k))] as const);
const ALL: VehicleShape[] = [...KINDS.map((k) => `car:${k}` as const), 'car:wheel', 'car:rack', 'car:surfboard', 'car:bikes'];

describe('the models', () => {
  it('are sound meshes: finite, unit normals, light close up and lighter as a silhouette', () => {
    for (const shape of ALL)
      for (const coarse of [false, true]) {
        const { position, normal, coat, triangles } = vehicleMesh(shape, coarse);
        expect(position.every(Number.isFinite) && normal.every(Number.isFinite), shape).toBe(true);
        expect([position.length, normal.length, coat.length]).toEqual([triangles * 9, triangles * 9, triangles * 12]);
        for (let i = 0; i < normal.length; i += 30) expect(Math.hypot(...normal.slice(i - (i % 3), i - (i % 3) + 3))).toBeCloseTo(1, 6);
      }
    for (const kind of KINDS) {
      expect(metres(kind).triangles, kind).toBeLessThan(2800);
      expect(metres(kind, true).triangles, kind).toBeLessThan(520);
    }
  });

  it('fit their space: a parked kind the kerb’s, the bus its lane, mirrors and bumpers a hand over', () => {
    for (const kind of KINDS) {
      const { L, W } = kind === 'bus' ? BUS : CAR, size = sizeOf(kind);
      expect(size.L, kind).toBeLessThanOrEqual(L);
      expect(size.W, kind).toBeCloseTo(W, 6);
      const [x, y, z] = bounds(metres(kind).position);
      expect(Math.max(-x![0], x![1]), kind).toBeLessThan(L / 2 + (kind === 'bus' ? 0.25 : 0.1));
      expect(z![1], kind).toBeCloseTo(-z![0], 6);
      expect(z![1], kind).toBeLessThan(W / 2 + 0.2);
      expect(y![0], kind).toBeGreaterThan(0.1);
    }
  });

  it('set their wheels in open arches: on the ground, inside the flanks, no bodywork over the tyre', () => {
    for (const kind of KINDS) {
      const { diameter, axles } = wheelOf(kind), { W } = sizeOf(kind), { position, coat } = metres(kind);
      const wheels = vehicleParts(kind, 'slate').filter((p) => p.shape === 'car:wheel');
      expect(wheels.map((w) => w.at[0]).sort()).toEqual([...axles, ...axles].sort());
      for (const w of wheels) {
        expect(w.at[1]).toBe(0);
        expect(Math.abs(w.at[2]) + w.size[2] / 2).toBeLessThan(W / 2);
      }
      for (let i = 0; i < position.length / 3; i++) {
        const [x, y, z] = position.slice(i * 3, i * 3 + 3) as [number, number, number], painted = coat[i * 4 + 3] === 1;
        if (painted && Math.abs(z) > W / 2 - 0.2) for (const a of axles) expect(Math.hypot(x - a, y - diameter / 2), kind).toBeGreaterThan(diameter / 2);
      }
    }
  });

  it('carry glass, lamps before and behind, and paint only where the owner chose it', () => {
    for (const kind of KINDS) {
      const { coat, position } = metres(kind);
      const kinds = new Set(coat.filter((_, i) => i % 4 === 3));
      expect(kinds.has(-1), kind).toBe(true);
      expect(kinds.has(1), kind).toBe(kind !== 'taxi' && kind !== 'bus');
      const red = [...Array(position.length / 3).keys()].filter((i) => coat[i * 4]! > 0.5 && coat[i * 4 + 1]! < 0.1);
      expect(red.some((i) => position[i * 3]! < -1.5), kind).toBe(true);
    }
  });
});

describe('who parks and drives where', () => {
  it('gives each city its own mix, the electric hatch San Francisco’s', () => {
    const kinds = (city: keyof typeof KERB) => new Set(Array.from({ length: 60 }, (_, i) => fitFor(city, i).kind));
    expect(kinds('new-york').has('ev')).toBe(false);
    expect(kinds('san-francisco').has('ev')).toBe(true);
    for (const city of ['new-york', 'san-francisco'] as const) {
      expect(kinds(city).size).toBeGreaterThanOrEqual(5);
      expect(KERB[city]).toContain(fitFor(city, -3));
      // The cars parked on the plan: nearly every one of the city's, none more than its share.
      const cars = placedProps().filter((p) => p.pl.prop === 'parkedCar' && !p.pl.opts?.cab && cityAt(p.pl.s) === city);
      const each = KERB[city].map((fit) => cars.filter((c) => fitFor(city, c.pl.s) === fit).length);
      expect(each.filter((n) => n > 0).length).toBeGreaterThanOrEqual(7);
      expect(Math.max(...each)).toBeLessThanOrEqual(4);
    }
  });

  it('drives cars as wide as traffic thinks, hardly shrunk to the length it gives them', () => {
    for (const car of TRAFFIC.flatMap((t) => t.cars)) {
      const size = sizeOf(drivenFit(car).kind);
      expect(size.W).toBeCloseTo(VEHICLE_WIDTH[car.kind], 6);
      expect(car.length / size.L).toBeGreaterThan(0.9);
    }
  });

  it('rolls its wheels as far as it drives', () => {
    expect(wheelTurn(0.64 * Math.PI * 0.25, 0.64, 1)).toBeCloseTo(-Math.PI / 2, 9); // the top goes forward, toward +x
    expect(wheelTurn(1, 0.64, -1)).toBeCloseTo(-wheelTurn(1, 0.64, 1), 12);
  });

  it('stands a driven car nose forward on its wheels', () => {
    const traffic = createTraffic(THREE, new THREE.Texture(), [{ kind: 'taxi', color: 0, length: 4.5 }, { kind: 'bus', color: 0, length: 9 }]);
    expect(traffic.group.children.length).toBe(traffic.draws);
    traffic.place(0, new THREE.Matrix4().makeTranslation(0, 0, 10), 3);
    const body = traffic.group.children[0] as THREE.InstancedMesh, wheels = traffic.group.children[2] as THREE.InstancedMesh;
    expect(new THREE.Vector3(1, 0, 0).transformDirection(body.matrix).z).toBeCloseTo(1, 9);
    expect(wheels.count).toBe(8);
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      wheels.getMatrixAt(i, m);
      expect(p.setFromMatrixPosition(m).y).toBeCloseTo(CAR.wheel / 2, 5);
      expect(Math.abs(p.z - 10)).toBeCloseTo(i < 2 ? 1.36 : 1.34, 5);
    }
    traffic.dispose();
  });

  it('paints by the corner, and says so if three or the parts shader moves', () => {
    const { vertexShader } = patchToon(THREE.ShaderLib.toon.vertexShader, THREE.ShaderLib.toon.fragmentShader);
    expect(withCoat(vertexShader)).toContain('mix(aCoat.rgb, vColor.rgb');
    expect(() => withCoat('void main() {}')).toThrow(/color_vertex/);
  });
});
