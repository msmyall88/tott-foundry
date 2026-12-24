/**
 * ToTT Combat Carousel: the turn order as a strip of portraits across the top of the screen while a combat is running.
 *
 * Always shown on each card: Hit-Points and every resource the creature has access to (Stamina, Mana, Favor,
 * Spellpower, Ki, Influence), and a row of dots per action type (Attack, Bonus, Move, Reaction, Focus, Free,
 * Legendary) that owners click to spend or restore. Hovering a card shows its Armor Classes, Critical and Damage
 * Protection, cover, movement, resistances and conditions.
 *
 * What players see of creatures they do not own is a world setting; the "Hide Armor Class Results" setting also hides
 * enemy Armor Classes here.
 */

const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const TEMPLATE = "systems/tott/templates/apps/combat-carousel.hbs";
const renderTemplate = (...args) => (foundry.applications.handlebars?.renderTemplate ?? globalThis.renderTemplate)(...args);
const RESOURCE_CLS = { stamina: "stamina", mana: "mana", favor: "favor", spellpower: "spellpower", ki: "ki", influence: "influence" };
const pct = (v, m) => (m > 0 ? Math.clamp(Math.round((v / m) * 100), 0, 100) : 0);

export function registerCarouselSettings() {
  game.settings.register("tott", "carouselEnabled", {
    name: "TOTT.Carousel.Setting.Enabled", hint: "TOTT.Carousel.Setting.EnabledHint", scope: "client", config: true, type: Boolean, default: true,
    onChange: () => CombatCarousel.refresh()
  });
  game.settings.register("tott", "carouselDetail", {
    name: "TOTT.Carousel.Setting.Detail", hint: "TOTT.Carousel.Setting.DetailHint", scope: "world", config: true, type: String, default: "bars",
    choices: { full: "TOTT.Carousel.Setting.DetailFull", bars: "TOTT.Carousel.Setting.DetailBars", hp: "TOTT.Carousel.Setting.DetailHP", none: "TOTT.Carousel.Setting.DetailNone" },
    onChange: () => CombatCarousel.refresh()
  });
}

export class CombatCarousel {
  static #collapsed = false;

