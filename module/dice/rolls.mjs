/**
 * The ToTT roll pipeline: gather modifiers → (optional) roll dialog → build formula → evaluate → chat card.
 */
import TotTRoll from "./tott-roll.mjs";

/* -------------------------------------------- */
/*  Modifier Engine                             */
/* -------------------------------------------- */

/** Whether an owned item's modifiers currently apply. */
export function itemIsActive(item) {
  const sys = item.system;
  if (CONFIG.TOTT.physicalTypes.includes(item.type)) {
    if (sys.location !== "equipped") return false;
    if (sys.attunement === "required" && !sys.attuned) return false;
  }
  if (item.type === "spell" || item.type === "maneuver") return false; // spells modify only their own rolls
  if (sys.active === false) return false;
  return true;
}

/**
 * Collect modifiers from an actor's items that match any of the given targets.
 * @param {Actor} actor
 * @param {string[]} targets   e.g. ["all", "attack", "attack.melee"]
 * @param {Item} [source]      the item being used (its own modifiers always apply)
 */
export function collectModifiers(actor, targets = [], source = null) {
  const out = [];
  if (!actor) return out;
  const tset = new Set(["all", ...targets]);
  const add = (item, m) => {
    if (!tset.has(m.target) && !(item === source && m.target === "self")) return;
    out.push({ label: m.label || item.name, source: item.name, type: m.type, value: m.value, optional: m.optional, enabled: m.optional ? false : true });
  };
  for (const item of actor.items) {
    if (!item.system.modifiers?.length) continue;
    if (item !== source && !itemIsActive(item)) continue;
    for (const m of item.system.modifiers) if (m.enabled !== false) add(item, m);
  }
  // Condition-driven modifiers
  const statuses = actor.statuses ?? new Set();
  const C = CONFIG.TOTT;
  if (targets.some(t => t.startsWith("attack")) && C.conditionMechanics.attackDisadvantage.some(s => statuses.has(s))) {
    out.push({ label: game.i18n.localize("TOTT.Roll.ConditionDisadvantage"), type: "advantage", value: "-1", optional: false, enabled: true });
  }
  // Over Equip Weight: only skill checks that use the Strength, Dexterity or Constitution modifier ("physical") roll at
  // disadvantage. Attack rolls, saving throws and plain attribute checks are not affected.
  if (actor.system.weights?.equipTier > 0 && targets.includes("skill") && targets.includes("physical")) {
    out.push({ label: game.i18n.localize("TOTT.Roll.EquipWeight"), type: "advantage", value: String(-actor.system.weights.equipTier), optional: false, enabled: true });
  }
  const CM = C.conditionMechanics;
  for (const [cond, keys] of Object.entries(CM.checkDisadvantage ?? {})) {
    if (statuses.has(cond) && keys.some(k => tset.has(`save.${k}`) || tset.has(`check.${k}`))) out.push({ label: C.conditions[cond]?.name ?? cond, type: "advantage", value: "-1", optional: false, enabled: true });
  }
  if (targets.includes("save")) for (const [cond, why] of Object.entries(CM.optionalSaveDisadvantage ?? {})) {
    if (statuses.has(cond)) out.push({ label: `${C.conditions[cond]?.name ?? cond}: ${why}`, type: "advantage", value: "-1", optional: true, enabled: false });
  }
  if (targets.includes("skill.sensory")) for (const [cond, n] of Object.entries(CM.sensoryDisadvantage ?? {})) {
    if (statuses.has(cond)) out.push({ label: C.conditions[cond]?.name ?? cond, type: "advantage", value: String(-n), optional: false, enabled: true });
  }
  return out;
}

/* -------------------------------------------- */
/*  Formula Construction                        */
/* -------------------------------------------- */

const signed = (v) => {
  const s = String(v ?? "").trim();
  if (!s || s === "0") return "";
  return /^[-+]/.test(s) ? ` ${s[0]} ${s.slice(1).trim()}` : ` + ${s}`;
};

/** Append a modifier string to the first die of a formula fragment. */
function modFirstDie(text, mods) {
  if (!mods) return text;
  return text.replace(/(\d*d\d+)((?:[a-z]+[<>=]*\d*)*)/i, (m) => m + mods);
}

function modAllDice(text, mods) {
  if (!mods) return text;
  return text.replace(/(\d*d\d+)((?:[a-z]+[<>=]*\d*)*)/gi, (m) => m + mods);
}

