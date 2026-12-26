import { num, int, nullNum, str, bool, html, obj, arr, anyObj, strArr, usesField, damagePart, modifierField, grantField, damageTypeMap, keyedNumbers } from "./fields.mjs";

/* -------------------------------------------- */
/*  Shared pieces                               */
/* -------------------------------------------- */

/** Fields every item has: the four description fields, modifiers and grants. */
/** What an item lets a character choose: spells, maneuvers, abilities, feats, flaws, backgrounds, professions or items (Character Creator). */
const learnsField = () => arr(obj({ kind: str("spell"), count: str("1"), minLevel: int(0, { min: 0 }), maxLevel: int(10, { min: 0 }), filter: str(""), note: str("") }));

const common = () => ({
  quickNotes: str(""),
  description: html(),
  hiddenDescription: html(),
  gmNotes: html(),
  source: str(""),
  identifier: str(""),
  modifiers: arr(modifierField()),
  grants: arr(grantField())
});

/** A material placed on an item's Crafting tab: a snapshot of the material plus its share of the item. */
const materialEntry = () => obj({
  uuid: str(""),
  name: str(""),
  img: str(""),
  percent: num(100, { min: 0 }),
  data: anyObj()
});

const physical = () => ({
  quantity: num(1, { min: 0 }),
  weight: num(0, { min: 0 }),
  value: num(0, { min: 0 }),
  location: str("carried"),
  craftLevel: str("common"),
  material: str(""),
  durability: num(0),
  hp: obj({ value: num(0), max: num(0) }),
  slot: str("none"),
  container: str(""),
  identified: bool(false)
});

/** Crafting tab data (Chapter 18.1) for weapons, armor and equipment. */
const crafting = () => ({
  materials: arr(materialEntry()),
  crafting: obj({ dc: int(10, { min: 0 }), progress: int(0, { min: 0 }), skill: str(""), time: str(""), tools: str(""), notes: str("") })
});

const activation = () => ({
  activation: obj({ type: str("attack"), cost: int(1, { min: 0 }), trigger: str("") }),
  cost: obj({ resource: str("none"), amount: str("0") }),
  uses: usesField(),
  range: obj({ type: str("distance"), value: num(0), long: num(0), units: str("ft") }),
  target: obj({ type: str("creature"), count: str("1"), notes: str("") }),
  area: obj({ shape: str("none"), size: num(0) }),
  duration: obj({ value: str(""), units: str("inst"), concentration: bool(false) })
});

const resolution = () => ({
  resolution: str("none"),
  attack: obj({ attribute: str("auto"), proficiency: str(""), bonus: str("0"), critSuccess: int(20), critFailure: int(1) }),
  save: obj({ attribute: str("agi"), dc: str("12"), onSuccess: str("half"), critFailure: str("") }),
  check: obj({ category: str(""), dc: str("") }),
  damage: obj({ parts: arr(damagePart()), critParts: arr(damagePart()), versatile: str("") }),
  healing: obj({ formula: str(""), type: str("healing") }),
  conditions: strArr(),
  effectText: str("")
});

/** An extra action / effect on an item (equipment actions, maneuver effects). */
const extraAction = () => obj({
  name: str(""),
  activationType: str("attack"),
  activationCost: int(1, { min: 0 }),
  resource: str("none"),
  cost: str("0"),
  resolution: str("none"),
  attackBonus: str("0"),
  saveAttribute: str("agi"),
  saveDC: str("12"),
  damage: str(""),
  damageType: str("slashing"),
  healing: str(""),
  conditions: strArr(),
  description: str("")
});

/** Base class for item models. */
class ItemData extends foundry.abstract.TypeDataModel {
  get isPhysical() { return CONFIG.TOTT.physicalTypes.includes(this.parent.type); }

  /** Whether the current user may read the hidden description. */
  get canSeeHidden() {
    return game.user?.isGM || (this.parent.isOwner && this.identified !== false);
  }

  static migrateData(source) {
    // Attunement was removed; "ritual" moved into components.
    if ("attuned" in source) delete source.attuned;
    return super.migrateData(source);
  }
}

