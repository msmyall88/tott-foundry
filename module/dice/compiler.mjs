import { shiftDie, dieToFormula } from "./progression.mjs";

/**
 * ToTT Formula Compiler.
 *
 * Converts ToTT shorthand into an evaluable Foundry formula while preserving native modifiers:
 *   Compilation modifiers   : a (Advantage), da (Disadvantage), u (Upgrade), dn (Downgrade)
 *   Custom die modifiers    : p (Protection), t (Doubt), tk (Take Number), crs / crf (Critical Ratio annotations)
 *   Resolution instructions : "… vs dc16 | save16 | skill16 | under14 | ac18 | cover25 | mac30 | opposed17"
 * Die modifiers are re-ordered into the standard ToTT order of operations:
 *   take → rerolls → keep/drop → explode → protection/doubt → clamps → counting → critical annotations.
 * This module has no Foundry dependency so it can be unit-tested in Node.
 */

export const KNOWN_MODIFIERS = ["r", "rr", "x", "xo", "k", "kh", "kl", "d", "dh", "dl", "min", "max", "even", "odd", "cs", "cf", "df", "sf", "ms", "p", "t", "tk", "crs", "crf", "u", "dn", "a", "da"];
const ORDER = { tk: 0, r: 1, rr: 1, k: 2, kh: 2, kl: 2, d: 2, dh: 2, dl: 2, x: 3, xo: 3, p: 4, t: 4, min: 5, max: 5, cs: 6, cf: 6, df: 6, sf: 6, ms: 6, crs: 7, crf: 7, even: 8, odd: 8 };
/** Default values so that Foundry's letter-run modifier splitter never glues two modifiers together. */
const DEFAULTS = { r: () => "1", rr: () => "1", x: f => String(f), xo: f => String(f), k: () => "1", kh: () => "1", kl: () => "1", d: () => "1", dh: () => "1", dl: () => "1" };
const RESOLUTIONS = ["dc", "save", "skill", "under", "ac", "cover", "mac", "opposed"];
export const LIMITS = { maxDice: 200, maxAdvantage: 3 };

const DIE_RE = /(?<![A-Za-z_@.])(\d*)d(\d+)((?:[a-z]+(?:[<>=]{0,2}\d+)?)*)/gi;
const MOD_RE = /([a-z]+)([<>=]{0,2})(\d*)/gi;

/** Parse the modifiers of a single die term. */
export function parseModifiers(modString) {
  const mods = [];
  for (const m of modString.matchAll(MOD_RE)) {
    let cmd = m[1].toLowerCase();
    let op = m[2];
    let val = m[3];
    // Greedy letter runs can glue two modifiers ("kh1" is fine, but "pt" is not valid); split known compounds.
    if (!KNOWN_MODIFIERS.includes(cmd)) {
      const split = splitCompound(cmd);
      if (split) {
        for (let i = 0; i < split.length - 1; i++) mods.push({ cmd: split[i], op: "", val: "" });
        cmd = split[split.length - 1];
      }
    }
    mods.push({ cmd, op, val });
  }
  return mods;
}

function splitCompound(s) {
  // Try to split a run of letters into known modifier names (longest first).
  const names = [...KNOWN_MODIFIERS].sort((a, b) => b.length - a.length);
  const out = [];
  let rest = s;
  while (rest.length) {
    const n = names.find(x => rest.startsWith(x));
    if (!n) return null;
    out.push(n);
    rest = rest.slice(n.length);
  }
  return out;
}

const modText = (m) => `${m.cmd}${m.op}${m.val}`;

/**
 * Compile a ToTT formula.
 * @param {string} formula               Formula with data references already resolved.
 * @param {object} [options]
 * @param {boolean} [options.allowExtremeAdvantage=false]
 * @returns {{formula:string, resolution:object|null, errors:string[], notes:string[], advantage:number, upgrades:number}}
 */
