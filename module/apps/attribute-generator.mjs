import { getRuleset } from "../data/derived.mjs";
import { applyTotTTheme } from "../helpers/theme.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Racial attribute generation (Chapter 2/4) following the active ruleset:
 *   Casual   — average result of each racial formula.
 *   Standard — roll three complete arrays and choose one.
 *   Heroic   — roll every attribute three times and pick one result for each.
 *   Hardcore — roll once; up to three single rerolls.
 */
export default class AttributeGenerator extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor({ actor, ...options } = {}) {
    super(options);
    this.actor = actor;
    this.method = getRuleset();
    // Owners roll once: a set that was rolled but not applied is kept on the actor.
    this.sets = foundry.utils.deepClone(actor.getFlag("tott", "generationSets") ?? []);
    this.choice = 0;
    this.picks = {};
    this.rerolls = 3;
  }

  static DEFAULT_OPTIONS = {
    classes: ["tott", "tott-attribute-generator"],
    window: { title: "TOTT.Generation.Title", icon: "fa-solid fa-dice", resizable: true },
    position: { width: 640, height: "auto" },
    actions: {
      generate: AttributeGenerator.#onGenerate,
      choose: AttributeGenerator.#onChoose,
      pick: AttributeGenerator.#onPick,
      reroll: AttributeGenerator.#onReroll,
      apply: AttributeGenerator.#onApply,
      setMethod: AttributeGenerator.#onSetMethod
    }
  };

  static PARTS = { main: { template: "systems/tott/templates/apps/attribute-generator.hbs" } };

  _onRender(context, options) {
    super._onRender(context, options);
    applyTotTTheme(this.element);
  }

  async _prepareContext() {
    const C = CONFIG.TOTT;
    const rr = this.actor.raceRolls;
    const keys = [...Object.keys(C.primaryAttributes).map(k => ({ group: "attributes", key: k, label: C.primaryAttributes[k].abbr })),
      ...Object.keys(C.compoundAttributes).map(k => ({ group: "compounds", key: k, label: C.compoundAttributes[k].abbr }))];
    return {
      race: rr?.race?.name,
      hasRace: !!rr,
      isGM: game.user.isGM,
      method: this.method,
      methods: Object.entries(C.rulesets).map(([k, label]) => ({ key: k, label, active: k === this.method })),
      keys: keys.map(k => ({ ...k, formula: rr?.[k.group]?.[k.key]?.formula ?? "" })),
      sets: this.sets.map((s, i) => ({
        index: i, chosen: i === this.choice,
        values: keys.map(k => ({ ...k, value: s[k.group][k.key], picked: this.method === "heroic" && this.picks[k.key] === i }))
      })),
      rerolls: this.rerolls,
      canGenerate: game.user.isGM || !this.sets.length,
      sexNote: this.actor.rerollNote,
      canPick: this.method === "heroic",
      canChoose: this.method === "standard",
      canReroll: this.method === "hardcore" && this.rerolls > 0 && this.sets.length,
      hint: game.i18n.localize(`TOTT.Generation.${this.method}`)
    };
  }

  static async #onGenerate() {
    if (!game.user.isGM && (this.sets.length || this.actor.system.generation?.used)) return ui.notifications.warn(game.i18n.localize("TOTT.Generation.Once"));
    const n = this.method === "casual" || this.method === "hardcore" ? 1 : 3;
    this.sets = [];
    for (let i = 0; i < n; i++) this.sets.push(await this.actor.rollAttributeSet(this.method === "casual" ? "average" : "roll"));
    if (!this.sets[0]) return ui.notifications.warn(game.i18n.localize("TOTT.Generation.NoRace"));
    this.choice = 0;
    this.picks = {};
    this.rerolls = 3;
    if (!game.user.isGM) await this.actor.setFlag("tott", "generationSets", this.sets);
    this.render();
  }

  static #onSetMethod(event, target) {
    if (!game.user.isGM) return;
    this.method = target.dataset.method;
    this.sets = [];
    this.render();
  }

  static #onChoose(event, target) { this.choice = Number(target.dataset.index); this.render(); }
  static #onPick(event, target) { this.picks[target.dataset.key] = Number(target.dataset.index); this.render(); }

  static async #onReroll(event, target) {
    if (this.rerolls <= 0) return;
    const { group, key } = target.dataset;
    const formula = this.actor.raceRolls[group][key].formula;
    this.sets[0][group][key] = (await new foundry.dice.Roll(this.actor.generationFormula(group, key, formula)).evaluate()).total;
    if (!game.user.isGM) await this.actor.setFlag("tott", "generationSets", this.sets);
    this.rerolls--;
    this.render();
  }

  static async #onApply() {
    if (!this.sets.length) return;
    let set;
    if (this.method === "heroic") {
      set = { attributes: {}, compounds: {} };
      for (const group of ["attributes", "compounds"]) {
        for (const k of Object.keys(this.sets[0][group])) set[group][k] = this.sets[this.picks[k] ?? 0][group][k];
      }
    } else set = this.sets[this.choice];
    await this.actor.applyAttributeSet(set);
    await this.actor.update({ "system.generation.used": true, "system.generation.unlocked": false, "flags.tott.-=generationSets": null });
    ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: `<div class="tott-card themed theme-light"><h3>${game.i18n.localize("TOTT.Generation.Title")} (${CONFIG.TOTT.rulesets[this.method]})</h3><p>${Object.entries({ ...set.attributes, ...set.compounds }).map(([k, v]) => `<strong>${k.toUpperCase()}</strong> ${v}`).join(", ")}</p></div>`
    });
    this.close();
  }
}
