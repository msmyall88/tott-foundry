import { signed } from "../helpers/utils.mjs";
import { performRoll } from "../dice/rolls.mjs";
import { postInfoCard } from "../chat/cards.mjs";
import { TotTSheetMixin, plainText } from "./sheet-mixin.mjs";
import { skillInfo } from "../data/skill-info.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const TE = () => foundry.applications.ux.TextEditor.implementation;
const T = "systems/tott/templates/actor";
const L = (k) => game.i18n.localize(k);

/** Sort by level, then name. */
const byLevelName = (a, b) => (Number(a.system.level) || 0) - (Number(b.system.level) || 0) || a.name.localeCompare(b.name, game.i18n.lang);

/**
 * Shared ToTT creature sheet (Characters, NPCs, Mounts).
 * Every input saves only its own field (see TotTSheetMixin); the lock icon in the title bar toggles Edit Mode.
 */
export class TotTActorSheet extends TotTSheetMixin(HandlebarsApplicationMixin(ActorSheetV2)) {
  static DEFAULT_OPTIONS = {
    classes: ["tott", "sheet", "actor"],
    position: { width: 900, height: 880 },
    window: { resizable: true },
    actions: {
      tottTab: TotTActorSheet.#onTab,
      roll: TotTActorSheet.#onRoll,
      itemUse: TotTActorSheet.#onItemUse,
      itemEdit: TotTActorSheet.#onItemEdit,
      itemDelete: TotTActorSheet.#onItemDelete,
      itemCreate: TotTActorSheet.#onItemCreate,
      itemChat: TotTActorSheet.#onItemChat,
      itemLocation: TotTActorSheet.#onItemLocation,
      itemTakeOut: TotTActorSheet.#onItemTakeOut,
      itemQuantity: TotTActorSheet.#onItemQuantity,
      itemPrepare: TotTActorSheet.#onItemPrepare,
      itemDamage: TotTActorSheet.#onItemDamage,
      itemAttack: TotTActorSheet.#onItemAttack,
      itemFavorite: TotTActorSheet.#onItemFavorite,
      clearFaith: TotTActorSheet.#onClearFaith,
      itemUses: TotTActorSheet.#onItemUses,
      toggleCondition: TotTActorSheet.#onToggleCondition,
      conditionStack: TotTActorSheet.#onConditionStack,
      effectCreate: TotTActorSheet.#onEffectCreate,
      effectEdit: TotTActorSheet.#onEffectEdit,
      effectDelete: TotTActorSheet.#onEffectDelete,
      effectToggle: TotTActorSheet.#onEffectToggle,
      rest: TotTActorSheet.#onRest,
      purchase: TotTActorSheet.#onPurchase,
      purchaseLanguage: TotTActorSheet.#onPurchaseLanguage,
      purchaseFeat: TotTActorSheet.#onPurchaseFeat,
      reverse: TotTActorSheet.#onReverse,
      addSubSkill: TotTActorSheet.#onAddSubSkill,
      removeSubSkill: TotTActorSheet.#onRemoveSubSkill,
      generateAttributes: TotTActorSheet.#onGenerateAttributes,
      successDialog: TotTActorSheet.#onSuccessDialog,
      miscCard: TotTActorSheet.#onMiscCard,
      miscAdjust: TotTActorSheet.#onMiscAdjust,
      adjust: TotTActorSheet.#onAdjust,
      actionPip: TotTActorSheet.#onActionPip,
      arrayAdd: TotTActorSheet.#onArrayAdd,
      arrayRemove: TotTActorSheet.#onArrayRemove,
      openLinked: TotTActorSheet.#onOpenLinked,
      unlink: TotTActorSheet.#onUnlink,
      awardXP: TotTActorSheet.#onAwardXP,
      openBrowser: TotTActorSheet.#onOpenBrowser,
      collapse: TotTActorSheet.#onCollapse
    }
  };

  /** Tabs: subclasses override. */
  static TAB_LIST = [];

  tabGroups = { primary: this.constructor.TAB_LIST[0]?.id ?? "overview" };
  collapsed = new Set();

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const sys = actor.system;
    const C = CONFIG.TOTT;
    const isChar = actor.type === "character";
    const editMode = this.isEditMode;
    Object.assign(context, {
      actor, system: sys, source: actor.toObject().system, config: C, isGM: game.user.isGM, isCharacter: isChar,
      editable: this.isEditable, owner: actor.isOwner, editMode,
      cssClass: this.isEditable ? "editable" : "locked",
      ruleset: C.rulesets[game.settings.get("tott", "ruleset")] ?? "",
      tabs: this.#tabs(),
      art: C.art
    });

    /* Attributes */
    context.attributes = Object.entries(C.primaryAttributes).map(([k, cfg]) => ({
      key: k, ...cfg, ...sys.attributes[k], modLabel: signed(sys.attributes[k].mod), tooltip: sys.breakdown?.[k] ?? "",
      img: C.art.attributes[k], cost: isChar ? actor.advancementCost("attribute", k) : 0
    }));
    context.attributeGroups = Object.entries(C.attributeGroups).map(([g, label]) => ({ key: g, label, attributes: context.attributes.filter(a => a.group === g) }));
    context.compounds = Object.entries(C.compoundAttributes).map(([k, cfg]) => ({
      key: k, ...cfg, ...sys.compounds[k], modLabel: signed(sys.compounds[k].mod), img: C.art.attributes[k],
      tooltip: [sys.breakdown?.[k], cfg.save].filter(Boolean).join("<hr>")
    }));
    context.resources = this.#resources();

    /* Generation button: visible to GM and owner; the owner may use it once (a GM can reopen it). */
    const gen = sys.generation ?? { used: false, unlocked: false };
    // Shown until the character is finished in the creator; after that it is hidden unless a GM ticks Reopen.
    const finished = !!sys.details?.finalized;
    context.generation = {
      visible: isChar && (game.user.isGM || actor.isOwner) && (!finished || gen.unlocked),
      showReopen: isChar && game.user.isGM && finished,
      disabled: false,
      used: gen.used, unlocked: gen.unlocked
    };

    /* Action economy */
    context.actions = Object.entries(C.actionTypes).map(([k, cfg]) => {
      const max = sys.actionMax?.[k] ?? 0;
      const value = sys.actions[k].value;
      return {
        key: k, ...cfg, value, max, purchased: sys.actions[k].purchased || 0, bonus: sys.actions[k].bonus || 0,
        sources: (sys.actionSources?.[k] ?? []).join("<br>"), canBuy: C.actionPurchase.types.includes(k),
        pips: Array.from({ length: Math.max(max, value) }, (_, i) => ({ i, filled: i < value }))
      };
    });
    context.actionsBar = context.actions.filter(a => a.max > 0 || a.value > 0);

