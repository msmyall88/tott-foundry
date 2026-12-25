/**
 * ToTT tokens.
 *
 *  - Several tokens dropped from one monster's sheet are separate creatures: when a linked actor that is not a
 *    player's character already has a token on the scene, the next token is created unlinked, with its own
 *    Hit-Points, actions, movement and conditions (shown as separate characters on the combat tracker).
 *  - Vision automation (Chapter 15.3): a token's sight comes from its character sheet (Vision Range and every vision
 *    sense, Vision Angle), its conditions, the scene's weather and the moons on the calendar. Nothing is written to
 *    the token: the values are worked out each time the token's data is prepared, on every client.
 *  - Four resource bars: Top and Bottom (Foundry's two bars) plus vertical Left and Right bars, each with an on/off
 *    toggle in the token's Resources tab.
 */
import { calendar } from "../calendar/calendar.mjs";

const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const setting = (key, fallback) => { try { return game.settings.get("tott", key); } catch { return fallback; } };

/* -------------------------------------------- */
/*  Weather and light                           */
/* -------------------------------------------- */

/**
 * What each weather does to sight (Chapter 21.4 Visibility). `mult` scales sight, `cap` limits it in feet, `moon` dims
 * moonlight one step ("dim") or blocks it ("none"). Heavier intensities make the effect stronger.
 */
export const WEATHER_VISION = {
  drizzle: { moon: "dim" },
  rain: { mult: 0.9, moon: "dim" }, healingRain: { mult: 0.9, moon: "dim" }, snow: { mult: 0.85, moon: "dim" },
  overcast: { moon: "dim" }, flooding: { moon: "dim" }, flashFlood: { mult: 0.75, moon: "none" },
  downpour: { mult: 0.6, moon: "none" }, acidRain: { mult: 0.6, moon: "none" }, thunderstorm: { mult: 0.6, moon: "none" },
  tropicalStorm: { mult: 0.6, moon: "none" }, sleet: { mult: 0.6, moon: "dim" }, hail: { mult: 0.6, moon: "dim" },
  ghostWind: { mult: 0.75, moon: "dim" }, tornado: { cap: 30, moon: "none" },
  fog: { cap: 60, moon: "dim" }, smog: { cap: 60, moon: "dim" },
  heavyFog: { cap: 15, moon: "none" }, blizzard: { cap: 15, moon: "none" }, dustStorm: { cap: 15, moon: "none" },
  sandstorm: { cap: 15, moon: "none" }, shadowFog: { cap: 15, moon: "none" }, hurricane: { cap: 15, moon: "none" },
  lunarEclipse: { moon: "none" }
};
const INTENSITY = { mild: 0.5, moderate: 1, severe: 1.4, extreme: 1.8, catastrophic: 2.2 };
const DIM = { full: "half", half: "dark", dark: "dark" };
const INCAPACITATED = ["asleep", "unconscious", "dead"];

/** Weather's effect on sight for a scene: { label, mult, cap, moon } or null. */
export function weatherVision(scene) {
  const w = game.tott?.weather?.current?.(scene);
  const spec = w?.key ? WEATHER_VISION[w.key] : null;
  if (!spec) return null;
  const k = INTENSITY[w.intensity] ?? 1;
  const mult = spec.mult ? Math.clamp(1 - (1 - spec.mult) * k, 0.1, 1) : 1;
  const cap = spec.cap ? Math.max(5, Math.round(spec.cap / k / 5) * 5) : null;
  return { label: `${w.label}${w.intensityLabel ? ` (${w.intensityLabel})` : ""}`, mult, cap, moon: spec.moon ?? null };
}

let moonCache = { key: null, value: "dark" };
/** The brightest moonlight now ("full", "half" or "dark"), cached for ten minutes of game time. */
function moonlightNow() {
  const t = game.time?.worldTime ?? 0;
  const key = Math.floor(t / 600);
  if (moonCache.key !== key) {
    let value = "dark";
    try { value = calendar.moonLight(t); } catch { /* calendar not ready */ }
    moonCache = { key, value };
  }
  return moonCache.value;
}

