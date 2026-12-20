import { SUBSKILLS } from "./skill-list.mjs";

/**
 * Central configuration for Tomes of Tales & Treasures.
 * Exposed as CONFIG.TOTT so that worlds and modules can extend lists (new damage types, skills, conditions...).
 */
export const TOTT = {};

TOTT.primaryAttributes = {
  str: { label: "Strength", abbr: "STR", group: "body" },
  dex: { label: "Dexterity", abbr: "DEX", group: "body" },
  con: { label: "Constitution", abbr: "CON", group: "body" },
  int: { label: "Intelligence", abbr: "INT", group: "mind" },
  wis: { label: "Wisdom", abbr: "WIS", group: "mind" },
  per: { label: "Perception", abbr: "PER", group: "mind" },
  cha: { label: "Charisma", abbr: "CHA", group: "soul" },
  dis: { label: "Discipline", abbr: "DIS", group: "soul" },
  luk: { label: "Luck", abbr: "LUK", group: "soul" }
};

TOTT.attributeGroups = { body: "Body", mind: "Mind", soul: "Soul" };

/** Compound Attributes and the three Primary Attribute Modifiers that build them (Chapter 3.2). */
TOTT.compoundAttributes = {
  agi: { label: "Agility", abbr: "AGI", from: ["dex", "per", "luk"], save: "Explosions, traps, falling objects, immediate evasion" },
  app: { label: "Appearance", abbr: "APP", from: ["str", "int", "cha"], save: "Rare effects targeting presentation or appearance" },
  end: { label: "Endurance", abbr: "END", from: ["str", "con", "dis"], save: "Pain, injury, heat, cold, weather, physical hardship" },
  ent: { label: "Enthusiasm", abbr: "ENT", from: ["wis", "cha", "dis"], save: "Fear, despair, charm, forced rage, morale" },
  ini: { label: "Initiative", abbr: "INI", from: ["int", "wis", "per"], save: "Surprise, tactical disruption, recognition" },
  met: { label: "Metabolism", abbr: "MET", from: ["con", "wis", "dis"], save: "Poison, venom, disease, toxins, internal threats" },
  poi: { label: "Poise", abbr: "POI", from: ["str", "dex", "dis"], save: "Shoves, forced movement, prone, disarming" },
  psy: { label: "Psyche", abbr: "PSY", from: ["int", "wis", "dis"], save: "Mind control, memory alteration, psychic assault" },
  spi: { label: "Spirit", abbr: "SPI", from: ["wis", "cha", "luk"], save: "Possession, curses, soul manipulation, corruption" }
};

/** Resource Attributes (Chapter 3.3). `always` resources are displayed for every character. */
TOTT.resources = {
  hp: { label: "Hit-Points", abbr: "HP", always: true },
  stamina: { label: "Stamina", abbr: "STA" },
  mana: { label: "Mana", abbr: "MANA" },
  favor: { label: "Favor", abbr: "FAV" },
  spellpower: { label: "Spellpower", abbr: "SP" },
  ki: { label: "Ki", abbr: "KI" },
  influence: { label: "Influence", abbr: "INF" }
};
TOTT.accessResources = ["stamina", "mana", "favor", "spellpower", "ki", "influence"];

TOTT.rulesets = { casual: "Casual", standard: "Standard", heroic: "Heroic", hardcore: "Hardcore" };
/** Ruleset AC bases (Chapter 5 / 20.8) and whether negative modifiers lower AC. */
TOTT.rulesetData = {
  casual: { gacBase: 0, facBase: 0, negativeAC: false, initiativeEachRound: false, nat20ExtraTurn: false, nat1LoseTurn: false, carryMult: 1 },
  standard: { gacBase: 0, facBase: 0, negativeAC: false, initiativeEachRound: false, nat20ExtraTurn: false, nat1LoseTurn: false, carryMult: 1 },
  heroic: { gacBase: 6, facBase: 3, negativeAC: false, initiativeEachRound: false, nat20ExtraTurn: true, nat1LoseTurn: false, carryMult: 1.5 },
  hardcore: { gacBase: 0, facBase: 0, negativeAC: true, initiativeEachRound: true, nat20ExtraTurn: true, nat1LoseTurn: true, carryMult: 1 }
};

TOTT.skillCategories = {
  academics: "Academics", acrobatics: "Acrobatics", assist: "Assist", athletics: "Athletics",
  combat: "Combat", covert: "Covert", crafting: "Crafting", gathering: "Gathering",
  knowledge: "Knowledge", magical: "Magical", mercantile: "Mercantile", performance: "Performance",
  personal: "Personal", sensory: "Sensory", social: "Social", survival: "Survival"
};
TOTT.subSkills = SUBSKILLS;