    /* Conditions */
    context.conditions = Object.entries(C.conditions).map(([id, c]) => {
      const auto = C.conditionAutomation(id);
      return {
        id, ...c, active: actor.statuses.has(id), stacks: c.stacks ? actor.getConditionStacks?.(id) ?? 0 : 0, automated: auto,
        tooltip: `<strong>${c.name}</strong><br>${c.desc ?? ""}${auto.length ? `<hr><strong>${L("TOTT.Condition.Automated")}:</strong> ${auto.join("; ")}` : ""}`,
        defense: sys.defenses.conditionFinal?.[id] ?? 0
      };
    });
    context.activeConditions = context.conditions.filter(c => c.active);
    context.schoolChoices = Object.fromEntries(Object.entries(C.spellSchools).map(([k, v]) => [k, v.label]));
    context.heavyLoads = Object.entries(C.heavyLoads).map(([k, cfg]) => ({ key: k, label: L(`TOTT.Weight.${k}`), value: sys.weights?.[`${k}Max`] ?? 0, tooltip: sys.breakdown?.[`${k}Max`] ?? cfg.note }));

    /* Skills */
    context.skills = Object.entries(C.skillCategories).map(([k, label]) => ({
      key: k, label, ...sys.skills[k], cost: isChar ? actor.advancementCost("subSkill", k) : 0,
      list: sys.skills[k].list.map((s, i) => {
        const info = skillInfo(s.name);
        const attrs = String(s.attr || "").split(",").map(a => a.trim()).filter(Boolean);
        const def = (C.subSkills[k] ?? []).find(([n]) => n.toLowerCase() === s.name.toLowerCase());
        const allAttrs = [...new Set([...attrs, ...(def?.[1] ?? [])])].filter(a => C.primaryAttributes[a]);
        return {
          ...s, index: i, attrLabel: allAttrs.map(a => C.primaryAttributes[a].abbr).join("/"),
          tooltip: [`<strong>${s.name}</strong>`, info?.desc, info?.uses ? `<em>${L("TOTT.Skill.Uses")}:</em> ${info.uses}` : null, s.source && s.source !== "manual" ? `<small>${L("TOTT.Skill.Source")}: ${s.source}</small>` : null].filter(Boolean).join("<br>")
        };
      }),
      tooltip: [`${label}: 1d20 + ${sys.skills[k].die ?? "—"}`, sys.skills[k].flat ? `${L("TOTT.Skill.Flat")} ${signed(sys.skills[k].flat)}` : null, `${L("TOTT.Combat.CritRatio")} ${sys.skills[k].critSuccess}–20 / 1–${sys.skills[k].critFailure}`].filter(Boolean).join("<br>"),
      collapsed: this.collapsed.has(`skill-${k}`)
    }));

    /* Proficiencies */
    context.weaponProfs = Object.entries(C.weaponCategories).map(([k, label]) => ({ key: k, label, rank: sys.proficiencies.weapons[k] || 0, die: sys.profDice?.weapons?.[k], cost: isChar ? actor.advancementCost("weaponProf", k) : 0 }));
    context.armorProfs = Object.entries(C.armorProficiencies).map(([k, label]) => ({
      key: k, label, rank: sys.proficiencies.armor[k] || 0, reduction: sys.profDice?.armorReduction?.[k] ?? 0,
      cost: isChar ? actor.advancementCost("armorProf", k) : 0
    }));

    /* Movement & senses */
    context.movement = Object.entries(C.movementTypes).map(([k, label]) => ({
      key: k, label, base: sys.movement[k].base, bonus: sys.movement[k].bonus, final: sys.movementFinal?.[k] ?? 0,
      tooltip: sys.breakdown?.movementTypes?.[k] ?? ""
    })).filter(m => m.final || m.base || editMode);
    context.senses = sys.sensesList ?? [];
    context.senseEdit = Object.entries(C.allSenses).map(([k, label]) => ({ key: k, label, value: context.source.senses?.[k] ?? 0, desc: C.senseDescriptions?.[k] ?? "", vision: k in C.senseKeys }));

    /* Resistances: two columns (damage types / conditions) with a state select. */
    const drStates = Object.entries(C.drStates).map(([v, label]) => ({ value: Number(v), label })).sort((a, b) => b.value - a.value);
    context.drStates = drStates;
    context.damageDefenses = Object.entries(C.damageTypes).filter(([k, v]) => !v.healing && k !== "ammo").map(([k, v]) => ({
      key: k, label: v.label, img: C.art.damage[k], value: Number(context.source.defenses.dr?.[k]) || 0,
      final: sys.defenses.drFinal?.[k] ?? 0, dp: Number(context.source.defenses.dpTypes?.[k]) || 0,
      stateLabel: C.drStates[String(Math.clamp(Math.round(sys.defenses.drFinal?.[k] ?? 0), -2, 2))]
    }));
    context.conditionDefenses = Object.entries(C.conditions).filter(([k]) => !["dead", "dying", "stable"].includes(k)).map(([k, c]) => ({
      key: k, label: c.name, img: c.img, value: Number(context.source.defenses.conditionDefenses?.[k]) || 0,
      final: sys.defenses.conditionFinal?.[k] ?? 0,
      stateLabel: C.drStates[String(Math.clamp(Math.round(sys.defenses.conditionFinal?.[k] ?? 0), -2, 2))]
    }));
    context.drList = sys.defenses.drList ?? [];
    context.conditionList = sys.defenses.conditionList ?? [];

    /* Currency */
    context.currencies = Object.entries(C.currencies).map(([k, c]) => ({
      key: k, label: c.label, abbr: c.abbr, value: sys.currency[k] || 0, img: C.art.currency[k],
      weight: Math.round((sys.currency[k] || 0) * c.weight * 1000) / 1000, tooltip: `${c.label}: ${c.weight} lb ${L("TOTT.Currency.PerCoin")}`
    }));
    context.coinWeight = sys.weights?.coins ?? 0;

    /* Misc box */
    context.misc = Object.entries(C.miscStats).map(([k, cfg]) => {
      const m = sys.misc?.[k] ?? {};
      const tbd = cfg.formula === null || m.value === null || m.value === undefined;
      const adjusted = (C.miscAdjust?.[k] ?? []).some(e => {
        const a = sys.miscMods?.[e.store];
        return a && (Number(a.bonus) || (a.override !== null && a.override !== undefined && a.override !== ""));
      });
      return { key: k, label: cfg.label, units: cfg.units, value: tbd ? null : m.value, tbd, formula: cfg.formula, adjusted, adjustable: !!C.miscAdjust?.[k],
        tooltip: [cfg.formula ? `<strong>${cfg.formula}</strong>` : `<strong>${L("TOTT.Misc.TBD")}</strong>`, m.tooltip].filter(Boolean).join("<hr>") };
    });

