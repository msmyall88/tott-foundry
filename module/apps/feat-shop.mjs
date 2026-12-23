import { applyTotTTheme } from "../helpers/theme.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const L = (k) => game.i18n.localize(k);

/**
 * Buy Feat (Advancement tab): every feat in the world and the compendiums that has an XP cost, with its requirements
 * checked against the character. Buying spends the feat's XP cost and records it in the advancement history.
 */
export default class FeatShop extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor({ actor, ...options } = {}) {
    super({ id: `tott-feat-shop-${actor.id}`, ...options });
    this.actor = actor;
    this.onlyMeets = true;
    this.feats = null;
  }

  static DEFAULT_OPTIONS = {
    classes: ["tott", "tott-feat-shop"],
    window: { title: "TOTT.FeatShop.Title", icon: "fa-solid fa-star", resizable: true },
    position: { width: 640, height: 640 },
    actions: { buy: FeatShop.#onBuy, view: FeatShop.#onView, toggleMeets: FeatShop.#onToggleMeets }
  };

  static PARTS = { main: { template: "systems/tott/templates/apps/feat-shop.hbs", scrollable: [".feat-list"] } };

  get title() {
    return `${L("TOTT.FeatShop.Title")}: ${this.actor.name}`;
  }

  /** Feats with an XP cost from the world and every visible Item compendium (world copies first). */
  async #loadFeats() {
    if (this.feats) return this.feats;
    const out = [];
    const seen = new Set();
    const keep = (d) => d.type === "feature" && d.system.featureType === "feat" && Number(d.system.xpCost) > 0;
    for (const d of game.items.filter(keep)) { out.push(d); seen.add(d.name.toLowerCase()); }
    for (const pack of game.packs.filter(p => p.documentName === "Item" && (p.visible || game.user.isGM))) {
      let docs;
      try { docs = await pack.getDocuments({ type: "feature" }); } catch { docs = (await pack.getDocuments()).filter(d => d.type === "feature"); }
      for (const d of docs.filter(keep)) {
        if (seen.has(d.name.toLowerCase())) continue;
        seen.add(d.name.toLowerCase());
        out.push(d);
      }
    }
    return (this.feats = out.sort((a, b) => a.name.localeCompare(b.name)));
  }

  _onRender(context, options) {
    super._onRender(context, options);
    applyTotTTheme(this.element);
    const filter = this.element.querySelector("input.feat-filter");
    if (this._filter) filter.value = this._filter;
    const apply = () => {
      const q = (this._filter = filter.value.trim().toLowerCase());
      for (const row of this.element.querySelectorAll(".feat-row")) row.hidden = q && !row.dataset.search.includes(q);
    };
    filter?.addEventListener("input", apply);
    apply();
  }

  async _prepareContext() {
    const feats = await this.#loadFeats();
    const xp = this.actor.system.details?.xp?.available ?? 0;
    const owned = new Set(this.actor.items.filter(i => i.type === "feature").map(i => i.name.toLowerCase()));
    const rows = feats.map(d => {
      const check = this.actor.checkRequirements(d);
      const cost = Number(d.system.xpCost) || 0;
      const have = owned.has(d.name.toLowerCase()) && !d.system.repeatable;
      return {
        uuid: d.uuid, name: d.name, img: d.img, cost, category: d.system.category || "", notes: d.system.quickNotes || "",
        req: check.results.map(r => `${r.met ? "✔" : "✘"} ${r.label}`).join(" · ") || d.system.requirements?.text || "",
        met: check.met, owned: have, affordable: cost <= xp,
        canBuy: !have && cost <= xp && (check.met || game.user.isGM),
        search: `${d.name} ${d.system.category ?? ""} ${d.system.quickNotes ?? ""}`.toLowerCase()
      };
    });
    return {
      xp, onlyMeets: this.onlyMeets,
      rows: this.onlyMeets ? rows.filter(r => r.met && !r.owned) : rows,
      total: rows.length
    };
  }

  static #onToggleMeets() { this.onlyMeets = !this.onlyMeets; this.render(); }

  static async #onView(event, target) {
    const doc = await fromUuid(target.closest("[data-uuid]").dataset.uuid);
    doc?.sheet.render(true);
  }

  static async #onBuy(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    const doc = await fromUuid(uuid);
    if (!doc) return;
    const ok = event.shiftKey || await foundry.applications.api.DialogV2.confirm({
      window: { title: L("TOTT.Advancement.Purchase") },
      content: `<p><strong>${foundry.utils.escapeHTML(doc.name)}</strong></p><p>${game.i18n.format("TOTT.Advancement.Confirm", { cost: doc.system.xpCost, available: this.actor.system.details.xp.available })}</p>`
    });
    if (!ok) return;
    const bought = await this.actor.purchaseAdvancement("feat", uuid);
    if (bought) ui.notifications.info(game.i18n.format("TOTT.FeatShop.Bought", { name: doc.name, cost: doc.system.xpCost }));
    this.render();
  }
}