/** The ten-step Skill / Proficiency die progression (Chapter 8.1 & 14.5). Index = number of Sub-Skills / Proficiency level. */
TOTT.skillDice = ["0", "1", "1d2", "1d3", "1d4", "1d6", "1d8", "1d10", "1d12", "2d6", "2d8"];

TOTT.weaponCategories = {
  straightSword: "Straight Swords", curvedSword: "Curved Swords", axe: "Axes", bow: "Bows", crossbow: "Crossbows",
  cudgel: "Cudgels", dagger: "Daggers", fist: "Fist Weapons", flexible: "Flexible Weapons", polearm: "Polearms",
  ranged: "Ranged Weapons", sickle: "Sickles", spear: "Spears", stave: "Staves", thrown: "Thrown Weapons",
  arcaneFocus: "Arcane Foci", divineFocus: "Divine Foci", eldritchFocus: "Eldritch Foci", mysticFocus: "Mystic Foci",
  natural: "Natural Weapons", improvised: "Improvised Weapons", firearm: "Firearms", explosive: "Explosives", siege: "Siege Weapons",
  shield: "Shields", unarmed: "Unarmed"
};
TOTT.weaponHands = { one: "One-Handed", half: "Half-Handed", two: "Two-Handed" };
TOTT.attackAttributes = { auto: "Automatic (by weapon)", str: "Strength", dex: "Dexterity", con: "Constitution", per: "Perception", dis: "Discipline", int: "Intelligence", wis: "Wisdom", cha: "Charisma", luk: "Luck" };

TOTT.weaponKeywords = {
  "Ammo": "Damage Type determined by ammunition.", "Arrow": "Uses arrows; Damage Type determined by ammunition.", "Bolt": "Uses bolts.", "Stone": "Uses stones.",
  "Awkward": "Natural-1 Critical Failure damages the wielder.", "Climb": "Add Weapon Proficiency to climbing attempts.",
  "Compound": "Add Strength Modifier to Damage.", "Concealed": "Advantage to conceal; Disadvantage to discover once concealed.",
  "Deadly": "Advantage on Damage Rolls when a natural 20 produces the Critical Success.", "Disable": "May bind or trap a target.",
  "Disarm": "Add Weapon Proficiency to Disarm attempts.", "Dual Damage": "Use the most effective applicable Damage Type.",
  "Exotic": "Uses Discipline instead of the normal Attack Modifier.", "Explosive": "Maximum Damage-die results generate additional Damage dice.",
  "Flexible": "Ignores half Cover granted by objects, shields, and armor.", "Focus": "May channel Spells.", "Fuel": "Repeated use consumes Durability.",
  "Grapple": "Add Proficiency to Grapple attempts.", "Guard": "Add Proficiency to Guard attempts.", "Half-Handed": "Dexterity one-handed; Strength two-handed.",
  "Handguard": "Disarm attempts against the weapon have Disadvantage.", "Heavy": "Strength Score must equal Weight to wield two-handed, twice Weight one-handed.",
  "Horse Slayer": "Deals twice normal Damage to mounts.", "Lethal": "A natural-20 Critical rolls twice as many Critical Damage dice.",
  "Light": "Off-hand attacks avoid normal Disadvantage.", "Misfire": "Critical Failure loses ammunition and damages the weapon.",
  "Multi-Attack": "Paired Attack and Damage Rolls.", "Natural C": "Constitution Modifier for Attack and Damage.", "Natural D": "Dexterity Modifier for Attack and Damage.",
  "Natural S": "Strength Modifier for Attack and Damage.", "Non-Lethal": "Deals Fatigue Damage rather than lethal Damage.", "One Handed": "Normally uses Dexterity.",
  "Parry": "Add Weapon Proficiency to Parry attempts.", "Penetration": "Ignores half applicable Damage Resistance.",
  "Precision": "Add Proficiency to Critical Damage after a natural-20 Critical.", "Range Far": "40 ft. × Perception Score (min 50).",
  "Range Long": "30 ft. × Perception Score (min 35).", "Range Medium": "20 ft. × Perception Score (min 20).", "Range Short": "10 ft. × Perception Score (min 10).",
  "Range Very Short": "5 ft. × Perception Score.", "Ranged One Handed": "One-handed ranged weapon using Perception.", "Ranged Two Handed": "Two-handed ranged weapon using Perception.",
  "Reach": "Melee reach 10 ft.", "Reach Far": "Melee reach 15 ft.", "Recoil": "Stagger Damage to wielder equal to Damage dealt.",
  "Reliable": "Damage does not decline as the weapon deteriorates.", "Reload": "Requires a Bonus Action to reload.", "Returning": "Returns after being thrown.",
  "Shield Breaker": "Ignores shield AC; triple Sunder Damage to shields.", "Siege": "Damages objects and structures.", "Splash": "Half Damage to adjacent targets.",
  "Spray": "Divides Damage among targets in a 15 ft. cone.", "Stagger": "Stagger Damage equal to half Damage dealt.", "Sturdy": "Takes half Sunder Damage.",
  "Sunder": "Add Proficiency to Sunder; full Item Damage.", "Sweep": "Divide Damage among one to three targets.", "Thrown Far": "30 ft. + Strength Score; Perception to hit.",
  "Thrown Medium": "15 ft. + Strength Score; Perception to hit.", "Thrown Short": "5 ft. + Strength Score; Perception to hit.", "Trip": "Add Proficiency to Trip attempts.",
  "Two Handed": "Uses Strength; normal Damage cannot be less than Strength Modifier.", "Unwieldly": "Missed attack: Fatigue Damage equal to half attempted Damage.",
  "Versatile": "Choose among listed Damage Types.", "Volatile": "Failed attacks strike the wielder."
};

