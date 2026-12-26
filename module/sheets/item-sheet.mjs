import { TotTSheetMixin } from "./sheet-mixin.mjs";
import { attachItemAutocomplete } from "../helpers/autocomplete.mjs";
import { skillInfo } from "../data/skill-info.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;
const TE = () => foundry.applications.ux.TextEditor.implementation;
const T = "systems/tott/templates/item";
const L = (k) => game.i18n.localize(k);
const sortedEntries = (obj) => Object.entries(obj).sort((a, b) => String(a[1]).localeCompare(String(b[1])));

/**
 * One item sheet for every ToTT item type, with type-specific detail sections.
 * Each input saves only its own field (TotTSheetMixin); the lock icon in the title bar toggles Edit Mode.
 */
export default class TotTItemSheet extends TotTSheetMixin(HandlebarsApplicationMixin(ItemSheetV2)) {
  static DEFAULT_OPTIONS = {
    classes: ["tott", "sheet", "item"],
    position: { width: 680, height: 760 },
    window: { resizable: true },
    actions: {
      tottTab: TotTItemSheet.#onTab,
      arrayAdd: TotTItemSheet.#onArrayAdd,
      arrayRemove: TotTItemSheet.#onArrayRemove,
      effectCreate: TotTItemSheet.#onEffectCreate,
      effectEdit: TotTItemSheet.#onEffectEdit,
      effectDelete: TotTItemSheet.#onEffectDelete,
      effectToggle: TotTItemSheet.#onEffectToggle,
      grantOpen: TotTItemSheet.#onGrantOpen,
      keywordToggle: TotTItemSheet.#onKeywordToggle,
      conditionToggle: TotTItemSheet.#onConditionToggle,
      subSkillAdd: TotTItemSheet.#onSubSkillAdd,
      materialOpen: TotTItemSheet.#onMaterialOpen,
      use: TotTItemSheet.#onUse,
      rollHP: TotTItemSheet.#onRollHP,
      ethnicityGrantRemove: TotTItemSheet.#onEthnicityGrantRemove
    }
  };

  static PARTS = {
    header: { template: `${T}/header.hbs` },
    tabs: { template: "systems/tott/templates/actor/parts/tabs.hbs" },
    description: { template: `${T}/description.hbs`, scrollable: [""] },
    details: { template: `${T}/details.hbs`, scrollable: [""] },
    crafting: { template: `${T}/crafting.hbs`, scrollable: [""] },
    modifiers: { template: `${T}/modifiers.hbs`, scrollable: [""] },
    effects: { template: `${T}/effects.hbs`, scrollable: [""] }
  };

  static TAB_LIST = [
    { id: "description", icon: "fa-solid fa-book", label: "TOTT.Tab.Description" },
    { id: "details", icon: "fa-solid fa-sliders", label: "TOTT.Tab.Details" },
    { id: "crafting", icon: "fa-solid fa-hammer", label: "TOTT.Tab.Crafting", types: ["weapon", "armor", "equipment"] },
    { id: "modifiers", icon: "fa-solid fa-plus-minus", label: "TOTT.Tab.Modifiers" },
    { id: "effects", icon: "fa-solid fa-bolt", label: "TOTT.Tab.Effects" }
  ];

