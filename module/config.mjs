import { SUBSKILLS } from "./skill-list.mjs";
import { SKILL_CATEGORY_TEXT } from "./data/skill-info.mjs";
import { CONDITION_TEXT } from "./data/condition-text.mjs";
import { FOLK_DESCRIPTIONS } from "./data/folk-info.mjs";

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
/** Each Skill Category's description (Players Guide 8.6), for tooltips. Sub-skill descriptions are in data/skill-info.mjs. */
TOTT.skillCategoryText = SKILL_CATEGORY_TEXT;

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
/**
 * Armor proficiency weight reduction (%) by rank 0–10 (group rule): the full-rank value is spread evenly over the
 * ten ranks and always rounded down: Clothing 65, Cloth 55, Light 45, Medium 40, Heavy 30,
 * Light Shields 35, Medium Shields 25, Heavy Shields 15.
 */
TOTT.armorProficiencyMax = { clothing: 65, cloth: 55, light: 45, medium: 40, heavy: 30, shieldLight: 35, shieldMedium: 25, shieldHeavy: 15 };
TOTT.armorProficiencyReduction = Object.fromEntries(Object.entries(TOTT.armorProficiencyMax)
  .map(([k, max]) => [k, Array.from({ length: 11 }, (_, rank) => Math.floor((max * rank) / 10))]));
TOTT.armorProficiencies = { clothing: "Clothing", cloth: "Cloth Armor", light: "Light Armor", medium: "Medium Armor", heavy: "Heavy Armor", shieldLight: "Light Shields", shieldMedium: "Medium Shields", shieldHeavy: "Heavy Shields" };
TOTT.equipSlots = {
  none: "—", set: "Full Set", helmet: "Helmet", headband: "Headband", eyes: "Eyes", ear: "Earring", neck: "Neck", cloak: "Cloak", pauldrons: "Pauldrons",
  chest: "Chest", arms: "Arms", arm: "Arm", wrist: "Wrists", gloves: "Gloves", finger: "Rings", waist: "Waist", belt: "Belt", legs: "Legs", thigh: "Thigh",
  ankle: "Ankle", foot: "Feet", underwear: "Underwear", overlayer: "Overlayer", internal: "Internal", soulbound: "Soul Bound", shield: "Shield"
};

/**
 * Craft levels (Chapter 18.1). Colours chosen by the group. Effects from the crafting quality table:
 * cost / hp / ac are percentages; dmgPerDie is added to each weapon damage die; dmgSteps up(+)/down(−)grades weapon dice;
 * durability is added to Durability; magic = the highest Spell Level an enchantment may hold (null = cannot be enchanted).
 */
TOTT.craftLevels = {
  veryLow: { label: "Very Low", color: "#b4b4b4", cost: -50, hp: -30, ac: -25, dmgPerDie: 0, dmgSteps: -2, durability: -2, magic: null },
  low: { label: "Low", color: "#5a5a5a", cost: -25, hp: -10, ac: -10, dmgPerDie: 0, dmgSteps: -1, durability: -1, magic: null },
  common: { label: "Common", color: "#000000", cost: 0, hp: 0, ac: 0, dmgPerDie: 0, dmgSteps: 0, durability: 0, magic: 0 },
  uncommon: { label: "Uncommon", color: "#1f9d3a", cost: 10, hp: 15, ac: 10, dmgPerDie: 0, dmgSteps: 0, durability: 1, magic: 1 },
  rare: { label: "Rare", color: "#1e6fe0", cost: 30, hp: 30, ac: 20, dmgPerDie: 1, dmgSteps: 0, durability: 2, magic: 2, magical: true },
  veryRare: { label: "Very Rare", color: "#8a2be2", cost: 75, hp: 45, ac: 30, dmgPerDie: 2, dmgSteps: 0, durability: 3, magic: 3, magical: true },
  exquisite: { label: "Exquisite", color: "#ff4fa3", cost: 125, hp: 60, ac: 40, dmgPerDie: 3, dmgSteps: 0, durability: 6, magic: 4, magical: true },
  legendary: { label: "Legendary", color: "#f2d600", cost: 250, hp: 120, ac: 60, dmgPerDie: 3, dmgSteps: 1, durability: 9, magic: 6, magical: true },
  mythical: { label: "Mythical", color: "#d4a017", cost: 500, hp: 240, ac: 80, dmgPerDie: 4, dmgSteps: 2, durability: 12, magic: 8, magical: true },
  artifact: { label: "Artifact", color: "#ff7a00", cost: 1500, hp: 480, ac: 100, dmgPerDie: 5, dmgSteps: 3, durability: 18, magic: 10, magical: true }
};

/** Material categories (Chapter 18.1 gives no material catalogue; groups build their own Material items). */
TOTT.materialCategories = { metal: "Metal", wood: "Wood", stone: "Stone", leather: "Leather / Hide", cloth: "Cloth / Fiber", bone: "Bone / Horn", gem: "Gem / Crystal", glass: "Glass", alchemical: "Alchemical", magical: "Magical", organic: "Organic", other: "Other" };
/** How a material's modifiers are applied: by percentage of the item's composition. */
TOTT.materialAppliesTo = { weapon: "Weapons", armor: "Armor / Shields / Accessories", equipment: "Objects / Equipment" };

