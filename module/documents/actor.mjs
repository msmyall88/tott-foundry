import { performRoll } from "../dice/rolls.mjs";
import TotTRoll from "../dice/tott-roll.mjs";
import { calculateDamage, applyCalculated, describeCalc } from "../chat/damage.mjs";
import { postInfoCard } from "../chat/cards.mjs";
import { abilityMod, getRuleset } from "../data/derived.mjs";

const { DialogV2 } = foundry.applications.api;

/**
 * ToTT Actor document.
 */
export default class TotTActor extends Actor {

  /* -------------------------------------------- */
  /*  Data                                        */
  /* -------------------------------------------- */

  /** @override */
  getRollData() {
    const data = { ...super.getRollData() };
    if (this.type === "structure") return data;
    const sys = this.system;
    for (const k of Object.keys(CONFIG.TOTT.primaryAttributes)) data[k] = sys.attributes[k]?.mod ?? 0;
    for (const k of Object.keys(CONFIG.TOTT.compoundAttributes)) data[k] = sys.compounds[k]?.mod ?? 0;
    data.level = sys.level ?? 0;
    data.proficiency = {};
    for (const [k, die] of Object.entries(sys.profDice?.weapons ?? {})) data.proficiency[k] = { rank: sys.proficiencies.weapons[k] ?? 0, die };
    for (const [k, die] of Object.entries(sys.profDice?.armor ?? {})) data.proficiency[`armor_${k}`] = { rank: sys.proficiencies.armor[k] ?? 0, die };
    const target = Array.from(game.user?.targets ?? [])[0]?.actor;
    if (target && target !== this && target.type !== "structure") {
      const t = target.system;
      data.target = {
        gac: t.defenses.gac.value, fac: t.defenses.fac.value, dac: t.defenses.dac.value, mac: t.defenses.mac.value,
        cp: t.defenses.cp.value, dp: t.defenses.dp.value, level: t.level, size: t.size
      };
    }
    return data;
  }

