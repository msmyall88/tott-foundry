import { applyTotTTheme } from "../helpers/theme.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Searchable fields per item type for the criteria builder.
 * path: property path on the index entry ("system.level"), type: number|string|boolean|choice, choices: config map.
 */
function fieldCatalog() {
  const C = CONFIG.TOTT;
  const schoolChoices = Object.fromEntries(Object.entries(C.spellSchools).map(([k, v]) => [k, v.label]));
  const subschools = {};
  for (const v of Object.values(C.spellSchools)) Object.assign(subschools, v.subschools);
  const attrFields = [];
  for (const [k, v] of Object.entries(C.primaryAttributes)) attrFields.push({ path: `system.attributes.${k}.base`, label: `Base ${v.label}`, type: "number" }, { path: `system.attributes.${k}.formula`, label: `${v.label} Roll`, type: "string" });
  for (const [k, v] of Object.entries(C.compoundAttributes)) attrFields.push({ path: `system.compounds.${k}.base`, label: `Base ${v.label}`, type: "number" });
  const common = [
    { path: "name", label: "Name", type: "string" },
    { path: "system.quickNotes", label: "Quick Notes", type: "string" },
    { path: "system.description", label: "Description text", type: "string" },
    { path: "system.source", label: "Source", type: "string" }
  ];
  const physical = [
    { path: "system.weight", label: "Weight (lb)", type: "number" },
    { path: "system.value", label: "Value (IP)", type: "number" },
    { path: "system.craftLevel", label: "Craft Level", type: "choice", choices: Object.fromEntries(Object.entries(C.craftLevels).map(([k, v]) => [k, v.label])) },
    { path: "system.durability", label: "Durability", type: "number" },
    { path: "system.hp.max", label: "Item HP", type: "number" },
    { path: "system.keywords", label: "Keywords", type: "string" }
  ];
  const activation = [
    { path: "system.activation.type", label: "Activation", type: "choice", choices: C.activationTypes },
    { path: "system.resolution", label: "Resolution", type: "choice", choices: C.resolutionTypes },
    { path: "system.damage.parts", label: "Damage (formula / type)", type: "string" },
    { path: "system.save.attribute", label: "Save Attribute", type: "choice", choices: Object.fromEntries(Object.entries(C.compoundAttributes).map(([k, v]) => [k, v.label])) },
    { path: "system.range.value", label: "Range", type: "number" },
    { path: "system.cost.resource", label: "Cost Resource", type: "choice", choices: C.costResources }
  ];
  return {
    race: [...common, { path: "system.folk", label: "Folk / Creature Type", type: "choice", choices: { ...C.folkTypes, ...C.creatureTypes } },
      { path: "system.size", label: "Size", type: "choice", choices: Object.fromEntries(Object.entries(C.sizes).map(([k, v]) => [k, v.label])) },
      { path: "system.lifespan", label: "Lifespan", type: "number" }, { path: "system.movement.land", label: "Land Speed", type: "number" },
      { path: "system.languageKeys", label: "Languages", type: "choice", choices: Object.fromEntries(Object.entries(C.languages).map(([k, v]) => [k, v.label])) },
      { path: "system.ethnicities", label: "Ethnicity names", type: "string" }, ...attrFields],
    class: [...common, { path: "system.classType", label: "Class Type", type: "string" }, { path: "system.hitDie", label: "Hit-Die", type: "choice", choices: C.hitDieOptions },
      { path: "system.maxLevel", label: "Max Level", type: "number" }, { path: "system.focus", label: "Focus Actions", type: "boolean" },
      { path: "system.subSkills", label: "Class Sub-Skills", type: "string" }, { path: "system.resourcesText", label: "Resources", type: "string" }],
    background: [...common, { path: "system.category", label: "Category", type: "string" }, { path: "system.attribute", label: "Attribute", type: "choice", choices: Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, v]) => [k, v.label])) },
      { path: "system.subSkills", label: "Sub-Skills", type: "string" }, { path: "system.feature", label: "Feature / Bonus", type: "string" }, { path: "system.basePay", label: "Base Pay", type: "number" }],
    profession: [...common, { path: "system.attribute", label: "Attribute", type: "choice", choices: Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, v]) => [k, v.label])) },
      { path: "system.subSkills", label: "Sub-Skills", type: "string" }, { path: "system.wages.base", label: "Base Wage (IP/day)", type: "number" }, { path: "system.wages.master", label: "Master Wage (IP/day)", type: "number" },
      { path: "system.toolsA", label: "Tool Set A", type: "string" }],
    weapon: [...common, ...physical, { path: "system.category", label: "Weapon Category", type: "choice", choices: C.weaponCategories }, { path: "system.hands", label: "Hands", type: "choice", choices: C.weaponHands },
      { path: "system.damage.parts", label: "Damage (formula / type)", type: "string" }, { path: "system.critSuccess", label: "Critical Range", type: "number" }, { path: "system.range.normal", label: "Range", type: "number" }],
    armor: [...common, ...physical, { path: "system.category", label: "Armor Category", type: "choice", choices: C.armorCategories }, { path: "system.ac", label: "AC", type: "number" },
      { path: "system.dp", label: "DP", type: "number" }, { path: "system.cp", label: "CP", type: "number" }, { path: "system.slot", label: "Slot", type: "choice", choices: C.equipSlots }, { path: "system.cover", label: "Cover %", type: "number" }],
    equipment: [...common, ...physical, ...activation, { path: "system.equipmentType", label: "Equipment Type", type: "choice", choices: C.equipmentTypes }, { path: "system.subtype", label: "Sub-type", type: "choice", choices: Object.fromEntries(Object.values(C.equipmentSubtypes).flatMap(o => Object.entries(o))) }, { path: "system.consumable", label: "Consumable", type: "boolean" }],
    material: [...common, { path: "system.category", label: "Material Category", type: "choice", choices: C.materialCategories }, { path: "system.craftDifficulty", label: "Craft Difficulty", type: "number" },
      { path: "system.magical", label: "Magical", type: "boolean" }, { path: "system.mods.weapon.weight", label: "Weapon Weight %", type: "number" }, { path: "system.mods.armor.ac", label: "Armor AC %", type: "number" }],
    feature: [...common, { path: "system.featureType", label: "Feature Type", type: "choice", choices: C.featureTypes }, { path: "system.category", label: "Categories", type: "string" },
      { path: "system.xpCost", label: "XP Cost", type: "number" }, { path: "system.requirements.text", label: "Requirements", type: "string" }, { path: "system.activationMode", label: "Mode", type: "choice", choices: C.abilityClassifications },
      { path: "system.positive", label: "Positive", type: "string" }, { path: "system.negative", label: "Negative", type: "string" }, ...activation],
    maneuver: [...common, { path: "system.school", label: "Maneuver School", type: "choice", choices: C.maneuverSchools }, { path: "system.level", label: "Level", type: "number" },
      { path: "system.staminaCost", label: "Stamina Cost", type: "number" }, { path: "system.weaponRequirement", label: "Weapon Requirement", type: "string" },
      { path: "system.handsRequirement", label: "Required Grip", type: "choice", choices: C.weaponHands }, { path: "system.keywordRequirement", label: "Required Keywords", type: "string" }, ...activation],
    spell: [...common, { path: "system.spellType", label: "Spell Type", type: "choice", choices: C.spellTypes }, { path: "system.level", label: "Spell Level", type: "number" },
      { path: "system.school", label: "School", type: "choice", choices: schoolChoices }, { path: "system.subschool", label: "Subschool", type: "choice", choices: subschools },
      { path: "system.domain", label: "Domain", type: "string" }, { path: "system.components.verbal", label: "Verbal", type: "boolean" }, { path: "system.components.somatic", label: "Somatic", type: "boolean" },
      { path: "system.components.material", label: "Material", type: "boolean" }, { path: "system.components.ritual", label: "Ritual", type: "boolean" }, { path: "system.components.concentration", label: "Concentration", type: "boolean" },
      { path: "system.channeling.enabled", label: "Channeled", type: "boolean" }, ...activation],
    ability: [...common, { path: "system.classification", label: "Classification", type: "choice", choices: C.abilityClassifications }, { path: "system.nature", label: "Nature", type: "choice", choices: C.abilityNature },
      { path: "system.level", label: "Level", type: "number" }, ...activation],
    faction: [...common, { path: "system.factionType", label: "Faction Type", type: "choice", choices: C.factionTypes }, { path: "system.domains", label: "Domains", type: "string" }],
    JournalEntry: [{ path: "name", label: "Name", type: "string" }],
    Actor: [{ path: "name", label: "Name", type: "string" }, { path: "type", label: "Actor Type", type: "string" }, { path: "system.details.creatureType", label: "Creature Type", type: "string" }, { path: "system.details.level", label: "Level", type: "number" }]
  };
}