/* -------------------------------------------- */
/*  Physical item derivations                   */
/* -------------------------------------------- */

/** Parse a dice formula's dice terms: [{count, faces, text}]. */
function diceTerms(formula) {
  return [...String(formula ?? "").matchAll(/(\d*)d(\d+)/g)].map(m => ({ count: Number(m[1] || 1), faces: Number(m[2]), text: m[0] }));
}

/** Step a die up or down the ToTT dice ladder. */
export function stepDie(faces, steps) {
  const ladder = [2, 3, 4, 6, 8, 10, 12, 20];
  let i = ladder.indexOf(faces);
  if (i < 0) return faces;
  i = Math.clamp(i + steps, 0, ladder.length - 1);
  return ladder[i];
}

/**
 * Apply craft level and materials to a damage formula: dice steps first, then the flat bonus per die.
 * @returns {string}
 */
export function adjustDamageFormula(formula, { steps = 0, perDie = 0 } = {}) {
  if (!formula || (!steps && !perDie)) return formula;
  let total = 0;
  const out = String(formula).replace(/(\d*)d(\d+)/g, (m, c, f) => {
    const count = Number(c || 1);
    total += count;
    return `${count}d${stepDie(Number(f), steps)}`;
  });
  return perDie && total ? `${out} + ${perDie * total}` : out;
}

/**
 * Effective statistics of a physical item: base → materials (by percentage of composition) → craft level.
 * Stored base values are never changed. Sets s.final = { weight, value, hpMax, durability, ac, dp, cp, mac, drTypes, extraDamage, notes }.
 */
function computePhysical(s, type) {
  const C = CONFIG.TOTT;
  const craft = C.craftLevels[s.craftLevel] ?? C.craftLevels.common;
  const kind = type === "weapon" ? "weapon" : type === "armor" ? "armor" : "equipment";
  const f = { weight: s.weight, value: s.value, hpMax: s.hp.max, durability: s.durability, ac: s.ac ?? 0, dp: s.dp ?? 0, cp: s.cp ?? 0, mac: s.mac ?? 0, drTypes: {}, extraDamage: [], attack: 0, notes: [], magical: !!craft.magical };
  let wPct = 0, vPct = 0, hPct = 0, acPct = 0;
  for (const m of s.materials ?? []) {
    const share = (Number(m.percent) || 0) / 100;
    const mods = m.data?.mods?.[kind] ?? {};
    wPct += share * (Number(mods.weight) || 0);
    vPct += share * (Number(mods.value) || 0);
    hPct += share * (Number(mods.hp) || 0);
    acPct += share * (Number(mods.ac) || 0);
    f.durability += share * (Number(mods.durability) || 0);
    f.dp += share * (Number(mods.dp) || 0);
    f.cp += share * (Number(mods.cp) || 0);
    f.mac += share * (Number(mods.mac) || 0);
    f.attack += share * (Number(mods.attack) || 0);
    for (const [t, v] of Object.entries(m.data?.drTypes ?? {})) if (v) f.drTypes[t] = (f.drTypes[t] || 0) + share * v;
    if (mods.damage && (Number(m.percent) || 0) >= (Number(mods.damageThreshold) || 0)) f.extraDamage.push({ formula: mods.damage, type: mods.damageType || "untyped", source: m.name });
    if (m.data?.magical) f.magical = true;
    f.notes.push(`${m.name} ${m.percent}%`);
  }
  f.weight = Math.max(0, s.weight * (1 + wPct / 100));
  f.value = Math.max(0, s.value * (1 + vPct / 100) * (1 + craft.cost / 100));
  f.hpMax = Math.max(0, Math.round(s.hp.max * (1 + hPct / 100) * (1 + craft.hp / 100)));
  f.durability = Math.round((f.durability + craft.durability) * 100) / 100;
  f.ac = Math.round(f.ac * (1 + acPct / 100) * (1 + craft.ac / 100) * 100) / 100;
  f.dp = Math.round(f.dp * 100) / 100;
  f.cp = Math.round(f.cp * 100) / 100;
  f.mac = Math.round(f.mac * 100) / 100;
  f.weight = Math.round(f.weight * 1000) / 1000;
  f.value = Math.round(f.value * 100) / 100;
  f.attack = Math.round(f.attack);
  f.craft = craft;
  s.final = f;
  // HP: the stored value / max are base values; damage taken (max − value) is carried over to the final maximum.
  s.hpDamage = Math.max(0, s.hp.max - s.hp.value);
  s.hpValue = Math.max(0, f.hpMax - s.hpDamage);
  s.condition = f.hpMax ? Math.clamp(s.hpValue / f.hpMax, 0, 1) : 1;
  s.broken = f.hpMax > 0 && s.hpValue <= 0;
  // Degradation: −1 damage per 2 HP lost unless Reliable. Only items whose damage rolls are affected count as Damaged.
  const keywords = s.keywords ?? [];
  const hasDamage = (s.damage?.parts ?? []).some(p => p.formula);
  s.damagePenalty = (hasDamage && f.hpMax && !keywords.includes("Reliable")) ? Math.floor((f.hpMax - s.hpValue) / 2) : 0;
  s.damaged = !s.broken && s.damagePenalty > 0;
  s.craftColor = craft.color;
  s.craftLabel = craft.label;
}