/**
 * Build the final ToTT formula from a roll configuration and the dialog state.
 * @param {object} config  { parts:string[], rollType, isD20, target }
 * @param {object} state   dialog state (see RollDialog)
 * @returns {string}
 */
export function buildFormula(config, state = {}) {
  const parts = (config.parts ?? []).map(p => String(p).trim()).filter(p => p && p !== "0" && p !== "+ 0");
  if (!parts.length) parts.push("0");
  let primary = parts[0];
  let rest = parts.slice(1);

  let adv = Number(state.advantage ?? 0);
  let upg = Number(state.upgrades ?? 0);
  let critWiden = 0;
  const extra = [];
  const primaryMods = { reroll: state.reroll, rerollRecursive: "", protection: state.protection, doubt: state.doubt, explode: state.explode, take: state.take };

  for (const m of state.modifiers ?? []) {
    if (!m.enabled) continue;
    const v = String(m.value ?? "").trim();
    switch (m.type) {
      case "bonus": case "dice": extra.push(v); break;
      case "advantage": adv += Number(v) || 0; break;
      case "upgrade": upg += Number(v) || 0; break;
      case "protection": primaryMods.protection = Math.max(Number(primaryMods.protection) || 0, Number(v) || 0) || ""; break;
      case "doubt": primaryMods.doubt = v; break;
      case "reroll": primaryMods.reroll = Math.max(Number(primaryMods.reroll) || 0, Number(v) || 0) || ""; break;
      case "rerollRecursive": primaryMods.rerollRecursive = v; break;
      case "explode": primaryMods.explode = v || true; break;
      case "critRange": critWiden += Number(v) || 0; break;
      case "take": primaryMods.take = v; break;
    }
  }
  adv = Math.clamp(adv, -3, 3);

  // Die modifiers on the primary die.
  let suffix = "";
  if (primaryMods.take) suffix += `tk${Number(primaryMods.take)}`;
  if (primaryMods.reroll) suffix += `r<=${Number(primaryMods.reroll)}`;
  if (primaryMods.rerollRecursive) suffix += `rr<=${Number(primaryMods.rerollRecursive)}`;
  if (primaryMods.explode) suffix += (primaryMods.explode === true || primaryMods.explode === "true") ? "x" : `x>=${Number(primaryMods.explode)}`;
  if (primaryMods.protection) suffix += `p${Number(primaryMods.protection)}`;
  if (primaryMods.doubt) suffix += `t${Number(primaryMods.doubt)}`;
  const isD20 = config.isD20 !== false && /^\d*d20\b/i.test(primary);
  const cs = Number(state.critSuccess || config.critSuccess || 0) - critWiden;
  if (isD20 && cs && cs < 20) suffix += `crs${Math.max(2, cs)}`;
  if (isD20 && config.critFailure && Number(config.critFailure) > 1) suffix += `crf${Number(config.critFailure)}`;
  if (adv && !primaryMods.take) suffix += adv > 0 ? `a${adv}` : `da${-adv}`;
  primary = modFirstDie(primary, suffix);

  // Upgrades: on checks they apply to the skill/proficiency die; otherwise to every die.
  if (upg) {
    const u = upg > 0 ? `u${upg}` : `dn${-upg}`;
    if (isD20 && rest.some(r => /\d*d\d+/i.test(r))) rest = rest.map(r => modAllDice(r, u));
    else if (!isD20) { primary = modAllDice(primary, u); rest = rest.map(r => modAllDice(r, u)); }
  }

  let formula = [primary, ...rest].join(" + ").replace(/\+\s*-/g, "- ");
  for (const e of extra) formula += signed(e);
  if (Number(state.bonus)) formula += signed(state.bonus);
  if (Number(state.penalty)) formula += ` - ${Math.abs(Number(state.penalty))}`;
  if (state.extraDice) formula += signed(state.extraDice);
  const tType = state.targetType ?? config.target?.type;
  const tVal = state.targetValue ?? config.target?.value;
  if (tType && tVal !== "" && tVal !== null && tVal !== undefined && Number.isFinite(Number(tVal))) formula += ` vs ${tType}${Number(tVal)}`;
  return formula;
}

/* -------------------------------------------- */
/*  Roll Execution                              */
/* -------------------------------------------- */

