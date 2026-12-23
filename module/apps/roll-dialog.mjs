import { buildFormula } from "../dice/rolls.mjs";
import { applyTotTTheme } from "../helpers/theme.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * The reusable ToTT Dice Roll Popup (Implementation Guide: Dice Roll Popup).
 * One window, no tabs, collapsible sections, live formula preview.
 * Use `await RollDialog.prompt(config)`; resolves to the chosen settings or null if cancelled.
 */
export default class RollDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(config = {}, options = {}) {
    super(options);
    this.config = config;
    this.rollState = {
      advantage: Number(config.advantage ?? 0),
      bonus: 0, penalty: 0, extraDice: "",
      upgrades: Number(config.upgrades ?? 0),
      reroll: "", protection: "", doubt: "", explode: false, take: "",
      critSuccess: config.critSuccess ?? "",
      targetType: config.target?.type ?? "",
      targetValue: config.target?.value ?? "",
      rollMode: config.rollMode ?? game.settings.get("core", "rollMode"),
      modifiers: (config.modifiers ?? []).map(m => ({ ...m, enabled: m.enabled ?? !m.optional }))
    };
    this.advancedOpen = !!config.advanced;
    this._resolve = null;
    this._submitted = false;
  }

  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["tott", "tott-roll-dialog"],
    window: { title: "TOTT.Roll.Dialog", icon: "fa-solid fa-dice-d20", resizable: true },
    position: { width: 440, height: "auto" },
    form: { handler: RollDialog.#onSubmit, closeOnSubmit: true, submitOnChange: false },
    actions: {
      toggleSection: RollDialog.#onToggleSection,
      setAdvantage: RollDialog.#onSetAdvantage,
      cancel: RollDialog.#onCancel
    }
  };

  static PARTS = {
    form: { template: "systems/tott/templates/apps/roll-dialog.hbs" }
  };

  get title() {
    return this.config.title ?? game.i18n.localize("TOTT.Roll.Dialog");
  }

  /** Open the dialog and wait for the result. */
  static prompt(config = {}) {
    return new Promise(resolve => {
      const app = new this(config);
      app._resolve = resolve;
      app.render({ force: true });
    });
  }

  async _prepareContext(options) {
    const C = CONFIG.TOTT;
    const s = this.rollState;
    return {
      config: this.config,
      state: s,
      advancedOpen: this.advancedOpen,
      isD20: this.config.isD20 !== false,
      advantageLevels: Object.entries(C.advantageLevels).map(([k, label]) => ({ value: Number(k), label, active: Number(k) === s.advantage })),
      vsTypes: C.vsTypes,
      rollModes: Object.entries(CONFIG.Dice.rollModes).map(([k, v]) => ({ value: k, label: game.i18n.localize(v.label ?? v), selected: k === s.rollMode })),
      preview: this.#preview(),
      partsSummary: (this.config.labels ?? []).filter(Boolean)
    };
  }

  #preview() {
    try {
      return buildFormula(this.config, this.rollState);
    } catch (err) {
      return String(err.message ?? err);
    }
  }

  /** Read the current form values into state. */
  #readForm() {
    const form = this.element;
    if (!form) return;
    const fd = new foundry.applications.ux.FormDataExtended(form).object;
    const s = this.rollState;
    for (const k of ["bonus", "penalty", "upgrades"]) s[k] = Number(fd[k] ?? s[k]) || 0;
    for (const k of ["extraDice", "reroll", "protection", "doubt", "take", "critSuccess", "targetType", "targetValue", "rollMode"]) if (k in fd) s[k] = fd[k] ?? "";
    s.explode = !!fd.explode;
    s.modifiers.forEach((m, i) => { if (m.optional) m.enabled = !!fd[`mod${i}`]; });
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    applyTotTTheme(this.element);
    const update = () => {
      this.#readForm();
      const el = this.element.querySelector(".formula-preview");
      if (el) el.textContent = this.#preview();
    };
    this.element.addEventListener("change", update);
    this.element.addEventListener("input", foundry.utils.debounce(update, 150));
  }

  static #onToggleSection(event, target) {
    this.#readForm();
    this.advancedOpen = !this.advancedOpen;
    this.render();
  }

  static #onSetAdvantage(event, target) {
    this.#readForm();
    this.rollState.advantage = Number(target.dataset.value);
    this.render();
  }

  static #onCancel() {
    this.close();
  }

  static async #onSubmit(event, form, formData) {
    this.#readForm();
    this._submitted = true;
    this._resolve?.(foundry.utils.deepClone(this.rollState));
  }

  async _onClose(options) {
    super._onClose?.(options);
    if (!this._submitted) this._resolve?.(null);
  }
}
