import { num, int, nullNum, str, bool, html, obj, arr, anyObj, strArr, damageTypeMap, keyedNumbers } from "./fields.mjs";
import { computeCreatureData } from "./derived.mjs";

/* -------------------------------------------- */
/*  Shared Creature Schema                      */
/* -------------------------------------------- */

function attributeSchema() {
  const s = {};
  for (const k of Object.keys(CONFIG.TOTT.primaryAttributes)) {
    s[k] = obj({
      base: num(10, { min: 0 }),
      original: nullNum(),
      bonus: num(0),
      damage: num(0, { min: 0 }),
      permDamage: num(0, { min: 0 }),
      max: nullNum(),
      override: nullNum()
    });
  }
  return obj(s);
}

function compoundSchema() {
  const s = {};
  for (const k of Object.keys(CONFIG.TOTT.compoundAttributes)) {
    s[k] = obj({ base: num(0, { min: 0 }), bonus: num(0), damage: num(0, { min: 0 }), override: nullNum() });
  }
  return obj(s);
}

function resourceSchema() {
  const accessRes = () => obj({ value: num(0), bonus: num(0), override: nullNum(), access: bool(false) });
  return obj({
    hp: obj({ value: num(10), temp: num(0, { min: 0 }), bonus: num(0), rolled: num(0), override: nullNum(), dyingRounds: int(0, { min: 0 }), permLoss: num(0, { min: 0 }) }),
    fatigue: obj({ value: num(0, { min: 0 }) }),
    exhaustion: obj({ value: num(0, { min: 0 }) }),
    hitDice: obj({ spent: anyObj(), extra: strArr(), override: nullNum() }),
    stamina: accessRes(),
    mana: obj({ value: num(0), bonus: num(0), override: nullNum(), access: bool(false), burn: num(0, { min: 0 }), permBurn: num(0, { min: 0 }) }),
    favor: obj({ value: num(0), bonus: num(0), override: nullNum(), access: bool(false) }),
    spellpower: obj({ value: num(0), bonus: num(0), override: nullNum(), access: bool(false), committed: num(0, { min: 0 }) }),
    ki: accessRes(),
    influence: accessRes()
  });
}

function defenseSchema() {
  const d = () => obj({ bonus: num(0), override: nullNum() });
  const condDef = {};
  for (const k of Object.keys(CONFIG.TOTT.conditions)) condDef[k] = num(0);
  return obj({
    gac: d(), fac: d(), dac: d(), mac: d(), cp: d(), dp: d(),
    /** Damage defense step per type: 2 Immunity, 1 Resistance, 0 Normal, −1 Weakness, −2 Vulnerability. */
    dr: damageTypeMap(0),
    dpTypes: damageTypeMap(0),
    /** Condition defense step per condition (same scale as damage). Immunity blocks the condition. */
    conditionDefenses: obj(condDef),
    conditionImmunities: strArr(),
    cover: num(0, { min: 0, max: 100 }),
    /** Magic resistances: a spell school or divine domain with a defense step and Damage Protection. */
    magic: arr(obj({ kind: str("school"), key: str(""), dr: int(0, { min: -2, max: 2 }), dp: num(0, { min: 0 }) }))
  });
}

function movementSchema() {
  const s = {};
  for (const k of Object.keys(CONFIG.TOTT.movementTypes)) s[k] = obj({ base: num(k === "land" ? 30 : 0), bonus: num(0) });
  return obj(s);
}

function skillSchema() {
  const s = {};
  for (const k of Object.keys(CONFIG.TOTT.skillCategories)) {
    s[k] = obj({
      /** Flat roll bonus and penalty, and how far the critical success / fumble ranges are widened. */
      rollBonus: int(0),
      rollPenalty: int(0, { min: 0 }),
      critRange: int(0, { min: 0 }),
      fumbleRange: int(0, { min: 0 }),
      list: arr(obj({ name: str(""), attr: str(""), source: str("") }))
    });
  }
  return obj(s);
}

function actionSchema() {
  const s = {};
  for (const k of Object.keys(CONFIG.TOTT.actionTypes)) s[k] = obj({ value: int(CONFIG.TOTT.actionTypes[k].start, { min: 0 }), bonus: int(0), purchased: int(0, { min: 0 }), override: nullNum() });
  return obj(s);
}