/* -------------------------------------------- */
/*  Character building blocks                   */
/* -------------------------------------------- */

const heightRange = () => obj({ min: num(0, { min: 0 }), max: num(0, { min: 0 }) });

export class RaceData extends ItemData {
  static defineSchema() {
    const C = CONFIG.TOTT;
    const roll = (formula = "4d4", base = 10) => obj({ formula: str(formula), base: num(base), max: nullNum() });
    const attrs = {}; for (const k of Object.keys(C.primaryAttributes)) attrs[k] = roll("4d4", 10);
    const comps = {}; for (const k of Object.keys(C.compoundAttributes)) comps[k] = roll("4d3", 8);
    const stages = {}; for (const k of C.lifeStages) stages[k] = str("");
    const bonuses = {}; for (const k of [...Object.keys(C.primaryAttributes), ...Object.keys(C.compoundAttributes)]) bonuses[k] = num(0);
    const senses = {}; for (const k of Object.keys(C.allSenses)) senses[k] = num(k === "vision" ? 5 : 0);
    const condDef = {}; for (const k of Object.keys(C.conditions)) condDef[k] = num(0);
    return {
      ...common(),
      folk: str(""),
      playable: bool(true),
      /** A one- or two-line description shown under the race's headline (Character Creator, race sheet). */
      blurb: str(""),
      /** Miscellaneous: house-rule changes and adjustments to this race's base. */
      miscNotes: html(),
      /** Ethnicity line-up art shown above the ethnicities in the Character Creator (one or more image paths). */
      banners: strArr(),
      culture: html(),
      psychology: html(),
      attributes: obj(attrs),
      compounds: obj(comps),
      lifespan: num(80),
      /** Comfortable temperature range in °F; empty uses the 59–89°F default. */
      temperature: obj({ min: nullNum(), max: nullNum() }),
      stages: obj(stages),
      size: str("medium"),
      heightWeight: str(""),
      height: obj({ male: heightRange(), female: heightRange() }),
      bodyWeight: obj({ male: heightRange(), female: heightRange() }),
      movement: keyedNumbers(Object.keys(C.movementTypes)),
      senses: obj({ ...senses, special: str("") }),
      languages: str(""),
      languageKeys: strArr(),
      drTypes: damageTypeMap(0),
      dpTypes: damageTypeMap(0),
      dp: num(0),
      conditionDefenses: obj(condDef),
      conditionImmunities: strArr(),
      resourceAccess: obj(Object.fromEntries(C.accessResources.map(r => [r, bool(false)]))),
      folkRacial: html(),
      raceRacial: html(),
      ethnicities: arr(obj({ name: str(""), bonuses: obj(bonuses), trait: str(""), grants: arr(grantField()) })),
      ethnicity: int(-1),
      hybrid: obj({ enabled: bool(false), secondRace: str(""), notes: str("") }),
      learns: learnsField(),
      gmLocked: bool(false)
    };
  }

