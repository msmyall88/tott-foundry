/** Small helpers to keep schema definitions compact. */
const F = () => foundry.data.fields;

export const num = (initial = 0, opts = {}) => new (F().NumberField)({ required: true, nullable: false, initial, ...opts });
export const int = (initial = 0, opts = {}) => new (F().NumberField)({ required: true, nullable: false, integer: true, initial, ...opts });
export const nullNum = (opts = {}) => new (F().NumberField)({ required: false, nullable: true, initial: null, ...opts });
export const str = (initial = "", opts = {}) => new (F().StringField)({ required: true, blank: true, initial, ...opts });
export const bool = (initial = false) => new (F().BooleanField)({ initial });
export const html = () => new (F().HTMLField)({ required: true, blank: true, initial: "" });
export const obj = (schema, opts = {}) => new (F().SchemaField)(schema, opts);
export const arr = (element, opts = {}) => new (F().ArrayField)(element, opts);
export const anyObj = () => new (F().ObjectField)();
export const strArr = () => new (F().ArrayField)(new (F().StringField)());
export const choice = (choices, initial) => new (F().StringField)({ required: true, blank: false, initial, choices });

/** A value/max pair. */
export const pool = (value = 0, max = 0) => obj({ value: num(value), max: num(max) });

/** Uses that refresh on a period. */
export const usesField = () => obj({ value: int(0, { min: 0 }), max: str(""), per: str("none") });

/** Damage part: formula + type. */
export const damagePart = () => obj({ formula: str(""), type: str("slashing") });

/** Roll modifier usable by the ToTT Modifier Engine. */
export const modifierField = () => obj({
  label: str(""),
  target: str("all"),
  type: str("bonus"),
  value: str("0"),
  optional: bool(false),
  enabled: bool(true)
});

/** Reference to a document granted by this one (source propagation). */
export const grantField = () => obj({
  uuid: str(""),
  name: str(""),
  level: int(1, { min: 0 }),
  optional: bool(false),
  /** Name of the earlier granted feature this one replaces (blank = automatic: "Name II" replaces "Name I"). */
  replaces: str(""),
  /** Races: only granted with this ethnicity (its name); blank = every ethnicity. */
  ethnicity: str("")
});

/** Per-damage-type numeric map with all configured damage types. */
export function damageTypeMap(initial = 0) {
  const schema = {};
  for (const k of Object.keys(CONFIG.TOTT.damageTypes)) schema[k] = num(initial);
  return obj(schema);
}

/** Map of keys to number fields. */
export function keyedNumbers(keys, initial = 0) {
  const schema = {};
  for (const k of keys) schema[k] = num(initial);
  return obj(schema);
}