  static init() {
    const refresh = () => CombatCarousel.refresh();
    for (const h of ["createCombat", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant", "canvasReady", "updateToken"]) Hooks.on(h, refresh);
    const actorRefresh = (doc) => {
      const actor = doc instanceof Actor ? doc : doc?.parent instanceof Actor ? doc.parent : doc?.actor;
      if (!actor || game.combat?.combatants.some(c => c.actor === actor || c.actorId === actor.id)) refresh();
    };
    for (const h of ["updateActor", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect", "createItem", "updateItem", "deleteItem"]) Hooks.on(h, actorRefresh);
    Hooks.once("ready", refresh);
  }

  static refresh = foundry.utils.debounce(() => CombatCarousel.render().catch(err => console.error("ToTT | carousel", err)), 60);

  static get element() { return document.getElementById("tott-carousel"); }

  static async render() {
    const combat = game.combat;
    let enabled = true;
    try { enabled = game.settings.get("tott", "carouselEnabled"); } catch { /* not ready */ }
    if (!enabled || !combat || !combat.combatants.size || !canvas?.ready) { this.element?.remove(); return; }
    let el = this.element;
    if (!el) {
      el = document.createElement("section");
      el.id = "tott-carousel";
      const host = document.getElementById("ui-top");
      if (host) {
        const clock = document.getElementById("tott-clock");
        if (clock) clock.after(el); else host.prepend(el);
      } else { el.classList.add("floating"); document.body.append(el); }
      this.#activate(el);
    }
    const scroll = el.querySelector(".carousel-track")?.scrollLeft ?? 0;
    el.className = `tott tott-carousel${this.#collapsed ? " collapsed" : ""}${el.classList.contains("floating") ? " floating" : ""}`;
    el.innerHTML = await renderTemplate(TEMPLATE, this.context(combat));
    const track = el.querySelector(".carousel-track");
    if (track) track.scrollLeft = scroll;
  }

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  static context(combat) {
    const isGM = game.user.isGM;
    const turns = combat.turns.filter(c => isGM || !c.hidden);
    const current = combat.combatant;
    const start = Math.max(0, turns.findIndex(c => c.id === current?.id));
    const ordered = combat.started ? [...turns.slice(start), ...turns.slice(0, start)] : turns;
    const cards = [];
    ordered.forEach((c, i) => {
      if (combat.started && start > 0 && turns[0] && c.id === turns[0].id) cards.push({ divider: true, label: F("TOTT.Carousel.RoundN", { round: (combat.round || 0) + 1 }) });
      cards.push(this.card(c, combat, i === 0 && combat.started));
    });
    const canEnd = combat.started && (isGM || current?.isOwner);
    return {
      isGM, started: combat.started, round: combat.round || 0, collapsed: this.#collapsed,
      roundLabel: combat.started ? F("TOTT.Carousel.RoundN", { round: combat.round || 1 }) : L("TOTT.Carousel.NotStarted"),
      canEnd, cards, social: combat.isSocial
    };
  }

  /** How much of a combatant this user sees. */
  static detailFor(c) {
    if (game.user.isGM || c.isOwner || c.actor?.hasPlayerOwner) return "full";
    try { return game.settings.get("tott", "carouselDetail"); } catch { return "bars"; }
  }

  static card(c, combat, active) {
    const actor = c.actor;
    const detail = this.detailFor(c);
    const numbers = detail === "full";
    const sys = actor?.system;
    const card = {
      id: c.id, name: c.name, img: c.img || actor?.img || "icons/svg/mystery-man.svg",
      initiative: Number.isFinite(c.initiative) ? Number(c.initiative).toFixed(0) : null,
      canRoll: !Number.isFinite(c.initiative) && c.isOwner,
      active, defeated: c.isDefeated, hidden: c.hidden, owner: c.isOwner, isGM: game.user.isGM,
      detail, showBars: detail !== "none", numbers,
      bars: [], actions: [], hover: null
    };
    if (!actor || !sys) return card;

    // Hit-Points (structures: their own HP).
    if (actor.type === "structure") {
      const hp = sys.hp ?? {};
      card.bars.push({ key: "hp", cls: "hp", label: "HP", title: L("TOTT.Carousel.HP"), value: hp.value ?? 0, max: hp.max ?? 0, pct: pct(hp.value, hp.max) });
      return card;
    }
    const hp = sys.resources?.hp ?? {};
    card.bars.push({
      key: "hp", cls: (hp.value ?? 0) <= 0 ? "hp dying" : "hp", label: "HP", title: L("TOTT.Carousel.HP"), value: hp.value ?? 0, max: hp.max ?? 0,
      temp: hp.temp || 0, pct: pct(hp.value, hp.max)
    });
    if (detail === "hp") return card;

    if (detail !== "none") {
      for (const r of CONFIG.TOTT.accessResources) {
        if (!sys.access?.[r]) continue;
        const res = sys.resources[r];
        const cfg = CONFIG.TOTT.resources?.[r] ?? {};
        const label = cfg.abbr ?? r, title = cfg.label ?? r;
        if (r === "favor") card.bars.push({ key: r, cls: RESOURCE_CLS[r], label, title, value: res.value ?? 0, max: null, single: true, min: res.min ?? 0, pct: 100 });
        else if ((res.max ?? 0) > 0) card.bars.push({ key: r, cls: RESOURCE_CLS[r], label, title, value: res.value ?? 0, max: res.max, pct: pct(res.value, res.max) });
      }
      // Action dots.
      for (const [k, cfg] of Object.entries(CONFIG.TOTT.actionTypes)) {
        const max = sys.actionMax?.[k] ?? 0;
        if (max <= 0) continue;
        const value = Math.min(sys.actions?.[k]?.value ?? 0, Math.max(max, sys.actions?.[k]?.value ?? 0));
        const n = Math.max(max, value);
        card.actions.push({
          key: k, abbr: cfg.abbr, label: L(cfg.label), value, max,
          dots: Array.from({ length: Math.min(n, 12) }, (_, i) => ({ i, filled: i < value }))
        });
      }
    }
    if (detail === "full" || detail === "bars") card.hover = this.hover(c, actor, detail);
    return card;
  }

  /** The hover panel: defenses, cover, movement, resistances, conditions. */
  static hover(c, actor, detail) {
    const sys = actor.system;
    const C = CONFIG.TOTT;
    const def = sys.defenses ?? {};
    const hideAC = !game.user.isGM && !c.isOwner && !actor.hasPlayerOwner && (() => { try { return game.settings.get("tott", "hideAC"); } catch { return true; } })();
    const full = detail === "full";
    const out = { name: c.name, sections: [] };
    if (full && !hideAC) {
      out.sections.push({
        label: L("TOTT.Carousel.Defenses"), stats: [
          { label: "GAC", value: def.gac?.value, tip: "TOTT.Carousel.GAC" }, { label: "FAC", value: def.fac?.value, tip: "TOTT.Carousel.FAC" },
          { label: "DAC", value: def.dac?.value, tip: "TOTT.Carousel.DAC" }, { label: "MAC", value: def.mac?.value != null ? `${def.mac.value}%` : "—", tip: "TOTT.Carousel.MAC" },
          { label: "CP", value: def.cp?.value, tip: "TOTT.Carousel.CP" }, { label: "DP", value: def.dp?.value, tip: "TOTT.Carousel.DP" }
        ].map(s => ({ ...s, value: s.value ?? "—" }))
      });
    }
    if (full) {
      const cover = Number(def.cover) || Number(def.armor?.cover) || 0;
      const misc = [];
      if (cover) misc.push({ label: L("TOTT.Carousel.Cover"), value: `${cover}%` });
      if (sys.resources?.hp?.temp) misc.push({ label: L("TOTT.Carousel.TempHP"), value: sys.resources.hp.temp });
      if (sys.resources?.fatigue?.value) misc.push({ label: L("TOTT.Carousel.Fatigue"), value: sys.resources.fatigue.value });
      if (sys.resources?.exhaustion?.value) misc.push({ label: L("TOTT.Carousel.Exhaustion"), value: sys.resources.exhaustion.value });
      if (misc.length) out.sections.push({ label: L("TOTT.Carousel.Status"), stats: misc });
    }
    const moves = Object.entries(C.movementTypes).map(([k, label]) => ({ label: L(label), value: sys.movementFinal?.[k] ?? 0 })).filter(m => m.value > 0)
      .map(m => ({ ...m, value: `${m.value} ft` }));
    if (sys.movementFinal) {
      const remain = sys.movementFinal.remaining;
      if (Number.isFinite(remain) && remain !== sys.movementFinal.max) moves.push({ label: L("TOTT.Carousel.MoveLeft"), value: `${remain} ft` });
    }
    if (moves.length) out.sections.push({ label: L("TOTT.Carousel.Movement"), stats: moves });
    if (full) {
      const general = Number(def.drGeneralDP) || 0;
      const res = (def.drShown ?? []).map(d => ({
        label: d.label, cls: d.value > 0 ? "good" : d.value < 0 ? "bad" : "",
        value: [d.value ? d.state : "", (Number(d.dp) || 0) > general ? `DP ${d.dp}` : ""].filter(Boolean).join(" · ")
      }));
      if (res.length) out.sections.push({ label: L("TOTT.Carousel.Resistances"), list: res });
      const conds = (def.conditionList ?? []).map(d => ({ label: d.label, cls: d.value > 0 ? "good" : "bad", value: d.state }));
      if (conds.length) out.sections.push({ label: L("TOTT.Carousel.ConditionDefenses"), list: conds });
    }
    const statuses = [...(actor.statuses ?? [])].map(id => C.conditions?.[id]).filter(Boolean).map(s => ({ img: s.img, name: game.i18n.has?.(s.name) ? L(s.name) : s.name }));
    if (statuses.length) out.statuses = statuses;
    return out.sections.length || out.statuses ? out : null;
  }

  /* -------------------------------------------- */
  /*  Interaction                                 */
  /* -------------------------------------------- */

  static #activate(el) {
    el.addEventListener("click", (ev) => this.#onClick(ev));
    el.addEventListener("dblclick", (ev) => {
      const c = this.#combatant(ev.target);
      if (c?.actor?.testUserPermission(game.user, "OBSERVER")) c.actor.sheet.render(true);
    });
    el.addEventListener("mouseover", (ev) => this.#onHover(ev, true));
    el.addEventListener("mouseout", (ev) => this.#onHover(ev, false));
    el.addEventListener("wheel", (ev) => {
      const track = ev.target.closest(".carousel-track");
      if (!track || Math.abs(ev.deltaY) < Math.abs(ev.deltaX)) return;
      track.scrollLeft += ev.deltaY;
      ev.preventDefault();
    }, { passive: false });
  }

  static #combatant(target) {
    const id = target.closest("[data-combatant]")?.dataset.combatant;
    return id ? game.combat?.combatants.get(id) : null;
  }

  static async #onClick(ev) {
    const btn = ev.target.closest("[data-action]");
    const combat = game.combat;
    if (!combat) return;
    const c = this.#combatant(ev.target);
    const action = btn?.dataset.action;
    switch (action) {
      case "collapse": this.#collapsed = !this.#collapsed; return this.render();
      case "previous": return combat.previousTurn();
      case "next": return game.user.isGM ? combat.nextTurn() : (combat.combatant?.isOwner ? combat.nextTurn() : null);
      case "start": return combat.startCombat();
      case "end": return combat.endCombat();
      case "rollNPC": return combat.rollNPC();
      case "tracker": return ui.combat?.renderPopout?.() ?? ui.sidebar?.changeTab?.("combat", "primary");
      case "roll": ev.stopPropagation(); return c && combat.rollInitiative([c.id]);
      case "hide": ev.stopPropagation(); return c?.update({ hidden: !c.hidden });
      case "defeat": ev.stopPropagation(); return this.#toggleDefeated(c);
      case "dot": {
        ev.stopPropagation();
        if (!c?.actor?.isOwner) return;
        const key = btn.closest("[data-action-type]")?.dataset.actionType;
        const i = Number(btn.dataset.index);
        const cur = c.actor.system.actions?.[key]?.value ?? 0;
        return c.actor.update({ [`system.actions.${key}.value`]: i < cur ? i : i + 1 });
      }
    }
    if (!c) return;
    // Click a card: select and pan to its token.
    const token = c.token?.object;
    if (token?.isOwner || game.user.isGM) token?.control({ releaseOthers: !ev.shiftKey });
    if (token) canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
  }

  static async #toggleDefeated(c) {
    if (!c || !game.user.isGM) return;
    const defeated = !c.isDefeated;
    await c.update({ defeated });
    const id = CONFIG.specialStatusEffects.DEFEATED;
    if (id && c.actor) await c.actor.toggleStatusEffect(id, { overlay: true, active: defeated });
  }

  static #onHover(ev, over) {
    const cardEl = ev.target.closest(".carousel-card");
    let tip = document.getElementById("tott-carousel-tip");
    if (!over) {
      if (cardEl && ev.relatedTarget && cardEl.contains(ev.relatedTarget)) return;
      tip?.remove();
      return;
    }
    if (!cardEl || tip?.dataset.for === cardEl.dataset.combatant) return;
    const src = cardEl.querySelector("template.carousel-hover");
    tip?.remove();
    if (!src) return;
    tip = document.createElement("div");
    tip.id = "tott-carousel-tip";
    tip.className = "tott tott-carousel-tip";
    tip.dataset.for = cardEl.dataset.combatant;
    tip.append(src.content.cloneNode(true));
    document.body.append(tip);
    const r = cardEl.getBoundingClientRect();
    const w = tip.offsetWidth;
    tip.style.left = `${Math.clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8)}px`;
    tip.style.top = `${r.bottom + 6}px`;
  }
}