  static migrateData(source) {
    // Old "5'2\"–5'7\", 111–188 lb; 5'1\"–5'6\", 105–180 lb" strings → male/female ranges.
    if (source.heightWeight && !source.height?.male?.max) {
      const parts = String(source.heightWeight).split(";");
      const parse = (t) => {
        const hs = [...String(t).matchAll(/(\d+)'\s*(\d+)?/g)].map(m => Number(m[1]) * 12 + Number(m[2] || 0));
        const w = String(t).match(/(\d[\d,.]*)\s*[–-]\s*(\d[\d,.]*)\s*lb/);
        return { h: { min: hs[0] ?? 0, max: hs[1] ?? hs[0] ?? 0 }, w: { min: w ? Number(w[1].replace(/,/g, "")) : 0, max: w ? Number(w[2].replace(/,/g, "")) : 0 } };
      };
      const m = parse(parts[0]); const f = parse(parts[1] ?? parts[0]);
      source.height = { male: m.h, female: f.h };
      source.bodyWeight = { male: m.w, female: f.w };
    }
    // Condition immunities list → condition defenses map.
    if (Array.isArray(source.conditionImmunities) && source.conditionImmunities.length) {
      source.conditionDefenses ??= {};
      for (const c of source.conditionImmunities) source.conditionDefenses[c] ??= 2;
    }
    return super.migrateData(source);
  }

  /** "Medium Size - Paw Folk - 7 Ethnicities - Lifespan 58 Years". */
  get headline() {
    const C = CONFIG.TOTT;
    const parts = [];
    const size = C.sizes[this.size]?.label;
    if (size) parts.push(game.i18n.format("TOTT.Race.HeadSize", { size }));
    const folk = C.folkTypes[this.folk] ?? C.creatureTypes[this.folk] ?? this.folk;
    if (folk) parts.push(folk);
    const n = this.ethnicities.length;
    if (n) parts.push(game.i18n.format(n === 1 ? "TOTT.Race.HeadEthnicity" : "TOTT.Race.HeadEthnicities", { n }));
    if (this.lifespan) parts.push(game.i18n.format("TOTT.Race.HeadLifespan", { years: this.lifespan }));
    return parts.join(" - ");
  }

  prepareDerivedData() {
    const C = CONFIG.TOTT;
    this.selectedEthnicity = this.ethnicities[this.ethnicity] ?? null;
    const sizeLabel = C.sizes[this.size]?.label ?? this.size;
    const folkLabel = C.folkTypes[this.folk] ?? C.creatureTypes[this.folk] ?? this.folk;
    this.folkLabel = folkLabel;
    this.summary = [folkLabel, sizeLabel, this.selectedEthnicity?.name].filter(Boolean).join(" · ");
    const ft = (i) => i ? `${Math.floor(i / 12)}'${i % 12}"` : "—";
    this.heightLabel = { male: `${ft(this.height.male.min)}–${ft(this.height.male.max)}`, female: `${ft(this.height.female.min)}–${ft(this.height.female.max)}` };
    // Life stage age ranges ("0–3", "225–250", "225+").
    this.stageRanges = {};
    for (const k of C.lifeStages) {
      const m = String(this.stages[k] ?? "").match(/(\d[\d,]*)\s*(?:[–-]\s*(\d[\d,]*)|\+)?/);
      if (m) this.stageRanges[k] = { min: Number(m[1].replace(/,/g, "")), max: m[2] ? Number(m[2].replace(/,/g, "")) : Infinity };
    }
    this.languageLabels = this.languageKeys.map(k => C.languages[k]?.label ?? k);
  }
}

export class ClassData extends ItemData {
  static defineSchema() {
    const C = CONFIG.TOTT;
    const resAccess = {};
    for (const r of C.accessResources) resAccess[r] = obj({ access: bool(false), bonus: num(0), perLevel: bool(false) });
    const actions = {};
    for (const k of ["attack", "bonus", "move", "reaction", "free", "legendary", "legendaryReaction"]) actions[k] = obj({ base: int(0), per: int(0, { min: 0 }), at: int(0, { min: 0 }) });
    return {
      ...common(),
      classType: str("martial"),
      /** Banner art shown in the Character Creator once chosen; blank uses assets/class-banners/<identifier>.webp. */
      banner: str(""),
      /** Spells, maneuvers and other choices the class allows (Character Creator). */
      learns: learnsField(),
      levels: int(1, { min: 0, max: 10 }),
      maxLevel: int(10),
      hitDie: str("d8"),
      hpRolls: arr(num(0)),
      primary: bool(false),
      resources: obj(resAccess),
      resourcesText: str(""),
      armorProficiencies: int(1),
      weaponProficiencies: int(1),
      /** Sub-skills granted by the class. A primary class grants them all; a secondary class grants one per level (Chapter 10.1). */
      subSkills: arr(obj({ category: str("academics"), name: str("") })),
      skillChoices: arr(obj({ category: str(""), count: int(1, { min: 0 }) })),
      classSkills: str(""),
      startingEquipment: str(""),
      progression: html(),
      actions: obj(actions),
      /** Focus Actions are not gained by level: a class with this box gives Focus Actions equal to the Perception modifier. */
      focus: bool(false),
      requirements: str("")
    };
  }
  static migrateData(source) {
    if ("skillPoints" in source) delete source.skillPoints;
    if (source.actions?.focus && (source.actions.focus.base || source.actions.focus.per)) source.focus = true;
    return super.migrateData(source);
  }
  prepareDerivedData() {
    this.summary = `Level ${this.levels} · ${this.hitDie} Hit-Die`;
  }
}

export class BackgroundData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      category: str(""),
      /** Sub-skills transferred automatically to the character. */
      subSkills: arr(obj({ category: str("academics"), name: str("") })),
      /** "Any N of choice" sub-skills the player picks when the background is added. */
      skillChoices: arr(obj({ category: str(""), count: int(1, { min: 0 }) })),
      learns: learnsField(),
      skills: str(""),
      feature: str(""),
      attribute: str(""),
      equipment: str(""),
      languages: str(""),
      languageKeys: strArr(),
      /** Base pay in Iron Pieces. Starting wealth = base pay × Wisdom score. */
      basePay: num(0, { min: 0 }),
      wealth: str("")
    };
  }
}

