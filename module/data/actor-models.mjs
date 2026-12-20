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
    hp: obj({ value: num(10), temp: num(0, { min: 0 }), bonus: num(0), rolled: num(0), override: nullNum(), dyingRounds: int(0, { min: 0 }) }),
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
  return obj({
    gac: d(), fac: d(), dac: d(), mac: d(), cp: d(), dp: d(),
    dr: damageTypeMap(0),
    dpTypes: damageTypeMap(0),
    conditionImmunities: strArr(),
    cover: num(0, { min: 0, max: 100 })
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
      bonus: int(0),
      list: arr(obj({ name: str(""), attr: str(""), source: str("") }))
    });
  }
  return obj(s);
}

function actionSchema() {
  const s = {};
  for (const k of Object.keys(CONFIG.TOTT.actionTypes)) s[k] = obj({ value: int(CONFIG.TOTT.actionTypes[k].start, { min: 0 }), bonus: int(0), override: nullNum() });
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
    senses: obj({ vision: num(5), lowlight: num(0), duskvision: num(0), darkvision: num(0), special: str("") }),
    size: str("medium"),
    skills: skillSchema(),
    proficiencies: obj({
      weapons: keyedNumbers(Object.keys(CONFIG.TOTT.weaponCategories)),
      armor: keyedNumbers(Object.keys(CONFIG.TOTT.armorProficiencies))
    }),
    actions: actionSchema(),
    critical: obj({ success: int(0), failure: int(0) }),
    currency: keyedNumbers(Object.keys(CONFIG.TOTT.currencies)),
    languages: str(""),
    weightBonus: obj({ equip: num(0), carry: num(0) })
  };
}

/* -------------------------------------------- */
/*  Base Creature Data Model                    */
/* -------------------------------------------- */

class CreatureData extends foundry.abstract.TypeDataModel {
  /** @override */
  prepareDerivedData() {
    computeCreatureData(this);
  }
}

/* -------------------------------------------- */
/*  Player Character                            */
/* -------------------------------------------- */

export class CharacterData extends CreatureData {
  static defineSchema() {
    return {
      ...creatureSchema(),
      details: obj({
        xp: obj({ pending: num(0), available: num(0), spent: num(0) }),
        age: num(0), sex: str(""), height: str(""), weight: num(0), alignment: str(""), deity: str(""),
        location: str(""), homeland: str(""), title: str(""), birthday: str(""), lifeStage: str(""),
        biography: html(), appearance: html(), personality: html(), goals: html(), notes: html(),
        ideals: str(""), bonds: str(""), flaws: str(""), finalized: bool(false)
      }),
      needs: obj({
        food: obj({ value: num(0), max: num(2) }),
        water: obj({ value: num(0), max: num(2) }),
        sleep: obj({ value: num(0), max: num(1) }),
        daysWithoutFood: int(0), daysWithoutWater: int(0), daysWithoutSleep: int(0)
      }),
      reputation: obj({ notoriety: num(0), renown: num(0), reputation: num(0), standing: num(0) }),
      relationships: arr(obj({ name: str(""), uuid: str(""), type: str("friend"), attitude: num(0), notes: str("") })),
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
