import { fixArrays, signed } from "../helpers/utils.mjs";
import { performRoll } from "../dice/rolls.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const TE = () => foundry.applications.ux.TextEditor.implementation;
const T = "systems/tott/templates/actor";

/**
 * Shared ToTT creature sheet (Characters, NPCs, Mounts).
 */
export class TotTActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["tott", "sheet", "actor"],
    position: { width: 880, height: 860 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      tottTab: TotTActorSheet.#onTab,
      roll: TotTActorSheet.#onRoll,
      itemUse: TotTActorSheet.#onItemUse,
      itemEdit: TotTActorSheet.#onItemEdit,
      itemDelete: TotTActorSheet.#onItemDelete,
      itemCreate: TotTActorSheet.#onItemCreate,
      itemChat: TotTActorSheet.#onItemChat,
      itemLocation: TotTActorSheet.#onItemLocation,
      itemQuantity: TotTActorSheet.#onItemQuantity,
      itemPrepare: TotTActorSheet.#onItemPrepare,
      itemDamage: TotTActorSheet.#onItemDamage,
      toggleCondition: TotTActorSheet.#onToggleCondition,
      effectCreate: TotTActorSheet.#onEffectCreate,
      effectEdit: TotTActorSheet.#onEffectEdit,
      effectDelete: TotTActorSheet.#onEffectDelete,
      effectToggle: TotTActorSheet.#onEffectToggle,
      rest: TotTActorSheet.#onRest,
      purchase: TotTActorSheet.#onPurchase,
      reverse: TotTActorSheet.#onReverse,
      addSubSkill: TotTActorSheet.#onAddSubSkill,
      removeSubSkill: TotTActorSheet.#onRemoveSubSkill,
      generateAttributes: TotTActorSheet.#onGenerateAttributes,
      adjust: TotTActorSheet.#onAdjust,
      actionPip: TotTActorSheet.#onActionPip,
      arrayAdd: TotTActorSheet.#onArrayAdd,
      arrayRemove: TotTActorSheet.#onArrayRemove,
      openLinked: TotTActorSheet.#onOpenLinked,
      unlink: TotTActorSheet.#onUnlink,
      awardXP: TotTActorSheet.#onAwardXP,
      toggleEdit: TotTActorSheet.#onToggleEdit,
      collapse: TotTActorSheet.#onCollapse
    }
  };

  /** Tabs: subclasses override. */
  static TAB_LIST = [];

  tabGroups = { primary: this.constructor.TAB_LIST[0]?.id ?? "overview" };
  editMode = false;
  collapsed = new Set();

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const sys = actor.system;
    const C = CONFIG.TOTT;
    Object.assign(context, {
      actor, system: sys, source: actor.toObject().system, config: C, isGM: game.user.isGM,
      editable: this.isEditable, owner: actor.isOwner, editMode: this.editMode && this.isEditable,
      cssClass: this.isEditable ? "editable" : "locked",
      ruleset: C.rulesets[game.settings.get("tott", "ruleset")] ?? "",
      tabs: this.#tabs()
    });
    context.attributes = Object.entries(C.primaryAttributes).map(([k, cfg]) => ({
      key: k, ...cfg, ...sys.attributes[k], modLabel: signed(sys.attributes[k].mod), tooltip: sys.breakdown?.[k] ?? "",
      cost: actor.type === "character" ? actor.advancementCost("attribute", k) : 0
    }));
    context.attributeGroups = Object.entries(C.attributeGroups).map(([g, label]) => ({ key: g, label, attributes: context.attributes.filter(a => a.group === g) }));
    context.compounds = Object.entries(C.compoundAttributes).map(([k, cfg]) => ({
      key: k, ...cfg, ...sys.compounds[k], modLabel: signed(sys.compounds[k].mod), tooltip: `${sys.breakdown?.[k] ?? ""}<hr>${cfg.save}`
    }));
    context.resources = this.#resources();
    context.actions = Object.entries(C.actionTypes).map(([k, cfg]) => {
      const max = sys.actionMax?.[k] ?? 0;
      const value = sys.actions[k].value;
      return { key: k, ...cfg, value, max, pips: Array.from({ length: max }, (_, i) => ({ i, filled: i < value })) };
    }).filter(a => a.max > 0 || a.value > 0);
    context.conditions = Object.entries(C.conditions).map(([id, c]) => ({ id, ...c, active: actor.statuses.has(id) }));
    context.activeConditions = context.conditions.filter(c => c.active);
    context.skills = Object.entries(C.skillCategories).map(([k, label]) => ({
      key: k, label, ...sys.skills[k], cost: actor.type === "character" ? actor.advancementCost("subSkill", k) : 0,
      list: sys.skills[k].list.map((s, i) => ({ ...s, index: i, attrLabel: C.primaryAttributes[s.attr]?.abbr ?? "" })),
      collapsed: this.collapsed.has(`skill-${k}`)
    }));
    context.weaponProfs = Object.entries(C.weaponCategories).map(([k, label]) => ({ key: k, label, rank: sys.proficiencies.weapons[k] || 0, die: sys.profDice?.weapons?.[k], cost: actor.type === "character" ? actor.advancementCost("weaponProf", k) : 0 }));
    context.armorProfs = Object.entries(C.armorProficiencies).map(([k, label]) => ({ key: k, label, rank: sys.proficiencies.armor[k] || 0, die: sys.profDice?.armor?.[k], cost: actor.type === "character" ? actor.advancementCost("armorProf", k) : 0 }));
    context.movement = Object.entries(C.movementTypes).map(([k, label]) => ({ key: k, label, base: sys.movement[k].base, bonus: sys.movement[k].bonus, final: sys.movementFinal?.[k] ?? 0 })).filter(m => m.final || m.base || this.editMode);
    context.drList = sys.defenses.drList ?? [];
    context.currencies = Object.entries(C.currencies).map(([k, c]) => ({ key: k, label: c.label, abbr: c.abbr, value: sys.currency[k] || 0 }));
    this.#prepareItems(context);
    context.effects = this.#prepareEffects();
    context.enriched = {};
    for (const path of ["details.biography", "details.appearance", "details.personality", "details.goals", "details.notes", "mount.notes"]) {
      const v = foundry.utils.getProperty(sys, path);
      if (typeof v === "string") context.enriched[path.split(".").pop()] = await TE().enrichHTML(v, { relativeTo: actor, secrets: actor.isOwner });
    }
    if (actor.type === "character") await this.#prepareCharacter(context);
    return context;
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    context.tab = context.tabs?.[partId];
    return context;
  }

  #tabs() {
    const tabs = {};
    for (const t of this.constructor.TAB_LIST) {
      const active = this.tabGroups.primary === t.id;
      tabs[t.id] = { id: t.id, group: "primary", icon: t.icon, label: game.i18n.localize(t.label), active, cssClass: active ? "active" : "" };
    }
    return tabs;
  }

  #resources() {
    const sys = this.actor.system;
    const C = CONFIG.TOTT;
    const r = sys.resources;
    const out = [{ key: "hp", label: C.resources.hp.label, abbr: "HP", value: r.hp.value, max: r.hp.max, temp: r.hp.temp, pct: r.hp.pct, state: r.hp.state, cls: "hp", tooltip: `Max = CON ${sys.attributes.con.score} + class rolls + purchased + bonus${r.exhaustion.value ? ` − Exhaustion ${r.exhaustion.value}` : ""}` }];
    for (const k of C.accessResources) {
      if (!sys.access?.[k] && !this.editMode) continue;
      const res = r[k];
      const max = k === "favor" ? null : res.max;
      out.push({
        key: k, label: C.resources[k].label, abbr: C.resources[k].abbr, value: res.value, max, min: res.min,
        pct: max ? Math.clamp(Math.round((res.value / max) * 100), 0, 100) : 100, cls: k, tooltip: sys.breakdown?.[k] ?? "",
        die: k === "influence" ? res.die : null, burn: k === "mana" ? res.burn + res.permBurn : 0, committed: k === "spellpower" ? res.committed : 0
      });
    }
    out.push({ key: "fatigue", label: "Fatigue", abbr: "FTG", value: r.fatigue.value, max: r.fatigue.max, pct: r.fatigue.max ? Math.clamp(Math.round((r.fatigue.value / r.fatigue.max) * 100), 0, 100) : 0, cls: "fatigue", tooltip: "Fatigue above max HP causes unconsciousness" });
    out.push({ key: "exhaustion", label: "Exhaustion", abbr: "EXH", value: r.exhaustion.value, max: null, pct: 0, cls: "exhaustion", tooltip: "Exhaustion reduces maximum Hit-Points" });
    return out;
  }

  #prepareItems(context) {
    const C = CONFIG.TOTT;
    const items = [...this.actor.items].sort((a, b) => (a.sort || 0) - (b.sort || 0));
    const by = (t) => items.filter(i => i.type === t);
    const row = (i) => ({
      id: i.id, uuid: i.uuid, name: i.name, img: i.img, type: i.type, system: i.system,
      granted: !!i.getFlag("tott", "sourceId"), sourceName: this.actor.items.get(i.getFlag("tott", "sourceId"))?.name ?? "",
      equipped: i.system.location === "equipped", locationLabel: C.itemLocations[i.system.location] ?? "",
      uses: i.system.uses?.max ? `${i.system.uses.value}/${i.system.uses.max}` : "",
      subtitle: this.#itemSubtitle(i)
    });
    context.race = by("race")[0] ? row(by("race")[0]) : null;
    context.classes = by("class").map(row);
    context.backgrounds = by("background").map(row);
    context.professions = by("profession").map(row);
    context.factions = by("faction").map(row);
    context.weapons = by("weapon").map(row);
    context.armor = by("armor").map(row);
    context.equipment = by("equipment").map(row);
    context.inventory = [
      { key: "weapon", label: "TYPES.Item.weapon", items: context.weapons },
      { key: "armor", label: "TYPES.Item.armor", items: context.armor },
      { key: "equipment", label: "TYPES.Item.equipment", items: context.equipment }
    ];
    context.equippedWeapons = context.weapons.filter(w => w.equipped);
    context.equippedArmor = context.armor.filter(w => w.equipped);
    const features = by("feature").map(row);
    context.featureGroups = Object.entries(C.featureTypes).map(([k, label]) => ({ key: k, label, items: features.filter(f => f.system.featureType === k) })).filter(g => g.items.length);
    context.features = features;
    context.maneuvers = by("maneuver").map(row);
    context.abilities = by("ability").map(row);
    const spells = by("spell").map(row);
    context.spellGroups = Object.entries(C.spellTypes).map(([k, label]) => {
      const list = spells.filter(s => s.system.spellType === k);
      const levels = [...new Set(list.map(s => s.system.level))].sort((a, b) => a - b).map(l => ({ level: l, label: C.spellLevels[l], spells: list.filter(s => s.system.level === l) }));
      return { key: k, label, levels, count: list.length };
    }).filter(g => g.count);
    context.spells = spells;
    context.usable = [...context.equippedWeapons, ...context.maneuvers, ...context.abilities.filter(a => a.system.classification !== "passive"), ...spells.filter(s => s.system.spellType !== "eldritch" || s.system.prepared)];
  }

  #itemSubtitle(i) {
    const C = CONFIG.TOTT;
    const s = i.system;
    switch (i.type) {
      case "weapon": return [s.damageLabel, `Crit ${s.critLabel}`, C.weaponHands[s.hands]].filter(Boolean).join(" · ");
      case "armor": return [C.armorCategories[s.category], s.ac ? `AC ${s.ac}` : null, s.dp ? `DP ${s.dp}` : null, s.cp ? `CP ${s.cp}` : null].filter(Boolean).join(" · ");
      case "spell": return [C.spellTypes[s.spellType], s.levelLabel, s.componentLabel].filter(Boolean).join(" · ");
      case "maneuver": return [C.maneuverSchools[s.school], `${s.staminaCost} STA`].join(" · ");
      case "class": return s.summary;
      case "race": return s.summary;
      case "feature": return C.featureTypes[s.featureType] ?? "";
      case "ability": return [C.abilityClassifications[s.classification], C.activationTypes[s.activation?.type]].filter(Boolean).join(" · ");
      case "equipment": return C.equipmentTypes[s.equipmentType] ?? "";
      case "faction": return s.rankName;
    }
    return "";
  }

  #prepareEffects() {
    const cats = { temporary: [], passive: [], inactive: [] };
    for (const e of this.actor.allApplicableEffects()) {
      const d = { id: e.id, uuid: e.uuid, name: e.name, img: e.img, disabled: e.disabled, suppressed: e.isSuppressed, source: e.parent === this.actor ? "" : e.parent?.name, parentId: e.parent === this.actor ? "" : e.parent?.id };
      if (e.disabled || e.isSuppressed) cats.inactive.push(d);
      else if (e.isTemporary) cats.temporary.push(d);
      else cats.passive.push(d);
    }
    return cats;
  }

  async #prepareCharacter(context) {
    const actor = this.actor;
    const sys = actor.system;
    const C = CONFIG.TOTT;
    context.xp = sys.details.xp;
    context.resourceInvest = Object.entries(C.resourceInvestment).map(([k, r]) => ({
      key: k, label: r.label, tier: sys.invest[k] || 0, next: r.tiers[sys.invest[k] || 0] ?? null, cost: actor.advancementCost("resource", k),
      tiers: r.tiers.map((t, i) => ({ value: t, owned: i < (sys.invest[k] || 0) }))
    }));
    context.classAdvance = context.classes.map(c => ({ ...c, cost: actor.advancementCost("classLevel", c.id), canLevel: c.system.levels < c.system.maxLevel }));
    context.history = (sys.history ?? []).map((h, i) => ({ ...h, index: i })).reverse();
    context.mountsLinked = (await Promise.all((sys.mounts ?? []).map(u => fromUuid(u)))).filter(Boolean).map(a => ({ uuid: a.uuid, name: a.name, img: a.img, hp: a.system.resources?.hp }));
    context.propertiesLinked = (await Promise.all((sys.properties ?? []).map(u => fromUuid(u)))).filter(Boolean).map(a => ({ uuid: a.uuid, name: a.name, img: a.img, type: C.structureTypes[a.system.structureType] }));
    context.lifeStages = Object.fromEntries(C.lifeStages.map(k => [k, C.lifeStageLabels[k]]));
    context.relationshipTypes = C.relationshipTypes;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    // Inline item fields (quantity, uses…) edit the embedded item directly.
    this.element.addEventListener("change", async ev => {
      const el = ev.target.closest?.("[data-item-field]");
      if (!el) return;
      ev.stopPropagation();
      const item = this.actor.items.get(el.closest("[data-item-id]")?.dataset.itemId);
      if (!item) return;
      const value = el.type === "checkbox" ? el.checked : (el.type === "number" ? Number(el.value) : el.value);
      await item.update({ [el.dataset.itemField]: value });
    }, true);
    new foundry.applications.ux.ContextMenu.implementation(this.element, "[data-item-id].item-row", this.#itemContextOptions(), { jQuery: false, fixed: true });
  }

  #itemContextOptions() {
    const get = (li) => this.actor.items.get(li.dataset.itemId);
    return [
      { name: "TOTT.Item.Use", icon: '<i class="fa-solid fa-dice-d20"></i>', callback: li => get(li)?.use() },
      { name: "TOTT.Item.Edit", icon: '<i class="fa-solid fa-pen"></i>', callback: li => get(li)?.sheet.render(true) },
      { name: "TOTT.Item.Chat", icon: '<i class="fa-solid fa-comment"></i>', callback: li => get(li)?.toChat() },
      { name: "TOTT.Item.Duplicate", icon: '<i class="fa-solid fa-copy"></i>', condition: () => this.isEditable, callback: li => get(li)?.clone({ name: `${get(li).name} (Copy)` }, { save: true }) },
      { name: "TOTT.Item.Delete", icon: '<i class="fa-solid fa-trash"></i>', condition: () => this.isEditable, callback: li => this.#deleteItem(get(li)) }
    ];
  }

  /** Arrays submitted from the form arrive as numeric-keyed objects. */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    fixArrays(data, this.actor.toObject());
    return data;
  }

  /* -------------------------------------------- */
  /*  Drag & Drop                                 */
  /* -------------------------------------------- */

  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null;
    if (this.actor.uuid === item.parent?.uuid) return super._onDropItem?.(event, item) ?? null;
    const actor = this.actor;
    const allowed = this.constructor.ALLOWED_ITEMS;
    if (allowed && !allowed.includes(item.type)) {
      ui.notifications.warn(game.i18n.format("TOTT.Warn.ItemNotAllowed", { type: game.i18n.localize(CONFIG.Item.typeLabels[item.type]) }));
      return null;
    }
    // Race: replace existing.
    if (item.type === "race") {
      const existing = actor.items.find(i => i.type === "race");
      if (existing) {
        const ok = await DialogV2.confirm({ window: { title: game.i18n.localize("TOTT.Race.Replace") }, content: `<p>${game.i18n.format("TOTT.Race.ReplaceText", { old: existing.name, new: item.name })}</p>` });
        if (!ok) return null;
        await existing.delete();
      }
    }
    // Class already present: level up instead.
    if (item.type === "class") {
      const same = actor.items.find(i => i.type === "class" && (i.name === item.name || (item.system.identifier && i.system.identifier === item.system.identifier)));
      if (same) {
        if (actor.type === "character" && !game.user.isGM) return actor.purchaseAdvancement("classLevel", same.id);
        return same.levelUp();
      }
    }
    const data = item.toObject();
    if (CONFIG.TOTT.physicalTypes.includes(item.type)) data.system.location = "carried";
    if (item.type === "class" && actor.type === "character") { data.system.levels = 1; data.system.hpRolls = []; }
    // Stack identical physical items.
    if (CONFIG.TOTT.physicalTypes.includes(item.type)) {
      const stack = actor.items.find(i => i.type === item.type && i.name === item.name && i.system.location !== "equipped" && i.getFlag("core", "sourceId") === item.uuid);
      if (stack && item.type === "equipment") return stack.update({ "system.quantity": stack.system.quantity + (data.system.quantity || 1) });
    }
    return Item.implementation.create(data, { parent: actor });
  }

  async _onDropActor(event, dropped) {
    if (!this.actor.isOwner || this.actor.type !== "character") return null;
    if (dropped.type === "mount") {
      const list = new Set(this.actor.system.mounts);
      list.add(dropped.uuid);
      return this.actor.update({ "system.mounts": [...list] });
    }
    if (dropped.type === "structure") {
      const list = new Set(this.actor.system.properties);
      list.add(dropped.uuid);
      return this.actor.update({ "system.properties": [...list] });
    }
    // Relationship with another character/NPC.
    const rel = foundry.utils.deepClone(this.actor.system.relationships);
    if (!rel.some(r => r.uuid === dropped.uuid)) rel.push({ name: dropped.name, uuid: dropped.uuid, type: "contact", attitude: 0, notes: "" });
    return this.actor.update({ "system.relationships": rel });
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  #item(target) {
    const id = target.closest("[data-item-id]")?.dataset.itemId;
    return this.actor.items.get(id);
  }

  async #deleteItem(item) {
    if (!item) return;
    const children = this.actor.grantedBy(item.id);
    const extra = children.length ? `<p>${game.i18n.format("TOTT.Item.DeleteChildren", { n: children.length })}</p><ul>${children.map(c => `<li>${c.name}</li>`).join("")}</ul>` : "";
    const ok = await DialogV2.confirm({ window: { title: `${game.i18n.localize("TOTT.Item.Delete")}: ${item.name}` }, content: `<p>${game.i18n.localize("TOTT.Item.DeleteConfirm")}</p>${extra}` });
    if (ok) await item.delete();
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onTab(event, target) {
    this.tabGroups.primary = target.dataset.tab;
    this.changeTab?.(target.dataset.tab, "primary", { force: true });
    this.render();
  }

  static async #onRoll(event, target) {
    const { rollType, key, sub } = target.dataset;
    const a = this.actor;
    switch (rollType) {
      case "attribute": return a.rollAttribute(key, { event });
      case "save": return a.rollSave(key, { event });
      case "under": return a.rollUnder(key, { event });
      case "skill": return a.rollSkill(key, { event });
      case "subskill": return a.rollSkill(key, { subSkill: sub, event });
      case "hitDie": return a.rollHitDie(Number(key) || null);
      case "initiative": return a.rollInitiative({ createCombatants: true, rerollInitiative: true });
      case "success": return a.rollSuccess(Number(key) || 1, { event });
      case "influence": {
        const die = a.system.resources.influence.die;
        if (!die) return ui.notifications.warn(game.i18n.format("TOTT.Warn.NotEnough", { resource: "Influence" }));
        return performRoll({ actor: a, parts: [die], rollType: "generic", isD20: false, skipDialog: !event.ctrlKey, title: game.i18n.localize("TOTT.Resource.InfluenceDie") });
      }
      case "formula": return performRoll({ actor: a, parts: [key], rollType: "generic", title: target.dataset.label ?? key, event });
    }
  }

  static #onItemUse(event, target) { return this.#item(target)?.use({ event }); }
  static #onItemEdit(event, target) { return this.#item(target)?.sheet.render(true); }
  static #onItemChat(event, target) { return this.#item(target)?.toChat(); }
  static #onItemDamage(event, target) { return this.#item(target)?.rollDamage({ event, critical: target.dataset.critical === "true" }); }
  static #onItemDelete(event, target) { return this.#deleteItem(this.#item(target)); }
  static #onItemPrepare(event, target) { return this.#item(target)?.togglePrepared(); }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const data = { name: game.i18n.format("TOTT.Item.New", { type: game.i18n.localize(CONFIG.Item.typeLabels[type]) }), type, system: {} };
    if (target.dataset.subtype) foundry.utils.setProperty(data.system, target.dataset.subfield, target.dataset.subtype);
    const [item] = await this.actor.createEmbeddedDocuments("Item", [data]);
    item?.sheet.render(true);
  }

  static async #onItemLocation(event, target) {
    const item = this.#item(target);
    if (!item) return;
    const order = ["carried", "equipped", "stored"];
    const next = target.dataset.location ?? order[(order.indexOf(item.system.location) + 1) % order.length];
    return item.update({ "system.location": next });
  }

  static async #onItemQuantity(event, target) {
    const item = this.#item(target);
    if (!item) return;
    const delta = Number(target.dataset.delta) || 0;
    return item.update({ "system.quantity": Math.max(0, item.system.quantity + delta) });
  }

  static #onToggleCondition(event, target) {
    return this.actor.toggleStatusEffect(target.dataset.condition);
  }

  static async #onEffectCreate(event, target) {
    const [e] = await this.actor.createEmbeddedDocuments("ActiveEffect", [{ name: game.i18n.localize("TOTT.Effect.New"), img: "icons/svg/aura.svg", origin: this.actor.uuid, disabled: target.dataset.category === "inactive" }]);
    e?.sheet.render(true);
  }

  #effect(target) {
    const li = target.closest("[data-effect-id]");
    const parent = li.dataset.parentId ? this.actor.items.get(li.dataset.parentId) : this.actor;
    return parent?.effects.get(li.dataset.effectId);
  }
  static #onEffectEdit(event, target) { return this.#effect(target)?.sheet.render(true); }
  static #onEffectDelete(event, target) { return this.#effect(target)?.deleteDialog?.() ?? this.#effect(target)?.delete(); }
  static #onEffectToggle(event, target) { const e = this.#effect(target); return e?.update({ disabled: !e.disabled }); }

  static #onRest(event, target) {
    const a = this.actor;
    switch (target.dataset.rest) {
      case "short": return a.shortRest();
      case "long": return a.longRest();
      case "extended": return a.extendedRest();
      case "combat": return a.combatRecovery();
    }
  }

  static async #onPurchase(event, target) {
    const { kind, key } = target.dataset;
    const cost = this.actor.advancementCost(kind, key);
    const ok = event.shiftKey || await DialogV2.confirm({ window: { title: game.i18n.localize("TOTT.Advancement.Purchase") }, content: `<p>${game.i18n.format("TOTT.Advancement.Confirm", { cost, available: this.actor.system.details.xp.available })}</p>` });
    if (ok) return this.actor.purchaseAdvancement(kind, key);
  }

  static async #onReverse(event, target) {
    const ok = await DialogV2.confirm({ window: { title: game.i18n.localize("TOTT.Advancement.Reverse") }, content: `<p>${game.i18n.localize("TOTT.Advancement.ReverseConfirm")}</p>` });
    if (ok) return this.actor.reverseAdvancement(Number(target.dataset.index));
  }

  /** Add a sub-skill to a category: buy with XP (characters) or add freely (GM / NPCs / edit mode). */
  static async #onAddSubSkill(event, target) {
    const cat = target.dataset.key;
    const C = CONFIG.TOTT;
    const actor = this.actor;
    const known = new Set(actor.system.skills[cat].list.map(s => s.name.toLowerCase()));
    const options = (C.subSkills[cat] ?? []).filter(([n]) => !known.has(n.toLowerCase())).map(([n, attrs]) => `<option value="${n}">${n} (${attrs.map(a => C.primaryAttributes[a]?.abbr ?? a).join("/")})</option>`).join("");
    const attrOpts = Object.entries(C.primaryAttributes).map(([k, a]) => `<option value="${k}">${a.label}</option>`).join("");
    const isPurchase = actor.type === "character" && !this.editMode;
    const cost = actor.type === "character" ? actor.advancementCost("subSkill", cat) : 0;
    const result = await DialogV2.prompt({
      window: { title: `${C.skillCategories[cat]}: ${game.i18n.localize("TOTT.Skill.Add")}` },
      content: `<div class="form-group"><label>${game.i18n.localize("TOTT.Skill.Choose")}</label><select name="name"><option value="">—</option>${options}</select></div>
        <div class="form-group"><label>${game.i18n.localize("TOTT.Skill.Custom")}</label><input type="text" name="custom"></div>
        <div class="form-group"><label>${game.i18n.localize("TOTT.Skill.Attribute")}</label><select name="attr"><option value="">${game.i18n.localize("TOTT.Skill.Default")}</option>${attrOpts}</select></div>
        ${isPurchase ? `<p class="hint">${game.i18n.format("TOTT.Advancement.Cost", { cost, available: actor.system.details.xp.available })}</p>` : ""}`,
      ok: { label: game.i18n.localize(isPurchase ? "TOTT.Advancement.Purchase" : "TOTT.Skill.Add"), callback: (ev, btn) => ({ name: btn.form.elements.custom.value.trim() || btn.form.elements.name.value, attr: btn.form.elements.attr.value }) },
      rejectClose: false
    });
    if (!result?.name) return;
    if (isPurchase) return actor.purchaseAdvancement("subSkill", cat, { name: result.name, attr: result.attr });
    const def = (C.subSkills[cat] ?? []).find(([n]) => n === result.name);
    const list = [...actor.system.skills[cat].list, { name: result.name, attr: result.attr || def?.[1]?.[0] || "", source: "manual" }];
    return actor.update({ [`system.skills.${cat}.list`]: list });
  }

  static async #onRemoveSubSkill(event, target) {
    const cat = target.dataset.key;
    const idx = Number(target.dataset.index);
    const list = this.actor.system.skills[cat].list.filter((_, i) => i !== idx);
    return this.actor.update({ [`system.skills.${cat}.list`]: list });
  }

  static async #onGenerateAttributes() {
    const { default: AttributeGenerator } = await import("../apps/attribute-generator.mjs");
    return new AttributeGenerator({ actor: this.actor }).render({ force: true });
  }

  /** Increment/decrement a numeric path. */
  static async #onAdjust(event, target) {
    const path = target.dataset.path;
    const delta = Number(target.dataset.delta) * (event.shiftKey ? 5 : 1);
    const current = Number(foundry.utils.getProperty(this.actor, path)) || 0;
    let next = current + delta;
    if (target.dataset.min !== undefined) next = Math.max(Number(target.dataset.min), next);
    if (target.dataset.max !== undefined && target.dataset.max !== "") next = Math.min(Number(target.dataset.max), next);
    return this.actor.update({ [path]: next });
  }

  static async #onActionPip(event, target) {
    const key = target.dataset.key;
    const i = Number(target.dataset.index);
    const cur = this.actor.system.actions[key].value;
    return this.actor.update({ [`system.actions.${key}.value`]: i < cur ? i : i + 1 });
  }

  static async #onArrayAdd(event, target) {
    const path = target.dataset.path;
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(this.actor.toObject(), path) ?? []);
    arr.push(target.dataset.default ? JSON.parse(target.dataset.default) : {});
    return this.actor.update({ [path]: arr });
  }

  static async #onArrayRemove(event, target) {
    const path = target.dataset.path;
    const idx = Number(target.dataset.index);
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(this.actor.toObject(), path) ?? []);
    arr.splice(idx, 1);
    return this.actor.update({ [path]: arr });
  }

  static async #onOpenLinked(event, target) {
    const doc = await fromUuid(target.dataset.uuid);
    return doc?.sheet?.render(true);
  }

  static async #onUnlink(event, target) {
    const path = target.dataset.path;
    const list = (foundry.utils.getProperty(this.actor.system, path) ?? []).filter(u => u !== target.dataset.uuid);
    return this.actor.update({ [`system.${path}`]: list });
  }

  static async #onAwardXP() {
    if (!game.user.isGM) return;
    const result = await DialogV2.prompt({
      window: { title: game.i18n.localize("TOTT.XP.Award") },
      content: `<div class="form-group"><label>${game.i18n.localize("TOTT.XP.Amount")}</label><input type="number" name="amount" value="100" autofocus></div>
        <div class="form-group"><label>${game.i18n.localize("TOTT.XP.Pending")}</label><input type="checkbox" name="pending" checked></div>`,
      ok: { callback: (ev, btn) => ({ amount: Number(btn.form.elements.amount.value) || 0, pending: btn.form.elements.pending.checked }) },
      rejectClose: false
    });
    if (result?.amount) return this.actor.awardXP(result.amount, { pending: result.pending });
  }

  static #onToggleEdit() {
    this.editMode = !this.editMode;
    this.render();
  }

  static #onCollapse(event, target) {
    const k = target.dataset.key;
    if (this.collapsed.has(k)) this.collapsed.delete(k); else this.collapsed.add(k);
    target.closest(".collapsible")?.classList.toggle("collapsed");
  }
}

