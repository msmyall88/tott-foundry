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
      const C = CONFIG.TOTT;
      const cat = this.system.category;
      const icon = (this.type === "weapon" && C.art.weapons[cat]) || (this.type === "armor" && C.art.armor[cat])
        || (this.type === "spell" && C.art.schools[this.system.school]) || (this.type === "race" && C.art.folk[this.system.folk]) || C.defaultIcons[this.type];
      if (icon) this.updateSource({ img: icon });
    }
    // Feature requirements (Chapter 11): optionally enforced.
    if (this.actor && this.type === "feature" && this.system.requirements?.enforce && !options.tottGranted && !options.tottPurchased) {
      let enforce = true;
      try { enforce = game.settings.get("tott", "enforceRequirements"); } catch { /* setting not ready */ }
      const check = this.actor.checkRequirements?.(this);
      if (enforce && check && !check.met) {
        const list = check.results.map(r => `${r.met ? "✔" : "✘"} ${r.label}`).join(", ");
        if (!game.user.isGM) {
          ui.notifications.warn(game.i18n.format("TOTT.Warn.RequirementsNotMetList", { name: this.name, list }));
          return false;
        }
        ui.notifications.info(game.i18n.format("TOTT.Warn.RequirementsOverride", { name: this.name, list }));
      }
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
    // The Character Creator grants every source's sub-skills together in its Skills step (duplicates, choices).
    if (options.tottCreator) return;
    await this.#grantSubSkills();
  }

  /**
   * Sub-skills: backgrounds and professions transfer theirs; a primary (first) class grants all its class skills,
   * a secondary class grants one chosen sub-skill per level (Chapter 10.1).
   */
  async #grantSubSkills() {
    const list = this.system.subSkills ?? [];
    if (!this.actor.grantSubSkills) return;
    if (this.type !== "class") {
      if (list.length) await this.actor.grantSubSkills(this, list);
      return this.chooseSkillChoices();
    }
    const otherClasses = this.actor.items.filter(i => i.type === "class" && i.id !== this.id);
    if (!otherClasses.length || this.system.primary) {
      if (list.length) await this.actor.grantSubSkills(this, list);
      return this.chooseSkillChoices();
    }
    if (list.length) for (let l = 0; l < this.system.levels; l++) await this.chooseClassSubSkill();
  }

  /** "Any N of choice" sub-skills of a primary class or a background (e.g. Craftsman "Crafting: Any 3 of choice"): the player picks them. */
  async chooseSkillChoices() {
    const C = CONFIG.TOTT;
    for (const { category, count } of this.system.skillChoices ?? []) {
      if (!category || !count || !this.actor.system.skills?.[category]) continue;
      const known = new Set(this.actor.system.skills[category].list.map(s => s.name.toLowerCase()));
      const options = (C.subSkills[category] ?? []).map(([n]) => n).filter(n => !known.has(n.toLowerCase()));
      if (!options.length) continue;
      const esc = (t) => foundry.utils.escapeHTML(t);
      const content = `<p>${game.i18n.format("TOTT.Class.ChooseSkillsN", { name: esc(this.name), count, category: C.skillCategories[category] })}</p>
        <div class="tott-choice-list">${options.map(n => `<label class="checkbox"><input type="checkbox" name="pick" value="${esc(n)}"> ${esc(n)}</label>`).join("")}</div>`;
      const picks = await DialogV2.prompt({
        window: { title: game.i18n.localize("TOTT.Class.ChooseSkill") }, content, position: { width: 460 },
        render: (ev, dialog) => {
          const boxes = [...dialog.element.querySelectorAll('input[name="pick"]')];
          const sync = () => { const n = boxes.filter(b => b.checked).length; for (const b of boxes) b.disabled = !b.checked && n >= count; };
          for (const b of boxes) b.addEventListener("change", sync);
        },
        ok: { callback: (ev, btn) => [...btn.form.querySelectorAll('input[name="pick"]:checked')].map(i => i.value).slice(0, count) },
        rejectClose: false
      });
      if (picks?.length) await this.actor.grantSubSkills(this, picks.map(name => ({ category, name })));
    }
  }

  /** Secondary class: pick one class sub-skill not yet known. */
  async chooseClassSubSkill() {
    const C = CONFIG.TOTT;
    const known = (cat, name) => this.actor.system.skills[cat]?.list.some(s => s.name.toLowerCase() === name.toLowerCase());
    const options = this.system.subSkills.filter(s => s.name && !known(s.category, s.name));
    if (!options.length) return null;
    const content = `<p>${game.i18n.format("TOTT.Class.SecondarySkill", { name: this.name })}</p><div class="form-group"><select name="skill">${options.map((o, i) => `<option value="${i}">${C.skillCategories[o.category]}: ${o.name}</option>`).join("")}</select></div>`;
    const idx = await DialogV2.prompt({
      window: { title: game.i18n.localize("TOTT.Class.ChooseSkill") }, content,
      ok: { callback: (ev, btn) => Number(btn.form.elements.skill.value) }, rejectClose: false
    });
    if (idx === null || idx === undefined) return null;
    return this.actor.grantSubSkills(this, [options[idx]]);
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
    // A deleted container drops what it held onto the inventory.
    if (this.type === "equipment" && this.system.equipmentType === "container") {
      const held = this.actor.items.filter(i => i.system?.container === this.id);
      if (held.length) await this.actor.updateEmbeddedDocuments("Item", held.map(i => ({ _id: i.id, "system.container": "" })));
    }
    if (["class", "background", "profession"].includes(this.type) && !options.tottReplaced) await this.actor.removeSubSkills?.(this);
    if (options.tottKeepChildren) return;
    const children = this.actor.grantedBy(this.id).filter(i => this.actor.items.has(i.id));
    if (children.length) await this.actor.deleteEmbeddedDocuments("Item", children.map(i => i.id), { tottKeepChildren: true });
  }

  /** Apply the chosen ethnicity's grants (its own list, and race grants tied to it); remove another ethnicity's. */
  async #applyEthnicityGrants() {
    const eth = this.system.selectedEthnicity;
    const name = eth?.name ?? "";
    const stale = this.actor.items.filter(i => i.getFlag("tott", "sourceId") === this.id && i.getFlag("tott", "grantEthnicity") && i.getFlag("tott", "grantEthnicity") !== name);
    if (stale.length) await this.actor.deleteEmbeddedDocuments("Item", stale.map(i => i.id), { tottKeepChildren: false });
    if (!eth) return;
    const grants = [...(eth.grants ?? []).map(g => ({ ...g, ethnicity: name })), ...(this.system.grants ?? []).filter(g => g.ethnicity === name)];
    if (grants.length) await this.actor.applyGrants(this, { grants });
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
      const isPrimary = this.system.primary || !this.actor.items.some(i => i.type === "class" && i.id !== this.id);
      if (!isPrimary && this.system.subSkills?.length) await this.chooseClassSubSkill();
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
      // Upgrades granted at this level give back the rank they replaced.
      const restore = children.map(i => i.getFlag("tott", "replacedData")).filter(Boolean).map(d => { const x = foundry.utils.deepClone(d); delete x._id; return x; });
      if (children.length) await this.actor.deleteEmbeddedDocuments("Item", children.map(i => i.id));
      if (restore.length) await this.actor.createEmbeddedDocuments("Item", restore, { tottNoGrants: true });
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
    // An item with more than one way to use it (extra actions, grips, thrown) asks which.
    const modes = this.useModes();
    if (modes.length > 1) return this.chooseAction({ event, modes });
    return this.#useMain({ event });
  }

  /** The item's main use. */
  async #useMain({ event, mode = null } = {}) {
    switch (this.type) {
      case "weapon": return this.rollAttack({ event, mode });
      case "spell": return this.cast({ event });
      case "maneuver": return this.performManeuver({ event });
      case "equipment": case "armor": case "ability": case "feature": return this.activate({ event });
      case "profession": return this.wageCheck({ event });
      default: return this.toChat();
    }
  }

  /**
   * Every way this item can be used: { id, label, icon, hint }. Weapons offer one- and two-handed grips
   * (Hands: one or two) and a thrown attack (Thrown keywords); every item adds its extra actions.
   */
  useModes() {
    const s = this.system;
    const C = CONFIG.TOTT;
    const L = (k) => game.i18n.localize(k);
    const out = [];
    const act = (type, cost) => (type && type !== "none" ? `${cost ?? 1} ${C.activationTypes[type] ?? type}` : "");
    if (this.type === "weapon") {
      const kw = s.keywords ?? [];
      const thrown = kw.find(k => /^Thrown/.test(k));
      const melee = !(s.ranged || RANGED_CATEGORIES.includes(s.category));
      if (s.hands === "half") {
        out.push({ id: "one", label: L("TOTT.Item.Mode.OneHanded"), icon: "fa-solid fa-hand-fist", hint: s.damageLabel });
        out.push({ id: "two", label: L("TOTT.Item.Mode.TwoHanded"), icon: "fa-solid fa-hands", hint: s.damageLabel });
      } else out.push({ id: "main", label: L(melee ? "TOTT.Item.Mode.Melee" : "TOTT.Item.Mode.Attack"), icon: "fa-solid fa-sword", hint: s.damageLabel });
      if (thrown && melee) out.push({ id: "thrown", label: `${L("TOTT.Item.Mode.Thrown")} (${thrown.replace(/^Thrown\s*/, "")})`, icon: "fa-solid fa-person-throwing", hint: C.weaponKeywords[thrown] ?? "" });
    } else {
      const label = { spell: "TOTT.Spell.Cast", maneuver: "TOTT.Maneuver.Perform" }[this.type] ?? "TOTT.Item.MainAction";
      if (this.type !== "equipment" || s.activation?.type !== "none" || s.resolution !== "none" || !s.actions?.length)
        out.push({ id: "main", label: L(label), icon: "fa-solid fa-play", hint: act(s.activation?.type, s.activation?.cost) });
    }
    (s.actions ?? []).forEach((a, i) => out.push({ id: `a${i}`, label: a.name || `${L("TOTT.Item.Action")} ${i + 1}`, icon: "fa-solid fa-bolt",
      hint: [act(a.activationType, a.activationCost), C.resolutionTypes?.[a.resolution], a.damage ? `${a.damage} ${C.damageTypes[a.damageType]?.label ?? ""}` : ""].filter(Boolean).join(" · ") }));
    return out;
  }

  /** Post the item description to chat. */
  async toChat() {
    const TE = foundry.applications.ux.TextEditor.implementation;
    let description = await TE.enrichHTML(this.system.description ?? "", { relativeTo: this, secrets: this.isOwner });
    if (this.system.hiddenDescription && this.system.identified !== false && this.isOwner) description += await TE.enrichHTML(this.system.hiddenDescription, { relativeTo: this, secrets: this.isOwner });
    if (this.system.quickNotes) description = `<p class="quick-notes"><em>${foundry.utils.escapeHTML?.(this.system.quickNotes) ?? this.system.quickNotes}</em></p>${description}`;
    return postInfoCard({ actor: this.actor, item: this, title: this.name, subtitle: game.i18n.localize(CONFIG.Item.typeLabels[this.type]), description, tags: this.chatTags() });
  }

  /**
   * Tags for chat cards. Weapon keywords carry their rules text as a hover tooltip ({label, tooltip}).
   * @param {object} [options]
   * @param {boolean} [options.attack]  an attack card: no damage or critical line
   */
  chatTags({ attack = false } = {}) {
    const s = this.system;
    const C = CONFIG.TOTT;
    const t = [];
    const kw = (k) => ({ label: k, tooltip: C.weaponKeywords?.[k] ?? "", keyword: true });
    if (this.type === "weapon") t.push(C.weaponCategories[s.category], C.weaponHands[s.hands], attack ? null : s.damageLabel, attack ? null : `Crit ${s.critLabel}`, ...[...(s.keywords ?? [])].sort().map(kw));
    else if (s.keywords?.length) t.push(...[...s.keywords].sort().map(kw));
    if (this.type === "spell") t.push(C.spellTypes[s.spellType], s.levelLabel, s.schoolLabel, s.subschoolLabel, s.componentLabel);
    if (C.craftableTypes.includes(this.type) && s.craftLevel && s.craftLevel !== "common") t.push(C.craftLevels[s.craftLevel]?.label);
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
      case "rollUnder": return this.postSaveCard({ level, extraDamage, rollUnder: true });
      default: {
        const buttons = this.hasDamage ? [{ action: "damage", label: game.i18n.localize("TOTT.Chat.RollDamage"), icon: "fa-solid fa-burst" }] : [];
        if (s.channeling?.enabled && s.channeling.damagePerRound) buttons.push({ action: "channelDamage", label: game.i18n.localize("TOTT.Spell.ChannelDamage"), icon: "fa-solid fa-wand-magic-sparkles" });
        if (s.channeling?.enabled && s.channeling.healingPerRound) buttons.push({ action: "channelHealing", label: game.i18n.localize("TOTT.Spell.ChannelHealing"), icon: "fa-solid fa-hand-holding-heart" });
        if (s.healing?.formula) buttons.push({ action: "healing", label: game.i18n.localize("TOTT.Chat.RollHealing"), icon: "fa-solid fa-heart" });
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

  /** Ammunition items the actor owns that this weapon can fire (quantity above 0). */
  get ammunitionOptions() {
    if (!this.actor) return [];
    const want = String(this.system.ammo?.type ?? "").toLowerCase();
    return this.actor.items.filter(i => i.type === "equipment" && i.system.equipmentType === "ammunition" && (i.system.quantity ?? 0) > 0
      && (!want || i.system.subtype === want || i.name.toLowerCase().includes(want) || (i.system.keywords ?? []).some(k => k.toLowerCase() === want)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Whether this weapon fires ammunition (keywords Ammo / Arrow / Bolt / Stone, or an ammunition type set). */
  get usesAmmunition() {
    if (this.type !== "weapon") return false;
    const kw = this.system.keywords ?? [];
    return !!this.system.ammo?.type || ["Ammo", "Arrow", "Bolt", "Stone"].some(k => kw.includes(k));
  }

  /** The ammunition item currently selected for this weapon. */
  get selectedAmmunition() {
    const id = this.system.ammo?.itemId;
    const it = id ? this.actor?.items.get(id) : null;
    return it && (it.system.quantity ?? 0) > 0 ? it : null;
  }

  /**
   * Ask which Armor Class the attack targets (only when a target is selected), before the roll.
   * @returns {Promise<string|null>} "gac" | "fac", or null if cancelled
   */
  async #chooseACTarget(targetActor, event) {
    const C = CONFIG.TOTT;
    const st = targetActor.statuses ?? new Set();
    const flat = C.conditionMechanics.flatAC.filter(c => st.has(c));
    const suggested = flat.length ? "fac" : "gac";
    if (event?.shiftKey) return suggested;
    const hint = flat.length ? `<p class="hint">${game.i18n.format("TOTT.Attack.FlatSuggested", { conditions: flat.map(c => C.conditions[c].name).join(", ") })}</p>` : "";
    return DialogV2.wait({
      window: { title: `${this.name}: ${game.i18n.localize("TOTT.Attack.ChooseAC")}`, icon: "fa-solid fa-crosshairs" },
      content: `<p>${game.i18n.format("TOTT.Attack.Target", { name: targetActor.name })}</p>${hint}`,
      buttons: Object.entries(C.acTargets).map(([k, label]) => ({ action: k, label, default: k === suggested })),
      rejectClose: false
    });
  }

  /** Roll an attack (weapon, or spell/ability/maneuver with attack resolution). Works with or without targets. */
  async rollAttack({ event, payCosts = true, level = null, extraDamage = "", advantage = 0, mode = null } = {}) {
    const actor = this.actor;
    if (!actor) return null;
    const C = CONFIG.TOTT;
    const s = this.system;
    const keywords = s.keywords ?? [];
    if (this.type === "weapon" && s.broken) ui.notifications.warn(game.i18n.format("TOTT.Warn.Broken", { name: this.name }));

    // Heavy keyword: Strength must equal the weight to wield two-handed, twice the weight one-handed.
    if (this.type === "weapon" && keywords.includes("Heavy")) {
      const need = (s.final?.weight ?? s.weight) * (s.hands === "two" || (mode ? mode === "two" : s.grip === "two") ? 1 : 2);
      if ((actor.system.attributes?.str?.score ?? 0) < need) ui.notifications.warn(game.i18n.format("TOTT.Warn.Heavy", { name: this.name, need }));
    }

    // Targets and AC choice (asked before the roll, only when there is a target).
    const targetTokens = Array.from(game.user.targets).filter(t => t.actor && t.actor.type !== "structure");
    const t0 = targetTokens[0]?.actor ?? null;
    let acKey = "gac";
    if (t0) {
      acKey = await this.#chooseACTarget(t0, event);
      if (!acKey) return null;
    }

    // Ammunition
    let ammo = null;
    if (this.usesAmmunition) {
      ammo = this.selectedAmmunition ?? (this.ammunitionOptions.length === 1 ? this.ammunitionOptions[0] : null);
      if (!ammo && payCosts) {
        ui.notifications.warn(game.i18n.format("TOTT.Warn.NoAmmo", { name: this.name }));
        if (game.settings.get("tott", "enforceCosts")) return null;
      }
    }

    // Costs
    if (payCosts && this.type === "weapon") {
      if (!(await actor.spendAction("attack", 1))) return null;
      if (s.ammo?.capacity) {
        if (s.ammo.loaded <= 0) { ui.notifications.warn(game.i18n.format("TOTT.Warn.Reload", { name: this.name })); if (game.settings.get("tott", "enforceCosts")) return null; }
        else await this.update({ "system.ammo.loaded": s.ammo.loaded - 1 });
      }
      if (ammo) await ammo.update({ "system.quantity": Math.max(0, (ammo.system.quantity ?? 1) - 1) });
    } else if (payCosts && !(await this.payCosts())) return null;
    if (await actor.actionFails?.("attack")) return null;

    // Thrown weapons use Perception to hit (Thrown keywords).
    const attr = mode === "thrown" ? "per" : this.attackAttribute;
    const cat = this.proficiencyCategory;
    const profDie = cat ? (actor.system.profDice?.weapons?.[cat] ?? "0") : "0";
    const bonus = this.type === "weapon" ? s.attackBonus : s.attack?.bonus;
    const materialBonus = s.final?.attack ? String(s.final.attack) : "0";
    const critBase = this.type === "weapon" ? s.critSuccess : (s.attack?.critSuccess ?? 20);
    const critFail = this.type === "weapon" ? s.critFailure : (s.attack?.critFailure ?? 1);
    const critSuccess = Math.max(2, critBase - (actor.system.critical?.success || 0));
    const critFailure = Math.max(0, critFail + (actor.system.critical?.failure || 0));
    const melee = this.type === "weapon" ? !(s.ranged || RANGED_CATEGORIES.includes(s.category)) && mode !== "thrown" : false;
    const targets = ["attack", melee ? "attack.melee" : "attack.ranged"];
    if (this.type === "spell") targets.push("attack.spell");
    // Targets that are Prone or Asleep are attacked with Advantage.
    const advBy = t0 ? C.conditionMechanics.attackedWithAdvantage.filter(c => t0.statuses?.has(c)) : [];
    if (advBy.length && targetTokens.length === 1) advantage += 1;

    return performRoll({
      actor, item: this, event, rollType: "attack", modifierTargets: targets,
      // Attack Roll = 1d20 + proficiency die + attack attribute modifier + Luck modifier (+ bonuses).
      parts: ["1d20", profDie, `@${attr}`, attr === "luk" ? "0" : "@luk", bonus || "0", materialBonus],
      labels: [`${C.primaryAttributes[attr]?.label ?? attr}`, attr === "luk" ? null : (C.primaryAttributes.luk?.label ?? "Luck"), cat ? `${C.weaponCategories[cat] ?? cat} ${profDie}` : null,
        advBy.length ? `${advBy.map(c => C.conditions[c].name).join(", ")}: ${game.i18n.localize("TOTT.Roll.Advantage")}` : null,
        ammo ? `${game.i18n.localize("TOTT.Weapon.Ammunition")}: ${ammo.name}` : null],
      title: this.name, advantage, critSuccess, critFailure,
      target: t0 && targetTokens.length === 1 ? { type: "ac", value: t0.system.defenses?.[acKey]?.value ?? t0.system.defenses?.gac?.value } : undefined,
      rollOptions: { critProtection: t0?.system.defenses?.cp?.value ?? 0, dac: t0?.system.defenses?.dac?.value ?? 0 },
      card: { tags: [...this.chatTags({ attack: true }), mode ? game.i18n.localize(`TOTT.Item.Mode.${{ one: "OneHanded", two: "TwoHanded", thrown: "Thrown" }[mode]}`) : null, t0 ? C.acTargets[acKey] : null].filter(Boolean) },
      flags: { attack: { acKey, ammoId: ammo?.id ?? null, mode }, level, extraDamage },
      afterRoll: async (roll, card, flags) => {
        const results = [];
        for (const t of currentTargets()) {
          const a = await fromUuid(t.uuid);
          if (a && a.type !== "structure") results.push({ ...t, ...attackOutcome(roll, a, acKey) });
        }
        card.targets = results;
        flags.targets = results.map(r => ({ uuid: r.uuid, result: r.result }));
        flags.natural20 = roll.natural === 20;
        const crit = roll.isCritical || results.some(r => r.result === "critical");
        const glancing = results.length > 0 && results.every(r => r.result === "glancing");
        const missed = results.length > 0 && results.every(r => ["miss", "dodge"].includes(r.result));
        const buttons = [];
        if (this.hasDamage || this.type === "weapon") {
          buttons.push({ action: "damage", label: game.i18n.localize(glancing ? "TOTT.Chat.RollGlancing" : "TOTT.Chat.RollDamage"), icon: "fa-solid fa-burst", data: { critical: "false", glancing: String(glancing) } });
          buttons.push({ action: "damage", label: game.i18n.localize("TOTT.Chat.RollCritical"), icon: "fa-solid fa-star", data: { critical: "true" }, highlight: crit });
        }
        if (results.length) buttons.push({ action: "checkTargets", label: game.i18n.localize("TOTT.Chat.CheckTargets"), icon: "fa-solid fa-crosshairs" });
        if (!melee) buttons.push({ action: "cover", label: game.i18n.localize("TOTT.Chat.Cover"), icon: "fa-solid fa-shield-halved" });
        if (this.type === "spell" || s.resolution === "mac") buttons.push({ action: "mac", label: game.i18n.localize("TOTT.Chat.MAC"), icon: "fa-solid fa-hat-wizard" });
        for (const c of s.conditions ?? []) buttons.push({ action: "condition", label: C.conditions[c]?.name ?? c, icon: "fa-solid fa-person-burst", data: { status: c } });
        card.buttons = buttons;
        // Keyword consequences on the attack roll.
        const notes = [];
        if (roll.isFumble && keywords.includes("Awkward")) notes.push(`<strong>Awkward</strong>: ${C.weaponKeywords.Awkward}`);
        if (roll.isFumble && keywords.includes("Misfire")) {
          notes.push(`<strong>Misfire</strong>: ${C.weaponKeywords.Misfire}`);
          if (ammo && ammo.system.quantity > 0) await ammo.update({ "system.quantity": ammo.system.quantity - 1 });
        }
        if (missed && keywords.includes("Volatile")) notes.push(`<strong>Volatile</strong>: ${C.weaponKeywords.Volatile}`);
        if (missed && keywords.includes("Unwieldly")) notes.push(`<strong>Unwieldly</strong>: ${C.weaponKeywords.Unwieldly}`);
        if (notes.length) card.notes = [...(card.notes ?? []), ...notes];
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
   * Weapon keywords are applied automatically: Compound, Two Handed, Deadly, Lethal, Precision, Explosive, Penetration, Non-Lethal.
   * @param {object} [options]
   * @param {boolean} [options.critical]  use critical parts (or double the dice)
   * @param {boolean} [options.glancing]  half damage on application
   * @param {boolean} [options.healing]   roll the healing formula
   * @param {number} [options.level]      cast level for upcasting
   */
  async rollDamage({ critical = false, glancing = false, healing = false, level = null, sourceMessage = null, event, channel = false } = {}) {
    const s = this.system;
    const actor = this.actor;
    const C = CONFIG.TOTT;
    const data = this.getRollData();
    const flags = sourceMessage?.flags?.tott ?? {};
    level ??= flags.level ?? null;
    const extraDamage = flags.extraDamage ?? "";
    const natural20 = !!flags.natural20;
    const keywords = s.keywords ?? [];
    let defs;
    if (channel) defs = [{ formula: healing ? s.channeling?.healingPerRound : s.channeling?.damagePerRound, type: healing ? "healing" : (s.channeling?.damageType || s.damage?.parts?.[0]?.type || "untyped") }];
    else if (healing) defs = [{ formula: s.healing?.formula, type: s.healing?.type || "healing" }];
    else if (critical && s.damage?.critParts?.some(p => p.formula)) defs = s.damage.critParts.filter(p => p.formula).map(p => ({ ...p }));
    else defs = (s.damageParts ?? s.damage?.parts ?? []).filter(p => p.formula).map(p => ({ ...p }));
    if (!defs.length || !defs[0].formula) return ui.notifications.warn(game.i18n.format("TOTT.Warn.NoDamage", { name: this.name }));

    // Ammunition decides "By Ammunition" damage types and may add its own damage.
    const ammo = this.type === "weapon" ? (actor?.items.get(flags.attack?.ammoId) ?? this.selectedAmmunition) : null;
    if (ammo) {
      const ammoParts = (ammo.system.damage?.parts ?? []).filter(p => p.type);
      for (const d of defs) if (d.type === "ammo") d.type = ammoParts[0]?.type ?? "piercing";
      for (const p of ammoParts) if (p.formula) defs.push({ formula: p.formula, type: p.type });
    }
    for (const d of defs) if (d.type === "ammo") d.type = "piercing";

    // Upcasting: extra damage / healing for every `step` levels above the printed level.
    const step = Math.max(1, s.upcasting?.step || 1);
    const extraLevels = (this.type === "spell" && level !== null) ? Math.floor(Math.max(0, level - s.level) / step) : 0;
    const perLevel = healing ? s.upcasting?.healingPerLevel : s.upcasting?.damagePerLevel;
    // What went into the first damage formula, for the hover breakdown.
    const added = defs[0]?.formula ? [`${this.name}: ${defs[0].formula}`] : [];
    if (!channel && extraLevels && perLevel) { defs[0].formula += ` + ${perLevel}`.repeat(extraLevels); added.push(`${game.i18n.localize("TOTT.Spell.Upcast")} ×${extraLevels}: ${perLevel}`); }
    if (extraDamage) { defs[0].formula += ` + ${extraDamage}`; added.push(`${game.i18n.localize("TOTT.Roll.Extra")}: ${extraDamage}`); }

    const notes = [];
    if (this.type === "weapon" && !healing) {
      if (s.damageBonus && s.damageBonus !== "0") { defs[0].formula += ` + ${s.damageBonus}`; added.push(`${game.i18n.localize("TOTT.Weapon.DamageBonus")}: ${s.damageBonus}`); }
      if (s.damagePenalty) { defs[0].formula += ` - ${s.damagePenalty}`; added.push(`${game.i18n.localize("TOTT.Weapon.DamagePenalty")}: −${s.damagePenalty}`); }
      for (const x of s.final?.extraDamage ?? []) defs.push({ formula: x.formula, type: x.type, labels: [`${x.source ?? ""}: ${x.formula}`.replace(/^: /, "")] });
      if (keywords.includes("Compound")) { defs[0].formula += " + @str"; notes.push("Compound: + STR Modifier"); added.push(`Compound: STR ${actor?.system.attributes?.str?.mod ?? 0}`); }
      if (keywords.includes("Explosive")) for (const d of defs) d.formula = d.formula.replace(/(\d*d\d+)(?![\dx])/g, "$1x");
      if (critical && natural20 && keywords.includes("Precision")) {
        const die = actor?.system.profDice?.weapons?.[this.proficiencyCategory];
        if (die && die !== "0") { defs[0].formula += ` + ${die}`; notes.push(`Precision: + ${die}`); added.push(`Precision: ${die}`); }
      }
    }
    // Modifier Engine (non-optional damage modifiers).
    const mtargets = healing ? ["healing"] : ["damage", this.type === "spell" ? "damage.spell" : "damage.weapon"];
    const mods = collectModifiers(actor, mtargets, this).filter(m => !m.optional && ["bonus", "dice"].includes(m.type));
    for (const m of mods) { defs[0].formula += ` + ${m.value}`; added.push(`${m.label}: ${m.value}`); }

    const hasCritParts = s.damage?.critParts?.some(p => p.formula);
    const deadly = critical && natural20 && keywords.includes("Deadly");
    const lethal = critical && natural20 && keywords.includes("Lethal");
    const rolls = [];
    const parts = [];
    for (const d of defs) {
      const make = () => {
        let r = new TotTRoll(d.formula, data, { rollType: healing ? "healing" : "damage", damageType: d.type, label: C.damageTypes[d.type]?.label,
          partLabels: [...(d === defs[0] ? added : d.labels ?? []), critical ? game.i18n.localize(hasCritParts ? "TOTT.Chat.CriticalDamage" : "TOTT.Roll.CritDoubled") : null].filter(Boolean) });
        if (critical && !hasCritParts) r = r.alter(2, 0);
        if (lethal) r = r.alter(2, 0);
        return r;
      };
      let roll = await make().evaluate();
      if (deadly) {
        const second = await make().evaluate();
        if (second.total > roll.total) roll = second;
      }
      roll.options.damageType = d.type;
      rolls.push(roll);
      const part = rollToPart(roll, { type: d.type });
      parts.push(part);
    }
    if (deadly) notes.push("Deadly: Damage rolled with Advantage");
    if (lethal) notes.push("Lethal: twice as many Critical Damage dice");
    // Two Handed: normal damage cannot be less than the Strength modifier.
    if (keywords.includes("Two Handed") && !critical && parts[0]) {
      const strMod = actor?.system.attributes?.str?.mod ?? 0;
      if (parts[0].total < strMod) { parts[0].total = strMod; notes.push(`Two Handed: minimum ${strMod}`); }
    }
    // Minimum 0 per part.
    for (const p of parts) p.total = Math.max(0, p.total);
    for (const k of ["Splash", "Spray", "Sweep", "Stagger", "Recoil", "Horse Slayer", "Siege"]) if (keywords.includes(k)) notes.push(`<strong>${k}</strong>: ${C.weaponKeywords[k]}`);
    // Grappled targets: damage with Disadvantage; Prone / Asleep targets: damage with Advantage (shown for the GM to apply).
    for (const t of Array.from(game.user.targets)) {
      for (const [cond, v] of Object.entries(C.conditionMechanics.damageTakenAdvantage ?? {})) {
        if (t.actor?.statuses?.has(cond)) notes.push(`${t.name} is ${C.conditions[cond].name}: damage rolls against it have ${v > 0 ? "Advantage" : "Disadvantage"}`);
      }
    }
    return postRollCard({
      actor, item: this, rolls, rollType: healing ? "healing" : "damage",
      title: `${this.name}: ${game.i18n.localize(healing ? "TOTT.Chat.Healing" : critical ? "TOTT.Chat.CriticalDamage" : "TOTT.Chat.Damage")}${channel ? ` (${game.i18n.localize("TOTT.Spell.Channel")})` : ""}`,
      card: { tags: [glancing ? game.i18n.localize("TOTT.Outcome.Glancing") : null, keywords.includes("Penetration") ? "Penetration" : null, ammo?.name].filter(Boolean), notes },
      flags: { damage: { parts, critical, glancing, penetration: keywords.includes("Penetration"), nonLethal: keywords.includes("Non-Lethal") || keywords.includes("NonLethal"), healing,
        school: this.type === "spell" ? (this.system.school ?? "") : "", domain: this.type === "spell" ? (this.system.domain ?? "") : "" } }
    });
  }

  /** Post a card asking targets to roll a saving throw (or MAC check). */
  async postSaveCard({ level = null, extraDamage = "", mac = false, rollUnder = false } = {}) {
    const s = this.system;
    const C = CONFIG.TOTT;
    const dc = rollUnder ? 0 : evalStatic(s.save.dc, this.getRollData());
    const attrLabel = C.compoundAttributes[s.save.attribute]?.label ?? C.primaryAttributes[s.save.attribute]?.label ?? s.save.attribute;
    const buttons = [];
    // The DC is shown only to the item's owner and the GM, unless the world setting reveals it.
    if (mac) buttons.push({ action: "mac", label: game.i18n.localize("TOTT.Chat.MAC"), icon: "fa-solid fa-hat-wizard" });
    else if (rollUnder) buttons.push({ action: "rollUnder", label: game.i18n.format("TOTT.Chat.RollUnderButton", { attr: attrLabel }), icon: "fa-solid fa-arrow-down-short-wide", data: { attr: s.save.attribute } });
    else buttons.push({ action: "save", label: game.i18n.format("TOTT.Chat.RollSaveNoDC", { save: attrLabel }), secret: `DC ${dc}`, icon: "fa-solid fa-shield", data: { save: s.save.attribute, dc } });
    if (this.hasDamage) buttons.push({ action: "damage", label: game.i18n.localize("TOTT.Chat.RollDamage"), icon: "fa-solid fa-burst" });
    if (s.healing?.formula) buttons.push({ action: "healing", label: game.i18n.localize("TOTT.Chat.RollHealing"), icon: "fa-solid fa-heart" });
    for (const c of s.conditions ?? []) buttons.push({ action: "condition", label: C.conditions[c]?.name ?? c, icon: "fa-solid fa-person-burst", data: { status: c } });
    const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(s.description ?? "", { relativeTo: this });
    const effect = C.saveEffects[s.save.onSuccess];
    return postInfoCard({
      actor: this.actor, item: this, title: this.name,
      subtitle: mac ? C.resolutionTypes.mac : rollUnder ? `${game.i18n.localize("TOTT.Roll.RollUnderShort")}: ${attrLabel}${effect ? ` · ${game.i18n.localize("TOTT.Chat.OnSuccess")}: ${effect}` : ""}`
        : `${attrLabel}${effect ? ` · ${game.i18n.localize("TOTT.Chat.OnSuccess")}: ${effect}` : ""}`,
      subtitleSecret: mac || rollUnder ? "" : `DC ${dc}`,
      description, tags: this.chatTags(), buttons,
      flags: { save: { type: s.save.attribute, dc, effect: s.save.onSuccess, damageType: s.damage?.parts?.[0]?.type, rollUnder }, level, extraDamage }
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
    // Muted / Suffocating creatures automatically fail Spells with verbal components.
    const silenced = CONFIG.TOTT.conditionMechanics.verbalFail.filter(c => actor.statuses?.has(c));
    if (s.components?.verbal && silenced.length) {
      return postInfoCard({ actor, item: this, title: this.name, description: `<p>${game.i18n.format("TOTT.Spell.VerbalFail", { conditions: silenced.map(c => CONFIG.TOTT.conditions[c].name).join(", ") })}</p>` });
    }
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
    if (s.concentration) await actor.toggleStatusEffect("concentrating", { active: true });
    if (s.channeling?.enabled) await actor.toggleStatusEffect("channeling", { active: true });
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
          ...(s.effects ?? []).map((e, i) => ({ action: `effect${i}`, label: `${e.name || `${game.i18n.localize("TOTT.Maneuver.Effect")} ${i + 1}`}${Number(e.cost) ? ` (${e.cost})` : ""}` })),
          { action: "none", label: game.i18n.localize("TOTT.Maneuver.NoStamina") }
        ],
        rejectClose: false
      });
      if (!mode) return null;
    }
    if (mode.startsWith("effect")) {
      const effect = s.effects[Number(mode.slice(6))];
      if (!effect) return null;
      const cost = Number(effect.cost) || 0;
      if (cost && !(await actor.consumeResource(effect.resource && effect.resource !== "none" ? effect.resource : "stamina", cost))) return null;
      return this.runExtraAction(effect, { event, payAction: true, ref: { list: "effects", index: Number(mode.slice(6)) } });
    }
    const cost = mode === "stamina" ? s.staminaCost : mode === "enhanced" ? s.enhancedCost : 0;
    if (cost && !(await actor.consumeResource("stamina", cost))) return null;
    if (!(await this.payCosts())) return null;
    if (s.stance && s.school === "stance") await actor.toggleStatusEffect("stance", { active: true });
    const extraDamage = mode === "enhanced" ? s.enhancedDamage : "";
    const effectText = mode === "none" ? s.noStaminaEffect : "";
    if (effectText) ChatMessage.implementation.create({ speaker: ChatMessage.implementation.getSpeaker({ actor }), content: `<div class="tott-card themed theme-light"><p><strong>${this.name}</strong>: ${effectText}</p></div>` });
    // Weapon maneuvers attack with the first equipped weapon.
    if (s.usesWeapon && s.resolution === "attack") {
      const weapon = actor.items.find(i => i.type === "weapon" && i.system.location === "equipped" && TotTItem.weaponMeets(i, s));
      if (weapon) return weapon.rollAttack({ event, payCosts: false, extraDamage });
    }
    return this.resolve({ event, extraDamage });
  }

  /**
   * Whether a weapon meets a maneuver's weapon requirement: one of its categories (if any), held the required way
   * (one-handed also allows half-handed weapons, as does two-handed), and one of its keywords (if any).
   */
  static weaponMeets(weapon, maneuver) {
    const w = weapon.system;
    if (maneuver.weaponRequirement?.length && !maneuver.weaponRequirement.includes(w.category)) return false;
    const hands = maneuver.handsRequirement;
    if (hands && !(w.hands === hands || (w.hands === "half" && (hands === "one" || hands === "two")))) return false;
    if (maneuver.keywordRequirement?.length) {
      // "Reach" also matches "Reach Far", and "Range" matches "Range Medium".
      const have = (w.keywords ?? []).map(k => String(k).split(/\s*\(/)[0].trim().toLowerCase());
      const fits = (req) => { const r = String(req).toLowerCase(); return have.some(k => k === r || k.startsWith(`${r} `)); };
      if (!maneuver.keywordRequirement.some(fits)) return false;
    }
    return true;
  }

  /* -------------------------------------------- */
  /*  Extra actions (equipment, maneuver effects) */
  /* -------------------------------------------- */

  /** Equipment with several actions: choose the main use or one of the extra actions. */
  async chooseAction({ event, modes = null } = {}) {
    const s = this.system;
    modes ??= this.useModes();
    const esc = (t) => foundry.utils.escapeHTML?.(String(t ?? "")) ?? String(t ?? "");
    const choice = await DialogV2.wait({
      window: { title: this.name, icon: "fa-solid fa-list" },
      classes: ["tott", "tott-use-dialog"],
      content: `<p>${game.i18n.localize("TOTT.Item.ChooseAction")}</p>`,
      buttons: modes.map((m, i) => ({ action: m.id, label: m.hint ? `${esc(m.label)} — ${esc(m.hint)}` : esc(m.label), icon: m.icon, default: i === 0 })),
      rejectClose: false
    });
    if (!choice) return null;
    if (choice === "main") return this.#useMain({ event });
    if (["one", "two", "thrown"].includes(choice)) return this.#useMain({ event, mode: choice });
    const action = s.actions[Number(choice.slice(1))];
    const res = action.resource;
    if (res && res !== "none") {
      const amount = evalStatic(action.cost, this.getRollData());
      if (res === "quantity") await this.update({ "system.quantity": Math.max(0, s.quantity - amount) });
      else if (res === "uses") { if (s.uses.value < amount && game.settings.get("tott", "enforceCosts")) return ui.notifications.warn(game.i18n.format("TOTT.Warn.NoUses", { name: this.name })); await this.update({ "system.uses.value": Math.max(0, s.uses.value - amount) }); }
      else if (!(await this.actor.consumeResource(res, amount))) return null;
    }
    return this.runExtraAction(action, { event, payAction: true, ref: { list: "actions", index: Number(choice.slice(1)) } });
  }

  /** Temporary item for an extra action, rebuilt from a chat card reference {list, index}. */
  buildExtraActionItem(ref) {
    const action = this.system[ref?.list]?.[ref?.index];
    return action ? this.#extraActionClone(action, ref) : this;
  }

  /**
   * Resolve an extra action through a temporary copy of this item with the action's settings.
   * @param {object} action  an extraAction entry
   */
  async runExtraAction(action, { event, payAction = true, ref = null } = {}) {
    if (payAction && action.activationType && !["none", "special", "minute", "hour"].includes(action.activationType)) {
      if (!(await this.actor.spendAction(action.activationType, action.activationCost ?? 1))) return null;
    }
    const temp = this.#extraActionClone(action, ref);
    if (action.resolution === "attack") return temp.rollAttack({ event, payCosts: false });
    return temp.resolve({ event });
  }

  #extraActionClone(action, ref) {
    const temp = this.clone({
      name: action.name ? `${this.name}: ${action.name}` : this.name,
      "system.resolution": action.resolution || "none",
      "system.attack.bonus": action.attackBonus || "0",
      "system.save.attribute": action.saveAttribute || "agi",
      "system.save.dc": action.saveDC || "12",
      "system.damage.parts": action.damage ? [{ formula: action.damage, type: action.damageType || "untyped" }] : [],
      "system.damage.critParts": [],
      "system.healing.formula": action.healing || "",
      "system.conditions": action.conditions ?? [],
      "system.description": action.description ? `<p>${action.description}</p>` : this.system.description,
      "system.uses.max": "", "system.cost.resource": "none"
    }, { keepId: true });
    if (ref) temp._tottExtraFlags = { extraAction: ref };
    return temp;
  }

  /* -------------------------------------------- */
  /*  Professions                                 */
  /* -------------------------------------------- */

  /**
   * Profession wage check (Chapter 9.2): (attribute modifier, min 0) + 1 + competency bonus Success Dice (d2, even = success).
   * Each success is one day of gainful employment at the competency's daily wage (Iron Pieces).
   */
  async wageCheck({ event } = {}) {
    if (this.type !== "profession" || !this.actor) return this.toChat();
    const s = this.system;
    const dice = s.wageDice ?? 1;
    const roll = await new TotTRoll(`${dice}d2even`).evaluate();
    const days = roll.total;
    const earned = Math.round(days * s.dailyWage * 100) / 100;
    const comp = CONFIG.TOTT.professionCompetency[s.competency]?.label ?? s.competency;
    const msg = await postRollCard({
      actor: this.actor, item: this, rolls: [roll], rollType: "success",
      title: `${this.name}: ${game.i18n.localize("TOTT.Profession.WageCheck")}`,
      card: {
        subtitle: `${comp} · ${s.dailyWage} IP/day · ${dice}d2`,
        description: `<p>${game.i18n.format("TOTT.Profession.WageResult", { days, earned })}</p>`,
        buttons: earned > 0 ? [{ action: "collectWages", label: game.i18n.format("TOTT.Profession.Collect", { earned }), icon: "fa-solid fa-coins", data: { amount: earned } }] : []
      }
    });
    return msg;
  }
}