TOTT.equipmentTypes = {
  ammunition: "Ammunition", consumable: "Consumable", container: "Container", fuel: "Fuel", furniture: "Furniture", goods: "Goods",
  misc: "Misc", perishable: "Perishable", tool: "Tool", trade: "Trade", treasure: "Treasure"
};
/** Sub-types of some equipment types (alphabetical; "Other" last). */
TOTT.equipmentSubtypes = {
  consumable: { beverage: "Beverage", food: "Food", potion: "Potion", other: "Other" },
  perishable: { blood: "Blood", eggs: "Eggs", fruit: "Fruit", meat: "Meat", organs: "Organs", vegetable: "Vegetable" },
  ammunition: { arrow: "Arrow", bolt: "Bolt", bullet: "Bullet", dart: "Dart", needle: "Needle", shot: "Shot", stone: "Stone", other: "Other" }
};
/** What can be eaten or drunk during a rest: [equipment type, sub-type]. */
TOTT.restFood = [["consumable", "food"], ["perishable", "*"]];
TOTT.restDrink = [["consumable", "beverage"], ["consumable", "potion"], ["perishable", "blood"]];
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
  micro: { label: "Micro", score: 0.05, maxHeight: 6 }, mini: { label: "Mini", score: 0.35, maxHeight: 12 }, tiny: { label: "Tiny", score: 3.15, maxHeight: 24 }, puny: { label: "Puny", score: 4.55, maxHeight: 36 },
  small: { label: "Small", score: 5.95, maxHeight: 48 }, short: { label: "Short", score: 8.75, maxHeight: 60 }, medium: { label: "Medium", score: 11.5, maxHeight: 72 }, tall: { label: "Tall", score: 14.35, maxHeight: 84 },
  large: { label: "Large", score: 19.95, maxHeight: 120 }, giant: { label: "Giant", score: 28.35, maxHeight: 180 }, huge: { label: "Huge", score: 39.55, maxHeight: 300 }, gigantic: { label: "Gigantic", score: 53.55, maxHeight: 480 },
  massive: { label: "Massive", score: 70.35, maxHeight: 720 }, colossal: { label: "Colossal", score: 89.95, maxHeight: 1200 }, titanic: { label: "Titanic", score: 112.35, maxHeight: 2400 }, beyond: { label: "Beyond Measure", score: 137.55, maxHeight: Infinity }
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
/** Vision types (Chapter 15.3). Ratings are multiplied by the Perception score to give a distance in feet. */
TOTT.senseKeys = { vision: "Basic Vision", lowlight: "Lowlight Vision", duskvision: "Duskvision", darkvision: "Darkvision", blindsight: "Blindsight", truesight: "Truesight" };
/** Special senses (Chapter 15.3). Also a rating × Perception score. */
TOTT.specialSenses = { blindsense: "Blindsense", echolocation: "Echolocation", karmic: "Karmic Sense", lifesense: "Lifesense", mindsense: "Mindsense", scent: "Scent", tremorsense: "Tremorsense" };
TOTT.senseDescriptions = {
  vision: "Ordinary vision requiring adequate light. Darkness substantially limits sight.",
  blindsight: "Perceives nearby shape, movement, distance, and physical presence without conventional sight; does not normally reveal color, writing, or fine visual detail.",
  darkvision: "Functions effectively in darkness, though biological limitations may apply in bright conditions.",
  duskvision: "Significantly improves vision in darkness, generally treating darkness more like dim illumination at reduced distance.",
  lowlight: "Greatly improves vision in moonlight, weak illumination, and similar dim conditions.",
  truesight: "Perceives through many illusions, transformations, magical darkness, and similar distortions.",
  blindsense: "Limited awareness of nearby creatures and objects without extensive detail.",
  echolocation: "Determines direction, distance, shape, movement, and solidity through reflected sound.",
  karmic: "Detects particular Alignment tendencies.",
  lifesense: "Detects living creatures through life force.",
  mindsense: "Detects creatures possessing minds or independent intelligence.",
  scent: "Identifies, locates, and potentially tracks through smell.",
  tremorsense: "Detects movement and vibration through a contacted surface."
};
TOTT.allSenses = { ...TOTT.senseKeys, ...TOTT.specialSenses };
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
  bonus: "Numerical Bonus (+/-)", percent: "Percentage (+/- %) — statistics only", dice: "Dice Bonus (e.g. 1d4)", advantage: "Advantage levels (+/-)", upgrade: "Dice Upgrades (+/-)",
  protection: "Protection X", doubt: "Doubt X", reroll: "Basic Reroll ≤ X", rerollRecursive: "Recursive Reroll ≤ X", explode: "Explode on ≥ X",
  critRange: "Critical Success range (+X widens)", take: "Take Number"
};

/**
 * Statistic targets: modifiers aimed at "stat.<key>" change a derived value (not a roll).
 * Use type "bonus" for a flat change or "percent" for a percentage change.
 */
TOTT.statTargets = {
  hp: "Maximum Hit-Points", stamina: "Maximum Stamina", mana: "Maximum Mana", favor: "Minimum Favor", spellpower: "Maximum Spellpower", ki: "Maximum Ki", influence: "Maximum Influence",
  lifespan: "Maximum Lifespan", gac: "General AC", fac: "Flat AC", dac: "Dodge AC", mac: "Magic AC", cp: "Critical Protection", dp: "Damage Protection",
  "move.all": "All Movement Speeds", equipMax: "Equip Weight", carryMax: "Carry Weight", liftMax: "Lift Weight", dragMax: "Drag Weight", pushMax: "Push Weight",
  hunger: "Hunger Rating", thirst: "Thirst Rating", breath: "Breath (Rounds)", critSuccess: "Critical Success Range", critFailure: "Fumble Range",
  languagesSpoken: "Extra Spoken Languages", languagesWritten: "Extra Written Languages", initiative: "Initiative Score",
  grip: "Grip / Deadhang (Rounds)", grappleHeight: "Grapple Height (inches)", sizeSteps: "Size Categories (+1 larger / -1 smaller)",
  "fertility.same": "Fertility, Same Folk (%)", "fertility.other": "Fertility, Other Folk (%)", "fertility.creature": "Fertility, Other Creature (%)",
  sleepUninterrupted: "Uninterrupted Sleep Needed (minutes)", sleepTotal: "Total Sleep Needed (minutes)", poisonTolerance: "Poison Tolerance (Stacks)",
  visionArc: "Vision Angle (degrees)", tempMin: "Minimum Comfortable Temperature (°F)", tempMax: "Maximum Comfortable Temperature (°F)", pagesPerMin: "Pages Read per Minute",
  shortRestHitDice: "Hit-Dice Spent per Short Rest"
};
for (const [k, v] of Object.entries(TOTT.primaryAttributes)) TOTT.statTargets[`attr.${k}`] = `${v.label} Score`;
for (const [k, v] of Object.entries(TOTT.compoundAttributes)) TOTT.statTargets[`comp.${k}`] = `${v.label} Score`;
for (const [k, v] of Object.entries(TOTT.movementTypes)) TOTT.statTargets[`move.${k}`] = `${v} Speed`;
for (const [k, v] of Object.entries(TOTT.allSenses)) TOTT.statTargets[`sense.${k}`] = `${v} Distance (ft)`;
for (const [k, v] of Object.entries(TOTT.actionTypes)) TOTT.statTargets[`action.${k}`] = `${v.label}s per Round`;
for (const [k, v] of Object.entries(TOTT.damageTypes)) if (!v.healing && k !== "ammo") TOTT.statTargets[`dr.${k}`] = `${v.label} Resistance Step (+1 resist / -1 weakness)`;
for (const [k, v] of Object.entries(TOTT.statTargets)) TOTT.modifierTargets[`stat.${k}`] = `Stat: ${v}`;