TOTT.armorCategories = { clothing: "Clothing", cloth: "Cloth Armor", light: "Light Armor", medium: "Medium Armor", heavy: "Heavy Armor", shieldLight: "Light Shield", shieldMedium: "Medium Shield", shieldHeavy: "Heavy Shield", accessory: "Accessory" };
/** Armor proficiency equip-weight reduction per level (Chapter 14.6), index = proficiency level. */
TOTT.armorProficiencyReduction = {
  clothing: [0, 7.5, 15, 22.5, 30, 37.5, 45, 52.5, 60, 67.5, 80],
  cloth: [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 70],
  light: [0, 4.5, 9, 13.5, 18, 22.5, 27, 31.5, 36, 40.5, 60],
  medium: [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 50],
  heavy: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 30]
};
TOTT.armorProficiencies = { clothing: "Clothing", cloth: "Cloth Armor", light: "Light Armor", medium: "Medium Armor", heavy: "Heavy Armor", shield: "Shields" };
TOTT.equipSlots = {
  none: "—", set: "Full Set", helmet: "Helmet", headband: "Headband", eyes: "Eyes", ear: "Earring", neck: "Neck", cloak: "Cloak", pauldrons: "Pauldrons",
  chest: "Chest", arms: "Arms", arm: "Arm", wrist: "Wrists", gloves: "Gloves", finger: "Rings", waist: "Waist", belt: "Belt", legs: "Legs", thigh: "Thigh",
  ankle: "Ankle", foot: "Feet", underwear: "Underwear", overlayer: "Overlayer", internal: "Internal", soulbound: "Soul Bound", shield: "Shield"
};

TOTT.craftLevels = {
  damaged: { label: "Damaged", color: "#b22222", cost: -85 }, veryLow: { label: "Very Low", color: "#444444", cost: -50 },
  low: { label: "Low", color: "#9a9a9a", cost: -25 }, common: { label: "Common", color: "#3a2a1a", cost: 0 },
  uncommon: { label: "Uncommon", color: "#2e8b57", cost: 10 }, rare: { label: "Rare", color: "#1e5fbf", cost: 30 },
  veryRare: { label: "Very Rare", color: "#7b2fbf", cost: 75 }, exquisite: { label: "Exquisite", color: "#d4508a", cost: 125 },
  legendary: { label: "Legendary", color: "#c9a400", cost: 250 }, mythical: { label: "Mythical", color: "#b8860b", cost: 500 },
  artifact: { label: "Artifact", color: "#e06a00", cost: 1500 }
};

TOTT.equipmentTypes = { object: "Object", consumable: "Consumable", tool: "Tool", container: "Container", furniture: "Furniture", ammunition: "Ammunition", goods: "Goods / Trade", component: "Spell Component", loot: "Treasure" };
TOTT.itemLocations = { equipped: "Equipped", carried: "Carried", stored: "Stored" };

/** Currency (Chapter 14.1). Each converts upward in increments of 100. Weights per coin in lb. */
TOTT.currencies = {
  ip: { label: "Iron", abbr: "IP", weight: 0.014, value: 1 },
  cp: { label: "Copper", abbr: "CP", weight: 0.008, value: 100 },
  sp: { label: "Silver", abbr: "SP", weight: 0.007, value: 10000 },
  gp: { label: "Gold", abbr: "GP", weight: 0.021, value: 1000000 },
  pp: { label: "Platinum", abbr: "PP", weight: 0.028, value: 100000000 },
  tp: { label: "Titanium", abbr: "TP", weight: 0.006, value: 10000000000 }
};

