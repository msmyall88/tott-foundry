/**
 * Alphabetical dropdowns: every <select> in the system's windows lists its options alphabetically, unless the
 * list has an order of its own (sizes, levels, craft tiers, life stages, units, numbers…) or the select is
 * marked data-keep-order. Blank / "None" / "Any" entries stay at the top; option groups are sorted inside.
 */
import { MONTHS, SEASONS } from "../calendar/calendar-math.mjs";

let ordered = null;

/** Label sets of the lists that keep their own order. */
function orderedSets() {
  if (ordered) return ordered;
  const C = CONFIG.TOTT ?? {};
  const labels = (obj) => Object.values(obj ?? {}).map(v => (typeof v === "string" ? v : v?.label ?? v?.name ?? "")).filter(Boolean).map(norm);
  ordered = [
    C.sizes, C.craftLevels, C.spellLevels, C.lifeStageLabels, C.professionCompetency, C.drStates, C.hitDieOptions, C.weaponHands,
    C.armorCategories, C.durationUnits, C.activationTypes, C.actionTypes, C.alignments, C.rulesets, C.itemLocations, C.equipSlots, C.acTargets
  ].map(labels).filter(l => l.length > 1).map(l => new Set(l));
  ordered.push(new Set(MONTHS.map(norm)), new Set(SEASONS.map(norm)));
  return ordered;
}

const norm = (t) => String(t ?? "").trim().toLowerCase();
const BLANK = new Set(["", "-1", "none", "all", "any", "auto", "default"]);

function keepsOrder(opts) {
  const values = opts.map(o => o.value);
  if (values.every(v => v !== "" && Number.isFinite(Number(v)))) return true;
  const texts = opts.map(o => norm(o.textContent));
  if (texts.every(t => /^[-+−]?\d/.test(t))) return true;
  return orderedSets().some(set => texts.length > 1 && texts.every(t => set.has(t)));
}

function sortChildren(parent, lang) {
  const opts = [...parent.children].filter(o => o.tagName === "OPTION");
  if (opts.length < 3) return false;
  const lead = [];
  let i = 0;
  while (i < opts.length && (BLANK.has(norm(opts[i].value)) || /^[—–-]+$/.test(norm(opts[i].textContent)))) lead.push(opts[i++]);
  const rest = opts.slice(i);
  if (rest.length < 2 || keepsOrder(rest)) return false;
  const cmp = (a, b) => a.textContent.trim().localeCompare(b.textContent.trim(), lang, { numeric: true, sensitivity: "base" });
  const sorted = [...rest].sort(cmp);
  if (sorted.every((o, k) => o === rest[k])) return false;
  for (const o of [...lead, ...sorted]) parent.appendChild(o);
  return true;
}

/** Sort the options of every select under root. */
export function sortSelects(root) {
  if (!root?.querySelectorAll) return;
  const lang = game.i18n?.lang ?? "en";
  for (const sel of root.querySelectorAll("select:not([data-keep-order])")) {
    const value = sel.multiple ? null : sel.value;
    let changed = sortChildren(sel, lang);
    for (const g of sel.querySelectorAll(":scope > optgroup")) changed = sortChildren(g, lang) || changed;
    if (changed && value !== null) sel.value = value;
  }
}

/** Sort the dropdowns of the system's sheets, apps and dialogs when they render. */
export function registerSortedSelects() {
  Hooks.on("renderApplicationV2", (app, element) => {
    const el = element instanceof HTMLElement ? element : app.element;
    if (!el) return;
    const ours = el.classList?.contains("tott") || app.options?.classes?.includes?.("tott") || app instanceof foundry.applications.api.DialogV2;
    if (ours) sortSelects(el);
  });
}