    this.#prepareItems(context);
    context.effects = this.#prepareEffects();
    context.enriched = {};
    for (const path of ["details.biography", "details.appearance", "details.personality", "details.notes", "mount.notes", "erp.notes"]) {
      const v = foundry.utils.getProperty(sys, path);
      if (typeof v === "string") context.enriched[path.split(".").pop()] = await TE().enrichHTML(v, { relativeTo: actor, secrets: actor.isOwner });
    }
    if (isChar) await this.#prepareCharacter(context);
    return context;
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    context.tab = context.tabs?.[partId];
    return context;
  }

  /** Which tabs are shown (the ERP tab only when the world setting is on). */
  _getTabList() {
    return this.constructor.TAB_LIST.filter(t => !t.setting || game.settings.get("tott", t.setting));
  }

  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    for (const t of this.constructor.TAB_LIST) if (t.setting && !game.settings.get("tott", t.setting)) delete parts[t.id];
    return parts;
  }

  #tabs() {
    const tabs = {};
    const list = this._getTabList();
    if (!list.some(t => t.id === this.tabGroups.primary)) this.tabGroups.primary = list[0]?.id;
    for (const t of list) {
      const active = this.tabGroups.primary === t.id;
      tabs[t.id] = { id: t.id, group: "primary", icon: t.icon, label: L(t.label), active, cssClass: active ? "active" : "" };
    }
    return tabs;
  }

  #resources() {
    const sys = this.actor.system;
    const C = CONFIG.TOTT;
    const r = sys.resources;
    const out = [{
      key: "hp", label: C.resources.hp.label, abbr: "HP", img: C.art.resources.hp, value: r.hp.value, max: r.hp.max, temp: r.hp.temp, pct: r.hp.pct, state: r.hp.state, cls: "hp",
      realMax: r.hp.exhaustion ? r.hp.realMax : null, exhaustPct: r.hp.exhaustPct ?? 0,
      tooltip: sys.breakdown?.hp ?? `Max = CON ${sys.attributes.con.score} + class rolls + purchased + bonus${r.exhaustion.value ? ` − Exhaustion ${r.exhaustion.value}` : ""}`
    }];
    for (const k of C.accessResources) {
      if (!sys.access?.[k] && !this.isEditMode) continue;
      const res = r[k];
      const max = k === "favor" ? null : res.max;
      out.push({
        key: k, label: C.resources[k].label, abbr: C.resources[k].abbr, img: C.art.resources[k], value: res.value, max, min: res.min,
        pct: max ? Math.clamp(Math.round((res.value / max) * 100), 0, 100) : 100, cls: k, tooltip: sys.breakdown?.[k] ?? "",
        die: k === "influence" ? res.die : null, burn: k === "mana" ? res.burn + res.permBurn : 0, committed: k === "spellpower" ? res.committed : 0
      });
    }
    out.push({ key: "fatigue", label: L("TOTT.Resource.Fatigue"), abbr: "FTG", value: r.fatigue.value, max: r.fatigue.max, pct: r.fatigue.max ? Math.clamp(Math.round((r.fatigue.value / r.fatigue.max) * 100), 0, 100) : 0, cls: "fatigue", tooltip: L("TOTT.Resource.FatigueHint") });
    // Exhaustion fills against the real maximum it eats into (death when it reaches it).
    out.push({ key: "exhaustion", label: L("TOTT.Resource.Exhaustion"), abbr: "EXH", value: r.exhaustion.value, max: null, pct: r.hp.exhaustPct ?? 0, cls: "exhaustion", tooltip: L("TOTT.Resource.ExhaustionHint") });
    return out;
  }

  /* -------------------------------------------- */
  /*  Items                                       */
  /* -------------------------------------------- */

  /** Description tooltip for an item row: quick notes + description text. */
  #itemTooltip(i) {
    const s = i.system;
    const desc = plainText(s.description, 420);
    const parts = [`<strong>${i.name}</strong>`];
    if (s.quickNotes) parts.push(`<em>${s.quickNotes}</em>`);
    if (desc) parts.push(desc);
    if (i.type === "maneuver") {
      const n = plainText(s.baseEffect, 200); const st = plainText(s.staminaEffect, 200);
      if (n) parts.push(`<strong>${L("TOTT.Maneuver.Normal")}:</strong> ${n}`);
      if (st) parts.push(`<strong>${L("TOTT.Maneuver.Stamina")}:</strong> ${st}`);
    }
    return parts.join("<br>");
  }

  #row(i) {
    const C = CONFIG.TOTT;
    const s = i.system;
    const isPhysical = C.physicalTypes.includes(i.type);
    const classes = [];
    if (s.location === "equipped") classes.push("equipped");
    if (s.damaged) classes.push("item-damaged");
    if (s.broken) classes.push("item-broken");
    if (s.disabled) classes.push("disabled");
    return {
      id: i.id, uuid: i.uuid, name: i.name, img: i.img, type: i.type, system: s,
      granted: !!i.getFlag("tott", "sourceId"), sourceName: this.actor.items.get(i.getFlag("tott", "sourceId"))?.name ?? "",
      equipped: s.location === "equipped", locationLabel: C.itemLocations[s.location] ?? "",
      uses: s.uses?.max ? { value: s.uses.value, max: s.uses.max } : null,
      note: s.quickNotes ?? "", tooltip: this.#itemTooltip(i),
      nameStyle: isPhysical && s.craftColor && s.craftLevel !== "common" ? `color: ${s.craftColor}` : "",
      craftLabel: isPhysical ? s.craftLabel : "",
      rowClass: classes.join(" "), physical: isPhysical,
      isContainer: i.type === "equipment" && s.equipmentType === "container",
      containerInfo: i.type === "equipment" && s.equipmentType === "container"
        ? game.i18n.format("TOTT.Container.Info", { n: s.contentsCount ?? 0, weight: s.contentsWeight ?? 0, capacity: s.capacity ? ` / ${s.capacity} lb` : "" }) : "",
      favorite: !!i.getFlag("tott", "favorite"), canFavorite: TotTActorSheet.FAVORITE_TYPES.includes(i.type),
      cells: this.#cells(i),
      subtitle: this.#itemSubtitle(i)
    };
  }

  /** Column cells per item type (5e: each list shows what that kind of item needs). */
  #cells(i) {
    const C = CONFIG.TOTT;
    const s = i.system;
    const act = (a) => a?.type && a.type !== "none" ? `${a.cost > 1 ? `${a.cost} ` : ""}${C.activationTypes[a.type] ?? a.type}` : "—";
    const cost = (c) => c?.resource && c.resource !== "none" ? `${c.amount} ${C.resources[c.resource]?.abbr ?? c.resource}` : "—";
    switch (i.type) {
      case "feature": return [
        { value: C.featureTypes[s.featureType] ?? "" },
        { value: s.activationMode === "passive" ? L("TOTT.Feature.Passive") : act(s.activation) }
      ];
      case "ability": return [
        { value: s.level || "—", cls: "num" },
        { value: C.abilityClassifications[s.classification] ?? "" },
        { value: act(s.activation) },
        { value: cost(s.cost) }
      ];
      case "maneuver": return [
        { value: s.level || "—", cls: "num" },
        { value: C.maneuverSchools[s.school] ?? s.school },
        { value: `${s.staminaCost}`, cls: "num", tooltip: L("TOTT.Maneuver.StaminaCost") },
        { value: act(s.activation) }
      ];
      case "spell": return [
        { value: s.levelLabel ?? s.level, cls: "num" },
        { value: [s.schoolLabel, s.subschoolLabel].filter(Boolean).join(" · "), img: C.art.schools[s.school] },
        { value: s.componentLabel || "—", tooltip: s.components?.materialText || "" },
        { value: act(s.activation) },
        { value: s.range?.value ? `${s.range.value} ${s.range.units}` : (C.rangeTypes?.[s.range?.type] ?? "—") }
      ];
      case "weapon": return [
        { value: s.damageLabel || "—" },
        { value: s.critLabel ?? "" },
        { value: C.weaponHands[s.hands] ?? "" },
        { value: s.final?.hpMax ? `${s.hpValue}/${s.final.hpMax}` : "—", cls: "num", tooltip: L("TOTT.Item.HP") }
      ];
      case "armor": return [
        { value: C.armorCategories[s.category] ?? "" },
        { value: s.slot === "set" || !s.slot ? "-" : (C.equipSlots[s.slot] ?? s.slot), cls: "slot" },
        { value: s.final?.ac ?? s.ac ?? 0, cls: "num" },
        { value: s.final?.dp ?? 0, cls: "num" },
        { value: s.final?.hpMax ? `${s.hpValue}/${s.final.hpMax}` : "—", cls: "num" }
      ];
      case "equipment": case "material": return [
        { value: i.type === "material" ? (C.materialCategories[s.category] ?? "") : [C.equipmentTypes[s.equipmentType], C.equipmentSubtypes[s.equipmentType]?.[s.subtype]].filter(Boolean).join(" · ") },
        { value: `<input class="item-qty" type="number" value="${Number(s.quantity) || 0}" data-item-field="system.quantity" min="0">`, cls: "num", html: true },
        { value: Math.round((s.totalWeight ?? ((s.final?.weight ?? s.weight) * (s.quantity || 0))) * 100) / 100, cls: "num", tooltip: s.contentsWeight ? game.i18n.format("TOTT.Container.WeightTip", { own: Math.round(((s.final?.weight ?? s.weight) * (s.quantity || 0)) * 100) / 100, inside: s.contentsWeight }) : "" }
      ];
    }
    return [];
  }

  /** Item types that are actions and can be starred as favorites. */
  static FAVORITE_TYPES = ["weapon", "spell", "maneuver", "ability", "feature", "equipment"];

  /** Header labels for each list's extra columns. */
  static COLUMNS = {
    feature: ["TOTT.Column.Type", "TOTT.Column.Activation"],
    ability: ["TOTT.Column.Level", "TOTT.Column.Type", "TOTT.Column.Activation", "TOTT.Column.Cost"],
    maneuver: ["TOTT.Column.Level", "TOTT.Column.School", "TOTT.Column.Stamina", "TOTT.Column.Activation"],
    spell: ["TOTT.Column.Level", "TOTT.Column.School", "TOTT.Column.Components", "TOTT.Column.Activation", "TOTT.Column.Range"],
    weapon: ["TOTT.Column.Damage", "TOTT.Column.Crit", "TOTT.Column.Hands", "TOTT.Column.HP"],
    armor: ["TOTT.Column.Category", "TOTT.Column.Slot", "TOTT.Column.AC", "TOTT.Column.DP", "TOTT.Column.HP"],
    equipment: ["TOTT.Column.Type", "TOTT.Column.Qty", "TOTT.Column.Weight"],
    material: ["TOTT.Column.Category", "TOTT.Column.Qty", "TOTT.Column.Weight"]
  };

  /** A list block for the item-table partial. */
  #table(type, label, rows, extra = {}) {
    return {
      type, label, rows, create: this.isEditable, columns: (TotTActorSheet.COLUMNS[type] ?? []).map(l => L(l)),
      showUses: rows.some(r => r.uses), ...extra,
      get span() { return 4 + this.columns.length + (this.showUses ? 1 : 0); }
    };
  }

  #prepareItems(context) {
    const C = CONFIG.TOTT;
    const items = [...this.actor.items];
    const by = (t) => items.filter(i => i.type === t);
    const row = (i) => this.#row(i);
    const sortName = (a, b) => a.name.localeCompare(b.name, game.i18n.lang);
    context.race = by("race")[0] ? row(by("race")[0]) : null;
    context.classes = by("class").sort(sortName).map(row);
    context.backgrounds = by("background").map(row);
    context.professions = by("profession").map(row);
    context.factions = by("faction").map(row);
    // Containers: what is inside one is listed under it (in the Equipment list), indented, and not in its own list.
    const byId = new Map(items.map(i => [i.id, i]));
    const isContainer = (i) => i?.type === "equipment" && i.system?.equipmentType === "container";
    const holderOf = (i) => { const c = byId.get(i.system?.container); return isContainer(c) && c !== i ? c : null; };
    const inside = new Set(items.filter(i => C.physicalTypes.includes(i.type) && holderOf(i)).map(i => i.id));
    const withContents = (list, depth = 0) => list.flatMap(r => {
      const it = byId.get(r.id);
      if (!isContainer(it) || depth > 6) return [r];
      const kids = items.filter(i => inside.has(i.id) && i.system.container === it.id).sort(sortName)
        .map(i => { const k = row(i); return { ...k, contained: true, depth: depth + 1, indent: (depth + 1) * 14, rowClass: `${k.rowClass} in-container` }; });
      return [r, ...withContents(kids, depth + 1)];
    });
    const all = { weapon: by("weapon").sort(sortName).map(row), armor: by("armor").sort(sortName).map(row) };
    const weapons = all.weapon.filter(r => !inside.has(r.id));
    const armor = all.armor.filter(r => !inside.has(r.id));
    const equipment = withContents(by("equipment").filter(i => !inside.has(i.id)).sort(sortName).map(row));
    const materials = withContents(by("material").filter(i => !inside.has(i.id)).sort(sortName).map(row));
    context.weapons = weapons;
    context.armor = armor;
    // The Combat tab shows only what is equipped; the Inventory tab lists everything.
    context.weaponTable = this.#table("weapon", L("TOTT.Combat.Weapons"), weapons.filter(r => r.equipped), { weapon: true, emptyText: L("TOTT.Combat.NoneEquipped") });
    context.armorTable = this.#table("armor", L("TOTT.Combat.Armor"), armor.filter(r => r.equipped), { emptyText: L("TOTT.Combat.NoneEquipped") });
    context.inventory = [
      this.#table("weapon", L("TYPES.Item.weapon"), weapons),
      this.#table("armor", L("TYPES.Item.armor"), armor),
      this.#table("equipment", L("TYPES.Item.equipment"), equipment),
      this.#table("material", L("TYPES.Item.material"), materials)
    ];
    context.equippedWeapons = weapons.filter(w => w.equipped);

    const features = by("feature").sort(sortName).map(row);
    context.featureTables = Object.entries(C.featureTypes).map(([k, label]) => {
      const list = features.filter(f => f.system.featureType === k);
      return list.length ? this.#table("feature", label, list, { create: false }) : null;
    }).filter(Boolean);
    context.featureCount = features.length;
    const maneuvers = by("maneuver").sort(byLevelName).map(row);
    const abilities = by("ability").sort(byLevelName).map(row);
    const spells = by("spell").sort(byLevelName).map(row);
    context.abilityTable = this.#table("ability", L("TOTT.Powers.Abilities"), abilities);
    context.maneuverTable = this.#table("maneuver", L("TOTT.Powers.Maneuvers"), maneuvers);
    context.spellTables = Object.entries(C.spellTypes).map(([k, label]) => {
      const list = spells.filter(s => s.system.spellType === k);
      return list.length ? this.#table("spell", label, list, { create: false, eldritch: k === "eldritch" }) : null;
    }).filter(Boolean);
    context.spellCount = spells.length;
    // Favorite Actions: everything starred on the other tabs, in tab order.
    context.usable = [...weapons, ...equipment, ...maneuvers, ...abilities, ...features, ...spells].filter(r => r.favorite);
  }

  #itemSubtitle(i) {
    const C = CONFIG.TOTT;
    const s = i.system;
    switch (i.type) {
      case "weapon": return [s.damageLabel, `Crit ${s.critLabel}`, C.weaponHands[s.hands]].filter(Boolean).join(" · ");
      case "armor": return [C.armorCategories[s.category], s.final?.ac ? `AC ${s.final.ac}` : null, s.final?.dp ? `DP ${s.final.dp}` : null].filter(Boolean).join(" · ");
      case "spell": return [s.levelLabel, s.schoolLabel, s.componentLabel].filter(Boolean).join(" · ");
      case "maneuver": return [C.maneuverSchools[s.school], `${s.staminaCost} STA`].join(" · ");
      case "class": return s.summary;
      case "race": return s.summary;
      case "background": return C.backgroundCategories?.[s.category] ?? s.category ?? "";
      case "profession": return [C.professionCompetency[s.competency]?.label, s.dailyWage ? `${s.dailyWage} IP/day` : null].filter(Boolean).join(" · ");
      case "feature": return C.featureTypes[s.featureType] ?? "";
      case "ability": return [C.abilityClassifications[s.classification], C.activationTypes[s.activation?.type]].filter(Boolean).join(" · ");
      case "equipment": return [C.equipmentTypes[s.equipmentType], C.equipmentSubtypes[s.equipmentType]?.[s.subtype]].filter(Boolean).join(" · ");
      case "faction": return s.rankName;
    }
    return "";
  }

  #prepareEffects() {
    const C = CONFIG.TOTT;
    const cats = { conditions: [], temporary: [], passive: [], inactive: [] };
    for (const e of this.actor.allApplicableEffects()) {
      const cond = [...(e.statuses ?? [])].find(s => C.conditions[s]);
      if (cond && e.parent === this.actor && !e.changes?.length) {
        // Conditions: their mechanics are applied by the system, listed here.
        const stacks = C.conditions[cond].stacks ? this.actor.getConditionStacks(cond) : 0;
        cats.conditions.push({ id: e.id, uuid: e.uuid, name: stacks ? `${e.name} (${stacks})` : e.name, img: e.img, disabled: e.disabled, condition: cond,
          source: C.conditionAutomation(cond).join("; ") || L("TOTT.Condition.Narrative"), parentId: "" });
        continue;
      }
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
    context.actionAdvance = C.actionPurchase.types.map(k => {
      const purchased = sys.actions[k].purchased || 0;
      const limit = C.actionPurchase.limits?.[k];
      return { key: k, label: C.actionTypes[k].label, purchased, max: sys.actionMax?.[k] ?? 0, cost: C.actionPurchase.cost, limit, atLimit: limit !== undefined && purchased >= limit };
    });
    // Feats: owned feats, marked with their XP cost when bought on the Advancement tab.
    const boughtFeats = new Map((sys.history ?? []).filter(h => h.data?.kind === "feat" && !h.reversed && h.data.itemId).map(h => [h.data.itemId, h.cost]));
    context.ownedFeats = actor.items.filter(i => i.type === "feature" && i.system.featureType === "feat").sort((a, b) => a.name.localeCompare(b.name))
      .map(i => ({ ...this.#row(i), bought: boughtFeats.has(i.id), boughtCost: boughtFeats.get(i.id) ?? 0, xpCost: i.system.xpCost || 0 }));
    context.history = (sys.history ?? []).map((h, i) => ({ ...h, index: i })).reverse();
    context.mountsLinked = (await Promise.all((sys.mounts ?? []).map(u => fromUuid(u)))).filter(Boolean).map(a => ({ uuid: a.uuid, name: a.name, img: a.img, hp: a.system.resources?.hp }));
    context.propertiesLinked = (await Promise.all((sys.properties ?? []).map(u => fromUuid(u)))).filter(Boolean).map(a => ({ uuid: a.uuid, name: a.name, img: a.img, type: C.structureTypes[a.system.structureType] }));

    /* Character details */
    context.sexes = C.sexes;
    context.sexualities = C.sexualities;
    context.alignments = C.alignments;
    context.faith = sys.details.faith ?? {};
    context.lifeStageLabel = sys.lifeStageLabel ?? "";
    context.lifeStageDead = sys.lifeStage === "dead";
    try { context.birthdayInfo = this.actor.type === "character" ? game.tott?.calendar?.birthdayInfo(this.actor) ?? null : null; } catch { context.birthdayInfo = null; }
    context.sexRulesOn = game.settings.get("tott", "sexModifiers");

    /* Languages: native (race / background) are known; each other half costs XP (see TotTActor#languageCost). */
    const native = new Set(sys.languageInfo?.native ?? []);
    const spoken = new Set(sys.languages?.spoken ?? []);
    const written = new Set(sys.languages?.written ?? []);
    const priceLabel = (p) => p.free ? L("TOTT.Language.Free") : `${p.cost} XP`;
    context.languages = Object.entries(C.languages).map(([k, l]) => {
      const ps = actor.languageCost(k, "spoken");
      const pw = actor.languageCost(k, "written");
      return {
        key: k, label: l.label, speakers: l.speakers, native: native.has(k),
        spoken: native.has(k) || spoken.has(k), written: native.has(k) || written.has(k),
        boughtSpoken: spoken.has(k), boughtWritten: written.has(k),
        priceSpoken: priceLabel(ps), priceWritten: priceLabel(pw), freeSpoken: ps.free, freeWritten: pw.free
      };
    });
    context.knownLanguages = context.languages.filter(l => l.spoken || l.written);
    context.langFree = game.user.isGM && this.isEditMode;
    context.languageInfo = sys.languageInfo ?? { extraSpoken: 0, extraWritten: 0 };
    const lp = actor.languageCost("", "spoken");
    const rolled = (k) => sys.attributes[k]?.original ?? sys.attributes[k]?.base ?? 0;
    context.languagePricing = game.i18n.format("TOTT.Language.Pricing", { base: lp.base, wis: rolled("wis"), int: rolled("int"), half: Math.max(0, lp.base - C.languageCost.otherHalf) });
    context.freeLanguageSlots = {
      spoken: actor.languageCost("", "spoken").slotsLeft, written: actor.languageCost("", "written").slotsLeft
    };

    /* Fame and relationships (Chapter 15.9) */
    context.fame = Object.entries(C.fame).map(([k, f]) => ({ key: k, ...f, value: context.source.reputation?.[k] ?? 0 }));
    context.standings = Object.entries(C.standings).map(([v, s]) => ({ value: Number(v), label: `${Number(v) > 0 ? "+" : ""}${v} ${s.label}`, desc: s.desc })).sort((a, b) => b.value - a.value);
    context.relationships = (context.source.relationships ?? []).map((r, i) => ({
      ...r, index: i, standingDesc: C.standings[String(r.standing)]?.desc ?? "", isFaction: r.kind === "faction",
      img: r.img || (r.kind === "faction" ? "icons/svg/castle.svg" : "icons/svg/mystery-man.svg")
    }));
    context.relationshipTypes = C.relationshipTypes;
    context.erpEnabled = game.settings.get("tott", "erp");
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
    // Highlight a container row while an item is dragged over it.
    const clear = () => this.element.querySelectorAll("tr.is-container.drag-over").forEach(r => r.classList.remove("drag-over"));
    this.element.addEventListener("dragover", ev => {
      const row = ev.target.closest?.("tr.is-container");
      if (row && !row.classList.contains("drag-over")) { clear(); row.classList.add("drag-over"); }
      else if (!row) clear();
    });
    this.element.addEventListener("dragleave", ev => { if (!this.element.contains(ev.relatedTarget)) clear(); });
    this.element.addEventListener("drop", clear);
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

  /* -------------------------------------------- */
  /*  Drag & Drop                                 */
  /* -------------------------------------------- */

  /** The container item a drop landed on, if any. */
  #dropContainer(event, item) {
    const id = event?.target?.closest?.("[data-item-id]")?.dataset.itemId;
    const target = id ? this.actor.items.get(id) : null;
    if (!target || target.type !== "equipment" || target.system.equipmentType !== "container") return null;
    if (!CONFIG.TOTT.physicalTypes.includes(item.type) || target.id === item.id) return null;
    // A container cannot go inside something it holds.
    let c = target;
    for (let n = 0; c && n < 10; n++) { if (c.id === item.id) return null; c = this.actor.items.get(c.system.container); }
    return target;
  }

  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null;
    const container = this.#dropContainer(event, item);
    if (this.actor.uuid === item.parent?.uuid) {
      // Moving an owned item into a container, or out of one onto the list.
      if (container) return item.update({ "system.container": container.id, "system.location": container.system.location === "stored" ? "stored" : "carried" });
      if (item.system?.container && !event?.target?.closest?.(".in-container")) return item.update({ "system.container": "" });
      return super._onDropItem?.(event, item) ?? null;
    }
    const actor = this.actor;
    // A deity dropped on Faith (Character tab) becomes the character's faith.
    if (actor.type === "character" && event?.target?.closest?.('[data-drop="faith"]')) {
      if (item.type !== "faction") return ui.notifications.warn(L("TOTT.Character.FaithOnlyDeity"));
      return actor.update({ "system.details.faith": { uuid: item.uuid, name: item.name, img: item.system.holySymbolImg || item.img, domains: item.system.domains ?? "", pantheon: item.system.pantheon ?? "" } });
    }
    // Factions dropped on a character become relationships (Roleplay tab).
    if (item.type === "faction" && actor.type === "character") return this.#addRelationship(item, "faction");
    const allowed = this.constructor.ALLOWED_ITEMS;
    if (allowed && !allowed.includes(item.type)) {
      ui.notifications.warn(game.i18n.format("TOTT.Warn.ItemNotAllowed", { type: L(CONFIG.Item.typeLabels[item.type]) }));
      return null;
    }
    // Race: replace existing.
    if (item.type === "race") {
      const existing = actor.items.find(i => i.type === "race");
      if (existing) {
        const ok = await DialogV2.confirm({ window: { title: L("TOTT.Race.Replace") }, content: `<p>${game.i18n.format("TOTT.Race.ReplaceText", { old: existing.name, new: item.name })}</p>` });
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
    // Feats bought from a compendium by players go through the XP purchase.
    if (item.type === "feature" && item.system.featureType === "feat" && actor.type === "character" && !game.user.isGM && item.pack && item.system.xpCost) {
      return actor.purchaseAdvancement("feat", item.uuid);
    }
    const data = item.toObject();
    const C = CONFIG.TOTT;
    if (C.physicalTypes.includes(item.type)) {
      data.system.location = container?.system.location === "stored" ? "stored" : "carried";
      data.system.container = container?.id ?? "";
    }
    if (item.type === "class" && actor.type === "character") { data.system.levels = 1; data.system.hpRolls = []; }
    foundry.utils.setProperty(data, "_stats.compendiumSource", item.uuid);
    // Stack identical physical items.
    if (["equipment", "material"].includes(item.type)) {
      const stack = actor.items.find(i => i.type === item.type && i.name === item.name && i.system.location !== "equipped" && (i.system.container || "") === (data.system.container || "") && (i._stats?.compendiumSource === item.uuid || i.getFlag("core", "sourceId") === item.uuid));
      if (stack) return stack.update({ "system.quantity": stack.system.quantity + (data.system.quantity || 1) });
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
    return this.#addRelationship(dropped, "actor");
  }

  /** Link an actor or faction as a relationship with its own Standing and fame values. */
  async #addRelationship(doc, kind) {
    if (doc.uuid === this.actor.uuid) return null;
    const rel = foundry.utils.deepClone(this.actor.toObject().system.relationships ?? []);
    if (rel.some(r => r.uuid === doc.uuid)) return ui.notifications.info(game.i18n.format("TOTT.Relationships.Already", { name: doc.name }));
    rel.push({ name: doc.name, uuid: doc.uuid, img: doc.img, kind, type: kind === "faction" ? "ally" : "contact", standing: 0, notoriety: 0, renown: 0, reputation: 0, attitude: 0, notes: "" });
    this.tabGroups.primary = "roleplay";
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
    const ok = await DialogV2.confirm({ window: { title: `${L("TOTT.Item.Delete")}: ${item.name}` }, content: `<p>${L("TOTT.Item.DeleteConfirm")}</p>${extra}` });
    if (ok) await item.delete();
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onTab(event, target) {
    this.tabGroups.primary = target.dataset.tab;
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
      case "hitDie": return a.spendHitDice(Number(key) || null);
      case "initiative": return a.rollInitiative({ createCombatants: true, rerollInitiative: true });
      case "success": return a.successDialog();
      case "influence": {
        const die = a.system.resources.influence.die;
        if (!die) return ui.notifications.warn(game.i18n.format("TOTT.Warn.NotEnough", { resource: "Influence" }));
        return performRoll({ actor: a, parts: [die], rollType: "generic", isD20: false, skipDialog: !event.ctrlKey, title: L("TOTT.Resource.InfluenceDie") });
      }
      case "formula": return performRoll({ actor: a, parts: [key], rollType: "generic", title: target.dataset.label ?? key, event });
    }
  }

  static #onSuccessDialog() { return this.actor.successDialog(); }

  /** Post a Misc statistic to chat. */
  static #onMiscCard(event, target) {
    const k = target.dataset.key;
    const cfg = CONFIG.TOTT.miscStats[k];
    const m = this.actor.system.misc?.[k] ?? {};
    if (!cfg) return;
    const tbd = cfg.formula === null || m.value === null || m.value === undefined;
    const value = tbd ? L("TOTT.Misc.TBD") : `${m.value}${cfg.units ? ` ${cfg.units}` : ""}`;
    return postInfoCard({
      actor: this.actor, title: cfg.label, subtitle: value,
      description: `<p><strong>${L("TOTT.Misc.Formula")}:</strong> ${cfg.formula ?? L("TOTT.Misc.NoFormula")}</p>${m.tooltip ? `<p>${m.tooltip}</p>` : ""}<p class="hint">${cfg.source}</p>`
    });
  }

  /** Edit mode: raise, lower or replace a Miscellaneous statistic (each of its parts). */
  static async #onMiscAdjust(event, target) {
    event.stopPropagation();
    const k = target.dataset.key;
    const cfg = CONFIG.TOTT.miscStats[k];
    const parts = CONFIG.TOTT.miscAdjust?.[k];
    if (!cfg || !parts) return;
    const src = this.actor.toObject().system.miscMods ?? {};
    const esc = foundry.utils.escapeHTML ?? (v => v);
    const value = this.actor.system.misc?.[k]?.value;
    const rows = parts.map(e => {
      const a = src[e.store] ?? {};
      return `<tr><td>${esc(e.label)}${e.units ? ` <small>(${esc(e.units)})</small>` : ""}</td>
        <td><input type="number" step="any" name="${e.store}.bonus" value="${Number(a.bonus) || 0}"></td>
        <td><input type="number" step="any" name="${e.store}.override" value="${a.override ?? ""}" placeholder="—"></td></tr>`;
    }).join("");
    const result = await DialogV2.prompt({
      window: { title: `${cfg.label}: ${L("TOTT.Misc.Adjust")}`, icon: "fa-solid fa-sliders" },
      classes: ["tott", "tott-misc-adjust"],
      content: `<p class="hint">${L("TOTT.Misc.Current")}: <strong>${value ?? L("TOTT.Misc.TBD")}${cfg.units ? ` ${cfg.units}` : ""}</strong></p>
        <table class="misc-adjust-table"><thead><tr><th></th><th>${L("TOTT.Attr.Bonus")}</th><th>${L("TOTT.Attr.Override")}</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="hint">${L("TOTT.Misc.AdjustHint")}</p>`,
      ok: { label: L("TOTT.Misc.Apply"), callback: (ev, btn) => {
        const out = {};
        for (const e of parts) {
          const b = Number(btn.form.elements[`${e.store}.bonus`].value) || 0;
          const raw = btn.form.elements[`${e.store}.override`].value.trim();
          out[e.store] = { bonus: b, override: raw === "" || !Number.isFinite(Number(raw)) ? null : Number(raw) };
        }
        return out;
      } },
      rejectClose: false
    });
    if (!result) return;
    return this.actor.update(Object.fromEntries(Object.entries(result).map(([store, v]) => [`system.miscMods.${store}`, v])));
  }

  static #onItemUse(event, target) { return this.#item(target)?.use({ event }); }
  static #onItemEdit(event, target) { return this.#item(target)?.sheet.render(true); }
  static #onItemChat(event, target) { return this.#item(target)?.toChat(); }
  static #onItemDamage(event, target) { return this.#item(target)?.rollDamage({ event, critical: target.dataset.critical === "true" }); }
  static #onItemAttack(event, target) { return this.#item(target)?.rollAttack({ event }); }
  static #onClearFaith() { return this.actor.update({ "system.details.faith": { uuid: "", name: "", img: "", domains: "", pantheon: "" } }); }

  /** Star an action so it shows in the Overview's Favorite Actions. */
  static #onItemFavorite(event, target) {
    const item = this.#item(target);
    if (!item) return;
    return item.setFlag("tott", "favorite", !item.getFlag("tott", "favorite"));
  }
  static #onItemDelete(event, target) { return this.#deleteItem(this.#item(target)); }
  static #onItemPrepare(event, target) { return this.#item(target)?.togglePrepared(); }

  /** Click a uses counter: −1 (right-click or shift: +1). */
  static async #onItemUses(event, target) {
    const item = this.#item(target);
    if (!item?.system.uses?.max) return;
    const delta = event.shiftKey ? 1 : -1;
    return item.update({ "system.uses.value": Math.clamp(item.system.uses.value + delta, 0, item.system.uses.max) });
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const data = { name: game.i18n.format("TOTT.Item.New", { type: L(CONFIG.Item.typeLabels[type]) }), type, system: {} };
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

  /** Take an item out of its container. */
  static async #onItemTakeOut(event, target) {
    const item = this.#item(target);
    if (!item) return;
    const holder = this.actor.items.get(item.system.container);
    return item.update({ "system.container": "", "system.location": holder?.system.location === "stored" ? "stored" : "carried" });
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

  static async #onConditionStack(event, target) {
    const id = target.dataset.condition;
    const delta = Number(target.dataset.delta) || 0;
    const cur = this.actor.getConditionStacks(id);
    return this.actor.setConditionStacks(id, Math.max(0, cur + delta));
  }

  static async #onEffectCreate(event, target) {
    const [e] = await this.actor.createEmbeddedDocuments("ActiveEffect", [{ name: L("TOTT.Effect.New"), img: "icons/svg/aura.svg", origin: this.actor.uuid, disabled: target.dataset.category === "inactive" }]);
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
    const ok = event.shiftKey || await DialogV2.confirm({ window: { title: L("TOTT.Advancement.Purchase") }, content: `<p>${game.i18n.format("TOTT.Advancement.Confirm", { cost, available: this.actor.system.details.xp.available })}</p>` });
    if (ok) return this.actor.purchaseAdvancement(kind, key);
  }

  /** Buy a language: speaking and reading/writing are bought separately (100 XP each). */
  static async #onPurchaseLanguage(event, target) {
    const { key, mode } = target.dataset;
    const actor = this.actor;
    const C = CONFIG.TOTT;
    if (game.user.isGM && this.isEditMode) {
      const list = new Set(actor.system.languages?.[mode] ?? []);
      if (list.has(key)) list.delete(key); else list.add(key);
      return actor.update({ [`system.languages.${mode}`]: [...list] });
    }
    const label = `${C.languages[key]?.label} (${L(mode === "written" ? "TOTT.Language.Written" : "TOTT.Language.Spoken")})`;
    const price = actor.languageCost(key, mode);
    const ok = event.shiftKey || await DialogV2.confirm({
      window: { title: L("TOTT.Language.Buy") },
      content: `<p><strong>${label}</strong></p><p>${price.free ? game.i18n.format("TOTT.Language.FreeConfirm", { left: price.slotsLeft })
        : game.i18n.format("TOTT.Advancement.Confirm", { cost: price.cost, available: actor.system.details.xp.available })}</p>`
    });
    if (ok) return actor.purchaseAdvancement("language", key, { name: mode, free: price.free });
  }

  /** Open the compendium browser in purchase mode, preset to feats. */
  static async #onPurchaseFeat() {
    const { default: FeatShop } = await import("../apps/feat-shop.mjs");
    const app = foundry.applications.instances.get(`tott-feat-shop-${this.actor.id}`) ?? new FeatShop({ actor: this.actor });
    return app.render({ force: true });
  }

  static async #onOpenBrowser(event, target) {
    const { default: CompendiumBrowser } = await import("../apps/compendium-browser.mjs");
    return CompendiumBrowser.open({ preset: { docType: "Item", itemType: target.dataset.type ?? "" } });
  }

  static async #onReverse(event, target) {
    const ok = await DialogV2.confirm({ window: { title: L("TOTT.Advancement.Reverse") }, content: `<p>${L("TOTT.Advancement.ReverseConfirm")}</p>` });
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
    const isPurchase = actor.type === "character" && !this.isEditMode;
    const cost = actor.type === "character" ? actor.advancementCost("subSkill", cat) : 0;
    const result = await DialogV2.prompt({
      window: { title: `${C.skillCategories[cat]}: ${L("TOTT.Skill.Add")}` },
      content: `<div class="form-group"><label>${L("TOTT.Skill.Choose")}</label><select name="name"><option value="">—</option>${options}</select></div>
        <div class="form-group"><label>${L("TOTT.Skill.Custom")}</label><input type="text" name="custom"></div>
        <div class="form-group"><label>${L("TOTT.Skill.Attribute")}</label><select name="attr"><option value="">${L("TOTT.Skill.Default")}</option>${attrOpts}</select></div>
        ${isPurchase ? `<p class="hint">${game.i18n.format("TOTT.Advancement.Cost", { cost, available: actor.system.details.xp.available })}</p>` : ""}`,
      ok: { label: L(isPurchase ? "TOTT.Advancement.Purchase" : "TOTT.Skill.Add"), callback: (ev, btn) => ({ name: btn.form.elements.custom.value.trim() || btn.form.elements.name.value, attr: btn.form.elements.attr.value }) },
      rejectClose: false
    });
    if (!result?.name) return;
    if (isPurchase) return actor.purchaseAdvancement("subSkill", cat, { name: result.name, attr: result.attr });
    const def = (C.subSkills[cat] ?? []).find(([n]) => n === result.name);
    const list = [...actor.toObject().system.skills[cat].list, { name: result.name, attr: result.attr || def?.[1]?.join(",") || "", source: "manual" }];
    return actor.update({ [`system.skills.${cat}.list`]: list });
  }

  static async #onRemoveSubSkill(event, target) {
    const cat = target.dataset.key;
    const idx = Number(target.dataset.index);
    const list = this.actor.toObject().system.skills[cat].list.filter((_, i) => i !== idx);
    return this.actor.update({ [`system.skills.${cat}.list`]: list });
  }

  static async #onGenerateAttributes() {
    const gen = this.actor.system.generation;
    if (this.actor.system.details.finalized && !gen?.unlocked) return ui.notifications.warn(L("TOTT.Creator.Used"));
    const { default: CharacterCreator } = await import("../apps/character-creator.mjs");
    const app = foundry.applications.instances.get(`tott-creator-${this.actor.id}`) ?? new CharacterCreator({ actor: this.actor });
    return app.render({ force: true });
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
      window: { title: L("TOTT.XP.Award") },
      content: `<div class="form-group"><label>${L("TOTT.XP.Amount")}</label><input type="number" name="amount" value="100" autofocus></div>
        <div class="form-group"><label>${L("TOTT.XP.Pending")}</label><input type="checkbox" name="pending" checked></div>`,
      ok: { callback: (ev, btn) => ({ amount: Number(btn.form.elements.amount.value) || 0, pending: btn.form.elements.pending.checked }) },
      rejectClose: false
    });
    if (result?.amount) return this.actor.awardXP(result.amount, { pending: result.pending });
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
    { id: "equipment", icon: "fa-solid fa-sack", label: "TOTT.Tab.Inventory" },
    { id: "character", icon: "fa-solid fa-id-card", label: "TOTT.Tab.Character" },
    { id: "roleplay", icon: "fa-solid fa-masks-theater", label: "TOTT.Tab.Roleplay" },
    { id: "advancement", icon: "fa-solid fa-arrow-trend-up", label: "TOTT.Tab.Advancement" },
    { id: "effects", icon: "fa-solid fa-bolt", label: "TOTT.Tab.Effects" },
    { id: "erp", icon: "fa-solid fa-heart", label: "TOTT.Tab.ERP", setting: "erp" }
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
    effects: { template: `${T}/parts/effects.hbs`, scrollable: [""] },
    erp: { template: `${T}/parts/erp.hbs`, scrollable: [""] }
  };
}

/* -------------------------------------------- */
/*  NPC                                         */
/* -------------------------------------------- */

export class TotTNPCSheet extends TotTActorSheet {
  static DEFAULT_OPTIONS = { classes: ["npc"], position: { width: 820, height: 800 } };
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

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const C = CONFIG.TOTT;
    context.creatureTypeOptions = { ...Object.fromEntries(Object.entries(C.folkTypes).sort((a, b) => a[1].localeCompare(b[1]))), ...Object.fromEntries(Object.entries(C.creatureTypes).sort((a, b) => a[1].localeCompare(b[1]))) };
    context.alignments = C.alignments;
    return context;
  }
}

/* -------------------------------------------- */
/*  Mount                                       */
/* -------------------------------------------- */

export class TotTMountSheet extends TotTActorSheet {
  static DEFAULT_OPTIONS = { classes: ["mount"], position: { width: 800, height: 780 } };
  static ALLOWED_ITEMS = ["weapon", "armor", "equipment", "material", "feature", "ability", "maneuver", "race"];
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