/* -------------------------------------------- */
/*  Character                                   */
/* -------------------------------------------- */

export class TotTCharacterSheet extends TotTActorSheet {
  static DEFAULT_OPTIONS = { classes: ["character"] };
  static TAB_LIST = [
    { id: "overview", icon: "fa-solid fa-house", label: "TOTT.Tab.Overview" },
    { id: "attributes", icon: "fa-solid fa-dumbbell", label: "TOTT.Tab.Attributes" },
    { id: "combat", icon: "fa-solid fa-shield-halved", label: "TOTT.Tab.Combat" },
    { id: "skills", icon: "fa-solid fa-list-check", label: "TOTT.Tab.Skills" },
    { id: "powers", icon: "fa-solid fa-wand-sparkles", label: "TOTT.Tab.Powers" },
    { id: "equipment", icon: "fa-solid fa-sack", label: "TOTT.Tab.Equipment" },
    { id: "character", icon: "fa-solid fa-id-card", label: "TOTT.Tab.Character" },
    { id: "roleplay", icon: "fa-solid fa-masks-theater", label: "TOTT.Tab.Roleplay" },
    { id: "advancement", icon: "fa-solid fa-arrow-trend-up", label: "TOTT.Tab.Advancement" },
    { id: "effects", icon: "fa-solid fa-bolt", label: "TOTT.Tab.Effects" }
  ];
  static PARTS = {
    header: { template: `${T}/parts/header.hbs` },
    tabs: { template: `${T}/parts/tabs.hbs` },
    overview: { template: `${T}/parts/overview.hbs`, scrollable: [""] },
    attributes: { template: `${T}/parts/attributes.hbs`, scrollable: [""] },
    combat: { template: `${T}/parts/combat.hbs`, scrollable: [""] },
    skills: { template: `${T}/parts/skills.hbs`, scrollable: [""] },
    powers: { template: `${T}/parts/powers.hbs`, scrollable: [""] },
    equipment: { template: `${T}/parts/equipment.hbs`, scrollable: [""] },
    character: { template: `${T}/parts/character.hbs`, scrollable: [""] },
    roleplay: { template: `${T}/parts/roleplay.hbs`, scrollable: [""] },
    advancement: { template: `${T}/parts/advancement.hbs`, scrollable: [""] },
    effects: { template: `${T}/parts/effects.hbs`, scrollable: [""] }
  };
}

