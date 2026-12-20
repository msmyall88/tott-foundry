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
   * Skill check: 1d20 + skill die + attribute modifier.
   * Having the specific sub-skill grants advantage. A category with no sub-skills is rolled as a flat 1d20.
   * @param {string} category
   * @param {object} [options]
   * @param {string} [options.subSkill]   sub-skill name
   * @param {string} [options.attribute]  attribute key override
   */
  async rollSkill(category, { subSkill = null, attribute = null, dc = null, event, ...options } = {}) {
    const C = CONFIG.TOTT;
    const skill = this.system.skills[category];
    if (!skill) return null;
    const known = subSkill ? skill.list.find(s => s.name.toLowerCase() === subSkill.toLowerCase()) : null;
    const def = subSkill ? (C.subSkills[category] ?? []).find(([n]) => n.toLowerCase() === subSkill.toLowerCase()) : null;
    const attrs = attribute ? [attribute] : (known?.attr ? [known.attr] : (def?.[1] ?? []));
    const attr = attrs.length ? attrs.reduce((best, k) => (this.system.attributes[k]?.mod ?? -99) > (this.system.attributes[best]?.mod ?? -99) ? k : best, attrs[0]) : null;
    const untrained = skill.rank <= 0;
    const parts = ["1d20"];
    const labels = [C.skillCategories[category]];
    if (!untrained) {
      parts.push(skill.die);
      labels.push(`${game.i18n.localize("TOTT.Skill.Die")} ${skill.die}`);
      if (attr) { parts.push(`@${attr}`); labels.push(C.primaryAttributes[attr]?.label); }
    } else labels.push(game.i18n.localize("TOTT.Skill.Untrained"));
    if (known) labels.push(`${known.name} (${game.i18n.localize("TOTT.Roll.Advantage")})`);
    return performRoll({
      actor: this, parts, rollType: "skill", modifierTargets: ["skill", `skill.${category}`], event, labels,
      advantage: known ? 1 : 0,
      title: subSkill ? `${C.skillCategories[category]}: ${subSkill}` : game.i18n.format("TOTT.Roll.SkillCheck", { skill: C.skillCategories[category] }),
      critSuccess: this.system.critRatio?.success, critFailure: this.system.critRatio?.failure,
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
    return true;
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
    const baseGain = Math.ceil((r.hp.max + sys.attributes.con.score) * 0.33);
    let hp = r.hp.value + baseGain;
    lines.push(`+${baseGain} HP (33% of max + CON)`);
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
    const manaGain = sys.attributes.luk.score + unexpRoll;
    const exhaustionLoss = Math.max(4, conMod + sys.compounds.end.mod + unexpRoll);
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
    }
    return 0;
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
          out[group][k] = (await new foundry.dice.Roll(formula).evaluate()).total;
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
    for (const g of pending) {
      const doc = await fromUuid(g.uuid);
      if (!doc || !(doc instanceof Item)) { ui.notifications.warn(game.i18n.format("TOTT.Warn.GrantMissing", { name: g.name || g.uuid })); continue; }
      const data = doc.toObject();
      delete data._id;
      foundry.utils.setProperty(data, "flags.tott.sourceId", source.id);
      foundry.utils.setProperty(data, "flags.tott.grantUuid", g.uuid);
      foundry.utils.setProperty(data, "flags.tott.grantLevel", g.level);
      foundry.utils.setProperty(data, "_stats.compendiumSource", g.uuid);
      toCreate.push(data);
    }
    if (!toCreate.length) return [];
    return this.createEmbeddedDocuments("Item", toCreate, { tottGranted: true });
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