/** Everything about the scene that changes sight. */
export function visionContext(scene) {
  const indoors = !!scene?.getFlag?.("tott", "indoors");
  const weather = indoors ? null : weatherVision(scene);
  let moon = indoors ? "dark" : moonlightNow();
  if (weather?.moon === "none") moon = "dark";
  else if (weather?.moon === "dim") moon = DIM[moon];
  return { indoors, weather, moon, moonRaw: indoors ? null : moonlightNow(), gridDistance: scene?.grid?.distance ?? globalThis.canvas?.dimensions?.distance ?? 5 };
}

/**
 * A creature's sight in a scene.
 * @returns {{ light: number, dark: number, angle: number, mode: string, blind: boolean, senses: object, notes: string[] }}
 *   light: how far it sees in lit areas (ft); dark: how far it sees without light (ft).
 */
export function visionProfile(actor, ctx, { width = 1 } = {}) {
  const sys = actor.system ?? {};
  const S = sys.sensesFinal ?? {};
  const V = Number(S.vision) || 0, low = Number(S.lowlight) || 0, dusk = Number(S.duskvision) || 0, dv = Number(S.darkvision) || 0;
  const angle = Math.clamp(Number(sys.misc?.visionArc?.value) || 360, 1, 360);
  const notes = [];
  let dark = 0, mode = "basic";
  // Moonlight outdoors: a full moon lets a creature see as in dim light out to its Vision Range; half moons give 20%,
  // or the full range with Lowlight Vision.
  if (!ctx.indoors) {
    if (ctx.moon === "full" || (ctx.moon === "half" && low > 0)) {
      dark = Math.max(V, low);
      notes.push(F(ctx.moon === "full" ? "TOTT.Vision.Note.FullMoon" : "TOTT.Vision.Note.HalfMoonLowlight", { ft: dark }));
    } else if (ctx.moon === "half") {
      dark = Math.round(V * 0.2);
      notes.push(F("TOTT.Vision.Note.HalfMoon", { ft: dark }));
    } else notes.push(L("TOTT.Vision.Note.NoMoon"));
  }
  if (dusk > dark) { dark = dusk; notes.push(F("TOTT.Vision.Note.Dusk", { ft: dusk })); }
  if (dv > 0) { mode = "darkvision"; if (dv > dark) dark = dv; notes.push(F("TOTT.Vision.Note.Dark", { ft: dv })); }
  let light = Math.max(V, dark);
  // Weather limits all sight.
  const w = ctx.weather;
  if (w && (w.mult < 1 || w.cap)) {
    const apply = (ft) => { let v = ft * w.mult; if (w.cap) v = Math.min(v, w.cap); return Math.max(0, Math.round(v)); };
    light = apply(light); dark = apply(dark);
    notes.push(F("TOTT.Vision.Note.Weather", { weather: w.label, ft: light }));
  }
  // Asleep, unconscious or dead: nothing.
  const statuses = actor.statuses ?? new Set();
  const out = INCAPACITATED.find(s => statuses.has(s));
  if (out) { light = 0; dark = 0; notes.push(F("TOTT.Vision.Note.Incapacitated", { condition: CONFIG.TOTT?.conditions?.[out]?.name ?? out })); }
  // A creature always sees the square it stands on as if in dim light, even in magical darkness.
  const own = Math.round((Math.SQRT2 - 1) * (Math.max(1, width) / 2) * ctx.gridDistance * 100) / 100;
  if (!out && dark < own) dark = own;
  const senses = {
    blindsight: Math.max(Number(S.blindsight) || 0, Number(S.blindsense) || 0, Number(S.echolocation) || 0),
    truesight: Number(S.truesight) || 0,
    tremorsense: Number(S.tremorsense) || 0
  };
  if (out) for (const k of Object.keys(senses)) senses[k] = 0;
  return { light, dark, angle, mode, blind: !!out, senses, notes };
}

/* -------------------------------------------- */
/*  Applying it to tokens                       */
/* -------------------------------------------- */

/** Is vision automation on for this token (world setting and the token's own toggle)? */
export function visionAutomated(doc) {
  if (!setting("visionAutomation", true)) return false;
  return doc?.flags?.tott?.visionAuto !== false;
}