/**
 * Miscellaneous character statistics shown in the Overview "Misc" box.
 * formula = null means the rules give no formula yet (shown as TBD).
 */
TOTT.miscStats = {
  breath: { label: "Breath Held", units: "rnds", formula: "6 + CON Modifier + positive END Modifier", source: "Chapter 21 (Suffocation)" },
  hunger: { label: "Hunger Rating", units: "", formula: "6 + CON Modifier", source: "Chapter 15.6" },
  thirst: { label: "Thirst Rating", units: "", formula: "3 + CON Modifier (minimum 1)", source: "Chapter 15.6" },
  sleep: { label: "Sleep Rating", units: "", formula: "Uninterrupted: 6 hours − END Score × 3 minutes · Total: 8 hours − END Score × 4 minutes", source: "Chapter 15.6 (Sleep)" },
  safeFall: { label: "Safe Fall", units: "ft", formula: "2 × Height", source: "Chapter 21.2" },
  hustle: { label: "Hustle", units: "ft", formula: "DEX Score rounded down to 5 ft", source: "Chapter 15.1" },
  vision: { label: "Vision Range", units: "ft", formula: "Vision Rating × PER Score", source: "Chapter 15.3" },
  visionArc: { label: "Vision Angle", units: "°", formula: "10° × PER Score (minimum 90°, maximum 360°)", source: "Chapter 15.3" },
  grip: { label: "Grip / Deadhang", units: "rnds", formula: "(STR Score + END Score × 1.5) ÷ 6", source: "Chapter 21" },
  grapple: { label: "Grapple Size", units: "", formula: "Height × (1 + 10% per STR point above or below 10) + STR Score in inches; grapple creatures up to that size", source: "Chapter 21 (Grappling)" },
  poison: { label: "Poison Tolerance", units: "stacks", formula: "Largest Poison Stack whose total damage (1 + 2 + … + stacks) you can take from full health without falling below 0 HP", source: "Chapter 21.1 (Poisoned)" },
  temperature: { label: "Temp Range", units: "°F", formula: "Racial range (59°F to 89°F when the race gives none); END Modifier lowers the minimum and raises the maximum", source: "Chapter 15.6 (Environment)" },
  pages: { label: "Pages / Min", units: "", formula: "(PER Score + WIS Modifier + INT Modifier) × 0.1", source: "Chapter 21" },
  fertility: { label: "Fertility", units: "", formula: "Same Folk: CON Score + MET Modifier · Other Folk: half, rounded up · Other Creature: CON Modifier + MET Modifier (minimum 1)", source: "Chapter 21.3" },
  languages: { label: "Extra Languages", units: "", formula: "Speak: INT Mod − 1 · Read/Write: WIS Mod − 1 (min 0)", source: "Chapter 15.11" }
};

/**
 * Sheet adjustments of the Miscellaneous statistics: each statistic lists the values a player or GM may
 * raise, lower (Bonus) or replace (Override) in edit mode. "stat" is the modifier key the value uses
 * (items and effects use the same key as "stat.<key>"); "store" is where the sheet keeps the adjustment.
 */
TOTT.miscAdjust = {
  breath: [{ stat: "breath", label: "Breath Held", units: "rnds" }],
  hunger: [{ stat: "hunger", label: "Hunger Rating", units: "" }],
  thirst: [{ stat: "thirst", label: "Thirst Rating", units: "" }],
  sleep: [{ stat: "sleepUninterrupted", label: "Uninterrupted sleep", units: "min" }, { stat: "sleepTotal", label: "Total rest", units: "min" }],
  safeFall: [{ stat: "safeFall", label: "Safe Fall", units: "ft" }],
  hustle: [{ stat: "hustle", label: "Hustle", units: "ft" }],
  vision: [{ stat: "sense.vision", label: "Vision Range", units: "ft" }],
  visionArc: [{ stat: "visionArc", label: "Vision Angle", units: "°" }],
  grip: [{ stat: "grip", label: "Grip / Deadhang", units: "rnds" }],
  grapple: [{ stat: "grappleHeight", label: "Grapple height", units: "in" }],
  poison: [{ stat: "poisonTolerance", label: "Poison Tolerance", units: "stacks" }],
  temperature: [{ stat: "tempMin", label: "Minimum temperature", units: "°F" }, { stat: "tempMax", label: "Maximum temperature", units: "°F" }],
  pages: [{ stat: "pagesPerMin", label: "Pages / Min", units: "" }],
  fertility: [{ stat: "fertility.same", label: "Same Folk", units: "%" }, { stat: "fertility.other", label: "Other Folk", units: "%" }, { stat: "fertility.creature", label: "Other Creature", units: "%" }],
  languages: [{ stat: "languagesSpoken", label: "Extra spoken", units: "" }, { stat: "languagesWritten", label: "Extra read & write", units: "" }]
};
for (const list of Object.values(TOTT.miscAdjust)) for (const e of list) e.store = e.stat.replace(/\./g, "_");

/**
 * Push, drag and lift weights (Chapter 14). The rules name these weights but give no formula:
 * drag uses the 1½ × Carry Weight hauling limit from Chapter 15, push and lift are placeholders
 * the GM can change here or with "stat.pushMax" / "stat.liftMax" modifiers.
 */