  tabGroups = { primary: "description" };

  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if (!CONFIG.TOTT.craftableTypes.includes(this.item.type)) delete parts.crafting;
    return parts;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item;
    const C = CONFIG.TOTT;
    const sys = item.system;
    const source = item.toObject().system;
    const isGM = game.user.isGM;
    const editMode = this.isEditMode;
    const tabs = {};
    for (const t of this.constructor.TAB_LIST) {
      if (t.types && !t.types.includes(item.type)) continue;
      const active = this.tabGroups.primary === t.id;
      tabs[t.id] = { ...t, label: L(t.label), group: "primary", active, cssClass: active ? "active" : "" };
    }
    if (!tabs[this.tabGroups.primary]) { this.tabGroups.primary = "description"; tabs.description.active = true; tabs.description.cssClass = "active"; }
    const enrich = (html) => TE().enrichHTML(html ?? "", { relativeTo: item, secrets: item.isOwner });
    const isPhysical = C.physicalTypes.includes(item.type);
    Object.assign(context, {
      item, system: sys, source, config: C, isGM, editable: this.isEditable, editMode, tabs,
      type: item.type, typeLabel: L(CONFIG.Item.typeLabels[item.type]),
      isPhysical, isCraftable: C.craftableTypes.includes(item.type),
      isPower: ["spell", "maneuver", "ability", "equipment", "feature"].includes(item.type),
      hasIdentified: "identified" in source,
      canSeeHidden: isGM || (item.isOwner && sys.identified !== false),
      nameStyle: isPhysical && sys.craftColor && sys.craftLevel !== "common" ? `color: ${sys.craftColor}` : "",
      enriched: {
        description: await enrich(sys.description),
        hiddenDescription: await enrich(sys.hiddenDescription),
        gmNotes: isGM ? await enrich(sys.gmNotes) : "",
        baseEffect: item.type === "maneuver" ? await enrich(sys.baseEffect) : "",
        staminaEffect: item.type === "maneuver" ? await enrich(sys.staminaEffect) : "",
        culture: item.type === "race" ? await enrich(sys.culture) : "",
        miscNotes: item.type === "race" ? await enrich(sys.miscNotes) : "",
        psychology: item.type === "race" ? await enrich(sys.psychology) : "",
        progression: item.type === "class" ? await enrich(sys.progression) : "",
        benefits: item.type === "faction" ? await enrich(sys.benefits) : "",
        obligations: item.type === "faction" ? await enrich(sys.obligations) : "",
        dogma: item.type === "faction" ? await enrich(sys.dogma) : "",
        properties: item.type === "material" ? await enrich(sys.properties) : "",
        upcastText: item.type === "spell" ? await enrich(sys.upcasting?.text) : ""
      },
      equipmentSubtypes: item.type === "equipment" ? (C.equipmentSubtypes[source.equipmentType] ?? null) : null,
      containerContents: item.type === "equipment" && source.equipmentType === "container" && item.actor
        ? item.actor.items.filter(i => i.system?.container === item.id).sort((a, b) => a.name.localeCompare(b.name))
          .map(i => ({ id: i.id, name: i.name, img: i.img, qty: i.system.quantity ?? 1, weight: Math.round(((i.system.totalWeight ?? ((i.system.final?.weight ?? i.system.weight ?? 0) * (i.system.quantity ?? 1)))) * 100) / 100 }))
        : null,
      damageTypes: Object.fromEntries(Object.entries(C.damageTypes).map(([k, v]) => [k, v.label])),
      realDamageTypes: Object.entries(C.damageTypes).filter(([k, v]) => !v.healing && k !== "ammo").map(([k, v]) => ({ key: k, label: v.label, img: C.art.damage[k] })),
      primaryAttributes: Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, v]) => [k, v.label])),
      compoundAttributes: Object.fromEntries(Object.entries(C.compoundAttributes).map(([k, v]) => [k, v.label])),
      allAttributes: { ...Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, v]) => [k, v.label])), ...Object.fromEntries(Object.entries(C.compoundAttributes).map(([k, v]) => [k, v.label])) },
      sizes: Object.fromEntries(Object.entries(C.sizes).map(([k, v]) => [k, v.label])),
      craftLevels: Object.fromEntries(Object.entries(C.craftLevels).map(([k, v]) => [k, v.label ?? v])),
      craftLevelList: Object.entries(C.craftLevels).map(([k, v]) => ({ key: k, label: v.label, color: v.color, selected: source.craftLevel === k })),
      drStates: Object.entries(C.drStates).map(([v, label]) => ({ value: Number(v), label })).sort((a, b) => b.value - a.value),
      conditionList: Object.entries(C.conditions).map(([id, c]) => ({ id, name: c.name, img: c.img, active: (sys.conditions ?? []).includes(id) })),
      keywordList: Object.entries(C.weaponKeywords).map(([k, desc]) => ({ key: k, desc, active: (sys.keywords ?? []).includes(k) })),
      effects: item.effects.map(e => ({ id: e.id, name: e.name, img: e.img, disabled: e.disabled, transfer: e.transfer })),
      grants: (source.grants ?? []).map((g, i) => ({ ...g, index: i })),
      lifeStages: C.lifeStages.map(k => ({ key: k, label: C.lifeStageLabels[k], value: source.stages?.[k] ?? "" })),
      modifierTargetGroups: this.#modifierTargetGroups()
    });
    const subSkillRows = (list) => (list ?? []).map((s, i) => ({ ...s, index: i, categoryLabel: C.skillCategories[s.category] ?? s.category, tooltip: skillInfo(s.name)?.desc ?? "" }));
    switch (item.type) {
      case "race": this.#raceContext(context, source); break;
      case "class":
        context.classResources = C.accessResources.map(r => ({ key: r, label: C.resources[r].label, ...source.resources[r] }));
        context.classActions = Object.entries(C.actionTypes).filter(([k]) => k !== "focus" && source.actions[k]).map(([k, a]) => ({ key: k, label: a.label, ...source.actions[k] }));
        context.hpRolls = Array.from({ length: Math.max(source.levels, source.hpRolls.length) }, (_, i) => ({ index: i, level: i + 1, value: source.hpRolls[i] ?? 0 }));
        context.subSkills = subSkillRows(source.subSkills);
        break;
      case "background":
        context.subSkills = subSkillRows(source.subSkills);
        context.languageChoices = this.#languageChoices(source.languageKeys);
        context.wealthExample = item.actor ? Math.round((source.basePay || 0) * (item.actor.system.attributes?.wis?.score ?? 0) * 100) / 100 : null;
        break;
      case "profession":
        context.subSkills = subSkillRows(source.subSkills);
        context.competencies = Object.fromEntries(Object.entries(C.professionCompetency).map(([k, v]) => [k, v.label]));
        context.wageRows = Object.entries(C.professionCompetency).map(([k, v]) => ({ key: k, label: v.label, dice: v.dice, bonus: v.bonus, value: source.wages?.[k] ?? 0, active: source.competency === k }));
        context.wageDice = sys.wageDice;
        break;
      case "weapon":
        context.ammunition = item.actor ? Object.fromEntries(item.ammunitionOptions.map(i => [i.id, `${i.name} (${i.system.quantity})`])) : {};
        context.usesAmmunition = item.usesAmmunition;
        break;
      case "feature":
        context.requirementRows = (source.requirements?.list ?? []).map((r, i) => ({
          ...r, index: i,
          keyChoices: r.type === "attr" ? context.primaryAttributes : r.type === "comp" ? context.compoundAttributes
            : r.type === "folk" ? C.folkTypes : r.type === "sex" ? C.sexes : null,
          noValue: ["firstLevel", "folk", "sex"].includes(r.type),
          noKey: !["attr", "comp", "folk", "sex"].includes(r.type),
          placeholder: r.type === "classLevel" ? "Elementalist: 3" : ["attr", "comp", "level"].includes(r.type) ? "16" : ""
        }));
        context.activationModes = C.abilityClassifications;
        break;
      case "spell": {
        const school = C.spellSchools[source.school];
        context.schools = Object.fromEntries(Object.entries(C.spellSchools).map(([k, v]) => [k, v.label]));
        context.subschools = school?.subschools ?? {};
        context.schoolImg = C.art.schools[source.school];
        break;
      }
      case "material":
        context.materialKinds = Object.entries(C.materialAppliesTo).map(([k, label]) => ({ key: k, label, mods: source.mods[k], isWeapon: k === "weapon", isArmor: k === "armor" }));
        context.materialDR = context.realDamageTypes.map(d => ({ ...d, value: Number(source.drTypes?.[d.key]) || 0 }));
        break;
      case "armor":
        context.armorDR = context.realDamageTypes.map(d => ({ ...d, value: Number(source.drTypes?.[d.key]) || 0 }));
        break;
    }
    if (C.craftableTypes.includes(item.type)) this.#craftingContext(context, source);
    return context;
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    context.tab = context.tabs?.[partId];
    return context;
  }

  /** Grouped modifier targets for the Modifiers tab (rolls vs. statistics). */
  #modifierTargetGroups() {
    const C = CONFIG.TOTT;
    const rolls = {}; const stats = {};
    for (const [k, v] of Object.entries(C.modifierTargets)) (k.startsWith("stat.") ? stats : rolls)[k] = v;
    return [{ label: L("TOTT.Modifier.Rolls"), options: rolls }, { label: L("TOTT.Modifier.Stats"), options: stats }];
  }

  #languageChoices(selected = []) {
    const set = new Set(selected);
    return Object.entries(CONFIG.TOTT.languages).map(([k, l]) => ({ key: k, label: l.label, speakers: l.speakers, checked: set.has(k) }));
  }

  #raceContext(context, source) {
    const C = CONFIG.TOTT;
    context.raceAttributes = Object.entries(C.primaryAttributes).map(([k, a]) => ({ key: k, label: a.label, ...source.attributes[k] }));
    context.raceCompounds = Object.entries(C.compoundAttributes).map(([k, a]) => ({ key: k, label: a.label, ...source.compounds[k] }));
    const abbr = (k) => C.primaryAttributes[k]?.abbr ?? C.compoundAttributes[k]?.abbr ?? k;
    context.ethnicities = source.ethnicities.map((e, i) => ({
      ...e, index: i, selected: source.ethnicity === i,
      bonusList: Object.entries(e.bonuses ?? {}).map(([k, v]) => ({ key: k, label: abbr(k), value: v })),
      bonusText: Object.entries(e.bonuses ?? {}).filter(([, v]) => v).map(([k, v]) => `${abbr(k)} ${v > 0 ? "+" : ""}${v}`).join(", "),
      grantList: [...(e.grants ?? []).map((g, j) => ({ ...g, j })), ...(source.grants ?? []).filter(g => g.ethnicity && g.ethnicity === e.name).map(g => ({ ...g, j: -1 }))]
    }));
    context.ethnicityChoices = { "-1": "—", ...Object.fromEntries(source.ethnicities.map((e, i) => [i, e.name || `#${i + 1}`])) };
    context.ethnicityNames = Object.fromEntries(source.ethnicities.map(e => e.name).filter(Boolean).sort((a, b) => a.localeCompare(b)).map(n => [n, n]));
    context.canPickEthnicity = !!this.item.actor && this.isEditable;
    // The players' read-only view.
    const temp = source.temperature ?? {};
    const drLabel = (v) => C.drStates[String(v)] ?? v;
    context.raceView = {
      temperature: `${temp.min ?? 59}–${temp.max ?? 89} °F`,
      movement: Object.entries(C.movementTypes).filter(([k]) => source.movement?.[k]).map(([k, label]) => `${label} ${source.movement[k]} ft`).join(", "),
      senses: [...Object.entries(C.allSenses).filter(([k]) => source.senses?.[k]).map(([k, label]) => `${label} ${source.senses[k]}`), source.senses?.special].filter(Boolean).join(", "),
      languages: (source.languageKeys ?? []).map(k => C.languages[k]?.label ?? k).sort((a, b) => a.localeCompare(b)).join(", ") || source.languages || "",
      access: C.accessResources.filter(r => source.resourceAccess?.[r]).map(r => C.resources[r].label).join(", "),
      stages: C.lifeStages.filter(k => source.stages?.[k]).map(k => `${C.lifeStageLabels[k]} ${source.stages[k]}`).join(" · "),
      defenses: [
        ...(source.dp ? [{ cls: "good", label: `DP ${source.dp}` }] : []),
        ...Object.entries(source.drTypes ?? {}).filter(([, v]) => Number(v)).map(([t, v]) => ({ cls: v > 0 ? "good" : "bad", img: C.art.damage[t], label: `${C.damageTypes[t]?.label ?? t} ${drLabel(v)}` })),
        ...Object.entries(source.dpTypes ?? {}).filter(([, v]) => Number(v)).map(([t, v]) => ({ cls: "good", img: C.art.damage[t], label: `DP ${C.damageTypes[t]?.label ?? t} ${v}` })),
        ...Object.entries(source.conditionDefenses ?? {}).filter(([, v]) => Number(v)).map(([c, v]) => ({ cls: v > 0 ? "good" : "bad", img: C.conditions[c]?.img, label: `${C.conditions[c]?.name ?? c} ${drLabel(v)}` }))
      ]
    };
    context.folkGroups = [
      { label: L("TOTT.Race.FolkTypes"), options: sortedEntries(C.folkTypes).map(([k, v]) => ({ key: k, label: v, selected: source.folk === k })) },
      { label: L("TOTT.Race.CreatureTypes"), options: sortedEntries(C.creatureTypes).map(([k, v]) => ({ key: k, label: v, selected: source.folk === k })) }
    ];
    context.folkUnknown = source.folk && !C.folkTypes[source.folk] && !C.creatureTypes[source.folk] ? source.folk : "";
    context.raceSenses = Object.entries(C.allSenses).map(([k, label]) => ({ key: k, label, value: source.senses?.[k] ?? 0, desc: C.senseDescriptions?.[k] ?? "", vision: k in C.senseKeys }));
    context.raceMovement = Object.entries(C.movementTypes).map(([k, label]) => ({ key: k, label, value: source.movement?.[k] ?? 0 }));
    context.raceDR = context.realDamageTypes.map(d => ({ ...d, value: Number(source.drTypes?.[d.key]) || 0, dp: Number(source.dpTypes?.[d.key]) || 0 }));
    context.raceConditions = Object.entries(C.conditions).filter(([k]) => !["dead", "dying", "stable"].includes(k)).map(([k, c]) => ({ key: k, label: c.name, img: c.img, value: Number(source.conditionDefenses?.[k]) || 0 }));
    context.languageChoices = this.#languageChoices(source.languageKeys);
    const ft = (i) => i ? `${Math.floor(i / 12)}'${Math.round((i % 12) * 10) / 10}"` : "—";
    context.heightRows = ["male", "female"].map(sex => ({
      sex, label: C.sexes[sex], h: source.height?.[sex] ?? { min: 0, max: 0 }, w: source.bodyWeight?.[sex] ?? { min: 0, max: 0 },
      hLabel: `${ft(source.height?.[sex]?.min)} – ${ft(source.height?.[sex]?.max)}`
    }));
  }

  #craftingContext(context, source) {
    const C = CONFIG.TOTT;
    const s = this.item.system;
    const kind = this.item.type === "weapon" ? "weapon" : this.item.type === "armor" ? "armor" : "equipment";
    context.materials = (source.materials ?? []).map((m, i) => {
      const mods = m.data?.mods?.[kind] ?? {};
      const fx = Object.entries(mods).filter(([k, v]) => v && !["damageType", "damageThreshold"].includes(k)).map(([k, v]) => `${k} ${typeof v === "number" && v > 0 ? "+" : ""}${v}${["weight", "value", "hp", "ac"].includes(k) ? "%" : ""}`).join(", ");
      return { ...m, index: i, effects: fx, category: C.materialCategories[m.data?.category] ?? "" };
    });
    context.totalPercent = context.materials.reduce((t, m) => t + (Number(m.percent) || 0), 0);
    const f = s.final ?? {};
    context.finalStats = [
      { label: L("TOTT.Item.Weight"), base: source.weight, final: f.weight, units: "lb" },
      { label: L("TOTT.Item.Value"), base: source.value, final: f.value, units: "IP" },
      { label: L("TOTT.Item.ItemHP"), base: source.hp?.max, final: f.hpMax },
      { label: L("TOTT.Item.Durability"), base: source.durability, final: f.durability },
      ...(this.item.type === "armor" ? [
        { label: "AC", base: source.ac, final: f.ac }, { label: "DP", base: source.dp, final: f.dp },
        { label: "CP", base: source.cp, final: f.cp }, { label: "MAC", base: source.mac, final: f.mac }
      ] : []),
      ...(this.item.type === "weapon" ? [{ label: L("TOTT.Attack.Bonus"), base: 0, final: f.attack }] : [])
    ];
    context.finalDR = Object.entries(f.drTypes ?? {}).filter(([, v]) => v).map(([k, v]) => `${C.damageTypes[k]?.label ?? k} ${v > 0 ? "+" : ""}${Math.round(v * 100) / 100}`).join(", ");
    context.finalExtraDamage = (f.extraDamage ?? []).map(d => `${d.formula} ${C.damageTypes[d.type]?.label ?? d.type} (${d.source})`).join(", ");
    context.craftInfo = f.craft ? { ...f.craft, magicLabel: f.craft.magic === null ? L("TOTT.Craft.NoMagic") : game.i18n.format("TOTT.Craft.MagicLevel", { level: f.craft.magic }) } : null;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    attachItemAutocomplete(this.element);
    const zone = this.element.querySelector(".grants-drop");
    if (zone) {
      zone.addEventListener("dragover", ev => ev.preventDefault());
      zone.addEventListener("drop", ev => { ev.preventDefault(); ev.stopPropagation(); this.#onDropGrant(ev); });
    }
    for (const ez of this.element.querySelectorAll(".ethnicity-drop")) {
      ez.addEventListener("dragover", ev => ev.preventDefault());
      ez.addEventListener("drop", ev => { ev.preventDefault(); ev.stopPropagation(); this.#onDropEthnicityGrant(ev, Number(ez.dataset.index)); });
    }
    const mzone = this.element.querySelector(".materials-drop");
    if (mzone) {
      mzone.addEventListener("dragover", ev => ev.preventDefault());
      mzone.addEventListener("drop", ev => { ev.preventDefault(); ev.stopPropagation(); this.#onDropMaterial(ev); });
    }
  }

  /** Items dropped anywhere on a craftable item's sheet: materials go to the Crafting tab. */
  async _onDrop(event) {
    const data = TE().getDragEventData(event);
    if (data?.type === "Item" && CONFIG.TOTT.craftableTypes.includes(this.item.type)) {
      const doc = await fromUuid(data.uuid);
      if (doc?.type === "material") return this.#addMaterial(doc);
    }
    return super._onDrop?.(event);
  }

  /** Drop items onto the grants area to add them as grants. */
  async #onDropGrant(event) {
    const data = TE().getDragEventData(event);
    if (data?.type !== "Item" || !this.isEditable) return;
    const doc = await fromUuid(data.uuid);
    if (!doc || doc.uuid === this.item.uuid) return;
    const grants = foundry.utils.deepClone(this.item.toObject().system.grants ?? []);
    grants.push({ uuid: doc.uuid, name: doc.name, level: this.item.type === "class" ? 1 : 0, optional: false, replaces: "" });
    return this.item.update({ "system.grants": grants });
  }

  /** An item dropped on an ethnicity becomes that ethnicity's granted trait. */
  async #onDropEthnicityGrant(event, index) {
    const data = TE().getDragEventData(event);
    if (data?.type !== "Item" || !this.isEditable) return;
    const doc = await fromUuid(data.uuid);
    if (!doc || doc.uuid === this.item.uuid) return;
    const list = foundry.utils.deepClone(this.item.toObject().system.ethnicities ?? []);
    const eth = list[index];
    if (!eth) return;
    eth.grants ??= [];
    if (eth.grants.some(g => g.uuid === doc.uuid)) return;
    eth.grants.push({ uuid: doc.uuid, name: doc.name, level: 0, optional: false, replaces: "", ethnicity: "" });
    if (!eth.trait) eth.trait = doc.name;
    return this.item.update({ "system.ethnicities": list });
  }

  static async #onEthnicityGrantRemove(event, target) {
    const list = foundry.utils.deepClone(this.item.toObject().system.ethnicities ?? []);
    const eth = list[Number(target.dataset.index)];
    const j = Number(target.dataset.grant);
    if (!eth || j < 0) return;
    const [gone] = eth.grants.splice(j, 1);
    if (gone && eth.trait === gone.name) eth.trait = "";
    return this.item.update({ "system.ethnicities": list });
  }

  async #onDropMaterial(event) {
    const data = TE().getDragEventData(event);
    if (data?.type !== "Item" || !this.isEditable) return;
    const doc = await fromUuid(data.uuid);
    if (doc?.type !== "material") return ui.notifications.warn(L("TOTT.Craft.OnlyMaterials"));
    return this.#addMaterial(doc);
  }

  /** Snapshot a material onto this item with a default share of the remaining composition. */
  async #addMaterial(doc) {
    if (!this.isEditable) return;
    const mats = foundry.utils.deepClone(this.item.toObject().system.materials ?? []);
    const used = mats.reduce((t, m) => t + (Number(m.percent) || 0), 0);
    const src = doc.toObject();
    mats.push({ uuid: doc.uuid, name: doc.name, img: doc.img, percent: Math.max(0, 100 - used) || 10, data: { category: src.system.category, magical: src.system.magical, craftDifficulty: src.system.craftDifficulty, mods: src.system.mods, drTypes: src.system.drTypes } });
    this.tabGroups.primary = "crafting";
    return this.item.update({ "system.materials": mats });
  }

  /* -------------------------------------------- */

  static #onTab(event, target) {
    this.tabGroups.primary = target.dataset.tab;
    this.render();
  }

  static async #onArrayAdd(event, target) {
    const path = target.dataset.path;
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(this.item.toObject(), path) ?? []);
    arr.push(target.dataset.default ? JSON.parse(target.dataset.default) : {});
    return this.item.update({ [path]: arr });
  }

  static async #onArrayRemove(event, target) {
    const path = target.dataset.path;
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(this.item.toObject(), path) ?? []);
    arr.splice(Number(target.dataset.index), 1);
    return this.item.update({ [path]: arr });
  }

  /** Add a sub-skill entry (category + name) to a class / background / profession. */
  static async #onSubSkillAdd() {
    const C = CONFIG.TOTT;
    const cats = Object.entries(C.skillCategories).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    const lists = Object.fromEntries(Object.keys(C.skillCategories).map(k => [k, (C.subSkills[k] ?? []).map(([n]) => n)]));
    const result = await DialogV2.prompt({
      window: { title: L("TOTT.Skill.AddSubSkill") },
      content: `<div class="form-group"><label>${L("TOTT.Skill.Category")}</label><select name="category">${cats}</select></div>
        <div class="form-group"><label>${L("TOTT.Skill.SubSkill")}</label><select name="name"></select></div>
        <div class="form-group"><label>${L("TOTT.Skill.Custom")}</label><input type="text" name="custom"></div>`,
      render: (ev, dialog) => {
        const el = dialog.element;
        const cat = el.querySelector("[name=category]");
        const sel = el.querySelector("[name=name]");
        const fill = () => { sel.innerHTML = (lists[cat.value] ?? []).map(n => `<option value="${n}">${n}</option>`).join(""); };
        cat.addEventListener("change", fill); fill();
      },
      ok: { label: L("TOTT.Skill.Add"), callback: (ev, btn) => ({ category: btn.form.elements.category.value, name: btn.form.elements.custom.value.trim() || btn.form.elements.name.value }) },
      rejectClose: false
    });
    if (!result?.name) return;
    const list = foundry.utils.deepClone(this.item.toObject().system.subSkills ?? []);
    if (list.some(s => s.category === result.category && s.name.toLowerCase() === result.name.toLowerCase())) return;
    list.push(result);
    return this.item.update({ "system.subSkills": list });
  }

  static async #onMaterialOpen(event, target) {
    const doc = await fromUuid(target.dataset.uuid);
    if (doc) doc.sheet.render(true); else ui.notifications.warn(L("TOTT.Craft.MaterialMissing"));
  }

  static async #onEffectCreate() {
    const [e] = await this.item.createEmbeddedDocuments("ActiveEffect", [{ name: this.item.name, img: this.item.img, origin: this.item.uuid, transfer: true }]);
    e?.sheet.render(true);
  }
  static #onEffectEdit(event, target) { return this.item.effects.get(target.closest("[data-effect-id]").dataset.effectId)?.sheet.render(true); }
  static #onEffectDelete(event, target) { return this.item.effects.get(target.closest("[data-effect-id]").dataset.effectId)?.delete(); }
  static #onEffectToggle(event, target) { const e = this.item.effects.get(target.closest("[data-effect-id]").dataset.effectId); return e?.update({ disabled: !e.disabled }); }

  static async #onGrantOpen(event, target) {
    const doc = await fromUuid(target.dataset.uuid);
    if (doc) doc.sheet.render(true); else ui.notifications.warn(L("TOTT.Warn.GrantMissingShort"));
  }

  static #onKeywordToggle(event, target) {
    if (!this.isEditable) return;
    const k = target.dataset.key;
    const set = new Set(this.item.system.keywords ?? []);
    if (set.has(k)) set.delete(k); else set.add(k);
    return this.item.update({ "system.keywords": [...set] });
  }

  static #onConditionToggle(event, target) {
    if (!this.isEditable) return;
    const k = target.dataset.key;
    const path = target.dataset.path ?? "system.conditions";
    const set = new Set(foundry.utils.getProperty(this.item.toObject(), path) ?? []);
    if (set.has(k)) set.delete(k); else set.add(k);
    return this.item.update({ [path]: [...set] });
  }

  static #onUse(event) { return this.item.use({ event }); }

  static async #onRollHP(event, target) {
    const idx = Number(target.dataset.index);
    const faces = Number(String(this.item.system.hitDie).replace(/\D/g, "")) || 6;
    const roll = await new (CONFIG.Dice.rolls[0])(`1d${faces}`).evaluate();
    const rolls = [...this.item.system.hpRolls];
    rolls[idx] = roll.total;
    await this.item.update({ "system.hpRolls": rolls });
    roll.toMessage({ flavor: `${this.item.name} — HP (Level ${idx + 1})`, speaker: ChatMessage.implementation.getSpeaker({ actor: this.item.actor }) });
  }
}