/** Set a detection mode's range on prepared token data (Foundry 13 array, or a keyed object). */
function setDetectionMode(doc, id, range, enabled = true) {
  if (!CONFIG.Canvas?.detectionModes?.[id]) return;
  const dm = doc.detectionModes;
  if (Array.isArray(dm)) {
    const m = dm.find(x => x.id === id);
    if (m) Object.assign(m, { range, enabled });
    else if (enabled) dm.push({ id, enabled, range });
  } else if (dm && typeof dm === "object") {
    if (dm[id] || enabled) dm[id] = { ...(dm[id] ?? {}), enabled, range };
  }
}

/** Work out the token's sight from its creature and write it to the prepared (not saved) token data. */
export function applyVisionAutomation(doc) {
  try {
    if (!visionAutomated(doc) || !doc.sight) return;
    const actor = doc.actor;
    if (!actor?.system?.sensesFinal || actor.type === "structure") return;
    const p = visionProfile(actor, visionContext(doc.parent), { width: doc.width });
    if (actor.hasPlayerOwner) doc.sight.enabled = true;
    doc.sight.range = p.dark;
    doc.sight.angle = p.angle;
    if (CONFIG.Canvas?.visionModes?.[p.mode]) doc.sight.visionMode = p.mode;
    setDetectionMode(doc, "basicSight", p.dark, true);
    setDetectionMode(doc, "lightPerception", p.light, true);
    setDetectionMode(doc, "senseAll", p.senses.blindsight, p.senses.blindsight > 0);
    setDetectionMode(doc, "seeAll", p.senses.truesight, p.senses.truesight > 0);
    setDetectionMode(doc, "feelTremor", p.senses.tremorsense, p.senses.tremorsense > 0);
    doc._tottVision = p;
  } catch (err) { console.error("ToTT | vision automation", err); }
}

/** Re-work sight for some tokens (all on the canvas by default) and redraw what they see. */
export function refreshVision(tokens = globalThis.canvas?.tokens?.placeables ?? []) {
  const canvas = globalThis.canvas;
  if (!canvas?.ready) return;
  let any = false;
  for (const t of tokens) {
    if (!t?.document) continue;
    applyVisionAutomation(t.document);
    any = true;
  }
  if (any) canvas.perception?.update({ initializeVision: true, refreshVision: true, refreshLighting: true });
}
const refreshAll = foundry.utils.debounce(() => refreshVision(), 100);

/* -------------------------------------------- */
/*  Classes                                     */
/* -------------------------------------------- */

/** The token document: vision automation runs whenever its data is prepared. */
export function makeTokenDocumentClass(Base) {
  return class TotTTokenDocument extends Base {
    /** @override */
    prepareDerivedData() {
      super.prepareDerivedData();
      applyVisionAutomation(this);
    }
  };
}

const BAR_COLORS = {
  "resources.hp": 0x9b1c1c, "resources.stamina": 0x2f7d32, "resources.mana": 0x1f4fa0, "resources.ki": 0xc2571a,
  "resources.influence": 0xe58ac0, "resources.spellpower": 0x6a2c91, "resources.fatigue": 0xc4c4c4, hp: 0x9b1c1c
};

/** The four bars a token can show, with their saved settings. */
export function tokenBars(doc) {
  const f = doc?.flags?.tott?.bars ?? {};
  return {
    bottom: { enabled: f.bottom?.enabled !== false, attribute: doc?.bar1?.attribute ?? null },
    top: { enabled: f.top?.enabled !== false, attribute: doc?.bar2?.attribute ?? null },
    left: { enabled: !!f.left?.enabled, attribute: f.left?.attribute || null },
    right: { enabled: !!f.right?.enabled, attribute: f.right?.attribute || null }
  };
}

