import { num, int, nullNum, str, bool, html, obj, arr, anyObj, strArr, usesField, damagePart, modifierField, grantField, damageTypeMap, keyedNumbers } from "./fields.mjs";

/* -------------------------------------------- */
/*  Shared pieces                               */
/* -------------------------------------------- */

const common = () => ({
  description: html(),
  source: str(""),
  identifier: str(""),
  modifiers: arr(modifierField()),
  grants: arr(grantField())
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
  attuned: bool(false),
  container: str(""),
  identified: bool(true)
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
  attack: obj({ attribute: str("auto"), proficiency: str(""), bonus: str("0"), acTarget: str("gac"), critSuccess: int(20), critFailure: int(1) }),
  save: obj({ attribute: str("agi"), dc: str("12"), onSuccess: str("half"), critFailure: str("") }),
  check: obj({ category: str(""), dc: str("") }),
  damage: obj({ parts: arr(damagePart()), critParts: arr(damagePart()), versatile: str("") }),
  healing: obj({ formula: str(""), type: str("healing") }),
  conditions: strArr(),
  effectText: str("")
});

/** Base class giving every item model a tooltip-friendly summary. */
class ItemData extends foundry.abstract.TypeDataModel {
  get isPhysical() { return CONFIG.TOTT.physicalTypes.includes(this.parent.type); }
}

/* -------------------------------------------- */
/*  Character building blocks                   */
/* -------------------------------------------- */

export class RaceData extends ItemData {
  static defineSchema() {
    const roll = (formula = "4d4", base = 10) => obj({ formula: str(formula), base: num(base), max: nullNum() });
    const attrs = {}; for (const k of Object.keys(CONFIG.TOTT.primaryAttributes)) attrs[k] = roll("4d4", 10);
    const comps = {}; for (const k of Object.keys(CONFIG.TOTT.compoundAttributes)) comps[k] = roll("4d3", 8);
    const stages = {}; for (const k of CONFIG.TOTT.lifeStages) stages[k] = str("");
    const bonuses = {}; for (const k of [...Object.keys(CONFIG.TOTT.primaryAttributes), ...Object.keys(CONFIG.TOTT.compoundAttributes)]) bonuses[k] = num(0);
    return {
      ...common(),
      folk: str(""),
      playable: bool(true),
      culture: html(),
      psychology: html(),
      attributes: obj(attrs),
      compounds: obj(comps),
      lifespan: num(80),
      stages: obj(stages),
      size: str("medium"),
      heightWeight: str(""),
      movement: keyedNumbers(Object.keys(CONFIG.TOTT.movementTypes)),
      senses: obj({ vision: num(5), lowlight: num(0), duskvision: num(0), darkvision: num(0), special: str("") }),
      languages: str(""),
      drTypes: damageTypeMap(0),
      dpTypes: damageTypeMap(0),
      dp: num(0),
      conditionImmunities: strArr(),
      resourceAccess: obj(Object.fromEntries(CONFIG.TOTT.accessResources.map(r => [r, bool(false)]))),
      folkRacial: html(),
      raceRacial: html(),
      ethnicities: arr(obj({ name: str(""), bonuses: obj(bonuses), trait: str(""), grants: arr(grantField()) })),
      ethnicity: int(-1),
      hybrid: obj({ enabled: bool(false), secondRace: str(""), notes: str("") }),
      gmLocked: bool(false)
    };
  }

  prepareDerivedData() {
    this.selectedEthnicity = this.ethnicities[this.ethnicity] ?? null;
    const sizeLabel = CONFIG.TOTT.sizes[this.size]?.label ?? this.size;
    this.summary = [this.folk, sizeLabel, this.selectedEthnicity?.name].filter(Boolean).join(" · ");
  }
}

export class ClassData extends ItemData {
  static defineSchema() {
    const resAccess = {};
    for (const r of CONFIG.TOTT.accessResources) resAccess[r] = obj({ access: bool(false), bonus: num(0), perLevel: bool(false) });
    const actions = {};
    for (const k of Object.keys(CONFIG.TOTT.actionTypes)) actions[k] = obj({ base: int(0), per: int(0, { min: 0 }) });
    return {
      ...common(),
      classType: str("martial"),
      levels: int(1, { min: 0, max: 10 }),
      maxLevel: int(10),
      hitDie: str("d8"),
      hpRolls: arr(num(0)),
      primary: bool(false),
      resources: obj(resAccess),
      armorProficiencies: int(1),
      weaponProficiencies: int(1),
      skillPoints: int(0),
      classSkills: str(""),
      startingEquipment: str(""),
      progression: html(),
      actions: obj(actions),
      requirements: str("")
    };
  }
  prepareDerivedData() {
    this.summary = `Level ${this.levels} · ${this.hitDie} Hit-Die`;
  }
}