export class ProfessionData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      attribute: str("str"),
      subSkills: arr(obj({ category: str("academics"), name: str("") })),
      skills: str(""),
      competency: str("novice"),
      wages: obj({ novice: num(0, { min: 0 }), base: num(0, { min: 0 }), expert: num(0, { min: 0 }), master: num(0, { min: 0 }) }),
      toolsA: str(""),
      toolsB: str(""),
      toolChoice: str("a"),
      tools: str(""),
      equipment: str(""),
      /** Type of profession (Character Creator grouping), e.g. "crafting"; filled from its skills when blank. */
      category: str(""),
      /** "" (anyone), "female" or "male": who may take the profession. */
      sex: str(""),
      primary: bool(true),
      tier: int(1, { min: 0 }),
      wage: str(""),
      learns: learnsField()
    };
  }
  static migrateData(source) {
    // "N 24.75 / B 55 / E 121 / M 247.5 IP/day" → numeric wages.
    if (source.wage && !source.wages) {
      const get = (k) => Number(String(source.wage).match(new RegExp(`${k}\\s*([\\d.,]+)`))?.[1]?.replace(/,/g, "")) || 0;
      source.wages = { novice: get("N"), base: get("B"), expert: get("E"), master: get("M") };
    }
    if (source.tools && !source.toolsA) {
      const a = String(source.tools).match(/A:\s*([^;]*)/); const b = String(source.tools).match(/B:\s*(.*)$/);
      if (a) source.toolsA = a[1].trim();
      if (b) source.toolsB = b[1].trim();
    }
    return super.migrateData(source);
  }
  prepareDerivedData() {
    const C = CONFIG.TOTT;
    const E = C.professionEconomy;
    this.dailyWage = this.wages[this.competency] ?? 0;
    this.monthlyWage = Math.round(this.dailyWage * E.daysPerMonth * 100) / 100;
    this.hourlyWage = Math.round((this.dailyWage / E.hoursPerDay) * 100) / 100;
    this.competencyBonus = C.professionCompetency[this.competency]?.bonus ?? 0;
    this.attributeLabel = C.primaryAttributes[this.attribute]?.label ?? this.attribute;
  }

  /** Success dice for the wage check: attribute modifier (min 0) + 1 + competency bonus (Chapter 9.2). */
  get wageDice() {
    const mod = this.parent.actor?.system.attributes?.[this.attribute]?.mod;
    return mod === undefined ? null : Math.max(0, mod) + 1 + (CONFIG.TOTT.professionCompetency[this.competency]?.bonus ?? 0);
  }
}