/** Schema shared by Characters, NPCs and Mounts. */
export function creatureSchema() {
  return {
    attributes: attributeSchema(),
    compounds: compoundSchema(),
    resources: resourceSchema(),
    invest: keyedNumbers(Object.keys(CONFIG.TOTT.resourceInvestment)),
    defenses: defenseSchema(),
    movement: movementSchema(),
    movementUsed: num(0, { min: 0 }),
    moveActionsUsed: int(0, { min: 0 }),
    hustleFatigue: int(0, { min: 0 }),
    movementMode: str(""),
    miscMods: obj(Object.fromEntries(Object.values(CONFIG.TOTT.miscAdjust).flat().map(e => [e.store, obj({ bonus: num(0), override: nullNum() })]))),
    senses: obj({ ...Object.fromEntries(Object.keys(CONFIG.TOTT.allSenses).map(k => [k, num(0)])), special: str("") }),
    size: str("medium"),
    skills: skillSchema(),
    proficiencies: obj({
      weapons: keyedNumbers(Object.keys(CONFIG.TOTT.weaponCategories)),
      armor: keyedNumbers(Object.keys(CONFIG.TOTT.armorProficiencies))
    }),
    actions: actionSchema(),
    /** Manual action adjustments with a reason (bonuses and penalties). */
    actionAdjustments: arr(obj({ label: str(""), action: str("attack"), value: int(0) })),
    /** Bonuses & Penalties to defenses (GAC, FAC, DAC, MAC, CP, DP), listed by source like the action adjustments. */
    defenseAdjustments: arr(obj({ label: str(""), defense: str("gac"), value: num(0) })),
    critical: obj({ success: int(0), failure: int(0) }),
    currency: keyedNumbers(Object.keys(CONFIG.TOTT.currencies)),
    languages: obj({ spoken: strArr(), written: strArr(), other: str("") }),
    weightBonus: obj({ equip: num(0), carry: num(0) })
  };
}

/** Upgrade data stored by earlier versions of the system. */
function migrateCreature(source) {
  if (typeof source.languages === "string") source.languages = { spoken: [], written: [], other: source.languages };
  for (const sk of Object.values(source.skills ?? {})) {
    if (sk && "bonus" in sk) delete sk.bonus;
  }
  const def = source.defenses;
  if (def && Array.isArray(def.conditionImmunities) && def.conditionImmunities.length) {
    def.conditionDefenses ??= {};
    for (const c of def.conditionImmunities) def.conditionDefenses[c] ??= 2;
    def.conditionImmunities = [];
  }
  const armor = source.proficiencies?.armor;
  if (armor && "shield" in armor) {
    for (const k of ["shieldLight", "shieldMedium", "shieldHeavy"]) armor[k] ??= armor.shield;
    delete armor.shield;
  }
  if (source.senses && source.senses.vision === undefined) source.senses.vision = 0;
  return source;
}

/* -------------------------------------------- */
/*  Base Creature Data Model                    */
/* -------------------------------------------- */

class CreatureData extends foundry.abstract.TypeDataModel {
  static migrateData(source) {
    migrateCreature(source);
    return super.migrateData(source);
  }

  /** @override */
  prepareDerivedData() {
    computeCreatureData(this);
  }
}

/* -------------------------------------------- */
/*  Player Character                            */
/* -------------------------------------------- */

