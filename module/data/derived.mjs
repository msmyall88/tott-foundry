/**
 * Central Mechanical Calculation System.
 * Recomputes every effective value from its underlying components (original/permanent/granted/temporary/damage),
 * never altering stored base values, never refilling resources and never rerolling anything.
 */

export const abilityMod = (score) => Math.floor(((Number(score) || 0) - 10) / 2);

/** Whether an owned item's modifiers and stat changes currently apply (equipped physical items, enabled features...). */
export function itemModifiersActive(item) {
  const sys = item.system;
  if (CONFIG.TOTT.physicalTypes.includes(item.type) && sys.location !== "equipped") return false;
  if (item.type === "spell" || item.type === "maneuver") return false;
  if (item.type === "feature" && sys.disabled) return false;
  return true;
}

/**
 * Collect "stat.*" modifiers from an actor's active items.
 * @returns {Map<string, {flat:number, pct:number, sources:string[]}>}
 */
export function collectStatModifiers(actor) {
  const out = new Map();
  const C = CONFIG.TOTT;
  const add = (key, type, value, source) => {
    const v = Number(value);
    if (!Number.isFinite(v) || !v) return;
    const e = out.get(key) ?? { flat: 0, pct: 0, sources: [] };
    if (type === "percent") e.pct += v; else e.flat += v;
    e.sources.push(`${source} ${v >= 0 ? "+" : ""}${v}${type === "percent" ? "%" : ""}`);
    out.set(key, e);
  };
  for (const item of actor.items ?? []) {
    if (!item.system.modifiers?.length || !itemModifiersActive(item)) continue;
    for (const m of item.system.modifiers) {
      if (m.enabled === false || m.optional || !String(m.target).startsWith("stat.")) continue;
      add(m.target.slice(5), m.type, m.value, m.label || item.name);
    }
  }
  // Conditions with defensive side-effects (Lignified, Petrified, Vitrified, pregnancy).
  for (const [cond, map] of Object.entries(C.conditionMechanics.dr ?? {})) {
    if (!actor.statuses?.has(cond)) continue;
    for (const [t, v] of Object.entries(map)) add(`dr.${t}`, "bonus", v, C.conditions[cond]?.name ?? cond);
  }
  return out;
}

/** Maximum result of a simple dice formula such as "4d4" or "5d4+2". */
export function formulaMax(formula) {
  if (!formula) return null;
  let total = 0;
  let found = false;
  for (const m of String(formula).matchAll(/([+-]?)\s*(\d*)d(\d+)|([+-]?)\s*(\d+)(?!d)/g)) {
    if (m[3]) { total += (m[1] === "-" ? -1 : 1) * (Number(m[2] || 1) * Number(m[3])); found = true; }
    else if (m[5]) { total += (m[4] === "-" ? -1 : 1) * Number(m[5]); found = true; }
  }
  return found ? total : null;
}

export function getRuleset() {
  try { return game.settings.get("tott", "ruleset") || "standard"; } catch { return "standard"; }
}

function signed(n) { return n >= 0 ? `+${n}` : `${n}`; }

/**
 * Compute all derived values for a Character / NPC / Mount system data model.
 * @param {foundry.abstract.TypeDataModel} sys
 */
