/**
 * Attribute-key autocomplete for the Active Effect configuration sheet.
 * Typing part of a key ("str", "mana", "gac", "skills.combat") lists every matching actor data path.
 */
let CACHE = null;

/** Friendly labels for the start of a key path. */
function describe(path) {
  const C = CONFIG.TOTT;
  const parts = path.split(".");
  const lookup = (k) => C.primaryAttributes[k]?.label ?? C.compoundAttributes[k]?.label ?? C.resources[k]?.label ?? C.skillCategories[k]
    ?? C.movementTypes[k] ?? C.allSenses[k] ?? C.damageTypes[k]?.label ?? C.actionTypes[k]?.label ?? C.conditions[k]?.name
    ?? C.weaponCategories[k] ?? C.armorProficiencies[k] ?? C.acKeys[k] ?? C.currencies[k]?.label ?? null;
  const named = parts.map(lookup).filter(Boolean);
  const group = { attributes: "Attribute", compounds: "Compound", resources: "Resource", defenses: "Defense", movement: "Movement", senses: "Sense", skills: "Skill", proficiencies: "Proficiency", actions: "Actions", currency: "Currency", invest: "XP Investment" }[parts[1]] ?? "";
  return [group, ...named, parts.at(-1)].filter(Boolean).join(" · ");
}

/** Every editable actor data path usable as an Active Effect key. */
export function effectKeys() {
  if (CACHE) return CACHE;
  const F = foundry.data.fields;
  const keys = new Map();
  const walk = (field, path) => {
    if (field instanceof F.SchemaField) {
      for (const [k, f] of Object.entries(field.fields)) walk(f, `${path}.${k}`);
      return;
    }
    if (field instanceof F.NumberField || field instanceof F.BooleanField || (field instanceof F.StringField && !(field instanceof F.HTMLField))) {
      if (!keys.has(path)) keys.set(path, describe(path));
    }
  };
  for (const type of ["character", "npc", "mount"]) {
    const model = CONFIG.Actor.dataModels[type];
    if (model) walk(model.schema, "system");
  }
  // Skip bookkeeping fields that effects should never change.
  for (const k of [...keys.keys()]) if (/\.(list|history|relationships|spent|hpRolls)\b/.test(k) || k.includes("details.biography")) keys.delete(k);
  CACHE = [...keys.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return CACHE;
}

/** Attach the datalist to an Active Effect configuration sheet. */
export function onRenderEffectConfig(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  let list = root.querySelector("datalist#tott-effect-keys");
  if (!list) {
    list = document.createElement("datalist");
    list.id = "tott-effect-keys";
    for (const [key, label] of effectKeys()) {
      const opt = document.createElement("option");
      opt.value = key;
      opt.label = label;
      list.append(opt);
    }
    root.append(list);
  }
  // v13 names the inputs "changes.N.key"; v14 may nest them ("system.changes.N.key").
  root.querySelectorAll('input[name^="changes."][name$=".key"], input[name*=".changes."][name$=".key"]').forEach(input => {
    input.setAttribute("list", "tott-effect-keys");
    input.setAttribute("autocomplete", "off");
    input.placeholder ||= game.i18n.localize("TOTT.Effect.KeyHint");
  });
}
