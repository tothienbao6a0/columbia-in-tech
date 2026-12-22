import { cn } from '@/lib/utils';

/*
 * The mark is ∈, "is an element of": Columbia in Tech, said in one glyph.
 * The curve is Allo's own C (Regular, ROND 55, display optical size), the C
 * of Columbia, so the mark and the wordmark are one family. The bar inside it,
 * in Columbia blue, is the element: the "in". It floats free of the bowl and
 * runs to the C's tips; its ends take Allo's terminal rounding.
 *
 * Geometry is in font units (2048/em), cut from AlloVariable at wght 400:
 * the box is the C's width by cap height plus overshoot, so at
 * `height: 0.752em` the mark stands exactly as tall as a capital beside it.
 */
export const MARK = { width: 1277, height: 1540 };
const { width: W, height: H } = MARK;
export const C_PATH =
  'M1268 1171Q1221 1285 1136 1367Q1051 1450 940 1495Q830 1540 708 1540Q554 1540 425 1482Q296 1423 200 1318Q105 1214 52 1074Q0 934 0 771Q0 607 52 466Q105 326 200 222Q295 117 424 58Q554 0 708 0Q832 0 943 45Q1054 90 1139 174Q1224 257 1271 372Q1279 390 1277 406Q1276 423 1266 436Q1256 449 1239 456Q1233 459 1230 460Q1226 461 1223 463Q1221 464 1217 466Q1214 467 1210 469Q1206 471 1201 472Q1173 484 1150 474Q1127 464 1117 439Q1086 363 1028 301Q969 238 887 202Q806 165 708 165Q551 165 431 245Q311 325 244 462Q177 599 177 771Q177 941 244 1078Q311 1215 431 1295Q551 1375 708 1375Q806 1375 886 1338Q967 1302 1026 1240Q1085 1178 1116 1103Q1127 1078 1150 1069Q1173 1059 1200 1072Q1205 1073 1209 1075Q1213 1077 1216 1078Q1219 1080 1222 1081Q1225 1083 1228 1084Q1232 1086 1237 1088Q1254 1096 1263 1109Q1273 1121 1274 1137Q1276 1154 1268 1171Z';
export const BAR = { x: 288, y: 687, width: 981, height: 166, rx: 53 };

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn('h-[0.752em] w-auto shrink-0', className)} aria-hidden="true">
      <path d={C_PATH} fill="currentColor" />
      <rect {...BAR} className="mark-bar" style={{ fill: 'var(--columbia-bright)' }} />
    </svg>
  );
}

/**
 * Mark and wordmark, set as one line of type: the mark is the wordmark's own
 * size, so it stands exactly as tall as the C of Columbia beside it (it once
 * stood at 1.7rem against 0.975rem text, nearly twice the capitals). Header
 * text is one size: the logo is 14px like the nav links and Join. It sits
 * on the baseline, nudged down by the C's overshoot, as in the footer.
 * "in" takes the accent, as it does in the mark.
 */
export default function Logo({ showText = true, className }: { showText?: boolean; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-baseline gap-[0.32em] text-sm leading-none text-heading', className)}
    >
      <Mark className="translate-y-[0.0122em]" />
      {showText && (
        <span>
          Columbia <span className="accent">in</span> Tech
        </span>
      )}
    </span>
  );
}