TOTT.heavyLoads = {
  push: { label: "Push", target: "pushMax", carryMult: 2, note: "Placeholder: 2 × Carry Weight" },
  drag: { label: "Drag", target: "dragMax", carryMult: 1.5, note: "1½ × Carry Weight (dragging at half speed, Chapter 15)" },
  lift: { label: "Lift", target: "liftMax", carryMult: 1.25, note: "Placeholder: 1¼ × Carry Weight" }
};


/**
 * Conditions (Chapter 21.1 catalogue). These replace Foundry's default status effects entirely.
 * `stacks` conditions track a stack count (Bleed, Burn, Electrified, Hindered, Irradiated and Poison Stacks).
 * The full rules text lives in CONDITION_TEXT and in the "Conditions" journal compendium.
 */
const COND_ORDER = ["dead", "dying", "stable", "unconscious", "anchored", "asleep", "bleeding", "blinded", "burned", "channeling", "charmed", "concentrating",
  "crippled", "cursed", "dazed", "deafened", "dehydrated", "dominated", "electrified", "encumbered", "entangled", "flanked", "frightened", "frostbite",
  "grappled", "hindered", "hypothermic", "infected", "intoxicated", "irradiated", "lignified", "maimed", "manaBurn", "muted", "nauseous", "numbed",
  "offBalance", "overheated", "panicked", "paralyzed", "petrified", "pinned", "poisoned", "possessed", "pregnant1", "pregnant2", "pregnant3", "prone",
  "raging", "restrained", "seizure", "shaken", "sickened", "slowed", "staggered", "stance", "starving", "stunned", "suffocation", "terrified",
  "vitrified", "webbed", "wounded", "zombified"];
const STACKING = new Set(["bleeding", "burned", "electrified", "frostbite", "hindered", "irradiated", "poisoned"]);
TOTT.conditions = {};
for (const id of COND_ORDER) {
  const t = CONDITION_TEXT[id];
  const ext = ["dead", "stable"].includes(id) ? "svg" : "webp";
  TOTT.conditions[id] = { name: t.name, img: `systems/tott/assets/conditions/${id}.${ext}`, desc: t.quick, stacks: STACKING.has(id) };
}

/** Automated condition mechanics, read by the derived-data pipeline, the roll engine and damage application. */
TOTT.conditionMechanics = {
  noMove: ["dead", "unconscious", "asleep", "anchored", "entangled", "grappled", "paralyzed", "pinned", "restrained", "stunned", "staggered", "webbed", "seizure"],
  halfMove: ["slowed", "lignified", "petrified", "vitrified"],
  fixedMove: { prone: 5 },
  moveReduction: { hindered: 5, pregnant2: 5, pregnant3: 10 },
  noActions: ["dead", "unconscious", "asleep", "paralyzed", "stunned", "staggered", "seizure"],
  halfActions: ["slowed", "electrified", "lignified", "petrified", "vitrified"],
  onlyMove: ["dazed"],
  noAttackBonusReaction: ["restrained"],
  noReactions: ["entangled"],
  noFree: ["electrified"],
  attackDisadvantage: ["blinded", "entangled", "grappled"],
  attackedWithAdvantage: ["prone", "asleep"],
  damageTakenAdvantage: { prone: 1, asleep: 1, grappled: -1 },
  flatAC: ["flanked", "prone", "asleep", "unconscious", "paralyzed", "stunned", "pinned", "restrained"],
  autoFailSave: { offBalance: ["poi"] },
  halfHealing: ["burned", "sickened"],
  halfInitiative: ["sickened"],
  noShortRest: ["dehydrated", "starving"],
  /** Extra Hunger lost at the end of each Short / Long Rest (Pregnant, 2nd and 3rd Trimester). */
  restHungerLoss: { short: { pregnant2: 1, pregnant3: 1 }, long: { pregnant3: 1 } },
  verbalFail: ["muted", "suffocation"],
  actionFailChance: { nauseous: 50 },
  sensoryDisadvantage: { asleep: 3, blinded: 1 },
  dr: { lignified: { fire: -1 }, petrified: { force: -1 }, vitrified: { force: -1, sonic: -1 }, pregnant2: { fatigue: -1, exhaustion: -1 }, pregnant3: { fatigue: -2, exhaustion: -2 } },
  extraFatigue: { pregnant1: 1 },
  /** No Perception Modifier in Armor Class. */
  noPerAC: ["blinded"],
  /** Cannot Hustle (or Sprint). */
  noHustle: ["hypothermic"],
  /** Cannot Sprint (may still Hustle). */
  noSprint: ["pregnant3"],
  /** Disadvantage on these Compound Attributes' saving throws and checks. */
  checkDisadvantage: { pregnant3: ["agi", "ini", "end"] },
  /** Optional disadvantage on saving throws (ticked in the roll window when it applies). */
  optionalSaveDisadvantage: { terrified: "against the source of terror" },
  /** Start-of-turn damage: { condition: { formula, type } }. */
  turnStart: { seizure: { formula: "1d6", type: "fatigue" } },
  /** At the end of a Long Rest the creature loses this much Maximum HP per stack. */
  longRestPermanentHP: ["irradiated"],
  /** Applied together: a Seizure also knocks the creature Prone. */
  alsoApplies: { seizure: ["prone"], lignified: [], petrified: [] }
};

/**
 * Plain-language list of what the system automates for each condition, built from conditionMechanics
 * (shown in condition tooltips and in the Effects tab).
 */