/**
 * Perform a ToTT roll.
 * @param {object} config
 * @param {Actor} [config.actor]
 * @param {Item} [config.item]
 * @param {string[]} config.parts          formula fragments; data references allowed
 * @param {object} [config.data]           roll data
 * @param {string} config.rollType
 * @param {string} [config.title]          dialog / card title
 * @param {string} [config.flavor]
 * @param {string[]} [config.modifierTargets]
 * @param {object[]} [config.modifiers]    extra automatic modifiers
 * @param {number} [config.advantage]
 * @param {{type:string,value:number}} [config.target]
 * @param {Event} [config.event]
 * @param {boolean} [config.skipDialog]
 * @param {boolean} [config.chat=true]
 * @param {object} [config.rollOptions]
 * @param {object} [config.card]           extra card data (buttons, description, tags)
 * @param {object} [config.flags]          extra message flags under flags.tott
 * @param {Function} [config.afterRoll]    async (roll, card, flags) => void — adjust the card after evaluation
 * @returns {Promise<TotTRoll|null>}
 */
export async function performRoll(config) {
  const actor = config.actor ?? null;
  const data = config.data ?? actor?.getRollData?.() ?? {};
  const parts = (config.parts ?? []).map(p => {
    const s = String(p ?? "").trim();
    return s.includes("@") ? foundry.dice.Roll.replaceFormulaData(s, data, { missing: "0", warn: false }) : s;
  });
  const modifiers = [...collectModifiers(actor, config.modifierTargets ?? [], config.item), ...(config.modifiers ?? [])];
  const cfg = { ...config, parts, modifiers, isD20: config.isD20 ?? /^\d*d20\b/i.test(parts[0] ?? "") };

  const ev = config.event;
  const skipDefault = game.settings.get("tott", "skipDialogDefault");
  let skip = config.skipDialog ?? (ev?.shiftKey ? !skipDefault : skipDefault);
  if (ev?.ctrlKey || ev?.metaKey) { skip = false; cfg.advanced = true; }

  let state;
  if (skip) {
    state = {
      advantage: Number(config.advantage ?? 0), upgrades: Number(config.upgrades ?? 0),
      modifiers: modifiers.map(m => ({ ...m, enabled: m.enabled ?? !m.optional })),
      critSuccess: config.critSuccess ?? "", targetType: config.target?.type ?? "", targetValue: config.target?.value ?? "",
      rollMode: config.rollMode ?? game.settings.get("core", "rollMode")
    };
  } else {
    const { default: RollDialog } = await import("../apps/roll-dialog.mjs");
    state = await RollDialog.prompt(cfg);
    if (!state) return null;
  }

  const formula = buildFormula(cfg, state);
  const rollOptions = {
    rollType: config.rollType ?? "generic",
    critSuccess: Number(state.critSuccess || config.critSuccess || 20),
    critFailure: Number(config.critFailure || 1),
    // For the formula breakdown on the chat card.
    partLabels: (config.labels ?? []).filter(Boolean),
    modLabels: (state.modifiers ?? []).filter(m => m.enabled).map(m => `${m.label}: ${m.type === "bonus" || m.type === "dice" ? m.value : `${CONFIG.TOTT.modifierTypes?.[m.type] ?? m.type} ${m.value}`}`),
    ...(config.rollOptions ?? {})
  };
  const roll = new TotTRoll(formula, data, rollOptions);
  if (roll.options.compileErrors?.length) {
    ui.notifications.error(roll.options.compileErrors.join(" "));
    return null;
  }
  await roll.evaluate();
  const card = { ...(config.card ?? {}) };
  const flags = { ...(config.flags ?? {}) };
  if (typeof config.afterRoll === "function") await config.afterRoll(roll, card, flags);
  if (config.chat === false) return roll;

  const { postRollCard } = await import("../chat/cards.mjs");
  roll.message = await postRollCard({
    actor, item: config.item, rolls: [roll], title: config.title, flavor: config.flavor,
    rollType: rollOptions.rollType, rollMode: state.rollMode, card, flags,
    modifiersUsed: (state.modifiers ?? []).filter(m => m.enabled)
  });
  return roll;
}

/** Simple quick roll of an arbitrary ToTT formula to chat. */
export async function quickRoll(formula, { actor = null, flavor = "", data } = {}) {
  return performRoll({ actor, parts: [formula], data, rollType: "generic", title: flavor || formula, skipDialog: true });
}