/** Damage Types (Chapter 5.3 / 20.9). `magical` types interact with Magic Armor Class. `pool` = where damage is tracked. */
TOTT.damageTypes = {
  acid: { label: "Acid", abbr: "A" }, arcane: { label: "Arcane", abbr: "Ae", magical: true }, bleed: { label: "Bleed", abbr: "Bd" },
  bludgeon: { label: "Bludgeon", abbr: "B", physical: true }, cold: { label: "Cold", abbr: "C" }, crushing: { label: "Crushing", abbr: "Cg", physical: true },
  curse: { label: "Curse", abbr: "Cu", magical: true }, disease: { label: "Disease", abbr: "Ds" }, divine: { label: "Divine", abbr: "D", magical: true },
  eldritch: { label: "Eldritch", abbr: "Ed", magical: true }, electric: { label: "Electric", abbr: "E" }, exhaustion: { label: "Exhaustion", abbr: "Ex", pool: "exhaustion" },
  fatigue: { label: "Fatigue", abbr: "Fg", pool: "fatigue" }, fall: { label: "Fall", abbr: "Fl" }, fire: { label: "Fire", abbr: "F" },
  force: { label: "Force", abbr: "Fc", magical: true }, heat: { label: "Heat", abbr: "H" }, necrotic: { label: "Necrotic", abbr: "N" },
  nonlethal: { label: "Non-Lethal", abbr: "Nl", pool: "fatigue" }, piercing: { label: "Piercing", abbr: "P", physical: true },
  plasma: { label: "Plasma", abbr: "Pl" }, poison: { label: "Poison", abbr: "Po" }, psychic: { label: "Psychic", abbr: "Py" },
  radiant: { label: "Radiant", abbr: "R" }, radiation: { label: "Radiation", abbr: "Rd" }, shadow: { label: "Shadow", abbr: "Sh" },
  slashing: { label: "Slashing", abbr: "S", physical: true }, sonic: { label: "Sonic", abbr: "Sn" }, spirit: { label: "Spirit", abbr: "Sp" },
  suffocation: { label: "Suffocation", abbr: "Sf" }, temporal: { label: "Temporal", abbr: "Tm" }, trauma: { label: "Trauma", abbr: "T" },
  untyped: { label: "Untyped", abbr: "U" }, ammo: { label: "By Ammunition", abbr: "?" }, healing: { label: "Healing", abbr: "+", healing: true },
  temphp: { label: "Temporary HP", abbr: "THP", healing: true }
};
/** DR thresholds (Chapter 5.5–5.7 / 14.6). */
TOTT.drStates = { "2": "Immunity", "1": "Resistance", "0": "Normal", "-1": "Weakness", "-2": "Vulnerability" };
TOTT.drMultipliers = { "2": 0, "1": 0.5, "0": 1, "-1": 2, "-2": 3 };

TOTT.sizes = {
  micro: { label: "Micro", score: 0.05 }, mini: { label: "Mini", score: 0.35 }, tiny: { label: "Tiny", score: 3.15 }, puny: { label: "Puny", score: 4.55 },
  small: { label: "Small", score: 5.95 }, short: { label: "Short", score: 8.75 }, medium: { label: "Medium", score: 11.5 }, tall: { label: "Tall", score: 14.35 },
  large: { label: "Large", score: 19.95 }, giant: { label: "Giant", score: 28.35 }, huge: { label: "Huge", score: 39.55 }, gigantic: { label: "Gigantic", score: 53.55 },
  massive: { label: "Massive", score: 70.35 }, colossal: { label: "Colossal", score: 89.95 }, titanic: { label: "Titanic", score: 112.35 }, beyond: { label: "Beyond Measure", score: 137.55 }
};
TOTT.tokenSizes = { micro: 0.25, mini: 0.25, tiny: 0.5, puny: 0.5, small: 1, short: 1, medium: 1, tall: 1, large: 2, giant: 3, huge: 4, gigantic: 5, massive: 6, colossal: 8, titanic: 10, beyond: 12 };

TOTT.movementTypes = { land: "Land", burrow: "Burrow", climb: "Climb", jump: "Jump", swim: "Swim", fly: "Fly", glide: "Glide" };

TOTT.actionTypes = {
  attack: { label: "Attack Action", abbr: "ATK", start: 1, refresh: "round" },
  bonus: { label: "Bonus Action", abbr: "BON", start: 1, refresh: "round" },
  move: { label: "Move Action", abbr: "MOV", start: 1, refresh: "round" },
  reaction: { label: "Reaction", abbr: "REA", start: 1, refresh: "round" },
  focus: { label: "Focus Action", abbr: "FOC", start: 0, refresh: "round" },
  free: { label: "Free Action", abbr: "FRE", start: 0, refresh: "encounter" },
  legendary: { label: "Legendary Action", abbr: "LEG", start: 0, refresh: "special" },
  legendaryReaction: { label: "Legendary Reaction", abbr: "LRE", start: 0, refresh: "special" }
};
TOTT.activationTypes = { none: "None / Passive", attack: "Attack Action", bonus: "Bonus Action", move: "Move Action", reaction: "Reaction", focus: "Focus Action", free: "Free Action", legendary: "Legendary Action", legendaryReaction: "Legendary Reaction", special: "Special", minute: "Minutes", hour: "Hours" };