TOTT.conditionAutomation = function(id) {
  const M = TOTT.conditionMechanics;
  const A = (k) => TOTT.compoundAttributes[k]?.label ?? k;
  const out = [];
  const has = (list) => Array.isArray(list) ? list.includes(id) : !!list?.[id];
  if (has(M.noMove)) out.push("Movement 0");
  if (has(M.halfMove)) out.push("Movement halved");
  if (has(M.fixedMove)) out.push(`Movement at most ${M.fixedMove[id]} ft`);
  if (has(M.moveReduction)) out.push(`Movement −${M.moveReduction[id]} ft${TOTT.conditions[id]?.stacks ? " per stack" : ""}`);
  if (has(M.noActions)) out.push("No actions or reactions");
  if (has(M.halfActions)) out.push("Actions halved");
  if (has(M.onlyMove)) out.push("Move actions only");
  if (has(M.noAttackBonusReaction)) out.push("No attack, bonus or reaction actions");
  if (has(M.noReactions)) out.push("No reactions");
  if (has(M.noFree)) out.push("No free actions");
  if (has(M.attackDisadvantage)) out.push("Disadvantage on attack rolls");
  if (has(M.attackedWithAdvantage)) out.push("Attacks against it have advantage");
  if (has(M.damageTakenAdvantage)) out.push(M.damageTakenAdvantage[id] > 0 ? "Damage against it rolls with advantage" : "Damage against it rolls with disadvantage");
  if (has(M.flatAC)) out.push("Attacks target its Flat AC");
  if (has(M.noPerAC)) out.push("No Perception Modifier in AC");
  if (has(M.autoFailSave)) out.push(`Automatically fails ${M.autoFailSave[id].map(A).join(", ")} saves`);
  if (has(M.checkDisadvantage)) out.push(`Disadvantage on ${M.checkDisadvantage[id].map(A).join(", ")} saves and checks`);
  if (has(M.optionalSaveDisadvantage)) out.push(`Optional disadvantage on saves ${M.optionalSaveDisadvantage[id]} (roll window)`);
  if (has(M.halfHealing)) out.push("Half healing");
  if (has(M.halfInitiative)) out.push("Initiative halved");
  if (has(M.noShortRest)) out.push("No Short Rest recovery, half Long Rest recovery");
  if (has(M.verbalFail)) out.push("Cannot cast verbal spells");
  if (has(M.actionFailChance)) out.push(`${M.actionFailChance[id]}% chance an action fails`);
  if (has(M.sensoryDisadvantage)) out.push(`Disadvantage on Sensory checks${M.sensoryDisadvantage[id] > 1 ? ` (×${M.sensoryDisadvantage[id]})` : ""}`);
  if (has(M.noHustle)) out.push("Cannot Hustle or Sprint");
  if (has(M.noSprint)) out.push("Cannot Sprint");
  if (has(M.dr)) out.push(Object.entries(M.dr[id]).map(([t, v]) => `${TOTT.damageTypes[t]?.label ?? t} ${TOTT.drStates[String(v)] ?? v}`).join(", "));
  if (has(M.extraFatigue)) out.push(`+${M.extraFatigue[id]} Fatigue and Exhaustion damage taken`);
  if (has(M.turnStart)) out.push(`${M.turnStart[id].formula} ${TOTT.damageTypes[M.turnStart[id].type]?.label ?? M.turnStart[id].type} damage at the start of each turn`);
  if (has(M.longRestPermanentHP)) out.push("Healing removes stacks first; each Long Rest costs Maximum HP equal to the stacks");
  if (has(M.alsoApplies) && M.alsoApplies[id].length) out.push(`Also ${M.alsoApplies[id].map(c => TOTT.conditions[c]?.name ?? c).join(", ")}`);
  if (id === "bleeding") out.push("Loses HP equal to the stacks each action");
  if (id === "burned") out.push("Damage taken increased by the stacks");
  if (id === "overheated") out.push("1 Fatigue damage per action");
  if (id === "encumbered") out.push("Movement halved");
  if (id === "dead" || id === "dying" || id === "stable") out.push("Set from Hit-Points automatically");
  if (id === "unconscious") out.push("Set automatically at 0 Hit-Points or less, or when Fatigue reaches its maximum; turns are skipped in combat and the creature cannot move");
  return out;
};

/** Languages (Chapter 15.11) with their associated speakers. */
TOTT.languages = {
  aetherian: { label: "Aetherian", speakers: "Angel Language" }, ajultla: { label: "Ajultla", speakers: "Slick Folk" }, anglish: { label: "Anglish", speakers: "Human Folk" },
  cabal: { label: "Cabal", speakers: "Language of Magic & Alchemy" }, cantille: { label: "Cantille", speakers: "Sky Folk" }, canting: { label: "Canting", speakers: "Language of Thieves & Assassins" },
  drakyra: { label: "Drakyra", speakers: "Language of Drakes & Dragons" }, dwarngr: { label: "Dwarngr", speakers: "Dwarf Language" }, elmis: { label: "Elmis", speakers: "Language of Elementals" },
  faellen: { label: "Faellen", speakers: "Fae Folk" }, grauw: { label: "Grauw", speakers: "Beast Folk" }, greenish: { label: "Greenish", speakers: "Green Folk" },
  hafhaf: { label: "Hafhaf", speakers: "Halfling" }, illarnuwena: { label: "Illarnuwena", speakers: "High Elven" }, ilwena: { label: "Ilwena", speakers: "Elf Language" },
  ixotin: { label: "Ixotin", speakers: "Goblin Folk" }, keiraphyte: { label: "Keiraphyte", speakers: "Language of Gryphons & Sphinxes" }, kaphoot: { label: "Kaphoot", speakers: "Ivory Folk" },
  lluvian: { label: "Lluvian", speakers: "Sea Folk" }, nethil: { label: "Nethil", speakers: "Language of Spirits" }, newRunic: { label: "New Runic", speakers: "Language of Giants" },
  odisirus: { label: "Odisirus", speakers: "Language of the Dead" }, orrok: { label: "Orrok", speakers: "Orc Language" }, preRunic: { label: "Pre-Runic", speakers: "Language of the Gods" },
  regrelpo: { label: "Regrelpo", speakers: "Language of Phoenixes & Thunderbirds" }, scamaka: { label: "Scamaka", speakers: "Scale Folk" }, sirenia: { label: "Sirenia", speakers: "Language of Leviathans & Sirens" },
  skappish: { label: "Skappish", speakers: "Kobold Language" }, skittin: { label: "Skittin", speakers: "Critter Folk" }, slitth: { label: "Slitth", speakers: "Language of Serpents" },
  telyrym: { label: "Telyrym", speakers: "Strange Folk" }, vixhassa: { label: "Vixhassa", speakers: "Monster Language" }, yowlry: { label: "Yowlry", speakers: "Paw Folk" },
  zodeseus: { label: "Zodeseus", speakers: "Demon Language" }, zurd: { label: "Zurd", speakers: "Bug Folk" }
};
/** XP to learn to speak, or to read & write, one language (group rule: 200 XP for both). */
/** Language costs (group rule): 500 XP to speak or to read/write a language; knowing the other half makes it 200 cheaper;
 *  every point of rolled (base) Wisdom and Intelligence lowers the base by 5. Extra languages from INT / WIS are free. */