/* -------------------------------------------- */
/*  Physical Items                              */
/* -------------------------------------------- */

export class WeaponData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      /** Additional actions / modes of this item (asked which when used). */
      actions: arr(extraAction()),
      ...physical(),
      ...crafting(),
      category: str("straightSword"),
      hands: str("one"),
      grip: str("one"),
      ranged: bool(false),
      attackAttribute: str("auto"),
      proficiencyOverride: str(""),
      attackBonus: str("0"),
      damageBonus: str("0"),
      damage: obj({ parts: arr(damagePart()), critParts: arr(damagePart()) }),
      critSuccess: int(20, { min: 1, max: 20 }),
      critFailure: int(1, { min: 0, max: 20 }),
      keywords: strArr(),
      range: obj({ normal: num(0), long: num(0), reach: num(5) }),
      /** itemId = the owned ammunition item currently selected. */
      ammo: obj({ type: str(""), capacity: int(0), loaded: int(0), itemId: str("") }),
      notes: str("")
    };
  }

  static migrateData(source) {
    if ("acTarget" in source) delete source.acTarget;
    return super.migrateData(source);
  }

  prepareDerivedData() {
    const s = this;
    computePhysical(s, "weapon");
    const craft = s.final.craft;
    s.damageParts = s.damage.parts.filter(p => p.formula).map(p => ({ ...p, formula: adjustDamageFormula(p.formula, { steps: craft.dmgSteps, perDie: craft.dmgPerDie }) }));
    s.damageLabel = [...s.damageParts, ...s.final.extraDamage].map(p => `${p.formula} ${CONFIG.TOTT.damageTypes[p.type]?.abbr ?? p.type}`).join(" + ") + (s.damagePenalty ? ` −${s.damagePenalty}` : "");
    s.critLabel = `${s.critSuccess}-${s.critFailure}`;
  }
}

export class ArmorData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      /** Additional actions / modes of this item (asked which when used). */
      actions: arr(extraAction()),
      ...physical(),
      ...crafting(),
      category: str("light"),
      pieces: int(1, { min: 0 }),
      ac: num(0), dp: num(0), dr: num(0), mac: num(0), cp: num(0), cover: num(0),
      drTypes: damageTypeMap(0),
      damage: obj({ parts: arr(damagePart()) }),
      strengthRequirement: num(0),
      keywords: strArr(),
      notes: str("")
    };
  }
  prepareDerivedData() {
    computePhysical(this, "armor");
    this.isShield = this.category.startsWith("shield");
    this.equipped = this.location === "equipped";
    this.damageLabel = this.damage.parts.filter(p => p.formula).map(p => `${p.formula} ${CONFIG.TOTT.damageTypes[p.type]?.abbr ?? p.type}`).join(" + ");
  }
}

export class EquipmentData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...physical(),
      ...crafting(),
      ...activation(),
      ...resolution(),
      /** Additional actions / abilities of this item ("+" on the Details tab). */
      actions: arr(extraAction()),
      equipmentType: str("misc"),
      subtype: str(""),
      consumable: bool(false),
      destroyOnEmpty: bool(false),
      capacity: num(0),
      keywords: strArr(),
      notes: str("")
    };
  }
  prepareDerivedData() { computePhysical(this, "equipment"); }

  static migrateData(source) {
    // 0.3.7 equipment types: Object → Misc, Treasure/loot → Treasure, Goods / Trade → Goods, Spell Component → Misc.
    const old = { object: "misc", loot: "treasure", component: "misc" };
    if (source.equipmentType in old) source.equipmentType = old[source.equipmentType];
    return super.migrateData(source);
  }
}