TOTT.costResources = { none: "None", stamina: "Stamina", mana: "Mana", favor: "Favor", spellpower: "Spellpower", ki: "Ki", influence: "Influence", hp: "Hit-Points", hitDice: "Hit-Dice", uses: "Uses", charges: "Charges", quantity: "Item Quantity" };
TOTT.usePeriods = { none: "—", round: "Per Round", encounter: "Per Encounter", short: "Per Short Rest", long: "Per Long Rest", extended: "Per Extended Rest", day: "Per Day", charges: "Charges (no recharge)" };
TOTT.durationUnits = { inst: "Instantaneous", round: "Rounds", minute: "Minutes", hour: "Hours", day: "Days", week: "Weeks", month: "Months", year: "Years", perm: "Permanent", special: "Special", concentration: "Until Concentration ends" };
TOTT.rangeTypes = { self: "Self", touch: "Touch", distance: "Distance", reach: "Weapon Reach", proxy: "Proxy", sight: "Sight", unlimited: "Unlimited", special: "Special" };
TOTT.targetTypes = { self: "Self", creature: "Creature(s)", object: "Object(s)", location: "Location", area: "Area", special: "Special" };
TOTT.areaShapes = { none: "None", line: "Line", cone: "Cone", cube: "Cube", sphere: "Sphere / Radius", cylinder: "Cylinder" };
TOTT.resolutionTypes = { none: "No Roll / Automatic", attack: "Attack Roll", save: "Saving Throw", mac: "Magic Armor Class (d100)", heal: "Healing", check: "Skill / Ability Check", rollUnder: "Roll Under" };
/** Roll resolution instructions ("vs" suffixes) usable in the roll dialog. */
TOTT.vsTypes = { "": "— None —", dc: "DC (meet or exceed)", save: "Saving Throw DC", skill: "Skill DC", opposed: "Opposed Total", ac: "Armor Class (exceed)", under: "Roll Under (natural)", cover: "Cover % (d100 exceed)", mac: "MAC (d100 exceed)" };
/** Defense keys shown on sheets. */
TOTT.acKeys = { gac: "General AC (GAC)", fac: "Flat AC (FAC)", dac: "Dodge AC (DAC)", mac: "Magic AC (MAC)", cp: "Critical Protection (CP)", dp: "Damage Protection (DP)" };
/** Sense ratings (multiplied by the Perception score). */
TOTT.senseKeys = { vision: "Vision", lowlight: "Low-Light", duskvision: "Duskvision", darkvision: "Darkvision" };
/** Hit-Die options for classes. */
TOTT.hitDieOptions = { d2: "d2", d3: "d3", d4: "d4", d6: "d6", d8: "d8", d10: "d10", d12: "d12", d20: "d20" };
/** Editable list sections on the Structure sheet. */
TOTT.structureLists = {
  sections: { label: "Sections", default: '{"name":"","hp":0,"max":0}', fields: [{ key: "name", label: "Name" }, { key: "hp", label: "HP", type: "number" }, { key: "max", label: "Max HP", type: "number" }, { key: "durability", label: "Durability", type: "number" }, { key: "dp", label: "DP", type: "number" }, { key: "notes", label: "Notes" }] },
  rooms: { label: "Rooms", default: '{"name":"","floor":1}', fields: [{ key: "name", label: "Name" }, { key: "floor", label: "Floor", type: "number" }, { key: "purpose", label: "Purpose" }, { key: "size", label: "Size" }, { key: "notes", label: "Notes" }] },
  facilities: { label: "Facilities", default: '{"name":"","level":1}', fields: [{ key: "name", label: "Name" }, { key: "benefit", label: "Benefit" }, { key: "level", label: "Level", type: "number" }] },
  occupants: { label: "Occupants & Staff", default: '{"name":""}', fields: [{ key: "name", label: "Name" }, { key: "role", label: "Role" }, { key: "wage", label: "Wage", type: "number" }, { key: "notes", label: "Notes" }] },
  doors: { label: "Doors & Locks", default: '{"name":""}', fields: [{ key: "name", label: "Name" }, { key: "locked", label: "Locked", type: "boolean" }, { key: "lockDC", label: "Lock DC", type: "number" }, { key: "hp", label: "HP", type: "number" }, { key: "notes", label: "Notes" }] },
  defenses: { label: "Defenses", default: '{"name":""}', fields: [{ key: "name", label: "Name" }, { key: "type", label: "Type" }, { key: "notes", label: "Notes" }] }
};
TOTT.saveEffects = { none: "No Effect", half: "Half Damage", negate: "Negates", partial: "Partial", reduced: "Reduced Duration", condition: "Prevents Condition" };
TOTT.acTargets = { gac: "General AC (GAC)", fac: "Flat AC (FAC)" };

