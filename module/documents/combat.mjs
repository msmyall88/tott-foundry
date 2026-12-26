import { getRuleset } from "../data/derived.mjs";
import { postInfoCard } from "../chat/cards.mjs";

/**
 * ToTT Combat (Chapter 16 / Implementation Guide: Initiative).
 *  - Initiative = 1d20 + Initiative modifier + 1d100/100 (two decimal places). Social encounters use Entrancement.
 *  - Heroic & Hardcore: a natural 20 grants an extra turn at the end of the round (actions refresh, movement does not).
 *  - Hardcore: initiative is rerolled every round and a natural 1 loses the turn.
 *  - Ties: players first, then (optionally) Agility → Initiative → Dexterity.
 */
export class TotTCombat extends Combat {
  get rules() {
    return CONFIG.TOTT.rulesetData[getRuleset()] ?? CONFIG.TOTT.rulesetData.standard;
  }

  get isSocial() {
    return !!this.getFlag("tott", "social");
  }

  /** @override */
  _sortCombatants(a, b) {
    const ia = Number.isNumeric(a.initiative) ? a.initiative : -Infinity;
    const ib = Number.isNumeric(b.initiative) ? b.initiative : -Infinity;
    if (ib !== ia) return ib - ia;
    // Extra turns go after their original.
    const ea = a.getFlag?.("tott", "extraTurn") ? 1 : 0;
    const eb = b.getFlag?.("tott", "extraTurn") ? 1 : 0;
    if (ea !== eb) return ea - eb;
    const tie = game.settings.get("tott", "tieResolution");
    if (tie !== "stable") {
      const pa = a.hasPlayerOwner ? 1 : 0;
      const pb = b.hasPlayerOwner ? 1 : 0;
      if (pb !== pa) return pb - pa;
    }
    if (tie === "attributePriority") {
      for (const path of ["compounds.agi.score", "compounds.ini.score", "attributes.dex.score"]) {
        const va = foundry.utils.getProperty(a.actor?.system ?? {}, path) ?? 0;
        const vb = foundry.utils.getProperty(b.actor?.system ?? {}, path) ?? 0;
        if (vb !== va) return vb - va;
      }
    }
    return (a.name ?? "").localeCompare(b.name ?? "") || (a.id > b.id ? 1 : -1);
  }

  /** @override — roll initiative, record natural results and handle natural 20 / natural 1. */
  async rollInitiative(ids, { formula = null, updateTurn = true, messageOptions = {} } = {}) {
    ids = typeof ids === "string" ? [ids] : Array.from(ids);
    const currentId = this.combatant?.id;
    const updates = [];
    const messages = [];
    const naturals = [];
    for (const [i, id] of ids.entries()) {
      const combatant = this.combatants.get(id);
      if (!combatant?.isOwner || combatant.getFlag("tott", "extraTurn")) continue;
      const roll = combatant.getInitiativeRoll(formula);
      await roll.evaluate();
      const d20 = roll.dice.find(d => d.faces === 20);
      const natural = d20?.results.find(r => r.active)?.result ?? null;
      let total = roll.total;
      const halvedBy = CONFIG.TOTT.conditionMechanics.halfInitiative.filter(c => combatant.actor?.statuses?.has(c));
      if (halvedBy.length) total = total / 2;
      updates.push({ _id: id, initiative: Math.round(total * 100) / 100, "flags.tott.natural": natural, "flags.tott.skipTurn": false });
      naturals.push({ combatant, natural });
      const speaker = ChatMessage.implementation.getSpeaker({ actor: combatant.actor, token: combatant.token, alias: combatant.name });
      let flavor = game.i18n.format("COMBAT.RollsInitiative", { name: combatant.name });
      if (halvedBy.length) flavor += ` — ${halvedBy.map(c => CONFIG.TOTT.conditions[c].name).join(", ")}: ${game.i18n.localize("TOTT.Combat.Halved")} (${Math.round(total * 100) / 100})`;
      if (natural === 20 && this.rules.nat20ExtraTurn) flavor += ` — ${game.i18n.localize("TOTT.Combat.ExtraTurn")}`;
      if (natural === 1 && this.rules.nat1LoseTurn) flavor += ` — ${game.i18n.localize("TOTT.Combat.LoseTurn")}`;
      const chatData = foundry.utils.mergeObject({ speaker, flavor, flags: { "core.initiativeRoll": true } }, messageOptions);
      const msg = await roll.toMessage(chatData, { create: false });
      if (combatant.token?.hidden || combatant.hidden) msg.whisper = ChatMessage.implementation.getWhisperRecipients("GM").map(u => u.id);
      if (i > 0) msg.sound = null;
      messages.push(msg);
    }
    if (!updates.length) return this;
    await this.updateEmbeddedDocuments("Combatant", updates);
    if (game.user.isGM || this.isOwner) await this.#handleNaturals(naturals);
    if (updateTurn && currentId) await this.update({ turn: this.turns.findIndex(t => t.id === currentId) });
    await ChatMessage.implementation.create(messages);
    return this;
  }