export function compileFormula(formula, options = {}) {
  const errors = [];
  const notes = [];
  let resolution = null;
  let src = String(formula ?? "").trim();

  // 1. Resolution instruction
  const vs = /\s+vs\s+([a-z]+)\s*(-?\d+(?:\.\d+)?)\s*$/i.exec(src);
  if (vs) {
    const type = vs[1].toLowerCase();
    if (!RESOLUTIONS.includes(type)) errors.push(`Unknown resolution instruction "vs ${type}".`);
    else resolution = { type, target: Number(vs[2]) };
    src = src.slice(0, vs.index).trim();
  }
  if (!src) errors.push("Empty formula.");

  let firstAdvantage = 0;
  let totalUpgrades = 0;
  let termIndex = 0;

  // 2. Dice terms
  const out = src.replace(DIE_RE, (match, nStr, fStr, modStr) => {
    const n = nStr === "" ? 1 : Number(nStr);
    const f = Number(fStr);
    termIndex++;
    if (!f || f < 1) { errors.push(`Invalid die "${match}".`); return match; }
    if (n > LIMITS.maxDice) errors.push(`Too many dice in "${match}" (limit ${LIMITS.maxDice}).`);
    const mods = parseModifiers(modStr || "");
    let upg = 0, adv = 0;
    const keep = [];
    for (const m of mods) {
      if (!KNOWN_MODIFIERS.includes(m.cmd)) { errors.push(`Unknown modifier "${modText(m)}" in "${match}".`); continue; }
      const v = m.val === "" ? null : Number(m.val);
      switch (m.cmd) {
        case "u": upg += (v ?? 1); break;
        case "dn": upg -= (v ?? 1); break;
        case "a": adv += (v ?? 1); break;
        case "da": adv -= (v ?? 1); break;
        case "p": case "t": case "crs": case "crf":
          if (v === null) errors.push(`Modifier "${m.cmd}" requires a threshold in "${match}".`);
          keep.push(m); break;
        case "tk":
          if (v === null) errors.push(`Take Number requires a value in "${match}".`);
          else if (v > f) errors.push(`Cannot Take ${v} on a d${f}.`);
          keep.push(m); break;
        case "rr": case "x": {
          // Reject recursive operations that can never terminate.
          const th = v ?? (m.cmd === "rr" ? 1 : f);
          const op = m.op || (m.cmd === "x" ? ">=" : "=");
          const all = (op.includes("<") && th >= f) || (op.includes(">") && th <= 1) || f === 1;
          if (all) errors.push(`"${modText(m)}" on a d${f} would never terminate.`);
          keep.push(m); break;
        }
        default: keep.push(m);
      }
    }
    if (keep.some(m => m.cmd === "tk") && keep.some(m => ["r", "rr", "x", "xo"].includes(m.cmd))) errors.push(`Take Number cannot be combined with rerolls or explosions in "${match}".`);
    if (Math.abs(adv) > LIMITS.maxAdvantage && !options.allowExtremeAdvantage) errors.push(`Advantage beyond Triple (${adv}) is not permitted.`);
    if (termIndex === 1) firstAdvantage = adv;
    totalUpgrades += upg;
    // 3. Upgrades / Downgrades (resolved against one another first)
    let d = { n, f, pen: 0 };
    if (upg) {
      d = shiftDie(n, f, upg);
      notes.push(`${n}d${f} ${upg > 0 ? "upgraded" : "downgraded"} ${Math.abs(upg)}× → ${dieToFormula(d)}`);
    }
    // 4. Order remaining modifiers and make implicit values explicit
    for (const m of keep) if (m.val === "" && DEFAULTS[m.cmd]) m.val = DEFAULTS[m.cmd](d.f);
    keep.sort((a, b) => (ORDER[a.cmd] ?? 9) - (ORDER[b.cmd] ?? 9));
    const hasKeep = keep.some(m => ["k", "kh", "kl", "d", "dh", "dl"].includes(m.cmd));
    // 5. Advantage / Disadvantage
    if (adv) {
      if (hasKeep) errors.push(`Advantage cannot be combined with keep/drop modifiers in "${match}".`);
      if (d.pen) { notes.push("Advantage ignored on a penalty die."); }
      else {
        const count = Math.abs(adv) + 1;
        const k = adv > 0 ? "kh1" : "kl1";
        const before = keep.filter(m => (ORDER[m.cmd] ?? 9) < 2).map(modText).join("");
        const after = keep.filter(m => (ORDER[m.cmd] ?? 9) >= 2).map(modText).join("");
        const one = `${count}d${d.f}${before}${k}${after}`;
        notes.push(`${["", "Advantage", "Double Advantage", "Triple Advantage"][Math.min(3, Math.abs(adv))] || "Advantage"}${adv < 0 ? " (Disadvantage)" : ""}: ${one}`);
        if (d.n === 1) return one;
        return "(" + Array.from({ length: d.n }, () => one).join(" + ") + ")";
      }
    }
    return dieToFormula(d, keep.map(modText).join(""));
  });

  return { formula: out, resolution, errors, notes, advantage: firstAdvantage, upgrades: totalUpgrades };
}

/**
 * Append modifiers to every die term in a formula (used by the roll dialog to target a dice group).
 * @param {string} formula
 * @param {string} mods  e.g. "p2t5"
 * @param {object} [opts]
 * @param {boolean} [opts.firstOnly]
 */
export function appendModifiers(formula, mods, { firstOnly = false } = {}) {
  if (!mods) return formula;
  let done = false;
  return String(formula).replace(DIE_RE, (match) => {
    if (firstOnly && done) return match;
    done = true;
    return match + mods;
  });
}

/** Return the first die term of a formula ("1d20"), or null. */
export function firstDie(formula) {
  DIE_RE.lastIndex = 0;
  const m = new RegExp(DIE_RE.source, "i").exec(String(formula));
  return m ? { n: m[1] === "" ? 1 : Number(m[1]), f: Number(m[2]), text: m[0] } : null;
}

/** Count the dice in a formula after compilation (for safety limits). */
export function countDice(formula) {
  let total = 0;
  for (const m of String(formula).matchAll(new RegExp(DIE_RE.source, "gi"))) total += m[1] === "" ? 1 : Number(m[1]);
  return total;
}