TOTT.spellTypes = { arcane: "Arcane", divine: "Divine", eldritch: "Eldritch", runic: "Runic", spellLike: "Spell-Like Ability", universal: "Universal" };
TOTT.spellTypeResource = { arcane: "mana", divine: "favor", eldritch: "spellpower", runic: "none", spellLike: "none", universal: "mana" };
TOTT.spellLevels = { 0: "Cantrip (0th)", 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th", 6: "6th", 7: "7th", 8: "8th", 9: "9th", 10: "10th" };
TOTT.maneuverSchools = { assault: "Assault", mobility: "Mobility", endurance: "Endurance", finesse: "Finesse", counterattack: "Counterattack", technique: "Technique", stance: "Stances", tactics: "Tactics" };
TOTT.abilityClassifications = { passive: "Passive", activated: "Activated", triggered: "Triggered", limited: "Limited-Use", charge: "Charge" };
TOTT.abilityNature = { mundane: "Mundane", magical: "Magical", psionic: "Psionic", divine: "Divine", ki: "Ki", racial: "Racial" };
TOTT.featureTypes = { racial: "Racial", ethnic: "Ethnic", folk: "Folk", class: "Class", background: "Background", profession: "Profession", feat: "Feat", blessing: "Blessing", curse: "Curse", flaw: "Character Flaw", item: "Item", faction: "Faction", trait: "Trait", misc: "Miscellaneous" };
TOTT.factionTypes = { guild: "Guild", religious: "Religious", military: "Military", political: "Political", criminal: "Criminal", mercantile: "Mercantile", academic: "Academic", noble: "Noble House", settlement: "Settlement", tribe: "Tribe / Clan", other: "Other" };
TOTT.structureTypes = { residence: "Residence", shop: "Shop", workshop: "Workshop", tavern: "Tavern / Inn", temple: "Temple", fortification: "Fortification", farm: "Farm", estate: "Estate", warehouse: "Warehouse", vehicle: "Vehicle / Mobile", ship: "Ship", other: "Other" };
TOTT.mountTypes = { riding: "Riding", war: "War", draft: "Draft / Pack", flying: "Flying", aquatic: "Aquatic", exotic: "Exotic", conveyance: "Conveyance" };
TOTT.relationshipTypes = { family: "Family", friend: "Friend", ally: "Ally", rival: "Rival", enemy: "Enemy", romantic: "Romantic", mentor: "Mentor", student: "Student", employer: "Employer", contact: "Contact", other: "Other" };

TOTT.difficulties = { 4: "Trivial", 8: "Easy", 12: "Average", 16: "Moderate", 20: "Difficult", 24: "Very Difficult", 28: "Seems Impossible", 32: "Borderline Impossible", 36: "More or Less Impossible" };

TOTT.rollTypes = {
  check: "Check", skill: "Skill Check", save: "Saving Throw", rollUnder: "Roll Under", success: "Success Roll", attack: "Attack Roll",
  damage: "Damage Roll", healing: "Healing Roll", hitDie: "Hit-Die Roll", initiative: "Initiative", cover: "Cover Roll", mac: "Magic Armor Class Roll",
  generic: "Dice Roll", generation: "Attribute Generation", concentration: "Concentration Check", opposed: "Opposed Check"
};
TOTT.advantageLevels = { "-3": "Triple Disadvantage", "-2": "Double Disadvantage", "-1": "Disadvantage", "0": "Normal", "1": "Advantage", "2": "Double Advantage", "3": "Triple Advantage" };

/** Modifier targets usable by the Modifier Engine on Features / Items / Abilities. */
TOTT.modifierTargets = {
  all: "All d20 Rolls", attack: "Attack Rolls", "attack.melee": "Melee Attack Rolls", "attack.ranged": "Ranged Attack Rolls", "attack.spell": "Spell Attack Rolls",
  damage: "Damage Rolls", "damage.weapon": "Weapon Damage", "damage.spell": "Spell Damage", healing: "Healing Rolls",
  save: "All Saving Throws", skill: "All Skill Checks", check: "Attribute Checks", initiative: "Initiative", hitDie: "Hit-Die Rolls"
};
for (const [k, v] of Object.entries(TOTT.compoundAttributes)) TOTT.modifierTargets[`save.${k}`] = `${v.label} Saving Throws`;
for (const [k, v] of Object.entries(TOTT.skillCategories)) TOTT.modifierTargets[`skill.${k}`] = `${v} Checks`;
TOTT.modifierTypes = {
  bonus: "Numerical Bonus (+/-)", dice: "Dice Bonus (e.g. 1d4)", advantage: "Advantage levels (+/-)", upgrade: "Dice Upgrades (+/-)",
  protection: "Protection X", doubt: "Doubt X", reroll: "Basic Reroll ≤ X", rerollRecursive: "Recursive Reroll ≤ X", explode: "Explode on ≥ X",
  critRange: "Critical Success range (+X widens)", take: "Take Number"
};

/** Conditions (Chapter 16.17 / 20.10). id → status effect. `auto` describes automated mechanics. */
TOTT.conditions = {
  dead: { name: "Dead", img: "icons/svg/skull.svg", desc: "The creature has died." },
  dying: { name: "Dying", img: "icons/svg/blood.svg", desc: "Below 0 HP. Negative HP doubles at the start of each of its turns until stabilized (Aid DC = rounds dying × 4)." },
  stable: { name: "Stabilized", img: "icons/svg/regen.svg", desc: "Stabilized at 0 HP; no longer deteriorating but remains Unconscious." },
  unconscious: { name: "Unconscious", img: "icons/svg/unconscious.svg", desc: "Cannot act normally. Movement 0." },
  anchored: { name: "Anchored", img: "icons/svg/statue.svg", desc: "Cannot be moved from current position." },
  bleeding: { name: "Bleeding", img: "icons/svg/blood.svg", desc: "Loses Hit-Points as Actions are performed." },
  blinded: { name: "Blinded", img: "icons/svg/blind.svg", desc: "Cannot rely upon sight. (Automated: Disadvantage on Attack Rolls.)" },
  channeling: { name: "Channeling", img: "icons/svg/aura.svg", desc: "Building/maintaining a channeled effect; may be interrupted." },
  charmed: { name: "Charmed", img: "icons/svg/angel.svg", desc: "Regards source favorably and struggles to act against it." },
  concentrating: { name: "Concentrating", img: "icons/svg/eye.svg", desc: "Maintaining an ongoing Spell, Ability, or task. Damage requires an Endurance save (DC = half damage, min 12)." },
  dazed: { name: "Dazed", img: "icons/svg/daze.svg", desc: "May move or use Move Actions; otherwise mentally stunned. (Automated: only Move Actions available.)" },
  electrified: { name: "Electrified", img: "icons/svg/lightning.svg", desc: "Half normal Actions; cannot use Free Actions. (Automated.)" },
  entangled: { name: "Entangled", img: "icons/svg/net.svg", desc: "Cannot move until freed; Initiative impaired. (Automated: Movement 0.)" },
  flanked: { name: "Flanked", img: "icons/svg/target.svg", desc: "Defensive position compromised; attacks target Flat AC. (Automated.)" },
  frightened: { name: "Frightened", img: "icons/svg/terror.svg", desc: "Cannot willingly approach source; severely restricted against it." },
  grappled: { name: "Grappled", img: "icons/svg/net.svg", desc: "Physically held. (Automated: Movement 0.)" },
  hindered: { name: "Hindered", img: "icons/svg/downgrade.svg", desc: "Movement or Actions impaired. (Automated: Movement halved.)" },
  nauseous: { name: "Nauseous", img: "icons/svg/poison.svg", desc: "50% chance of attempted Actions failing." },
  offBalance: { name: "Off-Balance", img: "icons/svg/falling.svg", desc: "Vulnerable to displacement and knockdown. (Automated: Disadvantage on Poise saves.)" },
  panicked: { name: "Panicked", img: "icons/svg/terror.svg", desc: "May flee, freeze, faint, or otherwise lose control." },
  paralyzed: { name: "Paralyzed", img: "icons/svg/paralysis.svg", desc: "Conscious but unable to perform Actions. (Automated: Movement 0.)" },
  pinned: { name: "Pinned", img: "icons/svg/net.svg", desc: "Held against a surface; movement and Reactions restricted. (Automated: Movement 0.)" },
  poisoned: { name: "Poisoned", img: "icons/svg/poison.svg", desc: "Suffering Poison, venom, toxin, or Poison Damage." },
  prone: { name: "Prone", img: "icons/svg/falling.svg", desc: "On the ground; Movement reduced. (Automated: Movement halved.)" },
  raging: { name: "Raging", img: "icons/svg/fire.svg", desc: "Restricted toward aggressive or violent activity." },
  restrained: { name: "Restrained", img: "icons/svg/net.svg", desc: "Held in place. (Automated: Movement 0, Disadvantage on Attack Rolls.)" },
  slowed: { name: "Slowed", img: "icons/svg/frozen.svg", desc: "Movement and Actions halved. (Automated.)" },
  staggered: { name: "Staggered", img: "icons/svg/daze.svg", desc: "Initiative has fallen to or below 0." },
  stance: { name: "Stance", img: "icons/svg/shield.svg", desc: "Maintaining a combat Stance and its trade-offs." },
  stunned: { name: "Stunned", img: "icons/svg/stoned.svg", desc: "Loses current Turn; unable to act until next Round. (Automated: no Actions.)" },
  wounded: { name: "Wounded", img: "icons/svg/degen.svg", desc: "Has suffered Attribute reduction through Wounds or similar harm." },
  encumbered: { name: "Encumbered", img: "icons/svg/anchor.svg", desc: "Carrying more than Carry Weight: half Movement (0 if 50%+ over)." },
  hidden: { name: "Hidden", img: "icons/svg/invisible.svg", desc: "Concealed from observers." },
  invisible: { name: "Invisible", img: "icons/svg/invisible.svg", desc: "Cannot be seen by ordinary sight." },
  flying: { name: "Flying", img: "icons/svg/wing.svg", desc: "Airborne." },
  blessed: { name: "Blessed", img: "icons/svg/angel.svg", desc: "Under a beneficial divine effect." },
  cursed: { name: "Cursed", img: "icons/svg/sun.svg", desc: "Under a malignant supernatural effect." },
  burning: { name: "Burning", img: "icons/svg/fire.svg", desc: "On fire." }
};
/** Conditions that set movement to 0, halve it, or restrict actions. Used by the derived-data pipeline. */
TOTT.conditionMechanics = {
  noMove: ["unconscious", "dead", "entangled", "grappled", "paralyzed", "pinned", "restrained", "stunned", "anchored"],
  halfMove: ["prone", "hindered", "slowed"],
  noActions: ["unconscious", "dead", "paralyzed", "stunned"],
  halfActions: ["slowed", "electrified"],
  attackDisadvantage: ["blinded", "restrained", "prone"],
  flatAC: ["flanked", "unconscious", "paralyzed", "stunned", "restrained", "pinned"]
};

TOTT.visibleHealth = [
  { min: 100.0001, label: "Invigorated" }, { min: 76, label: "Uninjured" }, { min: 51, label: "Bruised" }, { min: 26, label: "Injured" },
  { min: 10, label: "Badly Injured" }, { min: 1, label: "Bloodied" }
];

/** Experience costs (Chapter 12). */
TOTT.resourceInvestment = {
  hp: { label: "Maximum Hit-Points", tiers: [6, 8, 10, 12, 14, 16, 18, 20, 25, 30] },
  hitDice: { label: "Hit-Dice", tiers: ["1d2", "1d3", "1d4", "1d6", "1d8", "1d10", "1d12", "1d20", "1d20", "1d20"] },
  favor: { label: "Minimum Favor", tiers: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5] },
  influence: { label: "Influence", tiers: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  ki: { label: "Ki", tiers: [1, 1, 1, 1, 1, 2, 2, 2, 2, 2] },
  mana: { label: "Mana", tiers: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20] },
  spellpower: { label: "Spellpower", tiers: [5, 6, 7, 8, 9, 11, 13, 15, 17, 19] },
  stamina: { label: "Stamina", tiers: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] }
};