const OPERATORS = {
  contains: "contains", eq: "=", ne: "≠", gte: "≥", lte: "≤", gt: ">", lt: "<", isTrue: "is checked", isFalse: "is not checked", notContains: "does not contain"
};

/** Flatten any value to searchable text (arrays of objects, HTML...). */
function asText(v) {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(asText).join(" ");
  if (typeof v === "object") return Object.values(v).map(asText).join(" ");
  return String(v).replace(/<[^>]+>/g, " ");
}

function test(value, op, target) {
  const text = asText(value).toLowerCase();
  const t = String(target ?? "").toLowerCase().trim();
  const n = Number(Array.isArray(value) ? NaN : value);
  const tn = Number(target);
  switch (op) {
    case "contains": return text.includes(t);
    case "notContains": return !text.includes(t);
    case "eq": return Number.isFinite(n) && target !== "" && Number.isFinite(tn) ? n === tn : (Array.isArray(value) ? value.map(x => String(x).toLowerCase()).includes(t) : text === t);
    case "ne": return Number.isFinite(n) && Number.isFinite(tn) && target !== "" ? n !== tn : text !== t;
    case "gte": return Number.isFinite(n) && n >= tn;
    case "lte": return Number.isFinite(n) && n <= tn;
    case "gt": return Number.isFinite(n) && n > tn;
    case "lt": return Number.isFinite(n) && n < tn;
    case "isTrue": return !!value;
    case "isFalse": return !value;
  }
  return true;
}