TOTT.languageCost = { base: 500, otherHalf: 200, perPoint: 5 };

/** Folk types (Chapter 7.2) and creature types. Folk first, then creature types, each alphabetical. */
TOTT.folkTypes = { bug: "Bug Folk", critter: "Critter Folk", elf: "Elf Folk", fae: "Fae Folk", giant: "Giant Folk", goblin: "Goblin Folk", green: "Green Folk", holy: "Holy Folk", human: "Human Folk", ivory: "Ivory Folk", made: "Made Folk", monster: "Monster Folk", paw: "Paw Folk", scale: "Scale Folk", sea: "Sea Folk", sky: "Sky Folk", slick: "Slick Folk", strange: "Strange Folk", undead: "Undead Folk", unholy: "Unholy Folk" };
/** Folk Type descriptions (§7.2). */
TOTT.folkDescriptions = FOLK_DESCRIPTIONS;
/** The books give no creature-type list; this is an editable default list. */
TOTT.creatureTypes = { aberration: "Aberration", animal: "Animal", beast: "Beast", celestial: "Celestial", construct: "Construct", dragon: "Dragon", elemental: "Elemental", fey: "Fey", fiend: "Fiend", giantType: "Giant", humanoid: "Humanoid", monstrosity: "Monstrosity", ooze: "Ooze", plant: "Plant", spirit: "Spirit", undeadType: "Undead", vermin: "Vermin" };

/** Divine Domains (from the deities of the Players Guide); used for magic resistances. */
TOTT.spellDomains = {
  abundance: "Abundance", adventure: "Adventure", ancient: "Ancient", animal: "Animal", autumn: "Autumn", balance: "Balance", beauty: "Beauty", blood: "Blood",
  body: "Body", celebration: "Celebration", chance: "Chance", chaos: "Chaos", clay: "Clay", cold: "Cold", community: "Community", compassion: "Compassion",
  creation: "Creation", darkness: "Darkness", death: "Death", earth: "Earth", electricity: "Electricity", eternity: "Eternity", exile: "Exile", faith: "Faith",
  fall: "Fall", family: "Family", famine: "Famine", fate: "Fate", fertility: "Fertility", fire: "Fire", flesh: "Flesh", generosity: "Generosity", growth:
  "Growth", healing: "Healing", health: "Health", hearth: "Hearth", heat: "Heat", humility: "Humility", ice: "Ice", immortality: "Immortality", indifference:
  "Indifference", indulgence: "Indulgence", innocence: "Innocence", kindness: "Kindness", labor: "Labor", leadership: "Leadership", leisure: "Leisure", life:
  "Life", light: "Light", lineage: "Lineage", love: "Love", loyalty: "Loyalty", magic: "Magic", magnetism: "Magnetism", memory: "Memory", metal: "Metal", miracle:
  "Miracle", mortality: "Mortality", mourning: "Mourning", nature: "Nature", obscurity: "Obscurity", oceans: "Oceans", order: "Order", paranoia: "Paranoia",
  peace: "Peace", plant: "Plant", poison: "Poison", pride: "Pride", prosperity: "Prosperity", protection: "Protection", purity: "Purity", rebirth: "Rebirth",
  resilience: "Resilience", reunion: "Reunion", safety: "Safety", serenity: "Serenity", sickness: "Sickness", sky: "Sky", spirits: "Spirits", spring: "Spring",
  stealth: "Stealth", strength: "Strength", summer: "Summer", survival: "Survival", temptation: "Temptation", time: "Time", trade: "Trade", travel: "Travel",
  treasure: "Treasure", truth: "Truth", venom: "Venom", wanderer: "Wanderer", war: "War", water: "Water", weather: "Weather", wind: "Wind", winter: "Winter",
  wisdom: "Wisdom", youth: "Youth"
};

/** Spell schools and their subschools (Chapter 17.1). */
TOTT.spellSchools = {
  abjuration: { label: "Abjuration", subschools: { barrier: "Barrier", reflection: "Reflection", ward: "Ward" } },
  alteration: { label: "Alteration", subschools: { enhancement: "Enhancement", mutation: "Mutation", weakness: "Weakness" } },
  conjuration: { label: "Conjuration", subschools: { armament: "Armament", drawing: "Drawing", invention: "Invention" } },
  destruction: { label: "Destruction", subschools: { havoc: "Havoc", slaying: "Slaying", warfare: "Warfare" } },
  divination: { label: "Divination", subschools: { detection: "Detection", insight: "Insight", scrying: "Scrying" } },
  enchantment: { label: "Enchantment", subschools: { charm: "Charm", comprehension: "Comprehension", compulsion: "Compulsion" } },
  evocation: { label: "Evocation", subschools: {} },
  illusion: { label: "Illusion", subschools: { figment: "Figment", glamour: "Glamour", phantasm: "Phantasm" } },
  invocation: { label: "Invocation", subschools: { beckoning: "Beckoning", repulsion: "Repulsion", summoning: "Summoning" } },
  malediction: { label: "Malediction", subschools: { curse: "Curse", harm: "Harm", jinx: "Jinx" } },
  restoration: { label: "Restoration", subschools: { healing: "Healing", mending: "Mending", purification: "Purification" } },
  transmutation: { label: "Transmutation", subschools: { fluctuation: "Fluctuation", metamorphosis: "Metamorphosis", transmogrification: "Transmogrification" } }
};