export function computeCreatureData(sys) {
  const actor = sys.parent;
  const C = CONFIG.TOTT;
  const ruleset = getRuleset();
  const R = C.rulesetData[ruleset] ?? C.rulesetData.standard;
  const items = actor.items ?? [];
  const statuses = actor.statuses ?? new Set();
  const bd = sys.breakdown = {};
  const statMods = collectStatModifiers(actor);
  /** Apply "stat.<key>" modifiers to a value; records the sources for tooltips. */
  // Sheet adjustments (edit mode on the Miscellaneous panel): a Bonus adds to the value, an Override replaces it.
  const sheetAdj = (key) => {
    const a = sys.miscMods?.[key.replace(/\./g, "_")];
    if (!a) return null;
    const bonus = Number(a.bonus) || 0;
    const override = a.override === null || a.override === undefined || a.override === "" ? null : Number(a.override);
    return bonus || Number.isFinite(override) ? { bonus, override: Number.isFinite(override) ? override : null } : null;
  };
  const stat = (key, base, { min = -Infinity, round = Math.floor } = {}) => {
    const adj = sheetAdj(key);
    if (adj?.override !== null && adj?.override !== undefined) return adj.override;
    const m = statMods.get(key);
    if (!m && !adj) return base;
    const v = base * (1 + (m?.pct ?? 0) / 100) + (m?.flat ?? 0) + (adj?.bonus ?? 0);
    return Math.max(min, round(v));
  };
  const statNotes = (key) => {
    const adj = sheetAdj(key);
    const notes = [...(statMods.get(key)?.sources ?? [])];
    if (adj?.override !== null && adj?.override !== undefined) notes.push(`Set on the sheet: ${adj.override}`);
    else if (adj?.bonus) notes.push(`Sheet adjustment ${adj.bonus >= 0 ? "+" : ""}${adj.bonus}`);
    return notes;
  };
  sys.statSources = Object.fromEntries([...statMods].map(([k, v]) => [k, v.sources]));
  const sexRules = (() => { try { return game.settings.get("tott", "sexModifiers"); } catch { return true; } })();
  const sex = sexRules ? (sys.details?.sex ?? "") : "";
  const SX = C.sexModifiers[sex] ?? {};
  const pctBonus = (base, pct, minimum = 0) => pct ? Math.max(minimum, Math.floor(base * pct / 100)) : 0;

  const race = items.find(i => i.type === "race");
  const classes = items.filter(i => i.type === "class");
  const features = items.filter(i => i.type === "feature" && !i.system.disabled);
  const raceSys = race?.system;
  const eth = raceSys?.selectedEthnicity ?? null;
  const ethBonus = eth?.bonuses ?? {};
  sys.race = race ? { id: race.id, name: race.name, folk: raceSys.folk, ethnicity: eth?.name ?? "" } : null;

  /* ---------- Primary Attributes ---------- */
  for (const [k, cfg] of Object.entries(C.primaryAttributes)) {
    const a = sys.attributes[k];
    const racial = Number(ethBonus[k]) || 0;
    a.racial = racial;
    a.permanent = a.base;
    a.score = a.override ?? Math.max(0, stat(`attr.${k}`, a.base + racial + a.bonus - a.damage - a.permDamage));
    a.mod = abilityMod(a.score);
    const raceRoll = raceSys?.attributes?.[k];
    a.racialMax = a.max ?? raceRoll?.max ?? formulaMax(raceRoll?.formula) ?? 20;
    a.label = cfg.label;
    bd[k] = [`Base ${a.base}`, racial ? `Ethnicity ${signed(racial)}` : null, a.bonus ? `Bonuses ${signed(a.bonus)}` : null,
      a.damage ? `Damage -${a.damage}` : null, a.permDamage ? `Permanent Damage -${a.permDamage}` : null, ...statNotes(`attr.${k}`), a.override !== null ? `GM Override ${a.override}` : null]
      .filter(Boolean).join("<br>");
  }
  const A = sys.attributes;
  const mod = (k) => A[k].mod;

  /* ---------- Compound Attributes ---------- */
  for (const [k, cfg] of Object.entries(C.compoundAttributes)) {
    const c = sys.compounds[k];
    const racial = Number(ethBonus[k]) || 0;
    const mods = cfg.from.reduce((t, p) => t + mod(p), 0);
    c.racial = racial;
    c.fromMods = mods;
    let sexBonus = SX.compounds?.[k] ?? 0;
    if (sexBonus) {
      const rollMax = formulaMax(raceSys?.compounds?.[k]?.formula);
      if (rollMax !== null) sexBonus = Math.max(0, Math.min(sexBonus, rollMax - c.base));
    }
    c.sexBonus = sexBonus;
    c.score = c.override ?? Math.max(0, stat(`comp.${k}`, c.base + mods + racial + c.bonus + sexBonus - c.damage));
    c.mod = abilityMod(c.score);
    c.label = cfg.label;
    bd[k] = [`Racial roll ${c.base}`, ...cfg.from.map(p => `${C.primaryAttributes[p].label} ${signed(mod(p))}`),
      racial ? `Ethnicity ${signed(racial)}` : null, c.bonus ? `Bonuses ${signed(c.bonus)}` : null,
      c.damage ? `Damage -${c.damage}` : null, ...statNotes(`comp.${k}`), c.override !== null ? `GM Override ${c.override}` : null].filter(Boolean).join("<br>");
  }
  const CP = sys.compounds;

  /* ---------- Level ---------- */
  const classLevels = classes.reduce((t, c) => t + (c.system.levels || 0), 0);
  sys.level = actor.type === "character" ? classLevels : Math.max(sys.details?.level ?? 1, classLevels);
  sys.classSummary = classes.map(c => `${c.name} ${c.system.levels}`).join(" / ");

  /* ---------- Resource access ---------- */
  const access = {};
  for (const r of C.accessResources) {
    access[r] = !!sys.resources[r].access
      || classes.some(c => c.system.resources?.[r]?.access)
      || !!raceSys?.resourceAccess?.[r]
      || features.some(f => f.system.resourceAccess?.[r]);
  }
  if (actor.type !== "character" && C.accessResources.some(r => sys.resources[r].value || sys.resources[r].bonus)) {
    // NPCs and Mounts: any resource with a value is considered accessible.
    for (const r of C.accessResources) access[r] ||= !!(sys.resources[r].value || sys.resources[r].bonus);
  }
  sys.access = access;
  const classBonus = (r) => classes.reduce((t, c) => t + (Number(c.system.resources?.[r]?.bonus) || 0) * (c.system.resources?.[r]?.perLevel ? c.system.levels : 1), 0);
  const investSum = (r) => C.resourceInvestment[r].tiers.slice(0, sys.invest[r] || 0).reduce((t, v) => t + (Number(v) || 0), 0);

  /* ---------- Hit-Dice ---------- */
  const pool = {};
  for (const c of classes) {
    const faces = Number(String(c.system.hitDie || "d6").replace(/\D/g, "")) || 6;
    pool[faces] = (pool[faces] || 0) + (c.system.levels || 0);
  }
  const extraHD = [...(sys.resources.hitDice.extra || []), ...C.resourceInvestment.hitDice.tiers.slice(0, sys.invest.hitDice || 0)];
  for (const d of extraHD) {
    const faces = Number(String(d).replace(/^\d*d/, "")) || 0;
    if (faces) pool[faces] = (pool[faces] || 0) + 1;
  }
  const spent = sys.resources.hitDice.spent || {};
  const hd = sys.resources.hitDice;
  hd.pools = Object.entries(pool).sort((a, b) => Number(b[0]) - Number(a[0])).map(([f, total]) => {
    const used = Math.min(total, Number(spent[f]) || 0);
    return { faces: Number(f), die: `d${f}`, total, spent: used, available: total - used };
  });
  hd.max = hd.override ?? hd.pools.reduce((t, p) => t + p.total, 0);
  hd.value = hd.pools.reduce((t, p) => t + p.available, 0);
  hd.label = hd.pools.map(p => `${p.available}/${p.total}${p.die}`).join(" + ") || "—";
  // Hit-Dice a Short Rest may spend: one, three with Campfire Recovery, plus "stat.shortRestHitDice" modifiers.
  const campfire = features.some(f => f.system.identifier === "campfire-recovery" || f.name === "Campfire Recovery");
  sys.rest = { shortHitDice: Math.max(0, stat("shortRestHitDice", campfire ? 3 : 1)) };

  /* ---------- Hit-Points ---------- */
  const hp = sys.resources.hp;
  const classHP = classes.reduce((t, c) => t + (c.system.hpRolls || []).slice(0, c.system.levels).reduce((s, v) => s + (Number(v) || 0), 0), 0);
  const exhaustion = sys.resources.exhaustion.value || 0;
  const rawHP = A.con.score + classHP + hp.rolled + investSum("hp") + hp.bonus - (hp.permLoss || 0);
  const maleHP = pctBonus(rawHP, SX.hpPct, 1);
  const baseHP = stat("hp", rawHP + maleHP);
  hp.baseMax = baseHP;
  hp.max = Math.max(0, hp.override ?? (baseHP - exhaustion));
  hp.tempMax = A.con.score;
  bd.hp = [`Constitution ${A.con.score}`, classHP ? `Class Hit-Dice ${classHP}` : null, hp.rolled ? `Other Hit-Dice ${hp.rolled}` : null,
    investSum("hp") ? `Experience ${investSum("hp")}` : null, hp.bonus ? `Bonuses ${signed(hp.bonus)}` : null, hp.permLoss ? `Permanent loss -${hp.permLoss}` : null,
    ...statNotes("hp"), exhaustion ? `Exhaustion -${exhaustion}: healing stops at ${hp.max} of ${baseHP}` : null].filter(Boolean).join("<br>");
  // Exhaustion only lowers the ceiling healing can reach: the visible health state is measured
  // against the real maximum, and exhaustion equal to the maximum kills (Chapter 5.10).
  const realMax = hp.override ?? baseHP;
  hp.realMax = realMax;
  hp.exhaustion = exhaustion;
  hp.exhaustPct = realMax ? Math.clamp(Math.round((Math.min(exhaustion, realMax) / realMax) * 100), 0, 100) : 0;
  hp.pct = realMax ? Math.clamp(Math.round((Math.max(0, hp.value) / realMax) * 100), 0, 100) : 0;
  hp.deathAt = -realMax;
  hp.exhaustedDead = realMax > 0 && exhaustion >= realMax;
  // Temporary Hit-Points carry a creature above 100% ("Invigorated").
  const pctRaw = realMax ? ((hp.value + (hp.value > 0 ? Math.max(0, hp.temp || 0) : 0)) / realMax) * 100 : 0;
  hp.state = hp.exhaustedDead ? "Dead" : hp.value < 0 ? "Dying" : hp.value === 0 ? "Unconscious" : (C.visibleHealth.find(h => pctRaw >= h.min)?.label ?? "Bloodied");
  sys.resources.fatigue.max = hp.max;

  /* ---------- Other Resources ---------- */
  const res = sys.resources;
  const st = res.stamina;
  const rawSt = access.stamina ? Math.max(1, mod("str") + mod("dex") + mod("con")) + classBonus("stamina") + investSum("stamina") + st.bonus : 0;
  st.max = st.override ?? (access.stamina ? stat("stamina", rawSt + pctBonus(rawSt, SX.staminaPct, 1)) : 0);
  bd.stamina = `STR ${signed(mod("str"))} + DEX ${signed(mod("dex"))} + CON ${signed(mod("con"))} (min 1)`;

  const mana = res.mana;
  const rawMana = A.luk.score + classBonus("mana") + investSum("mana") + mana.bonus;
  mana.max = Math.max(0, mana.override ?? (access.mana ? stat("mana", rawMana + pctBonus(rawMana, SX.manaPct, 1)) - mana.burn - mana.permBurn : 0));
  mana.maxCastLevel = Math.max(0, mod("luk"));
  bd.mana = `Luck Score ${A.luk.score}${mana.burn + mana.permBurn ? ` − Mana Burn ${mana.burn + mana.permBurn}` : ""}`;

  const sp = res.spellpower;
  const hi = Math.max(A.int.score, A.wis.score);
  const lo = A.int.score >= A.wis.score ? mod("wis") : mod("int");
  const rawSp = hi + lo + classBonus("spellpower") + investSum("spellpower") + sp.bonus;
  sp.max = sp.override ?? (access.spellpower ? stat("spellpower", rawSp + pctBonus(rawSp, SX.spellpowerPct, 1)) : 0);
  sp.maxPrepLevel = Math.max(0, mod("int") + mod("wis"));
  bd.spellpower = `Highest of INT/WIS Score ${hi} + lesser Modifier ${signed(lo)}`;

  const ki = res.ki;
  const best = (keys) => Math.max(...keys.map(mod));
  const kiBase = best(["str", "dex", "con"]) + best(["int", "wis", "per"]) + best(["cha", "dis", "luk"]);
  ki.max = ki.override ?? (access.ki ? stat("ki", Math.max(1, kiBase) + classBonus("ki") + investSum("ki") + ki.bonus) : 0);
  bd.ki = `Highest Body + Mind + Soul Modifiers = ${kiBase} (min 1)`;

  const inf = res.influence;
  inf.max = inf.override ?? (access.influence ? stat("influence", Math.max(1, mod("cha")) + classBonus("influence") + investSum("influence") + inf.bonus + (SX.influence ?? 0)) : 0);
  inf.die = influenceDie(inf.value);
  bd.influence = `Charisma Modifier ${signed(mod("cha"))} (min 1)`;

  const fav = res.favor;
  fav.min = fav.override ?? (access.favor ? stat("favor", A.dis.score + investSum("favor") + classBonus("favor") + fav.bonus) : 0);
  fav.max = null;
  bd.favor = `Minimum Favor = Discipline Score ${A.dis.score}`;

  /* ---------- Equipment & Defenses ---------- */
  let armorAC = 0, shieldAC = 0, armorDP = 0, armorCP = 0, armorMAC = 0, physDR = 0, shieldCover = 0;
  const typedDR = {};
  const typedDP = {};
  let equipWeight = 0, carryWeight = 0;
  const armorProf = sys.proficiencies.armor;
  const armorWeight = [];
  // Containers: an item stored in a container (system.container) adds its weight to the container instead.
  const byId = new Map([...items].map(i => [i.id, i]));
  const isContainer = (i) => i?.type === "equipment" && i.system?.equipmentType === "container";
  const holder = (i) => { const c = byId.get(i.system?.container); return isContainer(c) && c !== i ? c : null; };
  const contents = new Map();
  for (const i of items) {
    if (!C.physicalTypes.includes(i.type)) continue;
    const c = holder(i);
    if (c) { if (!contents.has(c.id)) contents.set(c.id, []); contents.get(c.id).push(i); }
  }
  const ownWeight = (i) => (i.system.final?.weight ?? i.system.weight ?? 0) * (i.system.quantity ?? 1);
  const totalWeight = (i, depth = 0) => ownWeight(i) + (depth > 8 ? 0 : (contents.get(i.id) ?? []).reduce((n, x) => n + totalWeight(x, depth + 1), 0));
  for (const [id, list] of contents) {
    const c = byId.get(id);
    const inside = totalWeight(c) - ownWeight(c);
    c.system.contentsWeight = Math.round(inside * 100) / 100;
    c.system.contentsCount = list.length;
    c.system.totalWeight = Math.round(totalWeight(c) * 100) / 100;
    c.system.overCapacity = (c.system.capacity || 0) > 0 && inside > c.system.capacity;
  }
  for (const i of items) {
    if (!C.physicalTypes.includes(i.type)) continue;
    if (holder(i)) continue;
    const s = i.system;
    const qty = s.quantity ?? 1;
    const unitWeight = s.final?.weight ?? s.weight ?? 0;
    const inside = isContainer(i) ? totalWeight(i) - ownWeight(i) : 0;
    let w = unitWeight * qty + inside;
    const loc = s.location ?? (s.equipped ? "equipped" : "carried");
    if (i.type === "armor" && loc === "equipped") {
      const f = s.final ?? s;
      const factor = s.condition ?? 1;
      const isShield = s.category?.startsWith("shield");
      if (isShield) { shieldAC += (f.ac ?? 0) * factor; shieldCover = Math.max(shieldCover, s.cover || 0); }
      else armorAC += (f.ac ?? 0) * factor;
      armorDP += (f.dp || 0) * factor;
      armorCP += (f.cp || 0) * factor;
      armorMAC += (f.mac || 0) * factor;
      physDR += (s.dr || 0) * factor;
      for (const [t, v] of Object.entries(s.drTypes ?? {})) if (v) typedDR[t] = (typedDR[t] || 0) + v * factor;
      for (const [t, v] of Object.entries(f.drTypes ?? {})) if (v) typedDR[t] = (typedDR[t] || 0) + v * factor;
      // Armor proficiency reduces effective equip weight (Chapter 14.6). Accessories have no table.
      const level = Math.clamp(armorProf[s.category] || 0, 0, 10);
      const red = C.armorProficiencyReduction[s.category]?.[level] ?? 0;
      if (red) armorWeight.push({ name: i.name, reduction: red, saved: Math.round(w * red) / 100 });
      w = w * (1 - red / 100);
    }
    if (loc === "equipped") equipWeight += w;
    if (loc !== "stored") carryWeight += unitWeight * qty + inside;
  }
  let coinWeight = 0;
  for (const [k, c] of Object.entries(C.currencies)) coinWeight += (sys.currency[k] || 0) * c.weight;
  carryWeight += coinWeight;
  // Racial defensive qualities
  for (const [t, v] of Object.entries(raceSys?.drTypes ?? {})) if (v) typedDR[t] = (typedDR[t] || 0) + v;
  for (const [t, v] of Object.entries(raceSys?.dpTypes ?? {})) if (v) typedDP[t] = (typedDP[t] || 0) + v;
  for (const [k, e] of statMods) if (k.startsWith("dr.")) typedDR[k.slice(3)] = (typedDR[k.slice(3)] || 0) + e.flat;

  const def = sys.defenses;
  const noPer = C.conditionMechanics.noPerAC.some(c => statuses.has(c));
  const acMod = (k) => (k === "per" && noPer) ? 0 : R.negativeAC ? mod(k) : Math.max(0, mod(k));
  const fl = Math.floor;
  def.armor = { ac: Math.round(armorAC * 100) / 100, shield: Math.round(shieldAC * 100) / 100, dp: armorDP, cp: armorCP, mac: armorMAC, dr: physDR, cover: shieldCover };
  // Bonuses & Penalties listed on the Combat tab, by source.
  const adjList = (k) => (sys.defenseAdjustments ?? []).filter(a => a.defense === k && Number(a.value));
  const adj = (k) => adjList(k).reduce((t, a) => t + Number(a.value), 0);
  const adjNotes = (k) => adjList(k).map(a => `${a.label || "Adjustment"} ${signed(Number(a.value))}`);
  def.gac.value = def.gac.override ?? stat("gac", fl(acMod("dex") + acMod("per") + acMod("luk") + armorAC + shieldAC + R.gacBase + def.gac.bonus + adj("gac")));
  def.fac.value = def.fac.override ?? stat("fac", fl(acMod("luk") + armorAC + R.facBase + def.fac.bonus + adj("fac")));
  def.dac.value = def.dac.override ?? stat("dac", Math.max(0, Math.max(mod("dex"), noPer ? -Infinity : mod("per"), mod("luk")) + def.dac.bonus + adj("dac")));
  def.mac.value = def.mac.override ?? stat("mac", fl(armorMAC + def.mac.bonus + adj("mac")));
  def.cp.value = def.cp.override ?? stat("cp", fl(armorCP + def.cp.bonus + adj("cp")));
  def.dp.value = def.dp.override ?? stat("dp", fl(armorDP + (raceSys?.dp || 0) + def.dp.bonus + adj("dp")));
  bd.gac = [`DEX ${signed(acMod("dex"))}`, `PER ${signed(acMod("per"))}`, `LUK ${signed(acMod("luk"))}`, `Armor +${def.armor.ac}`, shieldAC ? `Shield +${def.armor.shield}` : null,
    R.gacBase ? `Ruleset Base +${R.gacBase}` : null, def.gac.bonus ? `Bonuses ${signed(def.gac.bonus)}` : null, ...statNotes("gac"), "Decimals round down"].filter(Boolean).join("<br>");
  bd.fac = [`LUK ${signed(acMod("luk"))}`, `Armor +${def.armor.ac}`, R.facBase ? `Ruleset Base +${R.facBase}` : null, def.fac.bonus ? `Bonuses ${signed(def.fac.bonus)}` : null, ...statNotes("fac"), "No DEX, PER or Shield"].filter(Boolean).join("<br>");
  bd.dac = `Highest of DEX/PER/LUK Modifier. Natural attack rolls at or below this value automatically miss.`;
  bd.cp = ["<strong>Critical Protection</strong>: narrows the range on which attackers critically succeed against you. CP 4 means a 19–20 critical becomes a critical only on a natural 20 (the range can never be narrower than a natural 20).",
    `Armor +${fl(armorCP)}`, def.cp.bonus ? `Bonuses ${signed(def.cp.bonus)}` : null, ...statNotes("cp")].filter(Boolean).join("<br>");
  bd.dp = ["<strong>Damage Protection</strong>: subtracted from each damaging hit after Resistance, Weakness or Vulnerability. A successful damaging attack still deals at least 1 Damage unless another rule says otherwise.",
    `Armor +${fl(armorDP)}`, raceSys?.dp ? `Race +${raceSys.dp}` : null, def.dp.bonus ? `Bonuses ${signed(def.dp.bonus)}` : null, ...statNotes("dp")].filter(Boolean).join("<br>");
  bd.mac = "<strong>Magic Armor Class</strong>: a d100 percentage that magical damage and effects must exceed.";
  bd.dac += adjNotes("dac").length ? `<br>${adjNotes("dac").join("<br>")}` : "";
  bd.mac += [`Armor +${fl(armorMAC)}`, def.mac.bonus ? `Bonuses ${signed(def.mac.bonus)}` : null, ...statNotes("mac")].filter(Boolean).map(t => `<br>${t}`).join("");
  for (const k of ["gac", "fac", "mac", "cp", "dp"]) if (adjNotes(k).length) bd[k] += `<br>${adjNotes(k).join("<br>")}`;

  // Damage Resistance per type: clamp to −2..+2; fractional values combine before truncation.
  def.drFinal = {};
  def.dpFinal = {};
  for (const [t, cfg] of Object.entries(C.damageTypes)) {
    if (cfg.healing || t === "ammo") continue;
    let v = (def.dr[t] || 0) + (typedDR[t] || 0) + (cfg.physical ? physDR : 0);
    v = Math.clamp(Math.trunc(v + (v >= 0 ? 1e-9 : -1e-9)), -2, 2);
    def.drFinal[t] = v;
    def.dpFinal[t] = def.dp.value + fl((def.dpTypes[t] || 0) + (typedDP[t] || 0));
  }
  def.drList = Object.entries(def.drFinal).filter(([, v]) => v !== 0).map(([t, v]) => ({ type: t, label: C.damageTypes[t].label, value: v, state: C.drStates[String(v)] }));
  // Every damage type with its state and Damage Protection (shown even without a resistance).
  def.drAll = Object.entries(def.drFinal).map(([t, v]) => ({ type: t, label: C.damageTypes[t].label, value: v, state: C.drStates[String(v)], dp: def.dpFinal[t] }));
  // Shown on the Combat tab: only damage types with DP above 0 or a state other than Normal. General DP (armor, etc.)
  // covers every type, so it is shown once as "All damage types" and a type is listed when it differs from it.
  const generalDP = Number(def.dp.value) || 0;
  def.drGeneralDP = generalDP;
  def.drShown = def.drAll.filter(d => d.value !== 0 || (Number(d.dp) || 0) > generalDP);
  // Magic resistances: spell schools and divine domains (sheet list + "stat.drSchool.*" / "stat.dpDomain.*" modifiers).
  def.magicFinal = { school: {}, domain: {} };
  const addMagic = (kind, key, dr, dp) => {
    if (!key) return;
    const e = def.magicFinal[kind][key] ??= { dr: 0, dp: 0 };
    e.dr += Number(dr) || 0;
    e.dp += Number(dp) || 0;
  };
  for (const m of def.magic ?? []) addMagic(m.kind === "domain" ? "domain" : "school", m.key, m.dr, m.dp);
  for (const [k, e] of statMods) {
    const m = k.match(/^(dr|dp)(School|Domain)\.(.+)$/);
    if (m) addMagic(m[2].toLowerCase(), m[3], m[1] === "dr" ? e.flat : 0, m[1] === "dp" ? e.flat : 0);
  }
  def.magicList = [];
  for (const kind of ["school", "domain"]) for (const [key, e] of Object.entries(def.magicFinal[kind])) {
    e.dr = Math.clamp(Math.trunc(e.dr), -2, 2);
    if (!e.dr && !e.dp) continue;
    const label = kind === "school" ? (C.spellSchools[key]?.label ?? key) : (C.spellDomains[key] ?? key);
    def.magicList.push({ kind, key, label, kindLabel: kind === "school" ? "School" : "Domain", value: e.dr, state: C.drStates[String(e.dr)], dp: e.dp });
  }
  def.magicList.sort((a, b) => a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label));
  // Condition defenses: own values plus race.
  def.conditionFinal = {};
  for (const k of Object.keys(C.conditions)) {
    const v = (def.conditionDefenses?.[k] || 0) + (raceSys?.conditionDefenses?.[k] || 0);
    def.conditionFinal[k] = Math.clamp(v, -2, 2);
  }
  def.conditionList = Object.entries(def.conditionFinal).filter(([, v]) => v !== 0).map(([k, v]) => ({ key: k, label: C.conditions[k].name, value: v, state: C.drStates[String(v)] }));

  /* ---------- Size, Weight & Encumbrance ---------- */
  // Size comes from the race (Chapter 6); features shift it with "stat.sizeSteps". Without a race the sheet's own value is used.
  const sizeKeys = Object.keys(C.sizes);
  sys.sizeSource = race?.system.size && C.sizes[race.system.size] ? "race" : "manual";
  const sizeBase = sys.sizeSource === "race" ? race.system.size : sys.size;
  const sizeShift = stat("sizeSteps", 0);
  const sizeIdx = Math.max(0, sizeKeys.indexOf(sizeBase));
  sys.size = sizeKeys[Math.clamp(sizeIdx + sizeShift, 0, sizeKeys.length - 1)] ?? sizeBase;
  sys.sizeLabel = C.sizes[sys.size]?.label ?? sys.size;
  sys.sizeTooltip = [sys.sizeSource === "race" ? `${race.name}: ${C.sizes[sizeBase]?.label ?? sizeBase}` : null, ...statNotes("sizeSteps")].filter(Boolean).join("<br>");
  const sizeScore = C.sizes[sys.size]?.score ?? 11.5;
  const wMult = R.carryMult;
  const w = sys.weights = {};
  const bodyWeight = Number(sys.details?.weight) || 0;
  const hardcoreBody = ruleset === "hardcore" ? bodyWeight * 0.1 : 0;
  w.equip = Math.round(equipWeight * 10) / 10;
  w.carry = Math.round(carryWeight * 10) / 10;
  w.coins = Math.round(coinWeight * 100) / 100;
  w.armorReduction = armorWeight;
  const rawEquip = (A.str.score + CP.end.score) * wMult + sys.weightBonus.equip;
  const rawCarry = (A.str.score * sizeScore + CP.end.score) * wMult * (sys.mount?.carryMultiplier || 1) + sys.weightBonus.carry + hardcoreBody;
  w.equipMax = Math.round(stat("equipMax", rawEquip + pctBonus(rawEquip, SX.equipPct, SX.equipMin ?? 0), { round: v => v }) * 10) / 10;
  w.carryMax = Math.round(stat("carryMax", rawCarry + pctBonus(rawCarry, SX.carryPct, SX.carryMin ?? 0), { round: v => v }) * 10) / 10;
  bd.equipMax = [`(STR ${A.str.score} + END ${CP.end.score})${wMult !== 1 ? ` × ${wMult}` : ""}`, sys.weightBonus.equip ? `Bonus ${signed(sys.weightBonus.equip)}` : null,
    ...statNotes("equipMax")].filter(Boolean).join("<br>");
  bd.carryMax = [`(STR ${A.str.score} × Size ${sizeScore} + END ${CP.end.score})${wMult !== 1 ? ` × ${wMult}` : ""}`, sys.weightBonus.carry ? `Bonus ${signed(sys.weightBonus.carry)}` : null,
    hardcoreBody ? `Hardcore: 10% of body weight +${Math.round(hardcoreBody * 10) / 10}` : null, ...statNotes("carryMax"),
    `Coins carried: ${w.coins} lb`].filter(Boolean).join("<br>");
  w.total = Math.round((bodyWeight + carryWeight) * 10) / 10;
  const step = Math.max(1, A.str.score);
  w.equipTier = w.equip <= w.equipMax ? 0 : Math.min(4, Math.ceil((w.equip - w.equipMax) / step));
  w.encumbered = w.carry > w.carryMax;
  w.overloaded = w.carry >= w.carryMax * 1.5;
  w.equipPct = w.equipMax ? Math.min(100, Math.round((w.equip / w.equipMax) * 100)) : 0;
  w.carryPct = w.carryMax ? Math.min(100, Math.round((w.carry / w.carryMax) * 100)) : 0;
  w.tierLabel = ["No penalty", "−25% Movement, Disadvantage", "−50% Movement, Double Disadvantage", "−75% Movement, Triple Disadvantage", "−100% Movement, automatic failure"][w.equipTier];
  w.equipOver = Math.max(0, Math.round((w.equip - w.equipMax) * 10) / 10);
  w.tierTooltip = w.equipTier ? [`<strong>${w.tierLabel}</strong>`,
    `Over Equip Weight by ${w.equipOver} lb: one step for every ${step} lb (your STR Score), up to 4 steps.`,
    `Movement −${25 * w.equipTier}%.`,
    w.equipTier >= 4 ? "Skill checks using the STR, DEX or CON modifier automatically fail." : `Skill checks using the STR, DEX or CON modifier roll with ${["", "Disadvantage", "Double Disadvantage", "Triple Disadvantage"][w.equipTier]}. Attack rolls, saving throws and other checks are not affected.`,
    w.equipTier < 4 ? `Next step at ${Math.round((w.equipMax + step * w.equipTier) * 10) / 10} lb.` : null].filter(Boolean).join("<br>") : "";

  /* ---------- Movement ---------- */
  const mvMods = { mult: 1, notes: [], flat: 0, fixed: null };
  if (w.equipTier) { mvMods.mult *= (1 - 0.25 * w.equipTier); mvMods.notes.push(`Equip Weight −${25 * w.equipTier}%`); }
  if (w.overloaded) { mvMods.mult = 0; mvMods.notes.push("Overloaded (50%+ over Carry Weight): 0 ft"); }
  else if (w.encumbered || statuses.has("encumbered")) { mvMods.mult *= 0.5; mvMods.notes.push("Encumbered ×½"); }
  const CM = C.conditionMechanics;
  const halfBy = CM.halfMove.filter(s => statuses.has(s));
  if (halfBy.length) { mvMods.mult *= 0.5; mvMods.notes.push(`${halfBy.map(s => C.conditions[s].name).join(", ")} ×½`); }
  for (const [cond, amount] of Object.entries(CM.moveReduction)) {
    if (!statuses.has(cond)) continue;
    const stacks = C.conditions[cond]?.stacks ? Math.max(1, actor.getConditionStacks?.(cond) ?? 1) : 1;
    mvMods.flat -= amount * stacks;
    mvMods.notes.push(`${C.conditions[cond].name} −${amount * stacks} ft`);
  }
  for (const [cond, ft] of Object.entries(CM.fixedMove)) if (statuses.has(cond)) { mvMods.fixed = ft; mvMods.notes.push(`${C.conditions[cond].name}: ${ft} ft`); }
  const canMoveOut = !!actor.flags?.tott?.canMoveUnconscious;
  const stopBy = CM.noMove.filter(s => statuses.has(s) && !(canMoveOut && (s === "unconscious" || s === "asleep")));
  if (stopBy.length) { mvMods.mult = 0; mvMods.notes.push(`${stopBy.map(s => C.conditions[s].name).join(", ")}: no movement`); }
  sys.movementFinal = {};
  bd.movementTypes = {};
  for (const k of Object.keys(C.movementTypes)) {
    const m = sys.movement[k];
    const racial = Number(raceSys?.movement?.[k]) || 0;
    const base = m.base || racial;
    const notes = [m.base ? `Base ${m.base} ft` : racial ? `${race?.name ?? "Race"} ${racial} ft` : null, m.bonus ? `Bonus ${signed(m.bonus)} ft` : null, ...statNotes(`move.${k}`), ...statNotes("move.all")];
    let raw = stat("move.all", stat(`move.${k}`, base + m.bonus, { round: v => v }), { round: v => v });
    let v = raw * mvMods.mult + (raw > 0 ? mvMods.flat : 0);
    if (raw > 0 && mvMods.mult > 0) v = Math.max(5, Math.floor(v / 5) * 5);
    if (mvMods.fixed !== null && raw > 0 && mvMods.mult > 0) v = Math.min(v, mvMods.fixed);
    sys.movementFinal[k] = Math.max(0, v);
    bd.movementTypes[k] = [...notes, ...mvMods.notes].filter(Boolean).join("<br>") || "No modifiers";
  }
  sys.movementFinal.max = Math.max(...Object.keys(C.movementTypes).map(k => sys.movementFinal[k]));
  sys.movementFinal.hustle = C.conditionMechanics.noHustle.some(c => statuses.has(c)) || sys.movementFinal.max === 0 ? 0 : Math.max(0, stat("hustle", Math.max(5, Math.floor(A.dex.score / 5) * 5)));
  // Movement this round (Chapter 15.1): normal movement up to the highest speed costs no action. Spending a Move Action
  // to Hustle adds the Hustle distance (1 Fatigue per 5 ft beyond normal movement); spending one to Sprint allows twice
  // the Hustle movement (1 Fatigue per 5 ft of the whole distance).
  {
    const mf = sys.movementFinal;
    const used = Math.max(0, Number(sys.movementUsed) || 0);
    const mode = sys.movementMode || "";
    const A = mf.max, H = mf.hustle;
    mf.canHustle = H > 0;
    mf.canSprint = H > 0 && !C.conditionMechanics.noSprint.some(c => statuses.has(c));
    mf.sprint = mf.canSprint ? 2 * (A + H) : 0;
    const allowance = mode === "sprint" ? 2 * (A + H) : mode === "hustle" ? A + H : A;
    mf.mode = mode;
    mf.used = used;
    mf.allowance = allowance;
    mf.remaining = Math.max(0, allowance - used);
    mf.hustling = mode === "hustle";
    mf.sprinting = mode === "sprint";
    mf.hustleUsed = mode === "hustle" ? Math.clamp(used - A, 0, H) : 0;
    mf.hustleLeft = mode === "hustle" ? Math.max(0, allowance - used) : 0;
    mf.over = Math.max(0, used - allowance);
  }
  bd.movement = mvMods.notes.join("<br>") || "No modifiers";

  /* ---------- Senses ---------- */
  sys.sensesFinal = {};
  sys.sensesList = [];
  for (const [k, label] of Object.entries(C.allSenses)) {
    const own = Number(sys.senses[k]) || 0;
    const racial = Number(raceSys?.senses?.[k]) || 0;
    const rating = own || racial || (k === "vision" && actor.type !== "structure" ? 5 : 0);
    const isVision = k in C.senseKeys;
    let dist = rating * A.per.score;
    const femaleBonus = isVision ? pctBonus(dist, SX.visionPct) : 0;
    dist = stat(`sense.${k}`, dist + femaleBonus);
    sys.sensesFinal[k] = Math.max(0, Math.round(dist));
    if (rating || statMods.has(`sense.${k}`) || sheetAdj(`sense.${k}`)) sys.sensesList.push({
      key: k, label, rating, value: sys.sensesFinal[k], vision: isVision, desc: C.senseDescriptions[k],
      tooltip: [`${C.senseDescriptions[k]}`, `Rating ${rating}${own ? "" : racial ? " (race)" : ""} × PER ${A.per.score}`, ...statNotes(`sense.${k}`)].filter(Boolean).join("<br>")
    });
  }

  /* ---------- Skills ---------- */
  for (const [k, label] of Object.entries(C.skillCategories)) {
    const s = sys.skills[k];
    s.count = s.list.length;
    s.rank = Math.max(0, s.count);
    s.die = C.skillDice[Math.min(10, s.rank)];
    s.label = label;
    s.nextDie = s.rank >= 10 ? null : C.skillDice[s.rank + 1];
    s.critSuccess = Math.max(2, 20 - (sys.critical.success || 0) - (s.critRange || 0));
    s.critFailure = Math.min(19, 1 + (sys.critical.failure || 0) + (s.fumbleRange || 0));
    s.flat = (s.rollBonus || 0) - (s.rollPenalty || 0);
  }

  /* ---------- Proficiencies ---------- */
  sys.profDice = { weapons: {}, armor: {}, armorReduction: {} };
  for (const k of Object.keys(C.weaponCategories)) sys.profDice.weapons[k] = C.skillDice[Math.clamp(sys.proficiencies.weapons[k] || 0, 0, 10)];
  for (const k of Object.keys(C.armorProficiencies)) {
    const lvl = Math.clamp(sys.proficiencies.armor[k] || 0, 0, 10);
    sys.profDice.armor[k] = C.skillDice[lvl];
    sys.profDice.armorReduction[k] = C.armorProficiencyReduction[k]?.[lvl] ?? 0;
  }

  /* ---------- Action Economy ---------- */
  sys.actionMax = {};
  sys.actionSources = {};
  const halfActions = CM.halfActions.some(s => statuses.has(s));
  const noActions = CM.noActions.some(s => statuses.has(s));
  const hasFocusClass = classes.filter(c => c.system.focus);
  for (const [k, cfg] of Object.entries(C.actionTypes)) {
    const a = sys.actions[k];
    const src = [];
    let max = cfg.start;
    if (cfg.start) src.push(`Starting ${cfg.start}`);
    if (k === "focus") {
      if (hasFocusClass.length) { const f = Math.max(0, mod("per")); max += f; src.push(`${hasFocusClass.map(c => c.name).join(", ")}: PER Modifier ${signed(f)}`); }
    } else for (const c of classes) {
      const prog = c.system.actions?.[k];
      if (!prog) continue;
      const lv = c.system.levels || 0;
      const add = (Number(prog.base) || 0) + (prog.per > 0 ? Math.floor(lv / prog.per) : 0) + (prog.at > 0 && lv >= prog.at ? 1 : 0);
      const how = [prog.per ? `1 per ${prog.per} levels` : null, prog.at ? `+1 at level ${prog.at}` : null].filter(Boolean).join(", ");
      if (add) { max += add; src.push(`${c.name} ${signed(add)}${how ? ` (${how})` : ""}`); }
    }
    if (a.bonus) { max += a.bonus; src.push(`Bonus ${signed(a.bonus)}`); }
    if (a.purchased) { max += a.purchased; src.push(`Purchased with XP ${signed(a.purchased)}`); }
    for (const adj of sys.actionAdjustments ?? []) if (adj.action === k && adj.value) { max += adj.value; src.push(`${adj.label || "Adjustment"} ${signed(adj.value)}`); }
    const sm = statMods.get(`action.${k}`);
    if (sm) { max = stat(`action.${k}`, max); src.push(...sm.sources); }
    if (a.override !== null) { max = a.override; src.push(`GM Override ${a.override}`); }
    if (halfActions && max > 0) { max = Math.max(1, Math.ceil(max / 2)); src.push("Condition: halved (round up, min 1)"); }
    const blocked = noActions || CM.onlyMove.some(s => statuses.has(s)) && k !== "move"
      || (CM.noAttackBonusReaction.some(s => statuses.has(s)) && ["attack", "bonus", "reaction"].includes(k))
      || (CM.noReactions.some(s => statuses.has(s)) && k === "reaction")
      || (CM.noFree.some(s => statuses.has(s)) && k === "free");
    if (blocked) { max = 0; src.push("Condition: unavailable"); }
    sys.actionMax[k] = Math.max(0, max);
    sys.actionSources[k] = src;
  }

  /* ---------- Critical Ratio ---------- */
  sys.critRatio = { success: Math.max(2, 20 - stat("critSuccess", sys.critical.success || 0)), failure: Math.min(19, 1 + stat("critFailure", sys.critical.failure || 0)) };

  /* ---------- Spellcasting summary ---------- */
  sys.spellcasting = {
    arcaneMaxLevel: Math.max(0, mod("luk")),
    divineMinLevel: Math.max(0, mod("dis")),
    eldritchMaxPrep: sp.maxPrepLevel,
    prepared: items.filter(i => i.type === "spell" && i.system.spellType === "eldritch" && i.system.prepared).reduce((t, i) => t + (i.system.level || 0), 0)
  };

  /* ---------- Age, Lifespan & Life Stage ---------- */
  const age = Number(sys.details?.age) || 0;
  const baseLife = Number(raceSys?.lifespan) || 0;
  const lifespan = baseLife ? stat("lifespan", baseLife + pctBonus(baseLife, SX.lifespanPct)) : 0;
  sys.lifespan = lifespan;
  let stage = null;
  if (raceSys?.stageRanges) {
    // Stages scale with the character's own lifespan (female, features).
    const scale = baseLife ? lifespan / baseLife : 1;
    for (const k of C.lifeStages) {
      const r = raceSys.stageRanges[k];
      if (r && age >= r.min * scale && age <= (r.max === Infinity ? Infinity : (r.max + 1) * scale - 1e-9)) stage = k;
    }
    if (!stage && age > 0) {
      const last = C.lifeStages.slice().reverse().find(k => raceSys.stageRanges[k]);
      if (last && age < raceSys.stageRanges[last].max * scale) stage = last;
    }
  }
  sys.lifeStage = lifespan && age > lifespan ? "dead" : stage;
  sys.lifeStageLabel = sys.lifeStage === "dead" ? "Dead" : (C.lifeStageLabels[sys.lifeStage] ?? "");
  bd.lifespan = [`${race?.name ?? "Race"} lifespan ${baseLife}`, ...statNotes("lifespan")].filter(Boolean).join("<br>");

  /* ---------- Languages ---------- */
  const lang = sys.languages ?? { spoken: [], written: [] };
  const racialLangs = [...(raceSys?.languageKeys ?? [])];
  for (const b of items.filter(i => i.type === "background")) racialLangs.push(...(b.system.languageKeys ?? []));
  sys.languageInfo = {
    native: [...new Set(racialLangs)],
    extraSpoken: stat("languagesSpoken", Math.max(0, mod("int") - 1)),
    extraWritten: stat("languagesWritten", Math.max(0, mod("wis") - 1))
  };

  /* ---------- Miscellaneous statistics ---------- */
  const heightIn = (Number(sys.details?.height?.ft) || 0) * 12 + (Number(sys.details?.height?.in) || 0);
  const misc = sys.misc = {};
  const endMod = CP.end.mod;
  misc.breath = { value: stat("breath", 6 + mod("con") + Math.max(0, endMod)), tooltip: [`6 + CON Modifier ${signed(mod("con"))}`, `+ positive END Modifier ${signed(Math.max(0, endMod))}`, ...statNotes("breath")].join("<br>") };
  misc.hunger = { value: stat("hunger", 6 + mod("con") + (SX.hunger ?? 0)), tooltip: [`6 + CON Modifier ${signed(mod("con"))}`, "Starving below half", ...statNotes("hunger")].filter(Boolean).join("<br>") };
  misc.thirst = { value: stat("thirst", Math.max(1, 3 + mod("con"))), tooltip: [`3 + CON Modifier ${signed(mod("con"))} (minimum 1)`, "Dehydrated below half", ...statNotes("thirst")].join("<br>") };
  const safeFallBase = heightIn ? Math.floor((heightIn * 2) / 12 * 10) / 10 : null;
  const safeFall = safeFallBase === null ? (sheetAdj("safeFall")?.override ?? null) : stat("safeFall", safeFallBase, { round: v => Math.round(v * 10) / 10 });
  misc.safeFall = { value: safeFall, tooltip: [heightIn ? `2 × height (${Math.floor(heightIn / 12)}'${Math.round(heightIn % 12)}")` : "Enter the character's height", ...statNotes("safeFall")].join("<br>") };
  misc.hustle = { value: sys.movementFinal.hustle, tooltip: [`DEX Score ${A.dex.score}, rounded down to 5 ft`, ...statNotes("hustle")].join("<br>") };
  misc.vision = { value: sys.sensesFinal.vision, tooltip: sys.sensesList.find(x => x.key === "vision")?.tooltip ?? "" };
  misc.languages = { value: `${sys.languageInfo.extraSpoken} / ${sys.languageInfo.extraWritten}`, tooltip: `Speak: INT Modifier ${signed(mod("int"))} − 1 = ${sys.languageInfo.extraSpoken}<br>Read & write: WIS Modifier ${signed(mod("wis"))} − 1 = ${sys.languageInfo.extraWritten}` };

  // Hardcore sex rules are applied silently: the sheet never names them (they are part of the base value).
  const hc = ruleset === "hardcore" ? sex : "";
  const ft = (inches) => `${Math.floor(inches / 12)}'${Math.round(inches % 12)}"`;
  const hm = (minutes) => `${Math.floor(minutes / 60)}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;

  // Grip / Deadhang: (STR + END × 1.5) ÷ 6 rounds.
  let grip = (A.str.score + CP.end.score * 1.5) / 6;
  if (hc === "female") grip -= Math.max(1, grip * 0.2);
  misc.grip = { value: stat("grip", Math.max(0, Math.floor(grip))), tooltip: [`(STR ${A.str.score} + END ${CP.end.score} × 1.5) ÷ 6`, ...statNotes("grip")].join("<br>") };

  // Grapple size: height scaled by Strength (10% per point from 10) plus the Strength score in inches.
  if (heightIn) {
    const strPct = (A.str.score - 10) * 10;
    const gripHeight = stat("grappleHeight", Math.max(0, heightIn * (hc === "male" ? 1.15 : 1) * (1 + strPct / 100) + A.str.score), { round: v => Math.round(v) });
    const sizeKey = Object.entries(C.sizes).find(([, z]) => gripHeight <= z.maxHeight)?.[0] ?? "beyond";
    misc.grapple = { value: `${C.sizes[sizeKey].label} (${ft(gripHeight)})`, size: sizeKey, height: gripHeight,
      tooltip: [`Height ${ft(heightIn)} ${strPct >= 0 ? "+" : "−"} ${Math.abs(strPct)}% (STR ${A.str.score}) + ${A.str.score} in = ${ft(gripHeight)}`, `You may grapple creatures up to ${C.sizes[sizeKey].label} size`, ...statNotes("grappleHeight")].join("<br>") };
  } else misc.grapple = { value: null, tooltip: "Enter the character's height" };

  // Fertility (Chapter 21.3). Improved Fertility doubles Constitution's contribution.
  const improvedFert = features.some(f => f.system.identifier === "improved-fertility" || f.name === "Improved Fertility");
  const fertCon = improvedFert ? A.con.score * 2 : A.con.score;
  const fertSame = stat("fertility.same", Math.max(0, fertCon + CP.met.mod));
  const fertOther = stat("fertility.other", Math.ceil(fertSame / 2));
  const fertCreature = stat("fertility.creature", Math.max(1, (improvedFert ? mod("con") * 2 : mod("con")) + CP.met.mod));
  const folkName = C.folkTypes[raceSys?.folk] ?? (raceSys?.folk || "your Folk");
  misc.fertility = { value: `${fertSame}% / ${fertOther}% / ${fertCreature}%`, same: fertSame, other: fertOther, creature: fertCreature,
    tooltip: [`<strong>Same Folk</strong> (${folkName}): CON Score ${fertCon}${improvedFert ? " (doubled)" : ""} + MET Modifier ${signed(CP.met.mod)} = ${fertSame}%`,
      `<strong>Other Folk</strong> (any other Folk Type): half, rounded up = ${fertOther}%`,
      `<strong>Other Creature</strong> (non-humanoid creatures, such as dragons): CON Modifier ${signed(improvedFert ? mod("con") * 2 : mod("con"))} + MET Modifier ${signed(CP.met.mod)} (minimum 1) = ${fertCreature}%`,
      "Partners add their scores together for the chance of conception.", ...statNotes("fertility.same"), ...statNotes("fertility.other"), ...statNotes("fertility.creature")].join("<br>") };

  // Sleep rating: uninterrupted sleep and total rest needed.
  const sleepUn = stat("sleepUninterrupted", Math.max(0, 360 - CP.end.score * 3));
  const sleepTotal = stat("sleepTotal", Math.max(sleepUn, 480 - CP.end.score * 4));
  misc.sleep = { value: `${hm(sleepUn)} / ${hm(sleepTotal)}`, uninterrupted: sleepUn, total: sleepTotal,
    tooltip: [`Uninterrupted sleep: 6 hours − END ${CP.end.score} × 3 min = ${hm(sleepUn)}`, `Total rest: 8 hours − END ${CP.end.score} × 4 min = ${hm(sleepTotal)}`, ...statNotes("sleepUninterrupted"), ...statNotes("sleepTotal")].join("<br>") };

  // Poison tolerance: largest stack whose total damage n(n+1)/2 still leaves 0 HP or more from full health.
  const hpCap = Math.max(0, hp.max);
  const tolBase = Math.max(0, Math.floor((Math.sqrt(8 * hpCap + 1) - 1) / 2));
  const tol = stat("poisonTolerance", tolBase);
  const tri = (n) => (n * (n + 1)) / 2;
  misc.poison = { value: tol, tooltip: [`Maximum Hit-Points ${hpCap}`, `${tolBase} stacks deal ${tri(tolBase)} damage in total; ${tolBase + 1} stacks deal ${tri(tolBase + 1)}`, "Before poison resistance or saving throws", ...statNotes("poisonTolerance")].join("<br>") };

  // Vision angle: 10° per point of PER Score (minimum 90°, maximum 360°); males +15° under Hardcore sex rules.
  const arcBase = Math.max(90, 10 * A.per.score);
  const arc = stat("visionArc", Math.min(360, arcBase + (hc === "male" ? 15 : 0)), { round: v => Math.clamp(Math.floor(v), 0, 360) });
  misc.visionArc = { value: arc, tooltip: [`10° × PER Score ${A.per.score} = ${10 * A.per.score}° (minimum 90°, maximum 360°)`, hc === "male" ? "Male +15°" : null, ...statNotes("visionArc")].filter(Boolean).join("<br>") };

  // Comfortable temperature range (°F).
  const raceTemp = raceSys?.temperature ?? {};
  const tMinBase = Number.isFinite(raceTemp.min) && raceTemp.min !== null ? raceTemp.min : 59;
  const tMaxBase = Number.isFinite(raceTemp.max) && raceTemp.max !== null ? raceTemp.max : 89;
  const tMin = stat("tempMin", tMinBase - endMod - (hc === "male" ? 2 : 0), { round: v => Math.round(v) });
  const tMax = stat("tempMax", tMaxBase + endMod + (hc === "male" ? 3 : 0), { round: v => Math.round(v) });
  misc.temperature = { value: `${tMin}° – ${tMax}°`, min: tMin, max: tMax,
    tooltip: [`${raceSys?.temperature?.min !== null && raceSys?.temperature?.min !== undefined ? race.name : "Default"} range ${tMinBase}°F to ${tMaxBase}°F`, `END Modifier ${signed(endMod)}: minimum ${tMin}°F, maximum ${tMax}°F`, ...statNotes("tempMin"), ...statNotes("tempMax")].join("<br>") };

  // Pages read per minute.
  const pages = stat("pagesPerMin", Math.max(0, (A.per.score + mod("wis") + mod("int")) * 0.1), { round: v => Math.max(0, Math.round(v * 10) / 10) });
  misc.pages = { value: pages, tooltip: [`(PER Score ${A.per.score} + WIS Modifier ${signed(mod("wis"))} + INT Modifier ${signed(mod("int"))}) × 0.1`, ...statNotes("pagesPerMin")].join("<br>") };

  // Push, drag and lift weights (Chapter 14 names them; see CONFIG.TOTT.heavyLoads).
  for (const [k, cfg] of Object.entries(C.heavyLoads)) {
    const raw = w.carryMax * cfg.carryMult;
    const sexPct = k === "drag" ? SX.dragPct : k === "lift" ? SX.liftPct : 0;
    w[`${k}Max`] = Math.round(stat(cfg.target, raw + pctBonus(raw, sexPct), { round: v => v }) * 10) / 10;
    bd[`${k}Max`] = [`Carry Weight ${w.carryMax} × ${cfg.carryMult}`, cfg.note, ...statNotes(cfg.target)].join("<br>");
  }

  // Needs track toward the formula values (Chapter 15.6).
  if (sys.needs) {
    sys.needs.food.max = misc.hunger.value;
    sys.needs.water.max = misc.thirst.value;
    if (sys.needs.food.value === null || sys.needs.food.value === undefined) sys.needs.food.value = sys.needs.food.max;
    if (sys.needs.water.value === null || sys.needs.water.value === undefined) sys.needs.water.value = sys.needs.water.max;
    sys.needs.sleep.max = Math.round((sleepTotal / 60) * 10) / 10;
  }
}

/** Influence Die by remaining Influence (Chapter 3.3). */
export function influenceDie(value) {
  if (value <= 0) return null;
  if (value === 1) return "1";
  if (value === 2) return "1d2";
  return ({ 3: "1d3", 4: "1d4", 5: "1d6", 6: "1d8", 7: "1d10" })[value] ?? "1d12";
}