/* -------------------------------------------- */
/*  NPC                                         */
/* -------------------------------------------- */

export class TotTNPCSheet extends TotTActorSheet {
  static DEFAULT_OPTIONS = { classes: ["npc"], position: { width: 800, height: 780 } };
  static TAB_LIST = [
    { id: "npc", icon: "fa-solid fa-skull", label: "TOTT.Tab.Main" },
    { id: "attributes", icon: "fa-solid fa-dumbbell", label: "TOTT.Tab.Attributes" },
    { id: "combat", icon: "fa-solid fa-shield-halved", label: "TOTT.Tab.Combat" },
    { id: "skills", icon: "fa-solid fa-list-check", label: "TOTT.Tab.Skills" },
    { id: "powers", icon: "fa-solid fa-wand-sparkles", label: "TOTT.Tab.Powers" },
    { id: "equipment", icon: "fa-solid fa-sack", label: "TOTT.Tab.Equipment" },
    { id: "effects", icon: "fa-solid fa-bolt", label: "TOTT.Tab.Effects" }
  ];
  static PARTS = {
    header: { template: `${T}/parts/header.hbs` },
    tabs: { template: `${T}/parts/tabs.hbs` },
    npc: { template: `${T}/parts/npc.hbs`, scrollable: [""] },
    attributes: { template: `${T}/parts/attributes.hbs`, scrollable: [""] },
    combat: { template: `${T}/parts/combat.hbs`, scrollable: [""] },
    skills: { template: `${T}/parts/skills.hbs`, scrollable: [""] },
    powers: { template: `${T}/parts/powers.hbs`, scrollable: [""] },
    equipment: { template: `${T}/parts/equipment.hbs`, scrollable: [""] },
    effects: { template: `${T}/parts/effects.hbs`, scrollable: [""] }
  };
}