/** Magic resistance stat targets: "stat.drSchool.evocation" (+1 resist / −1 weakness), "stat.dpSchool.evocation" (Damage Protection), same for domains. */
for (const [kind, list] of [["School", Object.fromEntries(Object.entries(TOTT.spellSchools).map(([k, v]) => [k, v.label]))], ["Domain", TOTT.spellDomains]]) {
  for (const [k, label] of Object.entries(list)) {
    TOTT.statTargets[`dr${kind}.${k}`] = `${label} ${kind} Resistance Step (+1 resist / -1 weakness)`;
    TOTT.statTargets[`dp${kind}.${k}`] = `${label} ${kind} Damage Protection`;
    TOTT.modifierTargets[`stat.dr${kind}.${k}`] = `Stat: ${TOTT.statTargets[`dr${kind}.${k}`]}`;
    TOTT.modifierTargets[`stat.dp${kind}.${k}`] = `Stat: ${TOTT.statTargets[`dp${kind}.${k}`]}`;
  }
}

TOTT.sexes = { male: "Male", female: "Female", other: "Other" };
/** Birth months: Early, Mid and Late of each season, in calendar order (stored as 1–18). Days run 1–30. */
TOTT.seasons = ["Spring", "Summer", "Monsoon", "Autumn", "Fall", "Winter"];
TOTT.birthMonths = Object.fromEntries(TOTT.seasons.flatMap((season, i) => ["Early", "Mid", "Late"].map((part, j) => [i * 3 + j + 1, `${part} ${season}`])));
TOTT.daysPerMonth = 30;
TOTT.sexualities = { heterosexual: "Heterosexual", homosexual: "Homosexual", bisexual: "Bisexual", asexual: "Asexual", pansexual: "Pansexual", demisexual: "Demisexual" };
TOTT.alignments = { lg: "Lawful Good", ng: "Neutral Good", cg: "Chaotic Good", ln: "Lawful Neutral", tn: "True Neutral", cn: "Chaotic Neutral", le: "Lawful Evil", ne: "Neutral Evil", ce: "Chaotic Evil" };
/** Standing (Chapter 15.9): a personal relationship, -3 (Hostile) to +3 (Allied). */
TOTT.standings = {
  "-3": { label: "Hostile", desc: "Actively seeks opportunities to harm or oppose you" },
  "-2": { label: "Adversarial", desc: "Treats you as a rival, obstacle, or useful enemy" },
  "-1": { label: "Unfriendly", desc: "Distrustful, cold, reluctant, and generally unwilling to assist" },
  "0": { label: "Neutral", desc: "No meaningful loyalty or hostility; acts according to circumstance" },
  "1": { label: "Cordial", desc: "Polite and mildly favorable; willing to provide minor cooperation" },
  "2": { label: "Friendly", desc: "Genuine goodwill, trust, and willingness to provide meaningful aid" },
  "3": { label: "Allied", desc: "Strong loyalty and willingness to accept meaningful risks on your behalf" }
};
/** Fame scopes (Chapter 15.9). Values are 0-100, used as the d% Recognition chance. */
TOTT.fame = {
  notoriety: { label: "Notoriety", scope: "Local fame (town, village, district)", question: "Do people around here know who I am?" },
  renown: { label: "Renown", scope: "Regional fame (region, province, territory)", question: "Have people throughout this region heard what I have done?" },
  reputation: { label: "Reputation", scope: "National fame (kingdom, nation, empire)", question: "Does my name mean something even to people who have never met me?" }
};

/**
 * Sex-based modifiers given by the group (Standard ruleset). Heroic and Hardcore formulas will follow later.
 * reroll: attributes whose 1s are rerolled during generation (keep the new result).
 */
