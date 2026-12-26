/**
 * ToTT Combat Carousel: the turn order as a strip of portraits while a combat is running. Drag it by its grip to
 * anywhere on the screen (double-click the grip to put it back at the top).
 *
 * Owners and the GM see, on each card: Hit-Points, Fatigue, Exhaustion and every resource the creature has access to,
 * one pip per action still available (click a pip to spend it, right-click the row to get one back), the movement
 * used and remaining this round (Hustling or Sprinting), and on hover its Armor Classes, Critical and Damage Protection,
 * cover, movement, resistances and conditions (with outlined icons). Everyone else sees only how hurt the creature
 * looks (Uninjured, Bruised, ...).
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
  game.settings.register("tott", "carouselPosition", { scope: "client", config: false, type: Object, default: {} });
}

/** CSS class for a visible health word. */
const healthClass = (state) => String(state ?? "").toLowerCase().replace(/[^a-z]+/g, "-");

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
      if (host) host.prepend(el); else document.body.append(el);
      this.#activate(el);
    }
    const scroll = el.querySelector(".carousel-track")?.scrollLeft ?? 0;
    el.className = `tott tott-carousel${this.#collapsed ? " collapsed" : ""}`;
    el.innerHTML = await renderTemplate(TEMPLATE, this.context(combat));
    const track = el.querySelector(".carousel-track");
    if (track) track.scrollLeft = scroll;
    this.#applyPosition(el);
  }

  /** The saved screen position, or null when docked at the top. */
  static get savedPosition() {
    try {
      const p = game.settings.get("tott", "carouselPosition");
      return Number.isFinite(p?.left) && Number.isFinite(p?.top) ? p : null;
    } catch { return null; }
  }

  static #applyPosition(el, pos = this.savedPosition) {
    if (!pos) {
      el.classList.remove("floating");
      el.style.left = el.style.top = "";
      if (!document.getElementById("ui-top")?.contains(el)) el.classList.add("floating", "default-spot");
      return;
    }
    el.classList.add("floating");
    el.classList.remove("default-spot");
    const w = el.offsetWidth || 300, h = el.offsetHeight || 120;
    el.style.left = `${Math.clamp(pos.left, 0, Math.max(0, window.innerWidth - Math.min(w, 120)))}px`;
    el.style.top = `${Math.clamp(pos.top, 0, Math.max(0, window.innerHeight - Math.min(h, 40)))}px`;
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

  /** Owners and the GM see everything about a combatant; everyone else sees only how hurt it looks. */
  static detailFor(c) {
    return game.user.isGM || c.isOwner ? "full" : "health";
  }

  static card(c, combat, active) {
    const actor = c.actor;
    const detail = this.detailFor(c);
    const full = detail === "full";
    const sys = actor?.system;
    const card = {
      id: c.id, name: c.name, img: c.img || actor?.img || "icons/svg/mystery-man.svg",
      initiative: Number.isFinite(c.initiative) ? Number(c.initiative).toFixed(0) : null,
      canRoll: !Number.isFinite(c.initiative) && c.isOwner,
      active, defeated: c.isDefeated, hidden: c.hidden, owner: c.isOwner, isGM: game.user.isGM,
      detail, full, numbers: full, showBars: full,
      bars: [], actions: [], move: null, hover: null, health: null
    };
    if (!actor || !sys) return card;

    // Structures: their own Hit-Points.
    if (actor.type === "structure") {
      const hp = sys.hp ?? {};
      if (full) card.bars.push({ key: "hp", cls: "hp", label: "HP", title: L("TOTT.Carousel.HP"), value: hp.value ?? 0, max: hp.max ?? 0, pct: pct(hp.value, hp.max) });
      else card.health = { label: hp.max ? `${pct(hp.value, hp.max)}%` : "—", cls: "" };
      return card;
    }
    const hp = sys.resources?.hp ?? {};
    if (!full) {
      const state = hp.state ?? "";
      card.health = { label: state, cls: healthClass(state) };
      return card;
    }

    card.bars.push({
      key: "hp", cls: (hp.value ?? 0) <= 0 ? "hp dying" : "hp", label: "HP", title: L("TOTT.Carousel.HP"), value: hp.value ?? 0, max: hp.max ?? 0,
      temp: hp.temp || 0, pct: hp.pct ?? pct(hp.value, hp.max), exhaustPct: hp.exhaustPct || 0, state: hp.state
    });
    for (const r of CONFIG.TOTT.accessResources) {
      if (!sys.access?.[r]) continue;
      const res = sys.resources[r];
      const cfg = CONFIG.TOTT.resources?.[r] ?? {};
      const label = cfg.abbr ?? r, title = cfg.label ?? r;
      if (r === "favor") card.bars.push({ key: r, cls: RESOURCE_CLS[r], label, title, value: res.value ?? 0, max: null, single: true, min: res.min ?? 0, pct: 100 });
      else if ((res.max ?? 0) > 0) card.bars.push({ key: r, cls: RESOURCE_CLS[r], label, title, value: res.value ?? 0, max: res.max, pct: pct(res.value, res.max) });
    }
    const fat = sys.resources?.fatigue, exh = sys.resources?.exhaustion;
    if (fat?.value > 0) card.bars.push({ key: "fatigue", cls: "fatigue", label: "FTG", title: L("TOTT.Resource.Fatigue"), value: fat.value, max: fat.max, pct: pct(fat.value, fat.max) });
    if (exh?.value > 0) card.bars.push({ key: "exhaustion", cls: "exhaustion", label: "EXH", title: L("TOTT.Resource.Exhaustion"), value: exh.value, max: hp.realMax ?? null, pct: hp.exhaustPct ?? 0 });

    // Action pips: one per action still available; spent actions disappear.
    for (const [k, cfg] of Object.entries(CONFIG.TOTT.actionTypes)) {
      const max = sys.actionMax?.[k] ?? 0;
      const value = Math.max(0, sys.actions?.[k]?.value ?? 0);
      if (max <= 0 && value <= 0) continue;
      card.actions.push({
        key: k, abbr: cfg.abbr, label: L(cfg.label), value, max,
        dots: Array.from({ length: Math.min(value, 12) }, (_, i) => ({ i }))
      });
    }
    card.move = this.movement(sys);
    card.hover = this.hover(c, actor);
    return card;
  }

  /** Movement used and remaining this round (normal, Hustling or Sprinting). */
  static movement(sys) {
    const mf = sys.movementFinal;
    if (!mf || !(mf.max > 0)) return null;
    const ft = (n) => `${n} ft`;
    const tip = [
      F("TOTT.Carousel.MoveCurrent", { ft: mf.used ?? 0 }),
      F("TOTT.Carousel.MoveRemaining", { ft: mf.remaining ?? 0 }),
      mf.sprinting ? L("TOTT.Carousel.MoveSprinting") : mf.hustling ? L("TOTT.Carousel.MoveHustling") : (mf.hustle ? F("TOTT.Carousel.MoveOptions", { hustle: mf.hustle, sprint: mf.sprint || 0 }) : null),
      mf.over ? F("TOTT.Carousel.MoveOver", { ft: mf.over }) : null
    ].filter(Boolean).join("<br>");
    const pctLeft = pct(mf.remaining, mf.allowance || mf.max);
    if (mf.over) return { state: "over", icon: "fa-triangle-exclamation", current: mf.used, remaining: 0, label: ft(0), pct: 0, tip };
    if (mf.sprinting) return { state: "sprint", icon: "fa-wind", current: mf.used, remaining: mf.remaining, label: ft(mf.remaining), pct: pctLeft, tip };
    if (mf.hustling) return { state: "hustle", icon: "fa-person-running", current: mf.used, remaining: mf.remaining, label: ft(mf.remaining), pct: pctLeft, tip };
    return { state: mf.remaining > 0 ? "" : "spent", icon: "fa-shoe-prints", current: mf.used ?? 0, remaining: mf.remaining ?? 0, label: ft(mf.remaining ?? 0), pct: pctLeft, tip };
  }

  /** Condition icons for the card. */
  static statuses(actor) {
    if (!actor) return [];
    const C = CONFIG.TOTT;
    const out = [];
    for (const id of actor.statuses ?? []) {
      const s = C.conditions?.[id] ?? CONFIG.statusEffects?.find?.(e => e.id === id);
      if (!s?.img) continue;
      const stacks = C.conditions?.[id]?.stacks ? (actor.getConditionStacks?.(id) ?? 0) : 0;
      out.push({ id, img: s.img, name: game.i18n.has?.(s.name) ? L(s.name) : s.name, stacks: stacks > 1 ? stacks : 0 });
    }
    return out;
  }

  /** The hover panel (owners and the GM only): defenses, cover, movement, resistances, conditions. */
  static hover(c, actor) {
    const sys = actor.system;
    const C = CONFIG.TOTT;
    const def = sys.defenses ?? {};
    const out = { name: c.name, sections: [] };
    out.sections.push({
      label: L("TOTT.Carousel.Defenses"), stats: [
        { label: "GAC", value: def.gac?.value, tip: "TOTT.Carousel.GAC" }, { label: "FAC", value: def.fac?.value, tip: "TOTT.Carousel.FAC" },
        { label: "DAC", value: def.dac?.value, tip: "TOTT.Carousel.DAC" }, { label: "MAC", value: def.mac?.value != null ? `${def.mac.value}%` : "—", tip: "TOTT.Carousel.MAC" },
        { label: "CP", value: def.cp?.value, tip: "TOTT.Carousel.CP" }, { label: "DP", value: def.dp?.value, tip: "TOTT.Carousel.DP" }
      ].map(s => ({ ...s, value: s.value ?? "—" }))
    });
    {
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
      const mf = sys.movementFinal;
      moves.push({ label: L("TOTT.Carousel.Current"), value: `${mf.used ?? 0} ft` }, { label: L("TOTT.Carousel.Remaining"), value: `${mf.remaining ?? 0} ft` });
      if (mf.hustle) moves.push({ label: L("TOTT.Movement.Hustle"), value: `+${mf.hustle} ft` }, { label: L("TOTT.Movement.Sprint"), value: mf.sprint ? `${mf.sprint} ft` : "—" });
    }
    if (moves.length) out.sections.push({ label: L("TOTT.Carousel.Movement"), stats: moves });
    {
      const general = Number(def.drGeneralDP) || 0;
      const res = (def.drShown ?? []).map(d => ({
        label: d.label, cls: d.value > 0 ? "good" : d.value < 0 ? "bad" : "",
        value: [d.value ? d.state : "", (Number(d.dp) || 0) > general ? `DP ${d.dp}` : ""].filter(Boolean).join(" · ")
      }));
      if (res.length) out.sections.push({ label: L("TOTT.Carousel.Resistances"), list: res });
      const conds = (def.conditionList ?? []).map(d => ({ label: d.label, cls: d.value > 0 ? "good" : "bad", value: d.state }));
      if (conds.length) out.sections.push({ label: L("TOTT.Carousel.ConditionDefenses"), list: conds });
    }
    const statuses = this.statuses(actor).map(s => ({ ...s, name: s.stacks ? `${s.name} ×${s.stacks}` : s.name }));
    if (statuses.length) out.statuses = statuses;
    return out.sections.length || out.statuses ? out : null;
  }

  /* -------------------------------------------- */
  /*  Interaction                                 */
  /* -------------------------------------------- */

  static #activate(el) {
    el.addEventListener("click", (ev) => this.#onClick(ev));
    el.addEventListener("contextmenu", (ev) => this.#onRightClick(ev));
    el.addEventListener("pointerdown", (ev) => this.#onDragStart(ev, el));
    window.addEventListener("resize", () => { if (this.element) this.#applyPosition(this.element); });
    el.addEventListener("dblclick", (ev) => {
      if (ev.target.closest(".carousel-grip")) return this.dock();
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
        const cur = c.actor.system.actions?.[key]?.value ?? 0;
        return cur > 0 ? c.actor.update({ [`system.actions.${key}.value`]: cur - 1 }) : null;
      }
    }
    if (!c) return;
    // Click a card: select and pan to its token.
    const token = c.token?.object;
    if (token?.isOwner || game.user.isGM) token?.control({ releaseOthers: !ev.shiftKey });
    if (token) canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
  }

  /** Right-click an action row: get one of those actions back (up to its maximum). */
  static async #onRightClick(ev) {
    const row = ev.target.closest("[data-action-type]");
    if (!row) return;
    ev.preventDefault();
    ev.stopPropagation();
    const c = this.#combatant(ev.target);
    if (!c?.actor?.isOwner) return;
    const key = row.dataset.actionType;
    const sys = c.actor.system;
    const cur = sys.actions?.[key]?.value ?? 0;
    const max = sys.actionMax?.[key] ?? 0;
    if (cur < max || game.user.isGM) return c.actor.update({ [`system.actions.${key}.value`]: cur + 1 });
  }

  /** Drag the carousel by its grip. */
  static #onDragStart(ev, el) {
    const grip = ev.target.closest(".carousel-grip");
    if (!grip || ev.button !== 0) return;
    ev.preventDefault();
    const r = el.getBoundingClientRect();
    const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    el.classList.add("floating", "dragging");
    el.classList.remove("default-spot");
    if (el.parentElement !== document.body) document.body.append(el);
    let pos = { left: r.left, top: r.top };
    this.#applyPosition(el, pos);
    const move = (e) => { pos = { left: e.clientX - dx, top: e.clientY - dy }; this.#applyPosition(el, pos); };
    const up = async () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.classList.remove("dragging");
      await game.settings.set("tott", "carouselPosition", { left: Math.round(pos.left), top: Math.round(pos.top) });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  /** Put the carousel back at the top of the screen. */
  static async dock() {
    await game.settings.set("tott", "carouselPosition", {});
    this.element?.remove();
    return this.render();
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