TOTT.lifeStages = ["baby", "toddler", "child", "preteen", "teenager", "youngAdult", "adult", "matureAdult", "senior", "elder"];
TOTT.lifeStageLabels = { baby: "Baby", toddler: "Toddler", child: "Child", preteen: "Preteen", teenager: "Teenager", youngAdult: "Young Adult", adult: "Adult", matureAdult: "Mature Adult", senior: "Senior", elder: "Elder" };

/** Default artwork for new documents (core Foundry icons). */
TOTT.defaultIcons = {
  race: "icons/svg/mystery-man.svg", class: "icons/svg/book.svg", background: "icons/svg/house.svg", profession: "icons/svg/padlock.svg",
  weapon: "icons/svg/sword.svg", armor: "icons/svg/shield.svg", equipment: "icons/svg/item-bag.svg", feature: "icons/svg/upgrade.svg",
  maneuver: "icons/svg/combat.svg", spell: "icons/svg/fire.svg", ability: "icons/svg/aura.svg", faction: "icons/svg/castle.svg"
};

/** Physical item types (count toward inventory and weight). */
TOTT.physicalTypes = ["weapon", "armor", "equipment"];
/** Item types that represent "Powers". */
TOTT.powerTypes = ["feature", "maneuver", "spell", "ability"];
/** Item types that can grant other items (source propagation). */
TOTT.grantingTypes = ["race", "class", "background", "profession", "feature", "faction", "weapon", "armor", "equipment"];