/**
 * Material (Chapter 18.1). Placed on a weapon, armor or equipment's Crafting tab with a percentage of the item's composition
 * (which may exceed 100% for gems and adornments). Weight / value / HP / AC modifiers are percentages at 100% composition;
 * durability, DP, CP, MAC and attack are flat at 100%. Everything scales with the percentage used.
 */
export class MaterialData extends ItemData {
  static defineSchema() {
    const kind = (extra = {}) => obj({ weight: num(0), value: num(0), hp: num(0), durability: num(0), ...extra });
    return {
      ...common(),
      quantity: num(1, { min: 0 }),
      weight: num(0, { min: 0 }),
      value: num(0, { min: 0 }),
      location: str("carried"),
      identified: bool(true),
      category: str("metal"),
      craftDifficulty: int(0),
      magical: bool(false),
      mods: obj({
        weapon: kind({ attack: num(0), damage: str(""), damageType: str("untyped"), damageThreshold: num(0, { min: 0 }) }),
        armor: kind({ ac: num(0), dp: num(0), cp: num(0), mac: num(0) }),
        equipment: kind()
      }),
      drTypes: damageTypeMap(0),
      properties: html()
    };
  }
  prepareDerivedData() {
    this.final = { weight: this.weight, value: this.value };
    this.summary = CONFIG.TOTT.materialCategories[this.category] ?? this.category;
  }
}

/* -------------------------------------------- */
/*  Powers                                      */
/* -------------------------------------------- */

export class FeatureData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      /** Additional actions / modes of this item (asked which when used). */
      actions: arr(extraAction()),
      ...activation(),
      ...resolution(),
      featureType: str("feat"),
      category: str(""),
      xpCost: num(0, { min: 0 }),
      requirements: obj({
        text: str(""),
        mode: str("any"),
        enforce: bool(false),
        list: arr(obj({ type: str("attr"), key: str(""), value: str("") })),
        level: int(0), attributes: anyObj(), firstLevelOnly: bool(false), feature: str("")
      }),
      activationMode: str("passive"),
      durationText: str("Permanent"),
      stacking: str("unique"),
      repeatable: bool(false),
      ranks: obj({ value: int(1), max: int(1) }),
      trigger: str(""),
      positive: str(""),
      negative: str(""),
      resourceAccess: obj(Object.fromEntries(CONFIG.TOTT.accessResources.map(r => [r, bool(false)]))),
      disabled: bool(false),
      grantsFeat: int(0),
      /**
       * Spells, maneuvers or abilities the feature lets the character learn (Character Creator, step 4k).
       * count: number or formula (e.g. "@dis" for the Discipline modifier, "@attributes.luk.score");
       * filter: comma list of spell domains / schools or maneuver schools ("faith" = the character's deity domains).
       */
      learns: learnsField()
    };
  }
  static migrateData(source) {
    // Activation defaults for old passive features.
    if (source.activation === undefined && source.activationMode === "passive") source.activation = { type: "none", cost: 0, trigger: source.trigger ?? "" };
    return super.migrateData(source);
  }
  prepareDerivedData() {
    const mode = this.activationMode;
    this.showActivation = ["activated", "limited", "triggered", "charge"].includes(mode);
    this.showUses = ["limited", "charge"].includes(mode) || !!this.uses.max;
    this.showTrigger = mode === "triggered";
  }
}

export class ManeuverData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...activation(),
      ...resolution(),
      school: str("assault"),
      level: int(0, { min: 0 }),
      staminaCost: num(1, { min: 0 }),
      enhancedCost: num(0, { min: 0 }),
      /** Required weapon: any of these categories, held this way ("" any, one, half, two), with any of these keywords. */
      weaponRequirement: strArr(),
      handsRequirement: str(""),
      keywordRequirement: strArr(),
      usesWeapon: bool(true),
      baseEffect: html(),
      staminaEffect: html(),
      enhancedDamage: str(""),
      noStaminaEffect: str(""),
      /** Additional effects beyond the normal and stamina versions. */
      effects: arr(extraAction()),
      stance: obj({ active: bool(false) }),
      training: obj({ progress: int(0, { min: 0 }), required: int(7), mastered: bool(true) })
    };
  }
}