  /** Create extra-turn combatants for natural 20s and flag natural 1s (Hardcore). */
  async #handleNaturals(naturals) {
    if (!game.user.isGM) return;
    const create = [];
    const skip = [];
    for (const { combatant, natural } of naturals) {
      if (natural === 20 && this.rules.nat20ExtraTurn && !this.combatants.some(c => c.getFlag("tott", "extraTurn") === combatant.id)) {
        create.push({
          actorId: combatant.actorId, tokenId: combatant.tokenId, sceneId: combatant.sceneId, hidden: combatant.hidden,
          name: `${combatant.name} (${game.i18n.localize("TOTT.Combat.ExtraTurnShort")})`, img: combatant.img,
          initiative: -1000, flags: { tott: { extraTurn: combatant.id } }
        });
      }
      if (natural === 1 && this.rules.nat1LoseTurn) skip.push({ _id: combatant.id, "flags.tott.skipTurn": true });
    }
    if (create.length) await this.createEmbeddedDocuments("Combatant", create);
    if (skip.length) await this.updateEmbeddedDocuments("Combatant", skip);
  }

  /** @override — skip combatants who lost their turn. */
  async nextTurn() {
    const result = await super.nextTurn();
    let guard = this.turns.length;
    while (guard-- > 0 && this.combatant?.getFlag("tott", "skipTurn") && this.started) {
      await this.combatant.setFlag("tott", "skipTurn", false);
      await super.nextTurn();
    }
    return result;
  }

  /** @override — clear extra turns; Hardcore rerolls initiative every round. */
  async nextRound() {
    if (game.user.isGM) {
      const extras = this.combatants.filter(c => c.getFlag("tott", "extraTurn")).map(c => c.id);
      if (extras.length) await this.deleteEmbeddedDocuments("Combatant", extras);
    }
    const result = await super.nextRound();
    if (this.rules.initiativeEachRound && game.user.isGM) {
      await this.rollInitiative(this.combatants.map(c => c.id), { updateTurn: false, messageOptions: { rollMode: "gmroll" } });
      await this.update({ turn: 0 });
    }
    return result;
  }

  /** Each creature fighting in this combat once, even when several combatants share an actor. */
  get creatures() {
    const seen = new Set();
    const out = [];
    for (const c of this.combatants) {
      const a = c.actor;
      if (!a || a.type === "structure" || !a.isCreature || seen.has(a)) continue;
      seen.add(a);
      out.push(a);
    }
    return out;
  }

  /** @override — every creature's actions and movement recover at the start of each round (runs for the active GM). */
  async _onStartRound(context) {
    await super._onStartRound?.(context);
    if (!game.settings.get("tott", "autoActions")) return;
    for (const actor of this.creatures) {
      await actor.refreshActions({ movement: true });
      await actor.resetUses(["round"]);
    }
  }

  /** @override — start-of-turn upkeep (runs for the active GM). */
  async _onStartTurn(combatant, context) {
    await super._onStartTurn?.(combatant, context);
    const actor = combatant.actor;
    if (!actor || actor.type === "structure") return;
    const isExtra = !!combatant.getFlag("tott", "extraTurn");
    // A natural-20 extra turn refreshes actions but not movement; everyone else recovered at the start of the round.
    if (isExtra && game.settings.get("tott", "autoActions")) await actor.refreshActions({ movement: false });
    if (game.settings.get("tott", "autoDying") && !isExtra) await actor.progressDying();
    if (!isExtra && actor.isOwner) await actor.conditionTurnStart?.();
    // Unconscious creatures lose their turns until they wake (dying still progresses above).
    if (this._shouldSkipTurn(combatant)) {
      const id = combatant.id, round = this.round, turn = this.turn;
      setTimeout(() => {
        if (this.started && this.combatant?.id === id && this.round === round && this.turn === turn) this.nextTurn();
      }, 300);
    }
  }

  /** Whether a combatant's turn is skipped: it is unconscious and someone else in the fight is not. */
  _shouldSkipTurn(combatant) {
    const out = (c) => !!c.actor?.statuses?.has("unconscious") && !c.actor?.flags?.tott?.actWhileUnconscious;
    if (!out(combatant)) return false;
    return this.turns.some(c => c !== combatant && !c.isDefeated && !out(c));
  }

  /** @override — first round: free actions and per-encounter state start fresh. */
  async startCombat() {
    for (const a of this.creatures) {
      if (a.isOwner) {
        await a.refreshActions({ encounter: true });
        await a.setFlag("tott", "combatStaminaSpent", 0);
      }
    }
    return super.startCombat();
  }

  /** @override — offer end-of-combat recovery to each participating creature. */
  async _onDelete(options, userId) {
    super._onDelete(options, userId);
    if (!game.users.activeGM?.isSelf || !this.started) return;
    const seen = new Set();
    for (const c of this.combatants) {
      const a = c.actor;
      if (!a?.isCreature || seen.has(a.uuid) || c.getFlag("tott", "extraTurn")) continue;
      seen.add(a.uuid);
      if (!a.hasPlayerOwner) continue;
      await postInfoCard({
        actor: a, title: game.i18n.localize("TOTT.Rest.Combat"),
        description: `<p>${game.i18n.format("TOTT.Rest.CombatHint", { name: a.name })}</p>`,
        buttons: [{ action: "recover", label: game.i18n.localize("TOTT.Rest.Recover"), icon: "fa-solid fa-heart-pulse" }]
      });
    }
  }
}

/**
 * ToTT Combatant: initiative formula (normal or social).
 */
export class TotTCombatant extends Combatant {
  /** @override */
  _getInitiativeFormula() {
    if (this.combat?.isSocial) return "1d20 + @ent + 1d100/100";
    return CONFIG.Combat.initiative.formula || "1d20 + @ini + 1d100/100";
  }
}