export class BackgroundData extends ItemData {
  static defineSchema() {
    return { ...common(), skills: str(""), equipment: str(""), languages: str(""), wealth: str("") };
  }
}

export class ProfessionData extends ItemData {
  static defineSchema() {
    return { ...common(), skills: str(""), tier: int(1, { min: 0 }), wage: str(""), tools: str(""), equipment: str("") };
  }
}

/* -------------------------------------------- */
/*  Physical Items                              */
/* -------------------------------------------- */

export class WeaponData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...physical(),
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
      ammo: obj({ type: str(""), capacity: int(0), loaded: int(0) }),
      acTarget: str("gac"),
      notes: str("")
    };
  }

  prepareDerivedData() {
    const s = this;
    s.condition = s.hp.max ? Math.clamp(s.hp.value / s.hp.max, 0, 1) : 1;
    s.broken = s.hp.max > 0 && s.hp.value <= 0;
    // Weapon degradation: −1 damage per 2 HP lost unless Reliable.
    s.damagePenalty = (s.hp.max && !s.keywords.includes("Reliable")) ? Math.floor((s.hp.max - s.hp.value) / 2) : 0;
    s.damageLabel = s.damage.parts.map(p => `${p.formula} ${CONFIG.TOTT.damageTypes[p.type]?.abbr ?? p.type}`).join(" + ") + (s.damagePenalty ? ` −${s.damagePenalty}` : "");
    s.critLabel = `${s.critSuccess}-${s.critFailure}`;
  }
}

export class ArmorData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...physical(),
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
    this.condition = this.hp.max ? Math.clamp(this.hp.value / this.hp.max, 0, 1) : 1;
    this.isShield = this.category.startsWith("shield");
    this.equipped = this.location === "equipped";
  }
}

export class EquipmentData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...physical(),
      ...activation(),
      ...resolution(),
      equipmentType: str("object"),
      consumable: bool(false),
      destroyOnEmpty: bool(false),
      capacity: num(0),
      keywords: strArr(),
      notes: str("")
    };
  }
  prepareDerivedData() { this.condition = this.hp.max ? Math.clamp(this.hp.value / this.hp.max, 0, 1) : 1; }
}

/* -------------------------------------------- */
/*  Powers                                      */
/* -------------------------------------------- */

export class FeatureData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      featureType: str("feat"),
      xpCost: num(0, { min: 0 }),
      requirements: obj({ text: str(""), level: int(0), attributes: anyObj(), firstLevelOnly: bool(false), feature: str("") }),
      activationMode: str("passive"),
      durationText: str("Permanent"),
      stacking: str("unique"),
      repeatable: bool(false),
      ranks: obj({ value: int(1), max: int(1) }),
      uses: usesField(),
      trigger: str(""),
      resourceAccess: obj(Object.fromEntries(CONFIG.TOTT.accessResources.map(r => [r, bool(false)]))),
      disabled: bool(false),
      grantsFeat: int(0)
    };
  }
}

export class ManeuverData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...activation(),
      ...resolution(),
      school: str("assault"),
      staminaCost: num(1, { min: 0 }),
      enhancedCost: num(0, { min: 0 }),
      weaponRequirement: strArr(),
      usesWeapon: bool(true),
      baseEffect: html(),
      staminaEffect: html(),
      enhancedDamage: str(""),
      noStaminaEffect: str(""),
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
      domain: str(""),
      components: obj({ verbal: bool(false), somatic: bool(false), material: bool(false), focus: bool(false), materialText: str(""), consumed: bool(false), cost: num(0) }),
      channeling: obj({ enabled: bool(false), rounds: int(0) }),
      charges: obj({ formula: str(""), trigger: str("") }),
      upcasting: obj({ allowed: bool(true), damagePerLevel: str(""), healingPerLevel: str(""), text: html() }),
      prepared: bool(false),
      learned: bool(true),
      learning: obj({ outsideField: bool(false), material: bool(true) }),
      ritual: bool(false)
    };
  }
  prepareDerivedData() {
    this.levelLabel = CONFIG.TOTT.spellLevels[this.level] ?? this.level;
    this.resource = CONFIG.TOTT.spellTypeResource[this.spellType] ?? "none";
    this.componentLabel = ["verbal", "somatic", "material", "focus"].filter(k => this.components[k]).map(k => k[0].toUpperCase()).join(", ");
  }
}

export class AbilityData extends ItemData {
  static defineSchema() {
    return {
      ...common(),
      ...activation(),
      ...resolution(),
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