/** The token on the canvas: Top/Bottom bars can be switched off, and vertical Left/Right bars are added. */
export function makeTokenClass(Base) {
  return class TotTToken extends Base {
    /** @override */
    drawBars() {
      super.drawBars();
      if (!this.bars) return;
      const bars = tokenBars(this.document);
      if (this.bars.bar1 && !bars.bottom.enabled) this.bars.bar1.visible = false;
      if (this.bars.bar2 && !bars.top.enabled) this.bars.bar2.visible = false;
      for (const side of ["left", "right"]) {
        const key = `tott${side}`;
        if (!this.bars[key]) this.bars[key] = this.bars.addChild(new PIXI.Graphics());
        const g = this.bars[key];
        g.clear();
        const cfg = bars[side];
        const data = cfg.enabled && cfg.attribute ? this.document.getBarAttribute?.(null, { alternative: cfg.attribute }) : null;
        if (!data || data.type !== "bar" || !(Number(data.max) > 0)) { g.visible = false; continue; }
        this._drawSideBar(side, g, data, cfg.attribute);
        g.visible = true;
      }
    }

    /** A vertical bar along the token's left or right edge, filling from the bottom. */
    _drawSideBar(side, g, data, attribute) {
      const max = Number(data.max), value = Math.clamp(Number(data.value) || 0, 0, max);
      const pct = value / max;
      const w = this.w ?? this.document.width * canvas.dimensions.size, h = this.h ?? this.document.height * canvas.dimensions.size;
      const s = canvas.dimensions.uiScale ?? 1;
      const bw = Math.max(canvas.dimensions.size / 12, 8) * (this.document.width >= 2 ? 1.6 : 1) * s;
      const bs = Math.clamp(bw / 8, 1, 2) * s;
      const color = BAR_COLORS[attribute] ?? 0xc39a1c;
      g.beginFill(0x000000, 0.5).lineStyle(bs, 0x000000, 1).drawRoundedRect(0, 0, bw, h, 3);
      if (pct > 0) g.beginFill(color, 1).lineStyle(bs, 0x000000, 1).drawRoundedRect(0, h * (1 - pct), bw, h * pct, 2);
      g.endFill();
      g.position.set(side === "left" ? 0 : w - bw, 0);
    }
  };
}

/* -------------------------------------------- */
/*  Registration                                */
/* -------------------------------------------- */

export function registerTokenSettings() {
  game.settings.register("tott", "visionAutomation", {
    name: "TOTT.Vision.Setting.Auto", hint: "TOTT.Vision.Setting.AutoHint", scope: "world", config: true, type: Boolean, default: true,
    onChange: () => refreshAll()
  });
}

/** Install the token classes (call during init). */
export function configureTokens() {
  if (CONFIG.Token?.documentClass) CONFIG.Token.documentClass = makeTokenDocumentClass(CONFIG.Token.documentClass);
  if (CONFIG.Token?.objectClass) CONFIG.Token.objectClass = makeTokenClass(CONFIG.Token.objectClass);
}