export class SpellData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...activation(),
      ...resolution(),
      spellType: str("arcane"),
      level: int(1, { min: 0, max: 10 }),
      school: str(""),
      subschool: str(""),
      domain: str(""),
      components: obj({ verbal: bool(false), somatic: bool(false), material: bool(false), focus: bool(false), ritual: bool(false), concentration: bool(false), materialText: str(""), consumed: bool(false), cost: num(0) }),
      channeling: obj({ enabled: bool(false), rounds: int(0), damagePerRound: str(""), healingPerRound: str(""), damageType: str("") }),
      charges: obj({ formula: str(""), trigger: str("") }),
      /** Upcasting adds damage / healing for every `step` levels cast above the printed level. */
      upcasting: obj({ allowed: bool(true), step: int(1, { min: 1 }), damagePerLevel: str(""), healingPerLevel: str(""), text: html() }),
      prepared: bool(false),
      learned: bool(true),
      learning: obj({ outsideField: bool(false), material: bool(true) }),
      ritual: bool(false)
    };
  }
  static migrateData(source) {
    if (source.ritual && source.components && source.components.ritual === undefined) source.components.ritual = true;
    if (source.duration?.concentration && source.components && source.components.concentration === undefined) source.components.concentration = true;
    if (source.school && !CONFIG.TOTT.spellSchools[source.school]) {
      const key = Object.entries(CONFIG.TOTT.spellSchools).find(([, v]) => v.label.toLowerCase() === String(source.school).toLowerCase())?.[0];
      if (key) source.school = key;
    }
    return super.migrateData(source);
  }
  prepareDerivedData() {
    const C = CONFIG.TOTT;
    this.levelLabel = C.spellLevels[this.level] ?? this.level;
    this.resource = C.spellTypeResource[this.spellType] ?? "none";
    this.concentration = this.components.concentration || this.duration.concentration;
    this.componentLabel = [["verbal", "V"], ["somatic", "S"], ["material", "M"], ["focus", "F"], ["ritual", "R"], ["concentration", "C"]].filter(([k]) => this.components[k] || (k === "concentration" && this.concentration)).map(([, a]) => a).join(", ");
    this.schoolLabel = C.spellSchools[this.school]?.label ?? this.school;
    this.subschoolLabel = C.spellSchools[this.school]?.subschools?.[this.subschool] ?? this.subschool;
  }
}

export class AbilityData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      /** Additional actions / modes of this item (asked which when used). */
      actions: arr(extraAction()),
      ...activation(),
      ...resolution(),
      level: int(0, { min: 0 }),
      classification: str("activated"),
      nature: str("mundane"),
      charges: obj({ value: int(0, { min: 0 }), max: str(""), recharge: str("long") }),
      scaling: str(""),
      requirementsText: str(""),
      sustained: bool(false)
    };
  }
}

/* -------------------------------------------- */
/*  Faction                                     */
/* -------------------------------------------- */

export class FactionData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      factionType: str("guild"),
      headquarters: str(""),
      leader: str(""),
      deity: str(""),
      domains: str(""),
      /** Deities (religious factions): pantheon, chosen skills and weapons, holy symbol (text and image) and dogma. */
      pantheon: str(""),
      chosenSkills: str(""),
      chosenWeapons: str(""),
      holySymbol: str(""),
      holySymbolImg: str(""),
      dogma: html(),
      member: bool(true),
      rank: int(0, { min: 0 }),
      ranks: arr(obj({ name: str(""), requirement: str(""), points: num(0), benefits: str("") })),
      points: num(0),
      standing: obj({ notoriety: num(0), renown: num(0), reputation: num(0), standing: num(0) }),
      benefits: html(),
      obligations: html(),
      relationships: arr(obj({ name: str(""), attitude: str("neutral") })),
      log: arr(obj({ date: str(""), text: str(""), change: num(0) }))
    };
  }
  prepareDerivedData() {
    this.rankName = this.ranks[this.rank]?.name ?? (this.ranks.length ? "" : "Member");
    const next = this.ranks[this.rank + 1];
    this.nextRank = next ? `${next.name} (${next.points} pts)` : null;
  }
}
