import { fixArrays } from "../helpers/utils.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;
const TE = () => foundry.applications.ux.TextEditor.implementation;
const T = "systems/tott/templates/item";

/**
 * One item sheet for every ToTT item type, with type-specific detail sections.
 */
export default class TotTItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["tott", "sheet", "item"],
    position: { width: 640, height: 720 },
    window: { resizable: true },
    form: { submitOnChange: true },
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
      use: TotTItemSheet.#onUse,
      rollHP: TotTItemSheet.#onRollHP
    }
  };

  static PARTS = {
    header: { template: `${T}/header.hbs` },
    tabs: { template: "systems/tott/templates/actor/parts/tabs.hbs" },
    description: { template: `${T}/description.hbs`, scrollable: [""] },
    details: { template: `${T}/details.hbs`, scrollable: [""] },
    modifiers: { template: `${T}/modifiers.hbs`, scrollable: [""] },
    effects: { template: `${T}/effects.hbs`, scrollable: [""] }
  };

  static TAB_LIST = [
    { id: "description", icon: "fa-solid fa-book", label: "TOTT.Tab.Description" },
    { id: "details", icon: "fa-solid fa-sliders", label: "TOTT.Tab.Details" },
    { id: "modifiers", icon: "fa-solid fa-plus-minus", label: "TOTT.Tab.Modifiers" },
    { id: "effects", icon: "fa-solid fa-bolt", label: "TOTT.Tab.Effects" }
  ];

  tabGroups = { primary: "description" };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item;
    const C = CONFIG.TOTT;
    const sys = item.system;
    const source = item.toObject().system;
    const tabs = {};
    for (const t of this.constructor.TAB_LIST) {
      const active = this.tabGroups.primary === t.id;
      tabs[t.id] = { ...t, label: game.i18n.localize(t.label), group: "primary", active, cssClass: active ? "active" : "" };
    }
    Object.assign(context, {
      item, system: sys, source, config: C, isGM: game.user.isGM, editable: this.isEditable, tabs,
      type: item.type, typeLabel: game.i18n.localize(CONFIG.Item.typeLabels[item.type]),
      isPhysical: C.physicalTypes.includes(item.type),
      isPower: ["spell", "maneuver", "ability", "equipment"].includes(item.type),
      hasResolution: ["spell", "maneuver", "ability", "equipment"].includes(item.type),
      enrichedDescription: await TE().enrichHTML(sys.description ?? "", { relativeTo: item, secrets: item.isOwner }),
      damageTypes: Object.fromEntries(Object.entries(C.damageTypes).map(([k, v]) => [k, v.label])),
      primaryAttributes: Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, v]) => [k, v.label])),
      compoundAttributes: Object.fromEntries(Object.entries(C.compoundAttributes).map(([k, v]) => [k, v.label])),
      allAttributes: { ...Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, v]) => [k, v.label])), ...Object.fromEntries(Object.entries(C.compoundAttributes).map(([k, v]) => [k, v.label])) },
      sizes: Object.fromEntries(Object.entries(C.sizes).map(([k, v]) => [k, v.label])),
      currencies: Object.fromEntries(Object.entries(C.currencies).map(([k, v]) => [k, v.label])),
      craftLevels: Object.fromEntries(Object.entries(C.craftLevels).map(([k, v]) => [k, v.label ?? v])),
      conditionList: Object.entries(C.conditions).map(([id, c]) => ({ id, name: c.name, img: c.img, active: (sys.conditions ?? []).includes(id) })),
      keywordList: Object.entries(C.weaponKeywords).map(([k, desc]) => ({ key: k, desc, active: (sys.keywords ?? []).includes(k) })),
      effects: item.effects.map(e => ({ id: e.id, name: e.name, img: e.img, disabled: e.disabled, transfer: e.transfer })),
      grants: (source.grants ?? []).map((g, i) => ({ ...g, index: i })),
      lifeStages: C.lifeStages.map(k => ({ key: k, label: C.lifeStageLabels[k], value: source.stages?.[k] ?? "" }))
    });
    if (item.type === "race") {
      context.raceAttributes = Object.entries(C.primaryAttributes).map(([k, a]) => ({ key: k, label: a.label, ...source.attributes[k] }));
      context.raceCompounds = Object.entries(C.compoundAttributes).map(([k, a]) => ({ key: k, label: a.label, ...source.compounds[k] }));
      context.ethnicities = source.ethnicities.map((e, i) => ({ ...e, index: i, selected: source.ethnicity === i, bonusList: Object.entries(e.bonuses ?? {}).map(([k, v]) => ({ key: k, label: C.primaryAttributes[k]?.abbr ?? C.compoundAttributes[k]?.abbr ?? k, value: v })) }));
      context.ethnicityChoices = { "-1": "—", ...Object.fromEntries(source.ethnicities.map((e, i) => [i, e.name || `#${i + 1}`])) };
    }
    if (item.type === "class") {
      context.classResources = C.accessResources.map(r => ({ key: r, label: C.resources[r].label, ...source.resources[r] }));
      context.classActions = Object.entries(C.actionTypes).map(([k, a]) => ({ key: k, label: a.label, ...source.actions[k] }));
      context.hpRolls = Array.from({ length: Math.max(source.levels, source.hpRolls.length) }, (_, i) => ({ index: i, level: i + 1, value: source.hpRolls[i] ?? 0 }));
    }
    return context;
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    context.tab = context.tabs?.[partId];
    return context;
  }

  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    fixArrays(data, this.item.toObject());
    // Comma-separated string arrays
    if (typeof data.system?.weaponRequirement === "string") data.system.weaponRequirement = data.system.weaponRequirement.split(",").map(s => s.trim()).filter(Boolean);
    return data;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const zone = this.element.querySelector(".grants-drop");
    if (zone) {
      zone.addEventListener("dragover", ev => ev.preventDefault());
      zone.addEventListener("drop", ev => { ev.preventDefault(); ev.stopPropagation(); this.#onDropGrant(ev); });
    }
  }

  /** Drop items onto the grants area to add them as grants. */
  async #onDropGrant(event) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item" || !this.isEditable) return;
    const doc = await fromUuid(data.uuid);
    if (!doc || doc.uuid === this.item.uuid) return;
    const grants = foundry.utils.deepClone(this.item.toObject().system.grants ?? []);
    grants.push({ uuid: doc.uuid, name: doc.name, level: this.item.type === "class" ? 1 : 0, optional: false });
    return this.item.update({ "system.grants": grants });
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

  static async #onEffectCreate() {
    const [e] = await this.item.createEmbeddedDocuments("ActiveEffect", [{ name: this.item.name, img: this.item.img, origin: this.item.uuid, transfer: true }]);
    e?.sheet.render(true);
  }
  static #onEffectEdit(event, target) { return this.item.effects.get(target.closest("[data-effect-id]").dataset.effectId)?.sheet.render(true); }
  static #onEffectDelete(event, target) { return this.item.effects.get(target.closest("[data-effect-id]").dataset.effectId)?.delete(); }
  static #onEffectToggle(event, target) { const e = this.item.effects.get(target.closest("[data-effect-id]").dataset.effectId); return e?.update({ disabled: !e.disabled }); }

  static async #onGrantOpen(event, target) {
    const doc = await fromUuid(target.dataset.uuid);
    if (doc) doc.sheet.render(true); else ui.notifications.warn(game.i18n.localize("TOTT.Warn.GrantMissingShort"));
  }

  static #onKeywordToggle(event, target) {
    const k = target.dataset.key;
    const set = new Set(this.item.system.keywords ?? []);
    if (set.has(k)) set.delete(k); else set.add(k);
    return this.item.update({ "system.keywords": [...set] });
  }

  static #onConditionToggle(event, target) {
    const k = target.dataset.key;
    const set = new Set(this.item.system.conditions ?? []);
    if (set.has(k)) set.delete(k); else set.add(k);
    return this.item.update({ "system.conditions": [...set] });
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
