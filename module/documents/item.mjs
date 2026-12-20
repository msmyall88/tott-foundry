import { performRoll, collectModifiers } from "../dice/rolls.mjs";
import TotTRoll from "../dice/tott-roll.mjs";
import { attackOutcome, currentTargets, postRollCard, postInfoCard } from "../chat/cards.mjs";
import { rollToPart } from "../chat/damage.mjs";
import { evalStatic } from "./actor.mjs";

const { DialogV2 } = foundry.applications.api;
const RANGED_CATEGORIES = ["bow", "crossbow", "ranged", "thrown", "firearm", "siege"];
const FOCUS_CATEGORIES = ["arcaneFocus", "divineFocus", "eldritchFocus", "mysticFocus"];

/**
 * ToTT Item document.
 */
export default class TotTItem extends Item {

  /** @override */
  getRollData() {
    const data = this.actor ? this.actor.getRollData() : {};
    data.item = { ...this.system, name: this.name };
    if (this.type === "weapon") data.weapon = data.item;
    if (this.type === "spell") data.spell = data.item;
    return data;
  }

  /** @override */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (!data.img || data.img === Item.DEFAULT_ICON) {
      const icon = CONFIG.TOTT.defaultIcons[this.type];
      if (icon) this.updateSource({ img: icon });
    }
    // Only one race per character.
    if (this.type === "race" && this.actor?.items.some(i => i.type === "race")) {
      ui.notifications.warn(game.i18n.localize("TOTT.Warn.OneRace"));
      return false;
    }
  }

  /** Apply grants when an item with grants is added to an actor. */
  async _onCreate(data, options, userId) {
    await super._onCreate(data, options, userId);
    if (userId !== game.user.id || !this.actor) return;
    if (CONFIG.TOTT.physicalTypes.includes(this.type)) this.actor.syncEncumbrance?.();
    if (options.tottNoGrants) return;
    const level = this.type === "class" ? this.system.levels : Infinity;
    if (this.system.grants?.length) await this.actor.applyGrants(this, { maxLevel: level });
    if (this.type === "race") await this.#applyEthnicityGrants();
    if (this.type === "class" && !this.system.hpRolls.length && this.system.levels > 0) await this.#rollMissingHP();
  }

  /** Changing the ethnicity applies the new ethnicity's grants. */
  async _onUpdate(changed, options, userId) {
    await super._onUpdate(changed, options, userId);
    if (userId !== game.user.id || !this.actor) return;
    if (CONFIG.TOTT.physicalTypes.includes(this.type)) this.actor.syncEncumbrance?.();
    if (this.type === "race" && changed.system?.ethnicity !== undefined) await this.#applyEthnicityGrants();
  }

  /** Remove items granted by this one when it is deleted from an actor. */
  async _onDelete(options, userId) {
    await super._onDelete(options, userId);
    if (userId !== game.user.id || !this.actor) return;
    if (CONFIG.TOTT.physicalTypes.includes(this.type)) this.actor.syncEncumbrance?.();
    if (options.tottKeepChildren) return;
    const children = this.actor.grantedBy(this.id).filter(i => this.actor.items.has(i.id));
    if (children.length) await this.actor.deleteEmbeddedDocuments("Item", children.map(i => i.id), { tottKeepChildren: true });
  }

  async #applyEthnicityGrants() {
    const eth = this.system.selectedEthnicity;
    if (eth?.grants?.length) await this.actor.applyGrants(this, { grants: eth.grants });
  }

  /* -------------------------------------------- */
  /*  Class Levels                                */
  /* -------------------------------------------- */

  async #rollMissingHP() {
    const rolls = [...this.system.hpRolls];
    while (rolls.length < this.system.levels) rolls.push(await this.#rollClassHP());
    await this.update({ "system.hpRolls": rolls });
  }

  async #rollClassHP() {
    const faces = Number(String(this.system.hitDie).replace(/\D/g, "")) || 6;
    const roll = await new TotTRoll(`1d${faces}`).evaluate();
    return roll.total;
  }

  /** Gain a level in this class: roll its Hit-Die for HP and apply the level's grants. */
  async levelUp() {
    if (this.type !== "class") return;
    const next = this.system.levels + 1;
    const hp = await this.#rollClassHP();
    const rolls = [...this.system.hpRolls];
    rolls[next - 1] = hp;
    await this.update({ "system.levels": next, "system.hpRolls": rolls });
    if (this.actor) {
      await this.actor.update({ "system.resources.hp.value": this.actor.system.resources.hp.value + hp });
      await this.actor.applyGrants(this, { minLevel: next, maxLevel: next });
      await postInfoCard({ actor: this.actor, item: this, title: game.i18n.format("TOTT.Class.LevelUp", { name: this.name, level: next }), description: `<p>${game.i18n.format("TOTT.Class.HPGained", { hp, die: this.system.hitDie })}</p>` });
    }
  }

  /** Lose a level (advancement reversal): removes HP roll and items granted at that level. */
  async levelDown() {
    if (this.type !== "class" || this.system.levels <= 0) return;
    const lvl = this.system.levels;
    const hp = Number(this.system.hpRolls[lvl - 1]) || 0;
    await this.update({ "system.levels": lvl - 1 });
    if (this.actor) {
      const children = this.actor.items.filter(i => i.getFlag("tott", "sourceId") === this.id && i.getFlag("tott", "grantLevel") === lvl);
      if (children.length) await this.actor.deleteEmbeddedDocuments("Item", children.map(i => i.id));
      await this.actor.update({ "system.resources.hp.value": Math.max(0, this.actor.system.resources.hp.value - hp) });
    }
  }

  /* -------------------------------------------- */
  /*  Usage                                       */
  /* -------------------------------------------- */

  get hasAttack() {
    if (this.type === "weapon") return true;
    return this.system.resolution === "attack";
  }

  get hasDamage() {
    return (this.system.damage?.parts ?? []).some(p => p.formula);
  }

  /** Generic entry point from sheets and macros. */
  async use({ event } = {}) {
    if (!this.actor) return ui.notifications.warn(game.i18n.localize("TOTT.Warn.NoActor"));
    switch (this.type) {
      case "weapon": return this.rollAttack({ event });
      case "spell": return this.cast({ event });
      case "maneuver": return this.performManeuver({ event });
      case "equipment": case "ability": case "feature": return this.activate({ event });
      default: return this.toChat();
    }
  }

  /** Post the item description to chat. */
  async toChat() {
    const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.system.description ?? "", { relativeTo: this, secrets: this.isOwner });
    return postInfoCard({ actor: this.actor, item: this, title: this.name, subtitle: game.i18n.localize(CONFIG.Item.typeLabels[this.type]), description, tags: this.chatTags() });
  }

  chatTags() {
    const s = this.system;
    const C = CONFIG.TOTT;
    const t = [];
    if (this.type === "weapon") t.push(C.weaponCategories[s.category], C.weaponHands[s.hands], s.damageLabel, `Crit ${s.critLabel}`, ...s.keywords);
    if (this.type === "spell") t.push(C.spellTypes[s.spellType], s.levelLabel, s.componentLabel);
    if (this.type === "maneuver") t.push(C.maneuverSchools[s.school], `${s.staminaCost} Stamina`);
    if (s.activation?.type && s.activation.type !== "none") t.push(`${s.activation.cost} ${C.activationTypes[s.activation.type]}`);
    if (s.range?.value) t.push(`${s.range.value}${s.range.long ? `/${s.range.long}` : ""} ${s.range.units}`);
    if (s.duration?.value) t.push(`${s.duration.value} ${C.durationUnits[s.duration.units] ?? s.duration.units}${s.duration.concentration ? " (C)" : ""}`);
    return t.filter(Boolean);
  }

  /** Pay action, resource and use costs. Returns false if any cannot be paid. */
  async payCosts({ resourceAmount = null, action = true } = {}) {
    const s = this.system;
    const actor = this.actor;
    if (action && s.activation?.type && !["none", "special", "minute", "hour"].includes(s.activation.type)) {
      if (!(await actor.spendAction(s.activation.type, s.activation.cost ?? 1))) return false;
    }
    if (s.uses?.max) {
      const max = evalStatic(s.uses.max, this.getRollData());
      if (max > 0 && s.uses.value <= 0) {
        if (game.settings.get("tott", "enforceCosts")) { ui.notifications.warn(game.i18n.format("TOTT.Warn.NoUses", { name: this.name })); return false; }
      } else if (max > 0) await this.update({ "system.uses.value": Math.max(0, s.uses.value - 1) });
    }
    const res = s.cost?.resource;
    if (res && res !== "none") {
      const amount = resourceAmount ?? evalStatic(s.cost.amount, this.getRollData());
      if (res === "uses") { /* handled above */ }
      else if (res === "charges") {
        if (s.charges?.value < amount && game.settings.get("tott", "enforceCosts")) { ui.notifications.warn(game.i18n.format("TOTT.Warn.NoUses", { name: this.name })); return false; }
        await this.update({ "system.charges.value": Math.max(0, (s.charges?.value ?? 0) - amount) });
      } else if (res === "quantity") {
        const q = s.quantity - amount;
        if (q <= 0 && s.destroyOnEmpty) await this.delete();
        else await this.update({ "system.quantity": Math.max(0, q) });
      } else if (!(await actor.consumeResource(res, amount))) return false;
    }
    return true;
  }

  /** Activate an equipment / ability / feature: pay costs, then resolve by resolution type. */
  async activate({ event, skipCosts = false } = {}) {
    if (!skipCosts && !(await this.payCosts())) return null;
    if (this.type === "equipment" && this.system.consumable && this.system.cost?.resource !== "quantity") {
      const q = this.system.quantity - 1;
      if (q <= 0 && this.system.destroyOnEmpty) await this.delete({ tottKeepChildren: true });
      else await this.update({ "system.quantity": Math.max(0, q) });
    }
    return this.resolve({ event });
  }

  /** Resolve the item's configured resolution (attack/save/check/heal/rollUnder/none). */
  async resolve({ event, level = null, extraDamage = "" } = {}) {
    const s = this.system;
    switch (s.resolution) {
      case "attack": return this.rollAttack({ event, payCosts: false, level, extraDamage });
      case "save": return this.postSaveCard({ level, extraDamage });
      case "check": {
        const dc = s.check.dc ? evalStatic(s.check.dc, this.getRollData()) : null;
        if (s.check.category) return this.actor.rollSkill(s.check.category, { dc, event });
        return this.toChat();
      }
      case "heal": return this.rollDamage({ healing: true, event, level });
      case "mac": return this.postSaveCard({ level, extraDamage, mac: true });
      case "rollUnder": return this.toChat();
      default: {
        const buttons = this.hasDamage ? [{ action: "damage", label: game.i18n.localize("TOTT.Chat.RollDamage"), icon: "fa-solid fa-burst" }] : [];
        for (const c of s.conditions ?? []) buttons.push({ action: "condition", label: CONFIG.TOTT.conditions[c]?.name ?? c, icon: "fa-solid fa-person-burst", data: { status: c } });
        const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(s.description ?? "", { relativeTo: this });
        return postInfoCard({ actor: this.actor, item: this, title: this.name, subtitle: game.i18n.localize(CONFIG.Item.typeLabels[this.type]), description, tags: this.chatTags(), buttons });
      }
    }
  }

  /* -------------------------------------------- */
  /*  Attacks                                     */
  /* -------------------------------------------- */

  /** Attribute used to attack with this item (Chapter 14 weapon handedness rules). */
  get attackAttribute() {
    const s = this.system;
    const explicit = this.type === "weapon" ? s.attackAttribute : s.attack?.attribute;
    if (explicit && explicit !== "auto") return explicit;
    if (this.type !== "weapon") {
      if (this.type === "spell") {
        const a = this.actor?.system.attributes;
        return ({ arcane: "luk", divine: "dis", eldritch: (a && a.wis.score > a.int.score) ? "wis" : "int" })[s.spellType] ?? "int";
      }
      return "dex";
    }
    if (s.ranged || RANGED_CATEGORIES.includes(s.category)) return "per";
    if (FOCUS_CATEGORIES.includes(s.category) || s.keywords.includes("Exotic")) return "dis";
    if (s.category === "natural") return ({ c: "con", d: "dex", s: "str" })[s.naturalType] ?? "str";
    if (s.hands === "two") return "str";
    if (s.hands === "half") return s.grip === "two" ? "str" : "dex";
    return "dex";
  }

  /** Proficiency category used for the proficiency die. */
  get proficiencyCategory() {
    const s = this.system;
    if (this.type === "weapon") return s.proficiencyOverride || s.category;
    return s.attack?.proficiency || "";
  }

  /** Roll an attack (weapon, or spell/ability/maneuver with attack resolution). */
  async rollAttack({ event, payCosts = true, level = null, extraDamage = "", advantage = 0 } = {}) {
    const actor = this.actor;
    if (!actor) return null;
    if (this.type === "weapon" && this.system.broken) ui.notifications.warn(game.i18n.format("TOTT.Warn.Broken", { name: this.name }));
    if (payCosts && this.type === "weapon") {
      if (!(await actor.spendAction("attack", 1))) return null;
      if (this.system.ammo?.capacity) {
        if (this.system.ammo.loaded <= 0) { ui.notifications.warn(game.i18n.format("TOTT.Warn.NoAmmo", { name: this.name })); return null; }
        await this.update({ "system.ammo.loaded": this.system.ammo.loaded - 1 });
      }
    } else if (payCosts && !(await this.payCosts())) return null;
    const s = this.system;
    const attr = this.attackAttribute;
    const cat = this.proficiencyCategory;
    const profDie = cat ? (actor.system.profDice?.weapons?.[cat] ?? "0") : "0";
    const bonus = this.type === "weapon" ? s.attackBonus : s.attack?.bonus;
    const critBase = this.type === "weapon" ? s.critSuccess : (s.attack?.critSuccess ?? 20);
    const critFail = this.type === "weapon" ? s.critFailure : (s.attack?.critFailure ?? 1);
    const critSuccess = Math.max(2, critBase - (actor.system.critical?.success || 0));
    const critFailure = Math.max(0, critFail + (actor.system.critical?.failure || 0));
    const acKey = (this.type === "weapon" ? s.acTarget : s.attack?.acTarget) || "gac";
    const melee = this.type === "weapon" ? !(s.ranged || RANGED_CATEGORIES.includes(s.category)) : false;
    const targets = ["attack", melee ? "attack.melee" : "attack.ranged"];
    if (this.type === "spell") targets.push("attack.spell");
    const t0 = Array.from(game.user.targets)[0]?.actor;
    const C = CONFIG.TOTT;

    return performRoll({
      actor, item: this, event, rollType: "attack", modifierTargets: targets,
      parts: ["1d20", profDie, `@${attr}`, bonus || "0"],
      labels: [`${C.primaryAttributes[attr]?.label ?? attr}`, cat ? `${C.weaponCategories[cat] ?? cat} ${profDie}` : null],
      title: this.name, advantage, critSuccess, critFailure,
      target: t0 && game.user.targets.size === 1 ? { type: "ac", value: t0.system.defenses?.[acKey]?.value ?? t0.system.defenses?.gac?.value } : undefined,
      rollOptions: { critProtection: t0?.system.defenses?.cp?.value ?? 0, dac: t0?.system.defenses?.dac?.value ?? 0 },
      card: { tags: this.chatTags() },
      flags: { attack: { acKey }, level, extraDamage },
      afterRoll: async (roll, card, flags) => {
        const results = [];
        for (const t of currentTargets()) {
          const a = await fromUuid(t.uuid);
          if (a && a.type !== "structure") results.push({ ...t, ...attackOutcome(roll, a, acKey) });
        }
        card.targets = results;
        flags.targets = results.map(r => ({ uuid: r.uuid, result: r.result }));
        const crit = roll.isCritical || results.some(r => r.result === "critical");
        const glancing = results.length > 0 && results.every(r => r.result === "glancing");
        const buttons = [];
        if (this.hasDamage || this.type === "weapon") {
          buttons.push({ action: "damage", label: game.i18n.localize(glancing ? "TOTT.Chat.RollGlancing" : "TOTT.Chat.RollDamage"), icon: "fa-solid fa-burst", data: { critical: "false", glancing: String(glancing) } });
          buttons.push({ action: "damage", label: game.i18n.localize("TOTT.Chat.RollCritical"), icon: "fa-solid fa-star", data: { critical: "true" }, highlight: crit });
        }
        buttons.push({ action: "checkTargets", label: game.i18n.localize("TOTT.Chat.CheckTargets"), icon: "fa-solid fa-crosshairs" });
        if (!melee) buttons.push({ action: "cover", label: game.i18n.localize("TOTT.Chat.Cover"), icon: "fa-solid fa-shield-halved" });
        if (this.type === "spell" || s.resolution === "mac") buttons.push({ action: "mac", label: game.i18n.localize("TOTT.Chat.MAC"), icon: "fa-solid fa-hat-wizard" });
        for (const c of s.conditions ?? []) buttons.push({ action: "condition", label: C.conditions[c]?.name ?? c, icon: "fa-solid fa-person-burst", data: { status: c } });
        card.buttons = buttons;
        // Weapon degradation on a critical failure.
        if (roll.isFumble && this.type === "weapon" && s.hp.max) await this.update({ "system.hp.value": Math.max(0, s.hp.value - 1) });
      }
    });
  }

  /* -------------------------------------------- */
  /*  Damage                                      */
  /* -------------------------------------------- */

  /**
   * Roll this item's damage (or healing) and post a damage card with apply buttons.
   * @param {object} [options]
   * @param {boolean} [options.critical]  use critical parts (or double the dice)
   * @param {boolean} [options.glancing]  half damage on application
   * @param {boolean} [options.healing]   roll the healing formula
   * @param {number} [options.level]      cast level for upcasting
   */
  async rollDamage({ critical = false, glancing = false, healing = false, level = null, sourceMessage = null, event } = {}) {
    const s = this.system;
    const actor = this.actor;
    const data = this.getRollData();
    level ??= sourceMessage?.flags?.tott?.level ?? null;
    const extraDamage = sourceMessage?.flags?.tott?.extraDamage ?? "";
    let defs;
    if (healing) defs = [{ formula: s.healing?.formula, type: s.healing?.type || "healing" }];
    else if (critical && s.damage?.critParts?.some(p => p.formula)) defs = s.damage.critParts.filter(p => p.formula).map(p => ({ ...p }));
    else defs = (s.damage?.parts ?? []).filter(p => p.formula).map(p => ({ ...p }));
    if (!defs.length || !defs[0].formula) return ui.notifications.warn(game.i18n.format("TOTT.Warn.NoDamage", { name: this.name }));

    // Upcasting: extra damage/healing per level above the printed level.
    const extraLevels = (this.type === "spell" && level !== null) ? Math.max(0, level - s.level) : 0;
    const perLevel = healing ? s.upcasting?.healingPerLevel : s.upcasting?.damagePerLevel;
    if (extraLevels && perLevel) defs[0].formula += ` + ${perLevel}`.repeat(extraLevels);
    if (extraDamage) defs[0].formula += ` + ${extraDamage}`;

    // Weapon bonuses / degradation.
    if (this.type === "weapon") {
      if (s.damageBonus && s.damageBonus !== "0") defs[0].formula += ` + ${s.damageBonus}`;
      if (s.damagePenalty) defs[0].formula += ` - ${s.damagePenalty}`;
    }
    // Modifier Engine (non-optional damage modifiers).
    const mtargets = healing ? ["healing"] : ["damage", this.type === "spell" ? "damage.spell" : "damage.weapon"];
    const mods = collectModifiers(actor, mtargets, this).filter(m => !m.optional && ["bonus", "dice"].includes(m.type));
    for (const m of mods) defs[0].formula += ` + ${m.value}`;

    const rolls = [];
    const parts = [];
    for (const d of defs) {
      let roll = new TotTRoll(d.formula, data, { rollType: healing ? "healing" : "damage", damageType: d.type, label: CONFIG.TOTT.damageTypes[d.type]?.label });
      // Critical without explicit critical parts: double the dice.
      if (critical && !(s.damage?.critParts?.some(p => p.formula))) roll = roll.alter(2, 0);
      await roll.evaluate();
      roll.options.damageType = d.type;
      rolls.push(roll);
      parts.push(rollToPart(roll, { type: d.type }));
    }
    // Minimum 0 per part.
    for (const p of parts) p.total = Math.max(0, p.total);
    const keywords = s.keywords ?? [];
    return postRollCard({
      actor, item: this, rolls, rollType: healing ? "healing" : "damage",
      title: `${this.name}: ${game.i18n.localize(healing ? "TOTT.Chat.Healing" : critical ? "TOTT.Chat.CriticalDamage" : "TOTT.Chat.Damage")}`,
      card: { tags: [glancing ? game.i18n.localize("TOTT.Outcome.Glancing") : null, keywords.includes("Penetration") ? "Penetration" : null].filter(Boolean) },
      flags: { damage: { parts, critical, glancing, penetration: keywords.includes("Penetration"), nonLethal: keywords.includes("Non-Lethal") || keywords.includes("NonLethal"), healing } }
    });
  }

  /** Post a card asking targets to roll a saving throw (or MAC check). */
  async postSaveCard({ level = null, extraDamage = "", mac = false } = {}) {
    const s = this.system;
    const C = CONFIG.TOTT;
    const dc = evalStatic(s.save.dc, this.getRollData());
    const buttons = [];
    if (mac) buttons.push({ action: "mac", label: game.i18n.localize("TOTT.Chat.MAC"), icon: "fa-solid fa-hat-wizard" });
    else buttons.push({ action: "save", label: game.i18n.format("TOTT.Chat.RollSave", { save: C.compoundAttributes[s.save.attribute]?.label ?? s.save.attribute, dc }), icon: "fa-solid fa-shield", data: { save: s.save.attribute, dc } });
    if (this.hasDamage) buttons.push({ action: "damage", label: game.i18n.localize("TOTT.Chat.RollDamage"), icon: "fa-solid fa-burst" });
    if (s.healing?.formula) buttons.push({ action: "healing", label: game.i18n.localize("TOTT.Chat.RollHealing"), icon: "fa-solid fa-heart" });
    for (const c of s.conditions ?? []) buttons.push({ action: "condition", label: C.conditions[c]?.name ?? c, icon: "fa-solid fa-person-burst", data: { status: c } });
    const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(s.description ?? "", { relativeTo: this });
    const effect = C.saveEffects[s.save.onSuccess];
    return postInfoCard({
      actor: this.actor, item: this, title: this.name, subtitle: mac ? C.resolutionTypes.mac : `${C.compoundAttributes[s.save.attribute]?.label ?? ""} DC ${dc}${effect ? ` · ${game.i18n.localize("TOTT.Chat.OnSuccess")}: ${effect}` : ""}`,
      description, tags: this.chatTags(), buttons,
      flags: { save: { type: s.save.attribute, dc, effect: s.save.onSuccess, damageType: s.damage?.parts?.[0]?.type }, level, extraDamage }
    });
  }

  /* -------------------------------------------- */
  /*  Spells                                      */
  /* -------------------------------------------- */

  /**
   * Cast a spell following its type's rules (Chapter 8 / 19):
   *  Arcane   — costs Mana equal to the casting level; casting level up to printed level + Luck modifier; Mana Burn if short.
   *  Divine   — costs Favor equal to the printed level; effective level is the higher of level and Discipline modifier.
   *  Eldritch — must be prepared by committing Spellpower; casting consumes the preparation.
   */
  async cast({ event } = {}) {
    if (this.type !== "spell") return null;
    const s = this.system;
    const actor = this.actor;
    const res = actor.system.resources;
    let level = s.level;
    let cost = 0;
    let resource = s.resource;
    let burn = 0;

    if (s.spellType === "arcane" || s.spellType === "universal") {
      const maxLevel = s.upcasting.allowed ? Math.min(10, s.level + Math.max(0, actor.system.spellcasting.arcaneMaxLevel)) : s.level;
      if (maxLevel > s.level && !event?.shiftKey) {
        const opts = Array.from({ length: maxLevel - s.level + 1 }, (_, i) => s.level + i).map(l => `<option value="${l}">${CONFIG.TOTT.spellLevels[l]} (${l} Mana)</option>`).join("");
        const chosen = await DialogV2.prompt({
          window: { title: `${game.i18n.localize("TOTT.Spell.Cast")}: ${this.name}` },
          content: `<div class="form-group"><label>${game.i18n.localize("TOTT.Spell.CastLevel")}</label><select name="level">${opts}</select></div><p class="hint">${game.i18n.format("TOTT.Spell.ManaAvailable", { mana: res.mana.value })}</p>`,
          ok: { label: game.i18n.localize("TOTT.Spell.Cast"), callback: (ev, btn) => Number(btn.form.elements.level.value) },
          rejectClose: false
        });
        if (!chosen && chosen !== 0) return null;
        level = chosen;
      }
      cost = level;
      if (res.mana.value < cost && game.settings.get("tott", "enforceCosts")) {
        const ok = await DialogV2.confirm({ window: { title: game.i18n.localize("TOTT.Spell.ManaBurn") }, content: `<p>${game.i18n.format("TOTT.Spell.ManaBurnText", { level })}</p>` });
        if (!ok) return null;
        burn = level;
        cost = res.mana.value;
      }
    } else if (s.spellType === "divine") {
      cost = s.level;
      level = Math.max(s.level, actor.system.attributes.dis.mod);
    } else if (s.spellType === "eldritch") {
      if (!s.prepared) { ui.notifications.warn(game.i18n.format("TOTT.Spell.NotPrepared", { name: this.name })); return null; }
      resource = "none";
    } else resource = "none";

    // Actions & uses
    if (!(await this.payCosts({ action: true, resourceAmount: 0 }))) return null;
    if (resource !== "none" && cost > 0 && !(await actor.consumeResource(resource, cost, { force: burn > 0 }))) return null;
    if (burn) await actor.update({ "system.resources.mana.burn": res.mana.burn + burn });
    if (s.spellType === "eldritch") {
      await this.update({ "system.prepared": false });
      await actor.update({ "system.resources.spellpower.committed": Math.max(0, res.spellpower.committed - s.level) });
    }
    if (s.duration?.concentration) await actor.toggleStatusEffect("concentrating", { active: true });
    if (s.resolution === "none" || !s.resolution) return this.resolve({ event, level });
    return this.resolve({ event, level });
  }

  /** Eldritch preparation: commit Spellpower equal to the spell level (max prep level = INT + WIS modifiers). */
  async togglePrepared() {
    if (this.type !== "spell" || this.system.spellType !== "eldritch" || !this.actor) return;
    const s = this.system;
    const sp = this.actor.system.resources.spellpower;
    if (s.prepared) {
      await this.update({ "system.prepared": false });
      return this.actor.update({ "system.resources.spellpower.value": sp.value + s.level, "system.resources.spellpower.committed": Math.max(0, sp.committed - s.level) });
    }
    if (s.level > this.actor.system.resources.spellpower.maxPrepLevel) return ui.notifications.warn(game.i18n.localize("TOTT.Spell.PrepTooHigh"));
    if (sp.value < s.level) return ui.notifications.warn(game.i18n.format("TOTT.Warn.NotEnough", { resource: "Spellpower" }));
    await this.update({ "system.prepared": true });
    return this.actor.update({ "system.resources.spellpower.value": sp.value - s.level, "system.resources.spellpower.committed": sp.committed + s.level });
  }

  /* -------------------------------------------- */
  /*  Maneuvers                                   */
  /* -------------------------------------------- */

  /** Perform a maneuver: optionally spend stamina for its stamina effect, then resolve (usually with the equipped weapon). */
  async performManeuver({ event } = {}) {
    const s = this.system;
    const actor = this.actor;
    if (!s.training.mastered) ui.notifications.info(game.i18n.localize("TOTT.Maneuver.Training"));
    let mode = "stamina";
    if (!event?.shiftKey) {
      mode = await DialogV2.wait({
        window: { title: this.name },
        content: `<p>${game.i18n.format("TOTT.Maneuver.Choose", { cost: s.staminaCost, stamina: actor.system.resources.stamina.value })}</p>`,
        buttons: [
          { action: "stamina", label: `${game.i18n.localize("TOTT.Maneuver.WithStamina")} (${s.staminaCost})`, default: true },
          ...(s.enhancedCost ? [{ action: "enhanced", label: `${game.i18n.localize("TOTT.Maneuver.Enhanced")} (${s.enhancedCost})` }] : []),
          { action: "none", label: game.i18n.localize("TOTT.Maneuver.NoStamina") }
        ],
        rejectClose: false
      });
      if (!mode) return null;
    }
    const cost = mode === "stamina" ? s.staminaCost : mode === "enhanced" ? s.enhancedCost : 0;
    if (cost && !(await actor.consumeResource("stamina", cost))) return null;
    if (!(await this.payCosts())) return null;
    if (s.stance && s.school === "stance") await actor.toggleStatusEffect("stance", { active: true });
    const extraDamage = mode === "enhanced" ? s.enhancedDamage : "";
    const effectText = mode === "none" ? s.noStaminaEffect : "";
    if (effectText) ChatMessage.implementation.create({ speaker: ChatMessage.implementation.getSpeaker({ actor }), content: `<div class="tott-card"><p><strong>${this.name}</strong>: ${effectText}</p></div>` });
    // Weapon maneuvers attack with the first equipped weapon.
    if (s.usesWeapon && s.resolution === "attack") {
      const weapon = actor.items.find(i => i.type === "weapon" && i.system.location === "equipped" && (!s.weaponRequirement.length || s.weaponRequirement.includes(i.system.category)));
      if (weapon) return weapon.rollAttack({ event, payCosts: false, extraDamage });
    }
    return this.resolve({ event, extraDamage });
  }
}
