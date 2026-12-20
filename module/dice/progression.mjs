/**
 * ToTT Master Die Upgrade & Downgrade progression (Chapter 2.5).
 *
 * Rules implemented:
 *  - Faces step through 2 → 3 → 4 → 6 → 8 → 10 → 12 while the dice count stays the same.
 *  - Upgrading a d12 moves to the next count's entry die: 1d12→2d6, 2d12→3d8, 3d12→4d10, 4d12→5d10, 5d12→6d10, 6d12→7d12, Nd12→(N+1)d12.
 *  - Downgrading a count's entry die returns to the previous count's d12 (2d6→1d12, 3d8→2d12 …).
 *  - Below a count's entry die faces continue downward (2d4→2d3→2d2→1d2).
 *  - Below 1d2 the chart continues with penalties: 1d2-1, 1d3-2, 1d4-3, 1d6-5, 1d8-7, 1d10-9, 1d12-11 (results never below 0).
 */
export const FACES = [2, 3, 4, 6, 8, 10, 12];
const ENTRY = { 2: 6, 3: 8, 4: 10, 5: 10, 6: 10 };
const entryFace = (n) => (n <= 1 ? 2 : (ENTRY[n] ?? 12));
const PENALTY = [[2, 1], [3, 2], [4, 3], [6, 5], [8, 7], [10, 9], [12, 11]];

/** A die state: { n, f, pen } where pen>0 means "1dF - pen" penalty chain position. */
function up(d) {
  if (d.pen) {
    const idx = PENALTY.findIndex(([f]) => f === d.f);
    if (idx <= 0) return { n: 1, f: 2, pen: 0 };
    const [f, p] = PENALTY[idx - 1];
    return { n: 1, f, pen: p };
  }
  const i = FACES.indexOf(d.f);
  if (i === -1) return { n: d.n, f: d.f + 2, pen: 0 }; // non-standard face: grow by 2
  if (d.f < 12) return { n: d.n, f: FACES[i + 1], pen: 0 };
  const n = d.n + 1;
  return { n, f: entryFace(n), pen: 0 };
}

function down(d) {
  if (d.pen) {
    const idx = PENALTY.findIndex(([f]) => f === d.f);
    const [f, p] = PENALTY[Math.min(PENALTY.length - 1, idx + 1)];
    return { n: 1, f, pen: p };
  }
  const i = FACES.indexOf(d.f);
  if (i === -1) return { n: d.n, f: Math.max(2, d.f - 2), pen: 0 };
  if (d.n > 1 && d.f === entryFace(d.n)) return { n: d.n - 1, f: 12, pen: 0 };
  if (d.f > 2) return { n: d.n, f: FACES[i - 1], pen: 0 };
  if (d.n > 1) return { n: d.n - 1, f: 2, pen: 0 };
  return { n: 1, f: PENALTY[0][0], pen: PENALTY[0][1] };
}

/**
 * Shift a die by `steps` (positive = upgrades, negative = downgrades).
 * @returns {{n:number,f:number,pen:number}}
 */
export function shiftDie(n, f, steps) {
  let d = { n, f, pen: 0 };
  const fn = steps >= 0 ? up : down;
  for (let s = 0; s < Math.abs(steps); s++) d = fn(d);
  return d;
}

/** Render a die state as formula text, e.g. "2d6" or "max(0, 1d3-2)". `mods` are appended to the die term. */
export function dieToFormula(d, mods = "") {
  if (d.pen) return `max(0, 1d${d.f}${mods} - ${d.pen})`;
  return `${d.n}d${d.f}${mods}`;
}

/** Convenience: "1d6" + 2 → "1d10". */
export function shiftFormula(formula, steps) {
  const m = /^(\d*)d(\d+)$/.exec(String(formula).trim());
  if (!m) return formula;
  return dieToFormula(shiftDie(Number(m[1] || 1), Number(m[2]), steps));
}

/** The visible ladder around a die (for the roll dialog preview). */
export function ladder(formula, range = 5) {
  const out = [];
  for (let s = -range; s <= range; s++) out.push({ steps: s, formula: shiftFormula(formula, s) });
  return out;
}