  /** @override */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const proto = {};
    if (this.type === "character") Object.assign(proto, { actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY, sight: { enabled: true } });
    if (this.type === "structure") Object.assign(proto, { actorLink: true });
    if (this.type !== "structure") {
      proto.bar1 = { attribute: "resources.hp" };
      proto.bar2 = { attribute: "resources.stamina" };
    }
    this.updateSource({ prototypeToken: proto });
  }

  /** Keep health statuses in sync whenever HP or fatigue change through any path. */
  async _onUpdate(changed, options, userId) {
    await super._onUpdate(changed, options, userId);
    if (userId !== game.user.id || options.tottDamage) return;
    const r = changed.system?.resources;
    if (r && ("hp" in r || "fatigue" in r)) this.updateHealthStatuses();
    if (changed.system?.currency || changed.system?.attributes || changed.system?.compounds) this.syncEncumbrance();
  }

  /** Toggle the Encumbered condition from carried weight (setting-controlled). */
  async syncEncumbrance() {
    if (!this.isCreature || !this.isOwner || !game.settings.get("tott", "encumbranceAutomation")) return;
    const enc = !!this.system.weights?.encumbered;
    if (this.statuses.has("encumbered") !== enc) await this.toggleStatusEffect("encumbered", { active: enc });
  }

  /** True for characters, NPCs and mounts. */
  get isCreature() {
    return ["character", "npc", "mount"].includes(this.type);
  }

  /* -------------------------------------------- */
  /*  Conditions                                  */
  /* -------------------------------------------- */

  /** Condition Immunity (defense step 2) blocks the condition from being applied. */
  async toggleStatusEffect(statusId, options = {}) {
    const adding = options.active ?? !this.statuses.has(statusId);
    if (adding && this.isCreature && (this.system.defenses?.conditionFinal?.[statusId] ?? 0) >= 2) {
      ui.notifications.info(game.i18n.format("TOTT.Condition.Immune", { name: this.name, condition: CONFIG.TOTT.conditions[statusId]?.name ?? statusId }));
      return false;
    }
    return super.toggleStatusEffect(statusId, options);
  }

  /** The active effect that carries a condition, if any. */
  conditionEffect(statusId) {
    return this.effects.find(e => e.statuses.has(statusId) && e.statuses.size === 1) ?? this.appliedEffects?.find(e => e.statuses.has(statusId)) ?? null;
  }

  /** Current stacks of a stacking condition (Bleed, Burn, Electrified, Hindered, Irradiated, Poison). 0 if not active. */
  getConditionStacks(statusId) {
    if (!this.statuses.has(statusId)) return 0;
    return Number(this.conditionEffect(statusId)?.getFlag?.("tott", "stacks")) || 1;
  }

  /** Set a stacking condition's stacks; 0 removes the condition. */
  async setConditionStacks(statusId, stacks) {
    stacks = Math.max(0, Math.floor(stacks));
    if (!stacks) return this.statuses.has(statusId) ? this.toggleStatusEffect(statusId, { active: false }) : null;
    if (!this.statuses.has(statusId)) {
      const ok = await this.toggleStatusEffect(statusId, { active: true });
      if (ok === false) return null;
    }
    const effect = this.conditionEffect(statusId);
    if (effect?.parent === this) await effect.setFlag("tott", "stacks", stacks);
    return effect;
  }

  /* -------------------------------------------- */
  /*  Rolls                                       */
  /* -------------------------------------------- */

  /** Primary attribute check: 1d20 + attribute modifier. */
  async rollAttribute(key, options = {}) {
    const label = CONFIG.TOTT.primaryAttributes[key]?.label ?? key;
    return performRoll({
      actor: this, parts: ["1d20", `@${key}`], rollType: "check", modifierTargets: ["check", `check.${key}`],
      title: game.i18n.format("TOTT.Roll.AttributeCheck", { attr: label }), labels: [label],
      critSuccess: this.system.critRatio?.success, critFailure: this.system.critRatio?.failure,
      target: options.dc ? { type: "dc", value: options.dc } : undefined, ...options
    });
  }

  /**
   * Saving throw: 1d20 + compound attribute modifier, meet or exceed the DC.
   * Resistance to the related damage type grants advantage, immunity auto-succeeds, weakness disadvantage, vulnerability auto-fails.
   */
  async rollSave(key, { dc = null, damageType = null, event, ...options } = {}) {
    const label = CONFIG.TOTT.compoundAttributes[key]?.label ?? key;
    let advantage = 0;
    const rollOptions = {};
    const notes = [];
    for (const [cond, saves] of Object.entries(CONFIG.TOTT.conditionMechanics.autoFailSave ?? {})) {
      if (this.statuses.has(cond) && saves.includes(key)) { rollOptions.autoFailure = true; notes.push(`${CONFIG.TOTT.conditions[cond]?.name}: automatic failure`); }
    }
    if (damageType) {
      const dr = this.system.defenses.drFinal?.[damageType] ?? 0;
      if (dr >= 2) { rollOptions.autoSuccess = true; notes.push("Immunity: automatic success"); }
      else if (dr >= 1) { advantage = 1; notes.push("Resistance: advantage"); }
      else if (dr <= -2) { rollOptions.autoFailure = true; notes.push("Vulnerability: automatic failure"); }
      else if (dr <= -1) { advantage = -1; notes.push("Weakness: disadvantage"); }
    }
    return performRoll({
      actor: this, parts: ["1d20", `@${key}`], rollType: "save", modifierTargets: ["save", `save.${key}`], event,
      title: game.i18n.format("TOTT.Roll.SavingThrow", { attr: label }), labels: [label, ...notes], advantage,
      critSuccess: this.system.critRatio?.success, critFailure: this.system.critRatio?.failure,
      target: dc ? { type: "save", value: dc } : undefined, rollOptions, ...options
    });
  }

  /** Roll Under: natural d20 must be below the score (no modifiers, no advantage). */
  async rollUnder(key, options = {}) {
    const a = this.system.attributes[key] ?? this.system.compounds[key];
    const label = CONFIG.TOTT.primaryAttributes[key]?.label ?? CONFIG.TOTT.compoundAttributes[key]?.label ?? key;
    return performRoll({
      actor: this, parts: ["1d20"], rollType: "rollUnder", skipDialog: true,
      title: game.i18n.format("TOTT.Roll.RollUnder", { attr: label }), target: { type: "under", value: a.score }, ...options
    });
  }

  /** Success Roll: Xd2, each even result is a success. */
  async rollSuccess(count = 1, options = {}) {
    return performRoll({ actor: this, parts: [`${count}d2even`], rollType: "success", isD20: false, title: game.i18n.localize("TOTT.Roll.SuccessRoll"), skipDialog: true, ...options });
  }

  /**
   * Success Roll dialog (Chapter 2.1): a normal Success Roll (Xd2, even = success) or a Crafting Success Roll
   * (base die by crafting level, +1 die per point the Crafting check exceeded the DC, +5 on a critical; a die succeeds at or above
   * the threshold = craft-DC modifier + material difficulty).
   */
  async successDialog() {
    const C = CONFIG.TOTT;
    const levels = { none: ["No Skill", 3], novice: ["Novice", 6], expert: ["Expert", 10], master: ["Master", 12] };
    const content = `
      <div class="tott-success-dialog">
        <div class="form-group"><label>${game.i18n.localize("TOTT.Success.Kind")}</label>
          <select name="kind">${Object.entries(C.successKinds).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
        <div class="form-group"><label>${game.i18n.localize("TOTT.Success.Dice")}</label><input type="number" name="count" value="1" min="1" max="100"></div>
        <fieldset class="crafting-only"><legend>${game.i18n.localize("TOTT.Success.Crafting")}</legend>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Success.CraftLevel")}</label>
            <select name="level">${Object.entries(levels).map(([k, [l, f]]) => `<option value="${k}">${l} (1d${f})</option>`).join("")}</select></div>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Success.CraftDC")}</label><input type="number" name="dc" value="10" min="0"></div>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Success.CheckResult")}</label><input type="number" name="check" value="" placeholder="—"></div>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Success.Critical")}</label><input type="checkbox" name="critical"></div>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Success.MaterialDifficulty")}</label><input type="number" name="material" value="0"></div>
          <p class="hint">${game.i18n.localize("TOTT.Success.CraftHint")}</p>
        </fieldset>
      </div>`;
    const result = await DialogV2.prompt({
      window: { title: game.i18n.localize("TOTT.Roll.SuccessRoll"), icon: "fa-solid fa-dice-two" }, content,
      render: (event, dialog) => {
        const el = dialog.element;
        const sync = () => { el.querySelector(".crafting-only").hidden = el.querySelector("[name=kind]").value !== "crafting"; };
        el.querySelector("[name=kind]").addEventListener("change", sync); sync();
      },
      ok: { label: game.i18n.localize("TOTT.Roll.Roll"), callback: (ev, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
      rejectClose: false
    });
    if (!result) return null;
    const count = Math.max(1, Number(result.count) || 1);
    if (result.kind !== "crafting") return this.rollSuccess(count);
    const faces = levels[result.level]?.[1] ?? 6;
    const dc = Number(result.dc) || 0;
    const check = result.check === "" || result.check === null ? null : Number(result.check);
    if (check !== null && check < dc && !result.critical) {
      return postInfoCard({ actor: this, title: game.i18n.localize("TOTT.Success.Crafting"), description: `<p>${game.i18n.format("TOTT.Success.CheckFailed", { check, dc })}</p>` });
    }
    const dice = check === null ? count : 1 + Math.max(0, check - dc) + (result.critical ? 5 : 0);
    const threshold = Math.max(1, abilityMod(dc) + (Number(result.material) || 0));
    return performRoll({
      actor: this, parts: [`${dice}d${faces}cs>=${threshold}`], rollType: "success", isD20: false, skipDialog: true,
      title: `${game.i18n.localize("TOTT.Success.Crafting")} (${levels[result.level][0]})`,
      labels: [game.i18n.format("TOTT.Success.Threshold", { threshold }), game.i18n.format("TOTT.Success.Required", { dc })]
    });
  }

  /**
   * Skill check (Chapter 8).
   *  Category check:  1d20 + Skill Die.
   *  Known sub-skill: 1d20 with Advantage + Skill Die + the chosen related Attribute Modifier (asks when several apply).
   *  Unknown sub-skill: 1d20 + Skill Die, no Attribute and no Advantage.
   * The category's Bonus, Penalty, Crit and Fumble modifiers always apply.
   */
  async rollSkill(category, { subSkill = null, attribute = null, dc = null, event, ...options } = {}) {
    const C = CONFIG.TOTT;
    const skill = this.system.skills[category];
    if (!skill) return null;
    const known = subSkill ? skill.list.find(s => s.name.toLowerCase() === subSkill.toLowerCase()) : null;
    const def = subSkill ? (C.subSkills[category] ?? []).find(([n]) => n.toLowerCase() === subSkill.toLowerCase()) : null;
    let attr = attribute;
    if (known && !attr) {
      const attrs = [...new Set([...(String(known.attr || "").split(",").map(a => a.trim()).filter(Boolean)), ...(def?.[1] ?? [])])].filter(k => C.primaryAttributes[k]);
      if (attrs.length > 1 && !event?.shiftKey) {
        const best = attrs.reduce((b, k) => (this.system.attributes[k]?.mod ?? -99) > (this.system.attributes[b]?.mod ?? -99) ? k : b, attrs[0]);
        attr = await DialogV2.wait({
          window: { title: `${C.skillCategories[category]}: ${known.name}` },
          content: `<p>${game.i18n.localize("TOTT.Skill.ChooseAttribute")}</p>`,
          buttons: attrs.map(k => ({ action: k, label: `${C.primaryAttributes[k].label} (${this.system.attributes[k].mod >= 0 ? "+" : ""}${this.system.attributes[k].mod})`, default: k === best })),
          rejectClose: false
        });
        if (!attr) return null;
      } else attr = attrs[0] ?? null;
    }
    const parts = ["1d20"];
    const labels = [C.skillCategories[category]];
    if (skill.rank > 0) { parts.push(skill.die); labels.push(`${game.i18n.localize("TOTT.Skill.Die")} ${skill.die}`); }
    else labels.push(game.i18n.localize("TOTT.Skill.Untrained"));
    if (known && attr) { parts.push(`@${attr}`); labels.push(C.primaryAttributes[attr]?.label); }
    if (skill.rollBonus) { parts.push(String(skill.rollBonus)); labels.push(`${game.i18n.localize("TOTT.Skill.Bonus")} +${skill.rollBonus}`); }
    if (skill.rollPenalty) { parts.push(`-${skill.rollPenalty}`); labels.push(`${game.i18n.localize("TOTT.Skill.Penalty")} −${skill.rollPenalty}`); }
    if (known) labels.push(`${known.name} (${game.i18n.localize("TOTT.Roll.Advantage")})`);
    else if (subSkill) labels.push(`${subSkill} (${game.i18n.localize("TOTT.Skill.NotKnown")})`);
    return performRoll({
      actor: this, parts, rollType: "skill", modifierTargets: ["skill", `skill.${category}`], event, labels,
      advantage: known ? 1 : 0,
      title: subSkill ? `${C.skillCategories[category]}: ${subSkill}` : game.i18n.format("TOTT.Roll.SkillCheck", { skill: C.skillCategories[category] }),
      critSuccess: skill.critSuccess ?? this.system.critRatio?.success, critFailure: skill.critFailure ?? this.system.critRatio?.failure,
      target: dc ? { type: "skill", value: dc } : undefined, ...options
    });
  }

  /** Spend and roll one Hit-Die of the given size, healing the result (+ Con modifier when addCon). */
  async rollHitDie(faces = null, { addCon = true, heal = true, chat = true } = {}) {
    const hd = this.system.resources.hitDice;
    const pool = faces ? hd.pools.find(p => p.faces === Number(faces) && p.available > 0) : hd.pools.find(p => p.available > 0);
    if (!pool) { ui.notifications.warn(game.i18n.localize("TOTT.Warn.NoHitDice")); return null; }
    const parts = [`1d${pool.faces}`];
    if (addCon) parts.push("@con");
    const roll = await performRoll({ actor: this, parts, rollType: "hitDie", isD20: false, skipDialog: true, chat, title: game.i18n.format("TOTT.Roll.HitDie", { die: pool.die }) });
    if (!roll) return null;
    const spent = foundry.utils.deepClone(hd.spent ?? {});
    spent[pool.faces] = (Number(spent[pool.faces]) || 0) + 1;
    const update = { "system.resources.hitDice.spent": spent };
    if (heal) update["system.resources.hp.value"] = Math.min(this.system.resources.hp.max, this.system.resources.hp.value + Math.max(0, roll.total));
    await this.update(update);
    return roll;
  }

  /** Roll a formula of all currently unexpended Hit-Dice (used by rests). */
  async rollUnexpendedHitDice() {
    const f = this.system.resources.hitDice.pools.filter(p => p.available > 0).map(p => `${p.available}d${p.faces}`).join(" + ");
    if (!f) return 0;
    const roll = await new TotTRoll(f).evaluate();
    return roll.total;
  }

  /* -------------------------------------------- */
  /*  Resources & Actions                         */
  /* -------------------------------------------- */

  /**
   * Spend a resource. Returns false if unavailable (and costs are enforced).
   * @param {string} resource  stamina|mana|favor|spellpower|ki|influence|hp|hitDice
   */
  async consumeResource(resource, amount = 1, { force = false } = {}) {
    if (!amount || resource === "none") return true;
    const r = this.system.resources[resource];
    if (!r) return true;
    const enforce = game.settings.get("tott", "enforceCosts") && !force;
    if (resource === "hitDice") {
      for (let i = 0; i < amount; i++) if (!(await this.rollHitDie(null, { heal: false, chat: false }))) return false;
      return true;
    }
    const current = Number(r.value) || 0;
    // Favor may go negative; everything else may not.
    if (resource !== "favor" && current < amount && enforce) {
      ui.notifications.warn(game.i18n.format("TOTT.Warn.NotEnough", { resource: CONFIG.TOTT.costResources[resource] ?? resource }));
      return false;
    }
    const update = { [`system.resources.${resource}.value`]: resource === "favor" ? current - amount : Math.max(0, current - amount) };
    if (resource === "stamina" && game.combat?.combatants.some(c => c.actor === this)) {
      update["flags.tott.combatStaminaSpent"] = (this.getFlag("tott", "combatStaminaSpent") ?? 0) + amount;
    }
    await this.update(update);
    return true;
  }

  /** Spend an action of the given type. */
  async spendAction(type, amount = 1) {
    if (!type || !CONFIG.TOTT.actionTypes[type] || !amount) return true;
    if (!game.settings.get("tott", "autoActions") || !game.combat?.started || !game.combat.combatants.some(c => c.actor === this)) return true;
    const cur = this.system.actions[type].value;
    if (cur < amount) {
      if (game.settings.get("tott", "enforceCosts")) {
        ui.notifications.warn(game.i18n.format("TOTT.Warn.NoAction", { action: CONFIG.TOTT.actionTypes[type].label }));
        return false;
      }
    }
    await this.update({ [`system.actions.${type}.value`]: Math.max(0, cur - amount) });
    await this.onActionPerformed(type);
    return true;
  }

  /**
   * Condition consequences of performing an Action: Bleeding loses HP equal to its stacks; Overheated suffers 1 Fatigue.
   * Nauseous: the caller checks failureChance() first.
   */
  async onActionPerformed(type) {
    if (this.statuses.has("bleeding")) {
      const stacks = this.getConditionStacks("bleeding");
      if (stacks) await this.applyDamage(stacks, "bleed", { ignoreDefenses: true, source: CONFIG.TOTT.conditions.bleeding.name });
    }
    if (this.statuses.has("overheated")) await this.applyDamage(1, "fatigue", { ignoreDefenses: true, source: CONFIG.TOTT.conditions.overheated.name });
  }

  /**
   * Nauseous (and similar): roll d% before an Attack Action, Bonus Action or Reaction; 1–50 fails.
   * @returns {Promise<boolean>} true if the action fails
   */
  async actionFails(type) {
    if (!["attack", "bonus", "reaction"].includes(type)) return false;
    for (const [cond, chance] of Object.entries(CONFIG.TOTT.conditionMechanics.actionFailChance ?? {})) {
      if (!this.statuses.has(cond)) continue;
      const roll = await new TotTRoll("1d100").evaluate();
      const failed = roll.total <= chance;
      await roll.toMessage({ speaker: ChatMessage.implementation.getSpeaker({ actor: this }), flavor: `${CONFIG.TOTT.conditions[cond].name}: ${game.i18n.localize(failed ? "TOTT.Condition.ActionFailed" : "TOTT.Condition.ActionProceeds")} (1–${chance} fails)` });
      if (failed) return true;
    }
    return false;
  }

  /** Refresh actions at the start of a turn. Free actions persist until the encounter ends. */
  async refreshActions({ movement = true, encounter = false } = {}) {
    const update = {};
    for (const [k, cfg] of Object.entries(CONFIG.TOTT.actionTypes)) {
      if (cfg.refresh === "round" || (encounter && cfg.refresh === "encounter")) update[`system.actions.${k}.value`] = this.system.actionMax[k];
    }
    if (movement) update["system.movementUsed"] = 0;
    return this.update(update);
  }

  /** Reset item uses that recharge on the given periods. */
  async resetUses(periods = []) {
    const updates = [];
    const data = this.getRollData();
    for (const item of this.items) {
      const u = item.system.uses;
      if (u?.max && periods.includes(u.per)) updates.push({ _id: item.id, "system.uses.value": evalStatic(u.max, data) });
      const ch = item.system.charges;
      if (ch?.max && periods.includes(ch.recharge)) updates.push({ _id: item.id, "system.charges.value": evalStatic(ch.max, data) });
    }
    if (updates.length) await this.updateEmbeddedDocuments("Item", updates);
  }

  /* -------------------------------------------- */
  /*  Damage, Healing & Dying                     */
  /* -------------------------------------------- */

  /** Convenience: apply a flat amount of a damage type (negative = healing). */
  async applyDamage(amount, type = "untyped", options = {}) {
    if (amount < 0) { type = "healing"; amount = -amount; }
    const calc = calculateDamage(this, [{ type, total: amount, dice: [] }], options);
    const receipt = await applyCalculated(this, calc, options);
    ui.notifications.info(describeCalc(this, calc));
    return receipt;
  }

  /** Synchronise Unconscious / Dying / Dead / Stable statuses with current HP and fatigue. */
  async updateHealthStatuses() {
    if (!this.isCreature || !game.settings.get("tott", "autoDying")) return;
    if (!this.isOwner) return;
    const hp = this.system.resources.hp;
    const con = this.system.attributes.con.score;
    const fatigue = this.system.resources.fatigue.value;
    const st = this.statuses;
    const dead = hp.value <= -hp.max && hp.max > 0;
    const dying = hp.value < 0 && !dead && !st.has("stable");
    // Unconscious at 0 or less, or fatigue above max HP. Consciousness returns at HP ≥ Con score (or any positive HP if never knocked out).
    let unconscious = hp.value <= 0 || fatigue > hp.max;
    if (!unconscious && st.has("unconscious") && hp.value < con && this.getFlag("tott", "knockedOut")) unconscious = true;
    const set = async (id, active) => { if (st.has(id) !== active) await this.toggleStatusEffect(id, { active, overlay: id === "dead" }); };
    await set("dead", dead);
    await set("dying", dying);
    await set("unconscious", unconscious && !dead);
    if (hp.value >= 0 && st.has("stable") && hp.value > 0) await set("stable", false);
    if (unconscious && !this.getFlag("tott", "knockedOut")) await this.setFlag("tott", "knockedOut", true);
    if (!unconscious && this.getFlag("tott", "knockedOut")) await this.unsetFlag("tott", "knockedOut");
  }

  /** Start-of-turn dying progression: negative HP doubles each round; death at −max HP. */
  async progressDying() {
    const hp = this.system.resources.hp;
    if (hp.value >= 0 || this.statuses.has("stable") || this.statuses.has("dead")) return;
    const next = Math.max(-hp.max, hp.value * 2);
    await this.update({ "system.resources.hp.value": next, "system.resources.hp.dyingRounds": hp.dyingRounds + 1 }, { tottDamage: true });
    await this.updateHealthStatuses();
    await postInfoCard({
      actor: this, title: game.i18n.localize("TOTT.Dying.Title"),
      description: next <= -hp.max ? game.i18n.format("TOTT.Dying.Dead", { name: this.name }) : game.i18n.format("TOTT.Dying.Progress", { name: this.name, hp: next, dc: (hp.dyingRounds + 1) * 4 })
    });
  }

  /** Attempt to stabilise another creature with an Assist check (DC = rounds dying × 4). */
  async rollStabilize(target) {
    if (!target) return null;
    const dc = Math.max(1, (target.system.resources.hp.dyingRounds || 1) * 4);
    const roll = await this.rollSkill("assist", { subSkill: "Aid", dc, title: game.i18n.format("TOTT.Dying.Stabilize", { name: target.name }) });
    if (roll?.outcome?.result === "success") {
      if (target.isOwner) await target.toggleStatusEffect("stable", { active: true });
      else {
        const { requestGM } = await import("../helpers/socket.mjs");
        await requestGM("toggleStatus", { actorUuid: target.uuid, status: "stable", active: true });
      }
    }
    return roll;
  }

  /* -------------------------------------------- */
  /*  Rests                                       */
  /* -------------------------------------------- */

  /** Recovery after combat: half the stamina spent, fatigue recovery, influence refresh, per-encounter resets. */
  async combatRecovery() {
    const sys = this.system;
    const r = sys.resources;
    const spent = this.getFlag("tott", "combatStaminaSpent") ?? 0;
    const endMod = Math.max(1, sys.compounds.end.mod);
    const staminaGain = Math.floor(spent / 2);
    await this.update({
      "system.resources.stamina.value": Math.min(r.stamina.max, r.stamina.value + staminaGain),
      "system.resources.fatigue.value": Math.max(0, r.fatigue.value - endMod),
      "system.resources.influence.value": r.influence.max,
      "flags.tott.combatStaminaSpent": 0
    });
    await this.refreshActions({ encounter: true });
    await this.resetUses(["round", "encounter"]);
    return postInfoCard({ actor: this, title: game.i18n.localize("TOTT.Rest.Combat"), description: `<p>+${staminaGain} Stamina, −${endMod} Fatigue, Influence refreshed, per-encounter abilities reset.</p>` });
  }

  /** Short Rest (Chapter 10). */
  async shortRest({ dialog = true } = {}) {
    const sys = this.system;
    const r = sys.resources;
    // Starving / Dehydrated: no recovery from Short Rests (Chapter 21.1).
    const blocked = CONFIG.TOTT.conditionMechanics.noShortRest.filter(c => this.statuses.has(c));
    if (blocked.length) {
      return postInfoCard({ actor: this, title: game.i18n.localize("TOTT.Rest.Short"), description: `<p>${game.i18n.format("TOTT.Rest.NoRecovery", { conditions: blocked.map(c => CONFIG.TOTT.conditions[c].name).join(", ") })}</p>` });
    }
    let spendHD = null, meditate = false;
    if (dialog) {
      const pools = r.hitDice.pools.filter(p => p.available > 0);
      const opts = [`<option value="">${game.i18n.localize("TOTT.Rest.NoHitDie")}</option>`, ...pools.map(p => `<option value="${p.faces}">${p.die} (${p.available} ${game.i18n.localize("TOTT.Rest.Available")})</option>`)].join("");
      const result = await DialogV2.prompt({
        window: { title: `${game.i18n.localize("TOTT.Rest.Short")}: ${this.name}` },
        content: `<p>${game.i18n.localize("TOTT.Rest.ShortHint")}</p>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Rest.SpendHitDie")}</label><select name="hd">${opts}</select></div>
          <div class="form-group"><label>${game.i18n.localize("TOTT.Rest.Meditate")}</label><input type="checkbox" name="meditate"></div>`,
        ok: { label: game.i18n.localize("TOTT.Rest.Short"), callback: (ev, btn) => ({ hd: btn.form.elements.hd.value, meditate: btn.form.elements.meditate.checked }) },
        rejectClose: false
      });
      if (!result) return null;
      spendHD = result.hd ? Number(result.hd) : null;
      meditate = result.meditate;
    }
    const lines = [];
    let hdResult = 0;
    let hp = r.hp.value + Math.ceil(r.hp.max * 0.1);
    lines.push(`+${Math.ceil(r.hp.max * 0.1)} HP (10%)`);
    const spent = foundry.utils.deepClone(r.hitDice.spent ?? {});
    if (spendHD) {
      const roll = await new TotTRoll(`1d${spendHD}`).evaluate();
      hdResult = roll.total;
      const gain = hdResult + sys.attributes.con.mod;
      hp += Math.max(0, gain);
      spent[spendHD] = (Number(spent[spendHD]) || 0) + 1;
      lines.push(`Hit-Die d${spendHD}: ${hdResult} + CON ${sys.attributes.con.mod} = ${gain} HP`);
    }
    const unexpended = r.hitDice.pools.reduce((t, p) => t + (p.available - (p.faces === spendHD ? 1 : 0)) * p.faces, 0);
    const manaGain = unexpended + (sys.level || 0);
    const favorGain = Math.floor(sys.attributes.dis.score / 2);
    const update = {
      "system.resources.hp.value": Math.min(r.hp.max, hp),
      "system.resources.hitDice.spent": spent,
      "system.resources.stamina.value": r.stamina.max,
      "system.resources.mana.value": Math.min(r.mana.max, r.mana.value + manaGain),
      "system.resources.favor.value": r.favor.value < r.favor.min ? Math.min(r.favor.min, r.favor.value + favorGain) : r.favor.value,
      "system.resources.influence.value": r.influence.max,
      "system.resources.fatigue.value": Math.max(0, r.fatigue.value - (sys.compounds.end.score + hdResult)),
      "system.resources.exhaustion.value": Math.max(0, r.exhaustion.value - (1 + hdResult))
    };
    if (meditate) { update["system.resources.ki.value"] = r.ki.max; lines.push("Ki restored (meditation)"); }
    lines.push("Stamina restored", `Mana +${manaGain}`, "Influence refreshed");
    await this.update(update);
    await this.resetUses(["round", "encounter", "short"]);
    await this.refreshActions({ encounter: true });
    return postInfoCard({ actor: this, title: game.i18n.localize("TOTT.Rest.Short"), description: `<ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul>` });
  }

  /** Long Rest (Chapter 10). */
  async longRest({ dialog = true } = {}) {
    const sys = this.system;
    const r = sys.resources;
    const available = r.hitDice.value;
    const maxSpend = Math.ceil(available / 2);
    let spendCount = 0;
    if (dialog) {
      const result = await DialogV2.prompt({
        window: { title: `${game.i18n.localize("TOTT.Rest.Long")}: ${this.name}` },
        content: `<p>${game.i18n.localize("TOTT.Rest.LongHint")}</p>
          <div class="form-group"><label>${game.i18n.format("TOTT.Rest.SpendHitDice", { max: maxSpend })}</label><input type="number" name="count" value="0" min="0" max="${maxSpend}"></div>`,
        ok: { label: game.i18n.localize("TOTT.Rest.Long"), callback: (ev, btn) => Math.clamp(Number(btn.form.elements.count.value) || 0, 0, maxSpend) },
        rejectClose: false
      });
      if (result === null || result === undefined) return null;
      spendCount = result;
    }
    const lines = [];
    const conMod = sys.attributes.con.mod;
    // Starving / Dehydrated: only half the normal recovery from Long Rests.
    const halved = CONFIG.TOTT.conditionMechanics.noShortRest.filter(c => this.statuses.has(c));
    const rf = halved.length ? 0.5 : 1;
    const baseGain = Math.ceil((r.hp.max + sys.attributes.con.score) * 0.33 * rf);
    let hp = r.hp.value + baseGain;
    lines.push(`+${baseGain} HP (33% of max + CON)`);
    if (halved.length) lines.push(game.i18n.format("TOTT.Rest.HalfRecovery", { conditions: halved.map(c => CONFIG.TOTT.conditions[c].name).join(", ") }));
    const spent = foundry.utils.deepClone(r.hitDice.spent ?? {});
    // Spend Hit-Dice (largest first); Con modifier added once.
    let hdTotal = 0;
    let remaining = spendCount;
    for (const p of r.hitDice.pools) {
      const n = Math.min(remaining, p.available - (Number(spent[p.faces] || 0) - p.spent));
      if (n <= 0) continue;
      const roll = await new TotTRoll(`${n}d${p.faces}`).evaluate();
      hdTotal += roll.total;
      spent[p.faces] = (Number(spent[p.faces]) || 0) + n;
      remaining -= n;
      lines.push(`${n}d${p.faces} Hit-Dice: ${roll.total}`);
    }
    if (spendCount) { hp += Math.max(0, hdTotal + conMod); lines.push(`CON modifier ${conMod >= 0 ? "+" : ""}${conMod}`); }
    // Unexpended Hit-Dice roll (after spending) for mana & exhaustion.
    const unexpendedFormula = r.hitDice.pools.map(p => ({ f: p.faces, n: p.total - (Number(spent[p.faces]) || 0) })).filter(x => x.n > 0).map(x => `${x.n}d${x.f}`).join(" + ");
    const unexpRoll = unexpendedFormula ? (await new TotTRoll(unexpendedFormula).evaluate()).total : 0;
    // Regain 1 + ½ Con mod Hit-Dice (min 1), largest first.
    let regain = Math.max(1, 1 + Math.floor(conMod / 2));
    for (const p of r.hitDice.pools) {
      const used = Number(spent[p.faces]) || 0;
      const back = Math.min(used, regain);
      spent[p.faces] = used - back;
      regain -= back;
      if (regain <= 0) break;
    }
    lines.push(`Regained ${Math.max(1, 1 + Math.floor(conMod / 2))} Hit-Dice`);
    const manaGain = Math.floor((sys.attributes.luk.score + unexpRoll) * rf);
    const exhaustionLoss = Math.floor(Math.max(4, conMod + sys.compounds.end.mod + unexpRoll) * rf);
    // Eldritch: uncast spellpower refunded.
    const prepared = this.items.filter(i => i.type === "spell" && i.system.prepared);
    await this.update({
      "system.resources.hp.value": Math.min(r.hp.max, hp),
      "system.resources.hitDice.spent": spent,
      "system.resources.stamina.value": r.stamina.max,
      "system.resources.mana.value": Math.min(r.mana.max + r.mana.burn, r.mana.value + manaGain),
      "system.resources.mana.burn": 0,
      "system.resources.favor.value": Math.max(r.favor.value, r.favor.min),
      "system.resources.influence.value": r.influence.max,
      "system.resources.spellpower.value": r.spellpower.max,
      "system.resources.spellpower.committed": 0,
      "system.resources.fatigue.value": 0,
      "system.resources.exhaustion.value": Math.max(0, r.exhaustion.value - exhaustionLoss)
    });
    if (prepared.length) await this.updateEmbeddedDocuments("Item", prepared.map(i => ({ _id: i.id, "system.prepared": false })));
    lines.push("Stamina restored", `Mana +${manaGain} (Luck + unexpended Hit-Dice ${unexpRoll})`, "Favor restored to minimum", "Spellpower restored", "Fatigue removed", `Exhaustion −${exhaustionLoss}`);
    await this.resetUses(["round", "encounter", "short", "long", "day"]);
    await this.refreshActions({ encounter: true });
    return postInfoCard({ actor: this, title: game.i18n.localize("TOTT.Rest.Long"), description: `<ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul>` });
  }

  /** Extended Rest (7 days): full recovery; pending XP becomes available. */
  async extendedRest() {
    const ok = await DialogV2.confirm({ window: { title: `${game.i18n.localize("TOTT.Rest.Extended")}: ${this.name}` }, content: `<p>${game.i18n.localize("TOTT.Rest.ExtendedHint")}</p>` });
    if (!ok) return null;
    const r = this.system.resources;
    const update = {
      "system.resources.hp.value": r.hp.max, "system.resources.hp.dyingRounds": 0,
      "system.resources.hitDice.spent": {}, "system.resources.stamina.value": r.stamina.max,
      "system.resources.mana.value": r.mana.max + r.mana.burn, "system.resources.mana.burn": 0,
      "system.resources.favor.value": Math.max(r.favor.value, r.favor.min), "system.resources.ki.value": r.ki.max,
      "system.resources.influence.value": r.influence.max, "system.resources.spellpower.value": r.spellpower.max,
      "system.resources.spellpower.committed": 0, "system.resources.fatigue.value": 0, "system.resources.exhaustion.value": 0
    };
    for (const k of Object.keys(CONFIG.TOTT.primaryAttributes)) update[`system.attributes.${k}.damage`] = 0;
    for (const k of Object.keys(CONFIG.TOTT.compoundAttributes)) update[`system.compounds.${k}.damage`] = 0;
    let xpLine = "";
    if (this.type === "character") {
      const xp = this.system.details.xp;
      update["system.details.xp.available"] = xp.available + xp.pending;
      update["system.details.xp.pending"] = 0;
      if (xp.pending) xpLine = `<li>${xp.pending} pending XP is now available</li>`;
    }
    await this.update(update);
    await this.resetUses(["round", "encounter", "short", "long", "day", "extended"]);
    await this.refreshActions({ encounter: true });
    return postInfoCard({ actor: this, title: game.i18n.localize("TOTT.Rest.Extended"), description: `<ul><li>Full recovery of all resources, Hit-Dice and attribute damage</li>${xpLine}</ul>` });
  }

  /* -------------------------------------------- */
  /*  Experience & Advancement                    */
  /* -------------------------------------------- */

  /**
   * Cost of an advancement purchase.
   * @param {string} kind   attribute|compound|subSkill|resource|classLevel|weaponProf|armorProf
   * @param {string} key
   */
  advancementCost(kind, key) {
    const sys = this.system;
    switch (kind) {
      case "attribute": {
        const a = sys.attributes[key];
        const target = a.base + 1;
        return Math.max(1, Math.round((target / Math.max(1, a.racialMax)) * 1000));
      }
      case "subSkill": return 100 + 50 * (sys.skills[key]?.list.length ?? 0);
      case "resource": return 100 * ((sys.invest[key] || 0) + 1);
      case "classLevel": {
        if (game.settings.get("tott", "classLevelCost") === "flat") return 100;
        return ((sys.level || 0) + 1) * 100;
      }
      case "weaponProf": return 100 * ((sys.proficiencies.weapons[key] || 0) + 1);
      case "armorProf": return 100 * ((sys.proficiencies.armor[key] || 0) + 1);
      case "language": return CONFIG.TOTT.languageCost;
      case "action": return CONFIG.TOTT.actionPurchase.cost;
      case "feat": return 0; // the feature's own XP cost is used
    }
    return 0;
  }

  /* -------------------------------------------- */
  /*  Requirements                                */
  /* -------------------------------------------- */

  /**
   * Check a feature's structured requirements against this actor.
   * @returns {{met:boolean, results:{label:string, met:boolean}[]}}
   */
  checkRequirements(item) {
    const C = CONFIG.TOTT;
    const req = item.system.requirements ?? {};
    const sys = this.system;
    const list = req.list ?? [];
    const lc = (v) => String(v ?? "").trim().toLowerCase();
    const results = list.map(r => {
      const n = Number(r.value) || 0;
      let met = true, label = "";
      switch (r.type) {
        case "attr": met = (sys.attributes?.[r.key]?.score ?? 0) >= n; label = `${C.primaryAttributes[r.key]?.label ?? r.key} ${n}+`; break;
        case "comp": met = (sys.compounds?.[r.key]?.score ?? 0) >= n; label = `${C.compoundAttributes[r.key]?.label ?? r.key} ${n}+`; break;
        case "level": met = (sys.level ?? 0) >= n; label = `Level ${n}+`; break;
        case "firstLevel": met = (sys.level ?? 0) <= 1; label = "1st Level Only"; break;
        case "feature": met = this.items.some(i => ["feature", "ability", "maneuver", "spell"].includes(i.type) && lc(i.name) === lc(r.value)); label = `Has ${r.value}`; break;
        case "class": met = this.items.some(i => i.type === "class" && lc(i.name) === lc(r.value)); label = `${r.value} class`; break;
        case "classLevel": { const [name, lvl] = String(r.value).split(/\s*[:=]\s*/); met = this.items.some(i => i.type === "class" && lc(i.name) === lc(name) && i.system.levels >= (Number(lvl) || 1)); label = `${name} ${lvl}+`; break; }
        case "race": met = this.items.some(i => i.type === "race" && lc(i.name) === lc(r.value)); label = `Race: ${r.value}`; break;
        case "folk": met = this.items.some(i => i.type === "race" && lc(i.system.folk) === lc(r.key || r.value)); label = `Folk: ${C.folkTypes[r.key] ?? r.value}`; break;
        case "subSkill": met = Object.values(sys.skills ?? {}).some(sk => sk.list?.some(x => lc(x.name) === lc(r.value))); label = `Sub-Skill: ${r.value}`; break;
        case "sex": met = lc(sys.details?.sex) === lc(r.key || r.value); label = C.sexes[r.key] ?? r.value; break;
        default: met = true; label = r.value || r.key || "—";
      }
      return { label, met, enforced: r.type !== "custom" };
    });
    const enforced = results.filter(r => r.enforced);
    const met = !enforced.length || (req.mode === "all" ? enforced.every(r => r.met) : enforced.some(r => r.met));
    return { met, results };
  }

  /* -------------------------------------------- */
  /*  Sub-skills granted by items                 */
  /* -------------------------------------------- */

  /** Add sub-skills from a class / background / profession. Returns the number added. */
  async grantSubSkills(source, list) {
    const C = CONFIG.TOTT;
    if (!list?.length || !this.system.skills) return 0;
    const update = {};
    let added = 0;
    for (const { category, name } of list) {
      if (!name || !this.system.skills[category]) continue;
      const path = `system.skills.${category}.list`;
      const cur = update[path] ?? foundry.utils.deepClone(this.system.skills[category].list);
      if (cur.some(s => s.name.toLowerCase() === name.toLowerCase())) continue;
      const def = (C.subSkills[category] ?? []).find(([n]) => n.toLowerCase() === name.toLowerCase());
      cur.push({ name: def?.[0] ?? name, attr: (def?.[1] ?? []).join(","), source: source.name });
      update[path] = cur;
      added++;
    }
    if (added) await this.update(update);
    return added;
  }

  /** Remove the sub-skills that a source item added. */
  async removeSubSkills(source) {
    const update = {};
    for (const [k, sk] of Object.entries(this.system.skills ?? {})) {
      const keep = sk.list.filter(s => s.source !== source.name);
      if (keep.length !== sk.list.length) update[`system.skills.${k}.list`] = keep;
    }
    if (Object.keys(update).length) await this.update(update);
  }

  /**
   * Buy an advancement with available XP. Records a history entry that can be reversed.
   * @returns {Promise<boolean>}
   */
  async purchaseAdvancement(kind, key, { name = "", attr = "", free = false } = {}) {
    if (this.type !== "character") return false;
    const sys = this.system;
    const C = CONFIG.TOTT;
    const cost = free ? 0 : this.advancementCost(kind, key);
    if (!free && sys.details.xp.available < cost) {
      ui.notifications.warn(game.i18n.format("TOTT.Warn.NotEnoughXP", { cost }));
      return false;
    }
    const update = {};
    let label = "", prev = "", next = "";
    const data = { kind, key };
    switch (kind) {
      case "attribute": {
        const a = sys.attributes[key];
        if (a.base >= a.racialMax) { ui.notifications.warn(game.i18n.localize("TOTT.Warn.AtRacialMax")); return false; }
        prev = a.base; next = a.base + 1;
        update[`system.attributes.${key}.base`] = next;
        if (a.original === null) update[`system.attributes.${key}.original`] = a.base;
        label = C.primaryAttributes[key].label;
        break;
      }
      case "subSkill": {
        if (!name) return false;
        const list = foundry.utils.deepClone(sys.skills[key].list);
        if (list.some(s => s.name.toLowerCase() === name.toLowerCase())) { ui.notifications.warn(game.i18n.localize("TOTT.Warn.HaveSkill")); return false; }
        const def = (C.subSkills[key] ?? []).find(([n]) => n === name);
        list.push({ name, attr: attr || def?.[1]?.[0] || "", source: "xp" });
        update[`system.skills.${key}.list`] = list;
        label = `${C.skillCategories[key]}: ${name}`; prev = sys.skills[key].die; next = C.skillDice[Math.min(10, sys.skills[key].rank + 1)];
        data.name = name;
        break;
      }
      case "resource": {
        const tier = sys.invest[key] || 0;
        if (tier >= 10) return false;
        update[`system.invest.${key}`] = tier + 1;
        label = C.resourceInvestment[key].label; prev = `Tier ${tier}`; next = `Tier ${tier + 1}`;
        break;
      }
      case "weaponProf": case "armorProf": {
        const group = kind === "weaponProf" ? "weapons" : "armor";
        const rank = sys.proficiencies[group][key] || 0;
        if (rank >= 10) return false;
        update[`system.proficiencies.${group}.${key}`] = rank + 1;
        label = (kind === "weaponProf" ? C.weaponCategories[key] : C.armorProficiencies[key]) ?? key;
        prev = C.skillDice[rank]; next = C.skillDice[rank + 1];
        break;
      }
      case "classLevel": {
        const cls = this.items.get(key);
        if (!cls || cls.system.levels >= cls.system.maxLevel) return false;
        label = cls.name; prev = cls.system.levels; next = cls.system.levels + 1;
        await cls.levelUp();
        break;
      }
      case "language": {
        // key = language key, name = "spoken" | "written"
        const mode = name === "written" ? "written" : "spoken";
        const known = sys.languages?.[mode] ?? [];
        if (known.includes(key)) { ui.notifications.warn(game.i18n.localize("TOTT.Warn.HaveLanguage")); return false; }
        update[`system.languages.${mode}`] = [...known, key];
        label = `${C.languages[key]?.label ?? key} (${game.i18n.localize(mode === "written" ? "TOTT.Language.Written" : "TOTT.Language.Spoken")})`;
        prev = "—"; next = game.i18n.localize("TOTT.Language.Learned");
        data.name = mode;
        break;
      }
      case "action": {
        if (!C.actionPurchase.types.includes(key)) return false;
        const cur = sys.actions[key].purchased || 0;
        update[`system.actions.${key}.purchased`] = cur + 1;
        label = C.actionTypes[key].label; prev = String(sys.actionMax[key]); next = String(sys.actionMax[key] + 1);
        break;
      }
      case "feat": {
        // key = feature UUID
        const feat = await fromUuid(key);
        if (!feat || feat.type !== "feature") return false;
        const realCost = free ? 0 : (Number(feat.system.xpCost) || 0);
        if (!free && sys.details.xp.available < realCost) { ui.notifications.warn(game.i18n.format("TOTT.Warn.NotEnoughXP", { cost: realCost })); return false; }
        const check = this.checkRequirements(feat);
        if (!check.met && !game.user.isGM) { ui.notifications.warn(game.i18n.format("TOTT.Warn.RequirementsNotMet", { name: feat.name })); return false; }
        if (this.items.some(i => i.type === "feature" && i.name === feat.name) && !feat.system.repeatable) { ui.notifications.warn(game.i18n.localize("TOTT.Warn.HaveFeat")); return false; }
        const itemData = feat.toObject(); delete itemData._id;
        foundry.utils.setProperty(itemData, "_stats.compendiumSource", feat.uuid);
        const [created] = await this.createEmbeddedDocuments("Item", [itemData], { tottPurchased: true });
        label = feat.name; prev = "—"; next = game.i18n.localize("TOTT.Advancement.Purchased");
        data.itemId = created?.id;
        const history = foundry.utils.deepClone(sys.history ?? []);
        history.push({ date: new Date().toISOString(), label, prev, next, cost: realCost, source: kind, user: game.user.name, reversed: false, data });
        await this.update({ "system.details.xp.available": sys.details.xp.available - realCost, "system.details.xp.spent": sys.details.xp.spent + realCost, "system.history": history });
        return true;
      }
      default: return false;
    }
    const history = foundry.utils.deepClone(sys.history ?? []);
    history.push({ date: new Date().toISOString(), label, prev: String(prev), next: String(next), cost, source: kind, user: game.user.name, reversed: false, data });
    update["system.details.xp.available"] = sys.details.xp.available - cost;
    update["system.details.xp.spent"] = sys.details.xp.spent + cost;
    update["system.history"] = history;
    await this.update(update);
    return true;
  }

  /** Reverse a history entry (refunds XP). Only the most recent unreversed purchase of a given item can be undone safely. */
  async reverseAdvancement(index) {
    const sys = this.system;
    const history = foundry.utils.deepClone(sys.history ?? []);
    const h = history[index];
    if (!h || h.reversed) return false;
    const update = {};
    const { kind, key, name } = h.data ?? {};
    switch (kind) {
      case "attribute": update[`system.attributes.${key}.base`] = Number(h.prev); break;
      case "subSkill": update[`system.skills.${key}.list`] = sys.skills[key].list.filter(s => s.name !== name); break;
      case "resource": update[`system.invest.${key}`] = Math.max(0, (sys.invest[key] || 0) - 1); break;
      case "weaponProf": update[`system.proficiencies.weapons.${key}`] = Math.max(0, (sys.proficiencies.weapons[key] || 0) - 1); break;
      case "armorProf": update[`system.proficiencies.armor.${key}`] = Math.max(0, (sys.proficiencies.armor[key] || 0) - 1); break;
      case "classLevel": { const cls = this.items.get(key); if (cls) await cls.levelDown(); break; }
      case "language": { const mode = name === "written" ? "written" : "spoken"; update[`system.languages.${mode}`] = (sys.languages?.[mode] ?? []).filter(l => l !== key); break; }
      case "action": update[`system.actions.${key}.purchased`] = Math.max(0, (sys.actions[key].purchased || 0) - 1); break;
      case "feat": { const it = this.items.get(h.data.itemId); if (it) await it.delete(); break; }
    }
    h.reversed = true;
    update["system.history"] = history;
    update["system.details.xp.available"] = sys.details.xp.available + h.cost;
    update["system.details.xp.spent"] = Math.max(0, sys.details.xp.spent - h.cost);
    await this.update(update);
    return true;
  }

  /** Award XP (to pending, or directly available). */
  async awardXP(amount, { pending = true } = {}) {
    if (this.type !== "character") return;
    const path = pending ? "system.details.xp.pending" : "system.details.xp.available";
    return this.update({ [path]: foundry.utils.getProperty(this, path) + amount });
  }

  /* -------------------------------------------- */
  /*  Attribute Generation                        */
  /* -------------------------------------------- */

  /** The race's attribute/compound roll definitions. */
  get raceRolls() {
    const race = this.items.find(i => i.type === "race");
    if (!race) return null;
    return { attributes: race.system.attributes, compounds: race.system.compounds, race };
  }

  /** Sex rule: which attributes reroll 1s during generation (group house rule). */
  get rerollAttributes() {
    let on = true;
    try { on = game.settings.get("tott", "sexModifiers"); } catch { /* not ready */ }
    if (!on) return [];
    return CONFIG.TOTT.sexModifiers[this.system.details?.sex]?.reroll ?? [];
  }

  /** Human-readable note shown in the generator. */
  get rerollNote() {
    const keys = this.rerollAttributes;
    if (!keys.length) return "";
    return game.i18n.format("TOTT.Generation.RerollOnes", { sex: CONFIG.TOTT.sexes[this.system.details.sex], attrs: keys.map(k => CONFIG.TOTT.primaryAttributes[k].label).join(", ") });
  }

  /** The formula actually rolled for an attribute (1s rerolled once and kept, per the sex rule). */
  generationFormula(group, key, formula) {
    if (group === "attributes" && this.rerollAttributes.includes(key)) return String(formula).replace(/(\d*d\d+)(?!r)/g, "$1r1");
    return formula;
  }

  /** Roll one full set of attributes from the race formulas. method: "roll" | "average" */
  async rollAttributeSet(method = "roll") {
    const rr = this.raceRolls;
    if (!rr) return null;
    const out = { attributes: {}, compounds: {} };
    for (const group of ["attributes", "compounds"]) {
      for (const [k, def] of Object.entries(rr[group])) {
        const formula = def.formula || "0";
        if (method === "average") {
          const roll = new foundry.dice.Roll(formula);
          const min = (await roll.clone().evaluate({ minimize: true })).total;
          const max = (await roll.clone().evaluate({ maximize: true })).total;
          out[group][k] = Math.floor((min + max) / 2);
        } else {
          out[group][k] = (await new foundry.dice.Roll(this.generationFormula(group, k, formula)).evaluate()).total;
        }
      }
    }
    return out;
  }

  /** Write a generated set into the actor (attribute base and compound racial base). */
  async applyAttributeSet(set) {
    const update = {};
    for (const [k, v] of Object.entries(set.attributes ?? {})) { update[`system.attributes.${k}.base`] = v; update[`system.attributes.${k}.original`] = v; }
    for (const [k, v] of Object.entries(set.compounds ?? {})) update[`system.compounds.${k}.base`] = v;
    return this.update(update);
  }

  /* -------------------------------------------- */
  /*  Grants (source propagation)                 */
  /* -------------------------------------------- */

  /**
   * Create the items granted by a source item up to a given level.
   * @param {Item} source
   * @param {object} [options]
   * @param {number} [options.minLevel=0]
   * @param {number} [options.maxLevel=Infinity]
   * @param {object[]} [options.grants]  explicit grant list (defaults to source.system.grants)
   */
  async applyGrants(source, { minLevel = 0, maxLevel = Infinity, grants = null } = {}) {
    const list = (grants ?? source.system.grants ?? []).filter(g => g.uuid && g.level >= minLevel && g.level <= maxLevel);
    if (!list.length) return [];
    const existing = new Set(this.items.filter(i => i.getFlag("tott", "sourceId") === source.id).map(i => i.getFlag("tott", "grantUuid")));
    let pending = list.filter(g => !existing.has(g.uuid));
    const optional = pending.filter(g => g.optional);
    if (optional.length) {
      const content = `<p>${game.i18n.format("TOTT.Grants.Optional", { name: source.name })}</p>` +
        optional.map((g, i) => `<div class="form-group"><label>${g.name || g.uuid} (L${g.level})</label><input type="checkbox" name="g${i}" checked></div>`).join("");
      const chosen = await DialogV2.prompt({
        window: { title: game.i18n.localize("TOTT.Grants.Title") }, content,
        ok: { callback: (ev, btn) => optional.filter((g, i) => btn.form.elements[`g${i}`].checked) },
        rejectClose: false
      }) ?? [];
      pending = pending.filter(g => !g.optional || chosen.includes(g));
    }
    const toCreate = [];
    const toDelete = [];
    for (const g of pending) {
      const doc = await fromUuid(g.uuid);
      if (!doc || !(doc instanceof Item)) { ui.notifications.warn(game.i18n.format("TOTT.Warn.GrantMissing", { name: g.name || g.uuid })); continue; }
      const data = doc.toObject();
      delete data._id;
      foundry.utils.setProperty(data, "flags.tott.sourceId", source.id);
      foundry.utils.setProperty(data, "flags.tott.grantUuid", g.uuid);
      foundry.utils.setProperty(data, "flags.tott.grantLevel", g.level);
      foundry.utils.setProperty(data, "_stats.compendiumSource", g.uuid);
      // Upgrades replace the earlier rank ("Name II" replaces "Name I"), or the feature named in "replaces".
      const replaced = this.findReplacedGrant(source, data.name, g.replaces);
      if (replaced) {
        const old = replaced.toObject();
        foundry.utils.setProperty(data, "flags.tott.replacedData", old);
        toDelete.push(replaced.id);
      }
      toCreate.push(data);
    }
    if (toDelete.length) await this.deleteEmbeddedDocuments("Item", toDelete, { tottKeepChildren: true, tottReplaced: true });
    if (!toCreate.length) return [];
    return this.createEmbeddedDocuments("Item", toCreate, { tottGranted: true });
  }

  /**
   * The owned item a newly granted item supersedes.
   * @param {Item} source        granting item
   * @param {string} name        new item's name
   * @param {string} [replaces]  explicit name of the replaced item; blank = automatic by roman numeral rank
   */
  findReplacedGrant(source, name, replaces = "") {
    const fromSource = this.items.filter(i => i.getFlag("tott", "sourceId") === source.id);
    if (replaces) return fromSource.find(i => i.name.toLowerCase() === replaces.toLowerCase()) ?? null;
    const m = String(name).match(/^(.*?)\s+(I{1,3}|IV|V|VI{0,3}|IX|X)$/);
    if (!m) return null;
    const numerals = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    const rank = numerals.indexOf(m[2]);
    if (rank <= 0) return null;
    const lower = new Set(numerals.slice(0, rank).map(n => `${m[1]} ${n}`.toLowerCase()));
    return fromSource.filter(i => lower.has(i.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
  }

  /** Items created by a given source item (recursively). */
  grantedBy(sourceId) {
    const direct = this.items.filter(i => i.getFlag("tott", "sourceId") === sourceId);
    return direct.flatMap(i => [i, ...this.grantedBy(i.id)]);
  }
}

/** Evaluate a deterministic formula (e.g. uses max "@con + 2") synchronously. */
export function evalStatic(formula, data = {}) {
  if (formula === "" || formula === null || formula === undefined) return 0;
  if (Number.isFinite(Number(formula))) return Number(formula);
  try {
    const r = new foundry.dice.Roll(String(formula), data);
    return r.evaluateSync({ strict: false }).total ?? 0;
  } catch (err) {
    console.warn(`ToTT | Could not evaluate "${formula}"`, err);
    return 0;
  }
}

export { abilityMod, getRuleset };