export class CharacterData extends CreatureData {
  static migrateData(source) {
    // 0.3.7: Hunger / Thirst were never tracked before; an untouched 0 means full.
    const n = source.needs;
    if (n?.food && n.food.value === 0 && !n.daysWithoutFood) n.food.value = null;
    if (n?.water && n.water.value === 0 && !n.daysWithoutWater) n.water.value = null;
    const d = source.details;
    if (d) {
      if (typeof d.height === "string") {
        const m = d.height.match(/(\d+)\s*(?:'|ft)\s*(\d+(?:\.\d+)?)?/);
        d.height = m ? { ft: Number(m[1]), in: Number(m[2] || 0) } : { ft: 0, in: 0 };
      }
      if (d.location && !d.birthPlace) d.birthPlace = d.location;
      if (typeof d.sex === "string" && d.sex && !CONFIG.TOTT.sexes[d.sex]) {
        const v = d.sex.toLowerCase();
        d.sex = v.startsWith("m") ? "male" : v.startsWith("f") ? "female" : "other";
      }
      // Deity text → Faith (a dropped deity replaces it).
      if (d.deity && !d.faith?.name) d.faith = { uuid: "", name: d.deity, img: "", domains: "" };
      // Birthday text → birth month / day / year ("3/14/1022", "14 March 1022", "March 14, 1022").
      if (d.birthday && !d.birth) {
        const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
        const text = String(d.birthday).toLowerCase();
        const nums = (text.match(/-?\d+/g) ?? []).map(Number);
        const named = months.findIndex(m => text.includes(m));
        const birth = { month: null, day: null, year: null };
        if (named >= 0) { birth.month = named + 1; birth.day = nums[0] ?? null; birth.year = nums[1] ?? null; }
        else if (nums.length >= 3) { birth.month = nums[0]; birth.day = nums[1]; birth.year = nums[2]; }
        else if (nums.length === 2) { birth.month = nums[0]; birth.day = nums[1]; }
        d.birth = birth;
      }
      // Birth months are the 18 season thirds (1–18) and days run 1–30.
      if (d.birth) {
        if (d.birth.month !== null && d.birth.month !== undefined && (d.birth.month < 1 || d.birth.month > 18)) d.birth.month = null;
        if (d.birth.day !== null && d.birth.day !== undefined) d.birth.day = d.birth.day < 1 ? null : Math.min(30, d.birth.day);
      }
    }
    for (const r of source.relationships ?? []) {
      if (r && r.standing === undefined && typeof r.attitude === "number") r.standing = Math.clamp(Math.round(r.attitude), -3, 3);
    }
    return super.migrateData(source);
  }

  static defineSchema() {
    return {
      ...creatureSchema(),
      details: obj({
        xp: obj({ pending: num(0), available: num(0), spent: num(0) }),
        age: num(0), sex: str(""), sexuality: str(""),
        /** Height in feet and inches; weight in pounds (used by Safe Fall, Hardcore carry weight, Total Weight). */
        height: obj({ ft: int(0, { min: 0 }), in: num(0, { min: 0, max: 11.99 }) }),
        weight: num(0, { min: 0 }), alignment: str(""), deity: str(""),
        birthPlace: str(""), homeland: str(""), title: str(""), birthday: str(""), lifeStage: str(""),
        /** Birth date, to be matched against the in-game calendar for the character's age. */
        birth: obj({ month: nullNum({ integer: true, min: 1, max: 18 }), day: nullNum({ integer: true, min: 1, max: 30 }), year: nullNum({ integer: true }) }),
        /** Faith: the deity dropped on the Origins panel or chosen in the Character Creator. */
        faith: obj({ uuid: str(""), name: str(""), img: str(""), domains: str(""), pantheon: str("") }),
        biography: html(), appearance: html(), personality: html(), notes: html(),
        finalized: bool(false)
      }),
      /** Attribute generation: the owner may generate once; a GM can reopen it. */
      generation: obj({ used: bool(false), unlocked: bool(false) }),
      /** Free languages taken through extra-language slots (Intelligence / Wisdom). */
      freeLanguages: obj({ spoken: strArr(), written: strArr() }),
      needs: obj({
        /** Hunger / Thirst; null means full (the maximum from the formula). */
        food: obj({ value: nullNum(null), max: num(2) }),
        water: obj({ value: nullNum(null), max: num(2) }),
        sleep: obj({ value: num(0), max: num(1) }),
        daysWithoutFood: int(0), daysWithoutWater: int(0), daysWithoutSleep: int(0)
      }),
      reputation: obj({ notoriety: num(0), renown: num(0), reputation: num(0), standing: num(0) }),
      /** Relationships with actors and factions; each tracks its own Standing and fame values (Chapter 15.9). */
      relationships: arr(obj({
        name: str(""), uuid: str(""), img: str(""), kind: str("actor"), type: str("friend"),
        standing: int(0, { min: -3, max: 3 }), notoriety: num(0, { min: 0, max: 100 }), renown: num(0, { min: 0, max: 100 }), reputation: num(0, { min: 0, max: 100 }),
        attitude: num(0), notes: str("")
      })),
      erp: obj({ notes: html() }),
      mounts: strArr(),
      properties: strArr(),
      history: arr(obj({ date: str(""), label: str(""), prev: str(""), next: str(""), cost: num(0), source: str(""), user: str(""), reversed: bool(false), data: anyObj() }))
    };
  }
}

/* -------------------------------------------- */
/*  NPC                                         */
/* -------------------------------------------- */

export class NPCData extends CreatureData {
  static defineSchema() {
    return {
      ...creatureSchema(),
      details: obj({
        level: int(1, { min: 0 }), creatureType: str(""), folk: str(""), race: str(""), cr: str(""), xpValue: num(0),
        disposition: str("hostile"), alignment: str(""), role: str(""), location: str(""),
        biography: html(), notes: html(), legendary: bool(false)
      }),
      reputation: obj({ notoriety: num(0), renown: num(0), reputation: num(0), standing: num(0) })
    };
  }
}

/* -------------------------------------------- */
/*  Mount                                       */
/* -------------------------------------------- */

export class MountData extends CreatureData {
  static defineSchema() {
    return {
      ...creatureSchema(),
      details: obj({
        level: int(1, { min: 0 }), species: str(""), mountType: str("riding"), age: num(0), sex: str(""), weight: num(0),
        biography: html(), notes: html()
      }),
      mount: obj({
        riders: strArr(), maxRiders: int(1, { min: 0 }), owner: str(""), value: num(0), training: int(0, { min: 0, max: 10 }),
        loyalty: num(0), controlled: bool(true), commands: str(""), tack: str(""), draftCapacity: num(0), carryMultiplier: num(1),
        food: obj({ value: num(0), max: num(1) }), water: obj({ value: num(0), max: num(1) })
      })
    };
  }
}

/* -------------------------------------------- */
/*  Structure                                   */
/* -------------------------------------------- */

export class StructureData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      structureType: str("residence"),
      size: str(""),
      floors: int(1, { min: 0 }),
      material: str(""),
      hp: obj({ value: num(100), max: num(100) }),
      durability: num(10),
      ac: num(0),
      dp: num(0),
      dr: damageTypeMap(0),
      value: num(0),
      upkeep: num(0),
      income: num(0),
      taxes: num(0),
      owner: str(""),
      faction: str(""),
      location: str(""),
      sceneUuid: str(""),
      mobile: bool(false),
      speed: num(0),
      parent: str(""),
      children: strArr(),
      sections: arr(obj({ name: str(""), hp: num(0), max: num(0), durability: num(0), dp: num(0), notes: str("") })),
      rooms: arr(obj({ name: str(""), floor: int(1), purpose: str(""), size: str(""), notes: str("") })),
      facilities: arr(obj({ name: str(""), benefit: str(""), level: int(1) })),
      occupants: arr(obj({ name: str(""), uuid: str(""), role: str(""), wage: num(0), notes: str("") })),
      defenses: arr(obj({ name: str(""), type: str(""), notes: str("") })),
      doors: arr(obj({ name: str(""), locked: bool(false), lockDC: num(0), durability: num(0), hp: num(0), notes: str("") })),
      construction: obj({ progress: num(0), required: num(0), notes: str("") }),
      currency: keyedNumbers(Object.keys(CONFIG.TOTT.currencies)),
      description: html(),
      notes: html()
    };
  }

  prepareDerivedData() {
    this.hp.pct = this.hp.max ? Math.clamp(Math.round((this.hp.value / this.hp.max) * 100), 0, 100) : 0;
    this.collapsed = this.hp.value <= 0;
    let weight = 0;
    for (const i of this.parent.items) if (CONFIG.TOTT.physicalTypes.includes(i.type)) weight += (i.system.weight || 0) * (i.system.quantity ?? 1);
    this.storedWeight = Math.round(weight * 10) / 10;
  }
}
