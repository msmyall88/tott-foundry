/**
 * Central Mechanical Calculation System.
 * Recomputes every effective value from its underlying components (original/permanent/granted/temporary/damage),
 * never altering stored base values, never refilling resources and never rerolling anything.
 */

export const abilityMod = (score) => Math.floor(((Number(score) || 0) - 10) / 2);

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
    a.score = a.override ?? Math.max(0, a.base + racial + a.bonus - a.damage - a.permDamage);
    a.mod = abilityMod(a.score);
    const raceRoll = raceSys?.attributes?.[k];
    a.racialMax = a.max ?? raceRoll?.max ?? formulaMax(raceRoll?.formula) ?? 20;
    a.label = cfg.label;
    bd[k] = [`Base ${a.base}`, racial ? `Ethnicity ${signed(racial)}` : null, a.bonus ? `Bonuses ${signed(a.bonus)}` : null,
      a.damage ? `Damage -${a.damage}` : null, a.permDamage ? `Permanent Damage -${a.permDamage}` : null, a.override !== null ? `GM Override ${a.override}` : null]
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
    c.score = c.override ?? Math.max(0, c.base + mods + racial + c.bonus - c.damage);
    c.mod = abilityMod(c.score);
    c.label = cfg.label;
    bd[k] = [`Racial roll ${c.base}`, ...cfg.from.map(p => `${C.primaryAttributes[p].label} ${signed(mod(p))}`),
      racial ? `Ethnicity ${signed(racial)}` : null, c.bonus ? `Bonuses ${signed(c.bonus)}` : null, c.damage ? `Damage -${c.damage}` : null,
      c.override !== null ? `GM Override ${c.override}` : null].filter(Boolean).join("<br>");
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

  /* ---------- Hit-Points ---------- */
  const hp = sys.resources.hp;
  const classHP = classes.reduce((t, c) => t + (c.system.hpRolls || []).slice(0, c.system.levels).reduce((s, v) => s + (Number(v) || 0), 0), 0);
  const exhaustion = sys.resources.exhaustion.value || 0;
  const baseHP = A.con.score + classHP + hp.rolled + investSum("hp") + hp.bonus;
  hp.baseMax = baseHP;
  hp.max = Math.max(0, hp.override ?? (baseHP - exhaustion));
  hp.tempMax = A.con.score;
  hp.pct = hp.max ? Math.clamp(Math.round((Math.max(0, hp.value) / hp.max) * 100), 0, 100) : 0;
  hp.deathAt = -hp.max;
  bd.hp = [`Constitution ${A.con.score}`, classHP ? `Class Hit-Dice ${classHP}` : null, hp.rolled ? `Other Hit-Dice ${hp.rolled}` : null,
    investSum("hp") ? `Experience ${investSum("hp")}` : null, hp.bonus ? `Bonuses ${signed(hp.bonus)}` : null,
    exhaustion ? `Exhaustion -${exhaustion}` : null].filter(Boolean).join("<br>");
  const pctRaw = hp.max ? (hp.value / hp.max) * 100 : 0;
  hp.state = hp.value < 0 ? "Dying" : hp.value === 0 ? "Unconscious" : (C.visibleHealth.find(h => pctRaw >= h.min)?.label ?? "Bloodied");
  sys.resources.fatigue.max = hp.max;

  /* ---------- Other Resources ---------- */
  const res = sys.resources;
  const st = res.stamina;
  st.max = st.override ?? (access.stamina ? Math.max(1, mod("str") + mod("dex") + mod("con")) + classBonus("stamina") + investSum("stamina") + st.bonus : 0);
  bd.stamina = `STR ${signed(mod("str"))} + DEX ${signed(mod("dex"))} + CON ${signed(mod("con"))} (min 1)`;

  const mana = res.mana;
  mana.max = Math.max(0, mana.override ?? (access.mana ? A.luk.score + classBonus("mana") + investSum("mana") + mana.bonus - mana.burn - mana.permBurn : 0));
  mana.maxCastLevel = Math.max(0, mod("luk"));
  bd.mana = `Luck Score ${A.luk.score}${mana.burn + mana.permBurn ? ` − Mana Burn ${mana.burn + mana.permBurn}` : ""}`;

  const sp = res.spellpower;
  const hi = Math.max(A.int.score, A.wis.score);
  const lo = A.int.score >= A.wis.score ? mod("wis") : mod("int");
  sp.max = sp.override ?? (access.spellpower ? hi + lo + classBonus("spellpower") + investSum("spellpower") + sp.bonus : 0);
  sp.maxPrepLevel = Math.max(0, mod("int") + mod("wis"));
  bd.spellpower = `Highest of INT/WIS Score ${hi} + lesser Modifier ${signed(lo)}`;

  const ki = res.ki;
  const best = (keys) => Math.max(...keys.map(mod));
  const kiBase = best(["str", "dex", "con"]) + best(["int", "wis", "per"]) + best(["cha", "dis", "luk"]);
  ki.max = ki.override ?? (access.ki ? Math.max(1, kiBase) + classBonus("ki") + investSum("ki") + ki.bonus : 0);
  bd.ki = `Highest Body + Mind + Soul Modifiers = ${kiBase} (min 1)`;

  const inf = res.influence;
  inf.max = inf.override ?? (access.influence ? Math.max(1, mod("cha")) + classBonus("influence") + investSum("influence") + inf.bonus : 0);
  inf.die = influenceDie(inf.value);
  bd.influence = `Charisma Modifier ${signed(mod("cha"))} (min 1)`;

  const fav = res.favor;
  fav.min = fav.override ?? (access.favor ? A.dis.score + investSum("favor") + classBonus("favor") + fav.bonus : 0);
  fav.max = null;
  bd.favor = `Minimum Favor = Discipline Score ${A.dis.score}`;

  /* ---------- Equipment & Defenses ---------- */
  let armorAC = 0, shieldAC = 0, armorDP = 0, armorCP = 0, armorMAC = 0, physDR = 0, shieldCover = 0;
  const typedDR = {};
  const typedDP = {};
  let equipWeight = 0, carryWeight = 0;
  const armorProf = sys.proficiencies.armor;
  for (const i of items) {
    if (!C.physicalTypes.includes(i.type)) continue;
    const s = i.system;
    const qty = s.quantity ?? 1;
    let w = (s.weight || 0) * qty;
    const loc = s.location ?? (s.equipped ? "equipped" : "carried");
    if (i.type === "armor" && loc === "equipped") {
      const factor = s.condition ?? 1;
      const isShield = s.category?.startsWith("shield");
      if (isShield) { shieldAC += s.ac * factor; shieldCover = Math.max(shieldCover, s.cover || 0); }
      else armorAC += s.ac * factor;
      armorDP += (s.dp || 0) * factor;
      armorCP += (s.cp || 0) * factor;
      armorMAC += (s.mac || 0) * factor;
      physDR += (s.dr || 0) * factor;
      for (const [t, v] of Object.entries(s.drTypes ?? {})) if (v) typedDR[t] = (typedDR[t] || 0) + v * factor;
      // Armor proficiency reduces effective equip weight.
      const profKey = isShield ? "shield" : s.category;
      const red = C.armorProficiencyReduction[s.category]?.[Math.min(10, armorProf[profKey] || 0)] ?? 0;
      w = w * (1 - red / 100);
    }
    if (loc === "equipped") equipWeight += w;
    if (loc !== "stored") carryWeight += (s.weight || 0) * qty;
  }
  for (const [k, c] of Object.entries(C.currencies)) carryWeight += (sys.currency[k] || 0) * c.weight;
  // Racial defensive qualities
  for (const [t, v] of Object.entries(raceSys?.drTypes ?? {})) if (v) typedDR[t] = (typedDR[t] || 0) + v;
  for (const [t, v] of Object.entries(raceSys?.dpTypes ?? {})) if (v) typedDP[t] = (typedDP[t] || 0) + v;

  const def = sys.defenses;
  const acMod = (k) => R.negativeAC ? mod(k) : Math.max(0, mod(k));
  const fl = Math.floor;
  def.armor = { ac: Math.round(armorAC * 100) / 100, shield: Math.round(shieldAC * 100) / 100, dp: armorDP, cp: armorCP, mac: armorMAC, dr: physDR, cover: shieldCover };
  def.gac.value = def.gac.override ?? fl(acMod("dex") + acMod("per") + acMod("luk") + armorAC + shieldAC + R.gacBase + def.gac.bonus);
  def.fac.value = def.fac.override ?? fl(acMod("luk") + armorAC + R.facBase + def.fac.bonus);
  def.dac.value = def.dac.override ?? Math.max(0, Math.max(mod("dex"), mod("per"), mod("luk")) + def.dac.bonus);
  def.mac.value = def.mac.override ?? fl(armorMAC + def.mac.bonus);
  def.cp.value = def.cp.override ?? fl(armorCP + def.cp.bonus);
  def.dp.value = def.dp.override ?? fl(armorDP + (raceSys?.dp || 0) + def.dp.bonus);
  bd.gac = [`DEX ${signed(acMod("dex"))}`, `PER ${signed(acMod("per"))}`, `LUK ${signed(acMod("luk"))}`, `Armor +${def.armor.ac}`, shieldAC ? `Shield +${def.armor.shield}` : null,
    R.gacBase ? `Ruleset Base +${R.gacBase}` : null, def.gac.bonus ? `Bonuses ${signed(def.gac.bonus)}` : null, "Decimals round down"].filter(Boolean).join("<br>");
  bd.fac = [`LUK ${signed(acMod("luk"))}`, `Armor +${def.armor.ac}`, R.facBase ? `Ruleset Base +${R.facBase}` : null, def.fac.bonus ? `Bonuses ${signed(def.fac.bonus)}` : null, "No DEX, PER or Shield"].filter(Boolean).join("<br>");
  bd.dac = `Highest of DEX/PER/LUK Modifier. Natural attack rolls at or below this value automatically miss.`;

  // Damage Resistance per type: clamp to −2..+2; fractional values combine before truncation.
  def.drFinal = {};
  def.dpFinal = {};
  for (const [t, cfg] of Object.entries(C.damageTypes)) {
    if (cfg.healing) continue;
    let v = (def.dr[t] || 0) + (typedDR[t] || 0) + (cfg.physical ? physDR : 0);
    v = Math.clamp(Math.trunc(v + (v >= 0 ? 1e-9 : -1e-9)), -2, 2);
    def.drFinal[t] = v;
    def.dpFinal[t] = def.dp.value + fl((def.dpTypes[t] || 0) + (typedDP[t] || 0));
  }
  def.drList = Object.entries(def.drFinal).filter(([, v]) => v !== 0).map(([t, v]) => ({ type: t, label: C.damageTypes[t].label, value: v, state: C.drStates[String(v)] }));

  /* ---------- Size, Weight & Encumbrance ---------- */
  sys.sizeLabel = C.sizes[sys.size]?.label ?? sys.size;
  const sizeScore = C.sizes[sys.size]?.score ?? 11.5;
  const wMult = R.carryMult;
  const w = sys.weights = {};
  w.equip = Math.round(equipWeight * 10) / 10;
  w.carry = Math.round(carryWeight * 10) / 10;
  w.equipMax = Math.round(((A.str.score + CP.end.score) * wMult + sys.weightBonus.equip) * 10) / 10;
  w.carryMax = Math.round(((A.str.score * sizeScore + CP.end.score) * wMult * (sys.mount?.carryMultiplier || 1) + sys.weightBonus.carry) * 10) / 10;
  const bodyWeight = Number(sys.details?.weight) || 0;
  w.total = Math.round((bodyWeight + carryWeight) * 10) / 10;
  const step = Math.max(1, A.str.score);
  w.equipTier = w.equip <= w.equipMax ? 0 : Math.min(4, Math.ceil((w.equip - w.equipMax) / step));
  w.encumbered = w.carry > w.carryMax;
  w.overloaded = w.carry >= w.carryMax * 1.5;
  w.equipPct = w.equipMax ? Math.min(100, Math.round((w.equip / w.equipMax) * 100)) : 0;
  w.carryPct = w.carryMax ? Math.min(100, Math.round((w.carry / w.carryMax) * 100)) : 0;
  w.tierLabel = ["No penalty", "−25% Movement, Disadvantage", "−50% Movement, Double Disadvantage", "−75% Movement, Triple Disadvantage", "−100% Movement, automatic failure"][w.equipTier];

  /* ---------- Movement ---------- */
  const mvMods = { mult: 1, notes: [] };
  if (w.equipTier) { mvMods.mult *= (1 - 0.25 * w.equipTier); mvMods.notes.push(`Equip Weight −${25 * w.equipTier}%`); }
  if (w.overloaded) { mvMods.mult = 0; mvMods.notes.push("Overloaded"); }
  else if (w.encumbered || statuses.has("encumbered")) { mvMods.mult *= 0.5; mvMods.notes.push("Encumbered ×½"); }
  if (C.conditionMechanics.halfMove.some(s => statuses.has(s))) { mvMods.mult *= 0.5; mvMods.notes.push("Condition ×½"); }
  if (C.conditionMechanics.noMove.some(s => statuses.has(s))) { mvMods.mult = 0; mvMods.notes.push("Condition: no movement"); }
  sys.movementFinal = {};
  for (const k of Object.keys(C.movementTypes)) {
    const m = sys.movement[k];
    const base = m.base || Number(raceSys?.movement?.[k]) || 0;
    let v = (base + m.bonus) * mvMods.mult;
    if (base + m.bonus > 0 && mvMods.mult > 0) v = Math.max(5, Math.floor(v / 5) * 5);
    sys.movementFinal[k] = Math.max(0, v);
  }
  sys.movementFinal.max = Math.max(...Object.keys(C.movementTypes).map(k => sys.movementFinal[k]));
  sys.movementFinal.hustle = Math.max(5, Math.floor(A.dex.score / 5) * 5);
  sys.movementFinal.remaining = Math.max(0, sys.movementFinal.max - (sys.movementUsed || 0));
  bd.movement = mvMods.notes.join("<br>") || "No modifiers";

  /* ---------- Senses ---------- */
  sys.sensesFinal = {
    vision: Math.round((sys.senses.vision || Number(raceSys?.senses?.vision) || 0) * A.per.score),
    lowlight: Math.round((sys.senses.lowlight || Number(raceSys?.senses?.lowlight) || 0) * A.per.score),
    duskvision: Math.round((sys.senses.duskvision || Number(raceSys?.senses?.duskvision) || 0) * A.per.score),
    darkvision: Math.round((sys.senses.darkvision || Number(raceSys?.senses?.darkvision) || 0) * A.per.score)
  };

  /* ---------- Skills ---------- */
  for (const [k, label] of Object.entries(C.skillCategories)) {
    const s = sys.skills[k];
    s.count = s.list.length;
    s.rank = Math.max(0, s.count + s.bonus);
    s.die = C.skillDice[Math.min(10, s.rank)];
    s.label = label;
    s.nextDie = s.rank >= 10 ? null : C.skillDice[s.rank + 1];
  }

  /* ---------- Proficiencies ---------- */
  sys.profDice = { weapons: {}, armor: {} };
  for (const k of Object.keys(C.weaponCategories)) sys.profDice.weapons[k] = C.skillDice[Math.clamp(sys.proficiencies.weapons[k] || 0, 0, 10)];
  for (const k of Object.keys(C.armorProficiencies)) sys.profDice.armor[k] = C.skillDice[Math.clamp(sys.proficiencies.armor[k] || 0, 0, 10)];

  /* ---------- Action Economy ---------- */
  sys.actionMax = {};
  const halfActions = C.conditionMechanics.halfActions.some(s => statuses.has(s));
  const noActions = C.conditionMechanics.noActions.some(s => statuses.has(s));
  for (const [k, cfg] of Object.entries(C.actionTypes)) {
    const a = sys.actions[k];
    let max = cfg.start + a.bonus;
    for (const c of classes) {
      const prog = c.system.actions?.[k];
      if (!prog) continue;
      max += Number(prog.base) || 0;
      if (prog.per > 0) max += Math.floor((c.system.levels || 0) / prog.per);
    }
    if (a.override !== null) max = a.override;
    if (halfActions && max > 0) max = Math.max(1, Math.ceil(max / 2)); // round up, minimum 1 (Ch. 20 Slowed)
    if (noActions || (statuses.has("dazed") && k !== "move")) max = 0;
    if (statuses.has("electrified") && k === "free") max = 0;
    sys.actionMax[k] = Math.max(0, max);
  }

  /* ---------- Critical Ratio ---------- */
  sys.critRatio = { success: 20 - (sys.critical.success || 0), failure: 1 + (sys.critical.failure || 0) };

  /* ---------- Spellcasting summary ---------- */
  sys.spellcasting = {
    arcaneMaxLevel: Math.max(0, mod("luk")),
    divineMinLevel: Math.max(0, mod("dis")),
    eldritchMaxPrep: sp.maxPrepLevel,
    prepared: items.filter(i => i.type === "spell" && i.system.spellType === "eldritch" && i.system.prepared).reduce((t, i) => t + (i.system.level || 0), 0)
  };
}

/** Influence Die by remaining Influence (Chapter 3.3). */
export function influenceDie(value) {
  if (value <= 0) return null;
  if (value <= 2) return "1d2";
  return ({ 3: "1d3", 4: "1d4", 5: "1d6", 6: "1d8", 7: "1d10" })[value] ?? "1d12";
}