export function registerTokenHooks() {
  // A second token of a linked monster is its own creature.
  Hooks.on("preCreateToken", (doc, data, options, userId) => {
    if (userId !== game.user.id || !doc.actorLink) return;
    const actor = game.actors?.get(doc.actorId);
    if (!actor || actor.type === "structure" || (actor.type === "character" && actor.hasPlayerOwner)) return;
    const scene = doc.parent;
    if (!scene?.tokens?.some(t => t.actorId === actor.id && t.actorLink)) return;
    doc.updateSource({ actorLink: false });
  });

  // Vision follows the sheet, conditions, weather and moons.
  const tokensOf = (actor) => actor?.getActiveTokens?.(true) ?? [];
  const actorChanged = (doc) => {
    const actor = doc instanceof Actor ? doc : doc?.parent instanceof Actor ? doc.parent : null;
    if (actor) refreshVision(tokensOf(actor));
  };
  for (const h of ["updateActor", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect", "createItem", "updateItem", "deleteItem"]) Hooks.on(h, actorChanged);
  Hooks.on("updateToken", (doc, change) => {
    if (foundry.utils.hasProperty(change, "flags.tott") || "width" in change || "sight" in change || "detectionModes" in change) {
      if (doc.object) refreshVision([doc.object]);
      if (foundry.utils.hasProperty(change, "flags.tott.bars") || "bar1" in change || "bar2" in change) doc.object?.drawBars?.();
    }
  });
  Hooks.on("updateScene", (scene, change) => {
    if (scene.id !== globalThis.canvas?.scene?.id) return;
    if ("weather" in change || foundry.utils.hasProperty(change, "flags.tott") || "grid" in change) refreshAll();
  });
  let lastMoon = null;
  Hooks.on("updateWorldTime", () => {
    const m = moonlightNow();
    if (m !== lastMoon) { lastMoon = m; refreshAll(); }
  });
  Hooks.on("tottMoonsChanged", () => { moonCache.key = null; refreshAll(); });
  Hooks.on("canvasReady", () => { moonCache.key = null; lastMoon = moonlightNow(); refreshAll(); });

  // Token configuration: the ToTT vision panel and the four bars.
  for (const h of ["renderTokenConfig", "renderPrototypeTokenConfig"]) Hooks.on(h, (app, html) => {
    try {
      const root = html instanceof HTMLElement ? html : html?.[0] ?? app.element;
      injectVisionPanel(app, root);
      injectBarControls(app, root);
    } catch (err) { console.error("ToTT | token config", err); }
  });
  // Scene configuration: indoors (no moonlight or weather on sight).
  Hooks.on("renderSceneConfig", (app, html) => {
    try { injectSceneIndoors(app, html instanceof HTMLElement ? html : html?.[0] ?? app.element); } catch (err) { console.error("ToTT | scene config", err); }
  });
}

/* -------------------------------------------- */
/*  Configuration windows                       */
/* -------------------------------------------- */

const esc = (s) => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const row = (label, value, hint = "") => `<div class="form-group"><label>${esc(label)}</label><div class="form-fields"><output class="tott-vision-value">${value}</output></div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;

/** The token (or prototype token) being configured and its actor. */
function configured(app) {
  const doc = app.token ?? app.document;
  const actor = doc?.actor ?? app.actor ?? doc?.parent;
  return { doc, actor: actor instanceof Actor ? actor : null };
}

function injectVisionPanel(app, root) {
  const tab = root?.querySelector?.('[data-tab="vision"].tab, section[data-tab="vision"], .tab[data-tab="vision"]');
  if (!tab || tab.querySelector(".tott-vision")) return;
  const { doc, actor } = configured(app);
  if (!actor || actor.type === "structure" || !actor.system?.sensesFinal) return;
  const auto = doc?.flags?.tott?.visionAuto !== false;
  const worldOn = setting("visionAutomation", true);
  const scene = globalThis.Scene && doc?.parent instanceof Scene ? doc.parent : globalThis.canvas?.scene;
  const ctx = visionContext(scene);
  const p = visionProfile(actor, ctx, { width: doc?.width ?? 1 });
  const S = actor.system.sensesFinal;
  const ft = (n) => (n ? `${Math.round(n * 100) / 100} ft` : "—");
  const senseRows = Object.entries(CONFIG.TOTT.allSenses).filter(([k]) => k !== "vision" && Number(S[k]) > 0)
    .map(([k, label]) => row(label, ft(S[k]))).join("");
  const moonLabel = ctx.indoors ? L("TOTT.Vision.Indoors") : L(`TOTT.Vision.Moon.${ctx.moon}`);
  const fieldset = document.createElement("fieldset");
  fieldset.className = "tott-vision";
  fieldset.innerHTML = `
    <legend>${L("TOTT.Vision.Title")}</legend>
    <div class="form-group">
      <label>${L("TOTT.Vision.Automate")}</label>
      <div class="form-fields"><input type="checkbox" name="flags.tott.visionAuto" ${auto ? "checked" : ""} ${worldOn ? "" : "disabled"}></div>
      <p class="hint">${L(worldOn ? "TOTT.Vision.AutomateHint" : "TOTT.Vision.WorldOff")}</p>
    </div>
    ${row(L("TOTT.Vision.Range"), ft(S.vision), L("TOTT.Vision.RangeHint"))}
    ${row(L("TOTT.Vision.Angle"), `${p.angle}°`, L("TOTT.Vision.AngleHint"))}
    ${senseRows}
    ${row(L("TOTT.Vision.Moonlight"), esc(moonLabel))}
    ${ctx.weather ? row(L("TOTT.Vision.Weather"), esc(ctx.weather.label)) : ""}
    ${row(L("TOTT.Vision.InLight"), ft(p.light))}
    ${row(L("TOTT.Vision.InDark"), ft(p.dark), p.notes.map(esc).join(" · "))}`;
  tab.prepend(fieldset);
  tab.classList.toggle("tott-vision-auto", auto && worldOn);
  fieldset.querySelector('input[name="flags.tott.visionAuto"]')?.addEventListener("change", (ev) => tab.classList.toggle("tott-vision-auto", ev.currentTarget.checked && worldOn));
  app.setPosition?.({ height: "auto" });
}

function injectBarControls(app, root) {
  const tab = root?.querySelector?.('[data-tab="resources"].tab, section[data-tab="resources"], .tab[data-tab="resources"]');
  if (!tab || tab.querySelector(".tott-bars")) return;
  const { doc } = configured(app);
  const bars = tokenBars(doc);
  const sel1 = tab.querySelector('select[name="bar1.attribute"]');
  const sel2 = tab.querySelector('select[name="bar2.attribute"]');
  // Name Foundry's two bars Bottom and Top and give each an on/off toggle.
  const toggle = (side, on) => `<label class="tott-bar-toggle checkbox" data-tooltip="${L("TOTT.Bars.Toggle")}"><input type="checkbox" name="flags.tott.bars.${side}.enabled" ${on ? "checked" : ""}> ${L("TOTT.Bars.Show")}</label>`;
  for (const [sel, side, label] of [[sel1, "bottom", "TOTT.Bars.Bottom"], [sel2, "top", "TOTT.Bars.Top"]]) {
    const group = sel?.closest(".form-group");
    if (!group) continue;
    const lab = group.querySelector("label");
    if (lab) lab.textContent = L(label);
    sel.closest(".form-fields")?.insertAdjacentHTML("beforeend", toggle(side, bars[side].enabled));
  }
  if (!sel1) return;
  const options = sel1.innerHTML;
  const fieldset = document.createElement("fieldset");
  fieldset.className = "tott-bars";
  const sideRow = (side, label) => `<div class="form-group">
      <label>${L(label)}</label>
      <div class="form-fields"><select name="flags.tott.bars.${side}.attribute">${options}</select>${toggle(side, bars[side].enabled)}</div>
    </div>`;
  fieldset.innerHTML = `<legend>${L("TOTT.Bars.Side")}</legend>${sideRow("left", "TOTT.Bars.Left")}${sideRow("right", "TOTT.Bars.Right")}<p class="hint">${L("TOTT.Bars.SideHint")}</p>`;
  for (const side of ["left", "right"]) {
    const s = fieldset.querySelector(`select[name="flags.tott.bars.${side}.attribute"]`);
    for (const o of s.options) o.selected = o.value === (bars[side].attribute ?? "");
  }
  const anchor = sel2?.closest(".form-group") ?? sel1.closest(".form-group");
  (anchor?.closest("fieldset") ?? anchor)?.after(fieldset);
  app.setPosition?.({ height: "auto" });
}

function injectSceneIndoors(app, root) {
  if (!root || root.querySelector(".tott-indoors")) return;
  const scene = app.document ?? app.object;
  const anchor = root.querySelector('[name="environment.globalLight.enabled"], [name="globalLight"]')?.closest(".form-group")
    ?? root.querySelector('.tab[data-tab="lighting"] .form-group, .tab[data-tab="ambience"] .form-group');
  if (!anchor) return;
  const on = !!scene?.getFlag?.("tott", "indoors");
  anchor.insertAdjacentHTML("afterend", `<div class="form-group tott-indoors">
    <label>${L("TOTT.Vision.SceneIndoors")}</label>
    <div class="form-fields"><input type="checkbox" name="flags.tott.indoors" ${on ? "checked" : ""}></div>
    <p class="hint">${L("TOTT.Vision.SceneIndoorsHint")}</p>
  </div>`);
}