/* -------------------------------------------- */
/*  Mount                                       */
/* -------------------------------------------- */

export class TotTMountSheet extends TotTActorSheet {
  static DEFAULT_OPTIONS = { classes: ["mount"], position: { width: 780, height: 760 } };
  static ALLOWED_ITEMS = ["weapon", "armor", "equipment", "feature", "ability", "maneuver", "race"];
  static TAB_LIST = [
    { id: "mount", icon: "fa-solid fa-horse", label: "TOTT.Tab.Main" },
    { id: "attributes", icon: "fa-solid fa-dumbbell", label: "TOTT.Tab.Attributes" },
    { id: "combat", icon: "fa-solid fa-shield-halved", label: "TOTT.Tab.Combat" },
    { id: "equipment", icon: "fa-solid fa-sack", label: "TOTT.Tab.Equipment" },
    { id: "effects", icon: "fa-solid fa-bolt", label: "TOTT.Tab.Effects" }
  ];
  static PARTS = {
    header: { template: `${T}/parts/header.hbs` },
    tabs: { template: `${T}/parts/tabs.hbs` },
    mount: { template: `${T}/parts/mount.hbs`, scrollable: [""] },
    attributes: { template: `${T}/parts/attributes.hbs`, scrollable: [""] },
    combat: { template: `${T}/parts/combat.hbs`, scrollable: [""] },
    equipment: { template: `${T}/parts/equipment.hbs`, scrollable: [""] },
    effects: { template: `${T}/parts/effects.hbs`, scrollable: [""] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.riders = (await Promise.all((this.actor.system.mount.riders ?? []).map(u => fromUuid(u)))).filter(Boolean).map(a => ({ uuid: a.uuid, name: a.name, img: a.img }));
    return context;
  }

  async _onDropActor(event, dropped) {
    if (!this.actor.isOwner || !["character", "npc"].includes(dropped.type)) return null;
    const riders = new Set(this.actor.system.mount.riders);
    riders.add(dropped.uuid);
    return this.actor.update({ "system.mount.riders": [...riders] });
  }
}
