import type { CSSProperties } from 'react';
import type { City } from '@/data/site';
import { arcPath, dotsPath, landGrid, nearestAnchor, project, wrapSegments } from '@/lib/geo';
import { TONES } from '@/lib/palette';
import { initials } from './initials';
import styles from './GeoMap.module.css';

/**
 * Dotted world map: land as a soft warm-gray dot grid, the two chapters as
 * Columbia-blue glowing anchors with pill labels, other cities as tiny dots
 * joined to their nearest anchor by faint arcs. Every blue comes from the one
 * tile palette (src/lib/palette.ts). All geometry comes from src/lib/geo.ts;
 * this file only draws it.
 */
const STEP = 2.5; // degrees between dots
const SPACING = 6; // viewBox units between dots
const grid = landGrid(STEP);
const W = grid.cols * SPACING;
const H = grid.rows * SPACING;
const land = dotsPath(grid.dots, SPACING);

/* Palette blues: deep royal for marks, Columbia for the glow and halo. */
const toneVars = {
  '--geo-mark': TONES.royal.to,
  '--geo-node': TONES.sky.to,
  '--geo-glow': TONES.columbia.to,
  '--geo-halo': TONES.columbia.from,
} as CSSProperties;

const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(2)}%`;
const list = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export default function GeoMap({ cities, caption }: { cities: City[]; caption?: string }) {
  const at = (c: City) => ({ ...c, ...project(c.lat, c.lon, W, H, grid.bounds) });
  const anchors = cities.filter((c) => c.anchor).map(at);
  const nodes = cities.filter((c) => !c.anchor).map(at);

  const arcs = anchors.length
    ? nodes.flatMap((n) => {
        const a = nearestAnchor(n, anchors);
        return wrapSegments(n, a, W).map(([p, q]) => arcPath(p, q, 0.28));
      })
    : [];

  const label =
    `World map. Chapters anchored in ${list(anchors.map((a) => a.name))}` +
    (nodes.length ? `, with alumni in ${list(nodes.map((n) => n.name))}.` : '.');

  return (
    <figure className={styles.geo} style={toneVars}>
      <div className={styles.viewport}>
        <div className={styles.stage}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
            <defs>
              <radialGradient id="geo-glow">
                <stop offset="0%" stopColor="var(--geo-mark)" stopOpacity="0.3" />
                <stop offset="45%" stopColor="var(--geo-glow)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--geo-glow)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path className={styles.land} d={land} />
            <g className={styles.arcs}>
              {arcs.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
            <g className={styles.nodes}>
              {nodes.map((n) => (
                <circle key={n.name} cx={n.x.toFixed(1)} cy={n.y.toFixed(1)} r="2.6" />
              ))}
            </g>
            <g className={styles.anchors}>
              {anchors.map((a) => (
                <g key={a.name} transform={`translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})`}>
                  <circle r="30" fill="url(#geo-glow)" />
                  <circle className={styles.pulse} r="8" />
                  <circle className={styles.core} r="5" />
                </g>
              ))}
            </g>
          </svg>
          <ul className={styles.pins} aria-hidden="true">
            {anchors.map((a) => (
              <li key={a.name} style={{ left: pct(a.x, W), top: pct(a.y, H) }}>
                <span className={styles.full}>{a.name}</span>
                <span className={styles.code}>{initials(a.name)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className={styles.caption}>
        <span className={styles.key}>
          <span className={`${styles.sw} ${styles.swAnchor}`} aria-hidden="true" />
          Chapter
        </span>
        <span className={styles.key}>
          <span className={`${styles.sw} ${styles.swNode}`} aria-hidden="true" />
          Alumni
        </span>
        {caption && <span className={styles.note}>{caption}</span>}
      </figcaption>
    </figure>
  );
}