TOTT.sexModifiers = {
  female: { reroll: ["dex", "per", "cha", "luk"], lifespanPct: 15, influence: 1, spellpowerPct: 10, manaPct: 10, visionPct: 10, wealthPct: 10, hunger: 1 },
  male: { reroll: ["str", "con", "dis"], hpPct: 10, staminaPct: 10, compounds: { end: 1, poi: 1 }, carryPct: 16, carryMin: 5, equipPct: 10, equipMin: 1, liftPct: 18, dragPct: 20 }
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

/** System artwork (from the FoundryVTT Implementation guide). */
const ART = "systems/tott/assets";
TOTT.art = {
  attributes: Object.fromEntries([...Object.keys(TOTT.primaryAttributes), ...Object.keys(TOTT.compoundAttributes)].map(k => [k, `${ART}/attributes/${k}.webp`])),
  resources: { hp: `${ART}/attributes/hp.webp`, hitDice: `${ART}/attributes/hit-die.webp`, favor: `${ART}/attributes/favor.webp`, spellpower: `${ART}/attributes/spellpower.webp`, stamina: `${ART}/attributes/stamina.webp`, ki: `${ART}/attributes/ki.webp`, mana: `${ART}/attributes/mana.webp`, influence: `${ART}/attributes/influence.webp` },
  damage: Object.fromEntries(Object.entries(TOTT.damageTypes).filter(([k, v]) => !v.healing && k !== "ammo").map(([k, v]) => [k, `${ART}/damage/${v.abbr.toLowerCase()}.webp`])),
  schools: Object.fromEntries(Object.keys(TOTT.spellSchools).map(k => [k, `${ART}/schools/${k}.webp`])),
  currency: Object.fromEntries(Object.keys(TOTT.currencies).map(k => [k, `${ART}/currency/${k}.webp`])),
  folk: Object.fromEntries(Object.keys(TOTT.folkTypes).map(k => [k, `${ART}/folk/${k}.webp`])),
  dice: Object.fromEntries(["d2", "d3", "d4", "d6", "d8", "d10", "d12", "d20", "d100"].map(k => [k, `${ART}/dice/${k}.webp`])),
  weapons: {
    straightSword: `${ART}/equipment/sword.webp`, curvedSword: `${ART}/equipment/katana.webp`, axe: `${ART}/equipment/axe.webp`, bow: `${ART}/equipment/bow.webp`,
    crossbow: `${ART}/equipment/crossbow.webp`, cudgel: `${ART}/equipment/club.webp`, dagger: `${ART}/equipment/dagger.webp`, fist: `${ART}/equipment/fist.webp`,
    flexible: `${ART}/equipment/flexible.webp`, polearm: `${ART}/equipment/polearm.webp`, ranged: `${ART}/equipment/ranged.webp`, sickle: `${ART}/equipment/sickle.webp`,
    spear: `${ART}/equipment/spear.webp`, stave: `${ART}/equipment/stave.webp`, thrown: `${ART}/equipment/thrown.webp`, arcaneFocus: `${ART}/equipment/arcane-focus.webp`,
    divineFocus: `${ART}/equipment/divine-focus.webp`, eldritchFocus: `${ART}/equipment/eldritch-focus.webp`, mysticFocus: `${ART}/equipment/mystic-focus.webp`,
    natural: `${ART}/equipment/natural.webp`, improvised: `${ART}/equipment/improvised.webp`, firearm: `${ART}/equipment/firearm.webp`,
    explosive: `${ART}/equipment/explosive.webp`, siege: `${ART}/equipment/siege.webp`, shield: `${ART}/equipment/medium-shield.webp`, unarmed: `${ART}/equipment/fist.webp`
  },
  armor: {
    clothing: `${ART}/equipment/clothing.webp`, cloth: `${ART}/equipment/clothing.webp`, light: `${ART}/equipment/light-armor.webp`, medium: `${ART}/equipment/medium-armor.webp`,
    heavy: `${ART}/equipment/heavy-armor.webp`, shieldLight: `${ART}/equipment/light-shield.webp`, shieldMedium: `${ART}/equipment/medium-shield.webp`,
    shieldHeavy: `${ART}/equipment/heavy-shield.webp`, accessory: `${ART}/equipment/accessory.webp`
  }
};

/** Default artwork for new documents. */
TOTT.defaultIcons = {
  race: `${ART}/folk/human.webp`, class: "icons/svg/book.svg", background: "icons/svg/house.svg", profession: "icons/svg/padlock.svg",
  weapon: `${ART}/equipment/sword.webp`, armor: `${ART}/equipment/medium-armor.webp`, equipment: "icons/svg/item-bag.svg", feature: "icons/svg/upgrade.svg",
  maneuver: "icons/svg/combat.svg", spell: `${ART}/schools/evocation.webp`, ability: "icons/svg/aura.svg", faction: "icons/svg/castle.svg", material: "icons/svg/ice-aura.svg"
};

/** Physical item types (count toward inventory and weight). */
TOTT.physicalTypes = ["weapon", "armor", "equipment", "material"];
/** What a feature can let a character learn (Character Creator step 4k). */
/** What a feature, race, class, background or profession can let a character choose (Character Creator). */
TOTT.learnKinds = { ability: "Abilities", background: "Backgrounds", feat: "Feats", flaw: "Flaws", item: "Items", maneuver: "Maneuvers", profession: "Professions", spell: "Spells" };
/** The kinds chosen on the creator's Spells & Maneuvers step. */
TOTT.powerKinds = { ability: "Abilities", maneuver: "Maneuvers", spell: "Spells" };
/** Class types used by the class compendium (free text on the class; these are the labels for the known ones). */
TOTT.classTypes = { arcane: "Arcane", civilian: "Civilian", command: "Command", divine: "Divine", eldritch: "Eldritch", martial: "Martial", mystic: "Mystic", psionic: "Psionic", social: "Social", stealth: "Stealth", technical: "Technical", wilder: "Wilder", special: "Special" };
/** Class type icons (Character Creator). Each type's resources, strengths, weaknesses and description are in TOTT.ClassType.<key> in the language file. */
TOTT.classTypeIcons = Object.fromEntries(Object.keys(TOTT.classTypes).map(k => [k, `systems/tott/assets/class-types/${k}.webp`]));
TOTT.creatorIcons = { allRaces: "systems/tott/assets/creator/all-races.webp", allClasses: "systems/tott/assets/creator/all-classes.webp" };
/** Physical types that accept Materials on their Crafting tab. */
TOTT.craftableTypes = ["weapon", "armor", "equipment"];
/** Item types that represent "Powers". */
TOTT.powerTypes = ["feature", "maneuver", "spell", "ability"];
/** Item types that can grant other items (source propagation). */
TOTT.grantingTypes = ["race", "class", "background", "profession", "feature", "faction", "weapon", "armor", "equipment", "material"];

/** Feature / feat requirement types (Chapter 11). Enforced when a feature's "Enforce requirements" box is checked. */
TOTT.requirementTypes = {
  attr: "Primary Attribute Score ≥", comp: "Compound Attribute Score ≥", level: "Character Level ≥", firstLevel: "1st Level Only",
  feature: "Has Feature (name)", class: "Has Class (name)", classLevel: "Class Level ≥ (name)", race: "Race (name)", folk: "Folk Type",
  subSkill: "Has Sub-Skill (name)", sex: "Sex", custom: "Other (described, not enforced)"
};
TOTT.requirementModes = { all: "All of these", any: "Any one of these" };

/** Profession competency (Chapter 9.2). bonus = extra success dice on the wage check. */
TOTT.professionCompetency = {
  novice: { label: "Novice", bonus: 1, dice: "1d6 or lower" },
  base: { label: "Base", bonus: 0, dice: "Independent worker rate" },
  expert: { label: "Expert", bonus: 2, dice: "1d8 to 2d6" },
  master: { label: "Master", bonus: 3, dice: "2d8" }
};
TOTT.professionEconomy = { hoursPerDay: 11, daysPerMonth: 26, learnCost: 1000 };

/** Advancement purchases added by the group: +1 Attack, Bonus, Reaction or Move action for 1000 XP; one extra Focus Action for 1000 XP. */
TOTT.actionPurchase = { cost: 1000, types: ["attack", "bonus", "reaction", "move", "focus"], limits: { focus: 1 } };

/** Success roll kinds offered by the Success Roll dialog (Chapter 2.1). */
TOTT.successKinds = { normal: "Normal Success Roll", crafting: "Crafting Success Roll" };