/**
 * ToTT Compendium Browser: search every compendium by type and by any number of criteria beyond the name
 * (e.g. spells of a given school and level, races with a base Strength of 16 or more).
 * Results can be dragged onto sheets. In "purchase" mode (from the Advancement tab) feats can be bought with XP.
 */
export default class CompendiumBrowser extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor({ actor = null, mode = "browse", preset = {}, ...options } = {}) {
    super(options);
    this.actor = actor;
    this.mode = mode;
    this.query = {
      docType: preset.docType ?? "Item",
      itemType: preset.itemType ?? "",
      search: "",
      packs: null,
      criteria: preset.criteria ?? [],
      sort: "name",
      onlyMeets: false
    };
    this.index = null;
  }

  static DEFAULT_OPTIONS = {
    id: "tott-compendium-browser",
    classes: ["tott", "tott-compendium-browser"],
    tag: "form",
    window: { title: "TOTT.Browser.Title", icon: "fa-solid fa-magnifying-glass", resizable: true },
    position: { width: 980, height: 720 },
    form: { submitOnChange: true, closeOnSubmit: false, handler: CompendiumBrowser.#onForm },
    actions: {
      addCriterion: CompendiumBrowser.#onAddCriterion,
      removeCriterion: CompendiumBrowser.#onRemoveCriterion,
      clear: CompendiumBrowser.#onClear,
      open: CompendiumBrowser.#onOpen,
      buy: CompendiumBrowser.#onBuy,
      sort: CompendiumBrowser.#onSort,
      reload: CompendiumBrowser.#onReload
    }
  };

  static PARTS = { main: { template: "systems/tott/templates/apps/compendium-browser.hbs", scrollable: [".results"] } };

  get title() {
    return game.i18n.localize(this.mode === "purchase" ? "TOTT.Browser.PurchaseTitle" : "TOTT.Browser.Title");
  }

  /** Load (and cache) the index of every compendium of the chosen document type. */
  async #loadIndex() {
    const docType = this.query.docType;
    if (this.index?.docType === docType) return this.index.entries;
    const entries = [];
    for (const pack of game.packs) {
      if (pack.documentName !== docType) continue;
      if (!pack.visible && !game.user.isGM) continue;
      const fields = docType === "JournalEntry" ? ["name"] : ["system", "img", "type", "name"];
      const idx = await pack.getIndex({ fields });
      for (const e of idx) entries.push({ ...e, pack: pack.collection, packLabel: pack.title, uuid: e.uuid ?? `Compendium.${pack.collection}.${docType}.${e._id}` });
    }
    this.index = { docType, entries };
    return entries;
  }

  async _prepareContext() {
    const C = CONFIG.TOTT;
    const st = this.query;
    const entries = await this.#loadIndex();
    const catalog = fieldCatalog();
    const fieldKey = st.docType === "Item" ? (st.itemType || "_all") : st.docType;
    let fields = catalog[fieldKey] ?? [];
    if (fieldKey === "_all") fields = [{ path: "name", label: "Name", type: "string" }, { path: "system.quickNotes", label: "Quick Notes", type: "string" }, { path: "system.description", label: "Description text", type: "string" }];
    const fieldMap = Object.fromEntries(fields.map(f => [f.path, f]));
    const packs = [...new Set(entries.map(e => e.pack))].map(p => ({ id: p, key: p.replace(/\./g, "__"), label: entries.find(e => e.pack === p)?.packLabel ?? p, active: !st.packs || st.packs.includes(p) }));

    // Filter
    const search = st.search.trim().toLowerCase();
    let results = entries.filter(e => {
      if (st.docType === "Item" && st.itemType && e.type !== st.itemType) return false;
      if (st.packs && !st.packs.includes(e.pack)) return false;
      if (search && !e.name.toLowerCase().includes(search)) return false;
      for (const c of st.criteria) {
        if (!c.path) continue;
        const v = foundry.utils.getProperty(e, c.path);
        if (!test(v, c.op, c.value)) return false;
      }
      return true;
    });

    // Purchase mode: XP cost and requirement check.
    if (this.mode === "purchase" && this.actor) {
      const xp = this.actor.system.details?.xp?.available ?? 0;
      results = results.map(e => {
        const fake = { system: e.system ?? {}, name: e.name };
        const check = this.actor.checkRequirements(fake);
        const owned = this.actor.items.some(i => i.type === "feature" && i.name === e.name);
        const cost = Number(e.system?.xpCost) || 0;
        return { ...e, cost, meets: check.met, reqText: check.results.map(r => `${r.met ? "✔" : "✘"} ${r.label}`).join("<br>") || (e.system?.requirements?.text ?? ""), owned, affordable: cost <= xp };
      });
      if (st.onlyMeets) results = results.filter(e => e.meets && !e.owned);
    }

    // Sort
    const sortKey = st.sort;
    results.sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name);
      const va = foundry.utils.getProperty(a, sortKey), vb = foundry.utils.getProperty(b, sortKey);
      if (typeof va === "number" && typeof vb === "number") return va - vb || a.name.localeCompare(b.name);
      return String(va ?? "").localeCompare(String(vb ?? "")) || a.name.localeCompare(b.name);
    });

    // Columns shown for the type
    const columnsByType = {
      spell: ["system.level", "system.school", "system.subschool", "system.domain"], race: ["system.folk", "system.size", "system.lifespan"],
      weapon: ["system.category", "system.damage.parts", "system.weight"], armor: ["system.category", "system.ac", "system.weight"],
      feature: ["system.featureType", "system.xpCost", "system.requirements.text"], maneuver: ["system.school", "system.level", "system.staminaCost"],
      class: ["system.hitDie"], background: ["system.category", "system.attribute"], profession: ["system.attribute", "system.wages.base"],
      equipment: ["system.equipmentType", "system.value", "system.weight"], material: ["system.category", "system.craftDifficulty"]
    };
    const colPaths = columnsByType[st.itemType] ?? [];
    const columns = colPaths.map(p => ({ path: p, label: (catalog[st.itemType] ?? []).find(f => f.path === p)?.label ?? p.split(".").pop() }));
    const display = (path, v) => {
      const f = fieldMap[path];
      if (Array.isArray(v)) return v.map(x => typeof x === "object" ? Object.values(x).filter(Boolean).join(" ") : x).join(", ");
      if (f?.choices && v !== undefined) return f.choices[v] ?? v;
      if (path === "system.level" && st.itemType === "spell") return C.spellLevels[v] ?? v;
      return v ?? "";
    };
    const limit = 500;
    return {
      mode: this.mode,
      purchase: this.mode === "purchase",
      xp: this.actor?.system.details?.xp?.available,
      state: st,
      docTypes: { Item: "Items", Actor: "Actors", JournalEntry: "Journals" },
      itemTypes: Object.fromEntries(Object.keys(CONFIG.Item.dataModels).map(t => [t, game.i18n.localize(CONFIG.Item.typeLabels[t] ?? t)])),
      isItem: st.docType === "Item",
      fields: fields.map(f => ({ ...f })),
      operators: OPERATORS,
      criteria: st.criteria.map((c, i) => ({ ...c, index: i, field: fieldMap[c.path], choices: fieldMap[c.path]?.choices ?? null, isBool: fieldMap[c.path]?.type === "boolean" })),
      packs,
      columns,
      total: results.length,
      truncated: results.length > limit,
      results: results.slice(0, limit).map(e => ({
        ...e, typeLabel: e.type ? game.i18n.localize(CONFIG[st.docType]?.typeLabels?.[e.type] ?? e.type) : "",
        cells: columns.map(c => display(c.path, foundry.utils.getProperty(e, c.path))),
        quickNotes: e.system?.quickNotes ?? ""
      }))
    };
  }

  /** Make result rows draggable onto sheets. */
  _onRender(context, options) {
    super._onRender(context, options);
    applyTotTTheme(this.element);
    this.element.querySelectorAll(".result[data-uuid]").forEach(row => {
      row.setAttribute("draggable", "true");
      row.addEventListener("dragstart", ev => {
        ev.dataTransfer.setData("text/plain", JSON.stringify({ type: this.query.docType, uuid: row.dataset.uuid }));
      });
    });
  }

  static async #onForm(event, form, formData) {
    const d = foundry.utils.expandObject(formData.object);
    const st = this.query;
    const typeChanged = (d.docType && d.docType !== st.docType) || ((d.itemType ?? "") !== st.itemType);
    if (d.docType && d.docType !== st.docType) { st.docType = d.docType; st.itemType = ""; st.criteria = []; st.packs = null; }
    else if (typeChanged) { st.itemType = d.itemType ?? ""; st.criteria = []; }
    st.search = d.search ?? "";
    st.onlyMeets = !!d.onlyMeets;
    if (!typeChanged && d.criteria) {
      st.criteria = Object.values(d.criteria).map(c => ({ path: c.path ?? "", op: c.op ?? "contains", value: c.value ?? "" }));
    }
    if (d.pack) {
      const all = Object.entries(d.pack);
      const on = all.filter(([, v]) => v).map(([k]) => k.replace(/__/g, "."));
      st.packs = on.length === all.length ? null : on;
    }
    const focus = event?.target?.name;
    await this.render();
    if (focus === "search") {
      const el = this.element.querySelector("[name=search]");
      el?.focus(); el?.setSelectionRange?.(el.value.length, el.value.length);
    }
  }

  static #onAddCriterion() {
    const fields = fieldCatalog()[this.query.itemType || "_all"] ?? [];
    this.query.criteria.push({ path: fields[0]?.path ?? "name", op: "contains", value: "" });
    this.render();
  }

  static #onRemoveCriterion(event, target) {
    this.query.criteria.splice(Number(target.dataset.index), 1);
    this.render();
  }

  static #onClear() {
    Object.assign(this.query, { search: "", criteria: [], packs: null });
    this.render();
  }

  static #onReload() { this.index = null; this.render(); }

  static #onSort(event, target) { this.query.sort = target.dataset.sort; this.render(); }

  static async #onOpen(event, target) {
    const doc = await fromUuid(target.closest("[data-uuid]").dataset.uuid);
    doc?.sheet?.render(true);
  }

  static async #onBuy(event, target) {
    if (!this.actor) return;
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    const ok = await this.actor.purchaseAdvancement("feat", uuid);
    if (ok) { this.index = null; this.render(); }
  }

  /** Open the browser (or bring it to front). */
  static open(options = {}) {
    const app = new CompendiumBrowser(options);
    return app.render(true);
  }
}
