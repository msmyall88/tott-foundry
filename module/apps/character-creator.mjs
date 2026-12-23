import { getRuleset } from "../data/derived.mjs";
import { applyTotTTheme } from "../helpers/theme.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const L = (k) => game.i18n.localize(k);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ""));

/** The creation steps, in the order of Chapter 6. */
const STEPS = [
  { id: "ruleset", icon: "fa-solid fa-scale-balanced" },
  { id: "race", icon: "fa-solid fa-people-group" },
  { id: "body", icon: "fa-solid fa-ruler-vertical" },
  { id: "attributes", icon: "fa-solid fa-dice" },
  { id: "background", icon: "fa-solid fa-scroll" },
  { id: "profession", icon: "fa-solid fa-hammer" },
  { id: "class", icon: "fa-solid fa-shield-halved" },
  { id: "feats", icon: "fa-solid fa-star" },
  { id: "equipment", icon: "fa-solid fa-sack-xmark" },
  { id: "finish", icon: "fa-solid fa-flag-checkered" }
];

/** Hardcore starting experience multipliers by age group (Chapter 6.1). */
const AGE_MULTIPLIERS = { baby: 0.25, toddler: 0.75, child: 2.75, preteen: 5.5, teenager: 8.75, youngAdult: 10.25, adult: 13.5, matureAdult: 18.25, senior: 25.75, elder: 33.5 };
const STARTING_XP = { casual: 100, standard: 100, heroic: 200 };

/** Which item type (and feature type) each picking step chooses. */
const PICK_TYPES = { race: { type: "race" }, background: { type: "background" }, profession: { type: "profession" }, class: { type: "class" } };

/**
 * Generate Character: a step-by-step character creator following Chapter 6.
 * Ruleset → Race & Ethnicity → Body → Attributes → Background → Profession → Class → Feats & Flaws → Equipment → Starting XP & Wealth.
 * Each choice is applied to the actor as it is made, so the sheet updates as the player goes; the state is kept
 * on the actor so the creator can be closed and reopened.
 */
export default class CharacterCreator extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor({ actor, ...options } = {}) {
    super({ id: `tott-creator-${actor.id}`, ...options });
    this.actor = actor;
    const saved = actor.getFlag("tott", "creator") ?? {};
    this.state = foundry.utils.mergeObject({ step: "ruleset", feats: [], flaws: [], equipment: { class: "a", profession: "a" }, granted: false }, saved, { inplace: false });
    this.method = getRuleset();
    this.sets = foundry.utils.deepClone(actor.getFlag("tott", "generationSets") ?? []);
    this.choice = 0;
    this.picks = {};
    this.rerolls = 3;
    this.cache = {};
  }

  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["tott", "tott-character-creator"],
    window: { title: "TOTT.Creator.Title", icon: "fa-solid fa-user-plus", resizable: true },
    position: { width: 860, height: 700 },
    form: { handler: CharacterCreator.#onSubmit, submitOnChange: true, closeOnSubmit: false },
    actions: {
      goto: CharacterCreator.#onGoto,
      next: CharacterCreator.#onNext,
      back: CharacterCreator.#onBack,
      select: CharacterCreator.#onSelect,
      view: CharacterCreator.#onView,
      bodyRoll: CharacterCreator.#onBodyRoll,
      generate: CharacterCreator.#onGenerate,
      choose: CharacterCreator.#onChoose,
      pick: CharacterCreator.#onPick,
      reroll: CharacterCreator.#onReroll,
      applyAttributes: CharacterCreator.#onApplyAttributes,
      toggleFeat: CharacterCreator.#onToggleFeat,
      finish: CharacterCreator.#onFinish
    }
  };

  static PARTS = { main: { template: "systems/tott/templates/apps/character-creator.hbs", scrollable: [".creator-body"] } };

  get title() {
    return `${L("TOTT.Creator.Title")}: ${this.actor.name}`;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    applyTotTTheme(this.element);
    // Live text filter for long compendium lists (no re-render while typing).
    const filter = this.element.querySelector("input.creator-filter");
    filter?.addEventListener("input", () => {
      const q = filter.value.trim().toLowerCase();
      for (const row of this.element.querySelectorAll(".pick-row")) row.hidden = q && !row.dataset.search.includes(q);
    });
  }

  /* -------------------------------------------- */
  /*  Data                                        */
  /* -------------------------------------------- */

  /** Every item of a type from the world and all Item compendiums, compendium copies after world copies. */
  async #documents(type, featureType = null) {
    const key = `${type}:${featureType ?? ""}`;
    if (this.cache[key]) return this.cache[key];
    const out = [];
    const seen = new Set();
    const keep = (d) => d.type === type && (!featureType || d.system.featureType === featureType);
    for (const d of game.items.filter(keep)) { out.push(d); seen.add(d.name.toLowerCase()); }
    for (const pack of game.packs.filter(p => p.documentName === "Item" && p.visible)) {
      let docs = [];
      try { docs = await pack.getDocuments({ type }); } catch { docs = (await pack.getDocuments()).filter(d => d.type === type); }
      for (const d of docs.filter(keep)) {
        if (seen.has(d.name.toLowerCase())) continue;
        seen.add(d.name.toLowerCase());
        out.push(d);
      }
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return (this.cache[key] = out);
  }

  /** The owned item that came from a given source document, or the only owned item of that type. */
  #owned(type) {
    return this.actor.items.filter(i => i.type === type);
  }

  static #sourceOf(item) {
    return item?._stats?.compendiumSource ?? item?.flags?.core?.sourceId ?? item?.getFlag?.("tott", "creatorSource") ?? null;
  }

  #isPicked(doc, type) {
    return this.#owned(type).some(i => CharacterCreator.#sourceOf(i) === doc.uuid || i.name === doc.name);
  }

  async _prepareContext() {
    const C = CONFIG.TOTT;
    const actor = this.actor;
    const sys = actor.system;
    const stepIdx = Math.max(0, STEPS.findIndex(s => s.id === this.state.step));
    const done = this.#completion();
    const ctx = {
      actor, sys, isGM: game.user.isGM, step: this.state.step, stepLabel: L(`TOTT.Creator.Step.${this.state.step}`),
      stepHint: L(`TOTT.Creator.Hint.${this.state.step}`),
      steps: STEPS.map((s, i) => ({ ...s, label: L(`TOTT.Creator.Step.${s.id}`), active: i === stepIdx, done: done[s.id], index: i + 1 })),
      isFirst: stepIdx === 0, isLast: stepIdx === STEPS.length - 1,
      method: this.method, methodLabel: C.rulesets[this.method]
    };
    ctx[`is_${this.state.step}`] = true;
    switch (this.state.step) {
      case "ruleset": Object.assign(ctx, this.#rulesetContext()); break;
      case "race": Object.assign(ctx, await this.#raceContext()); break;
      case "body": Object.assign(ctx, this.#bodyContext()); break;
      case "attributes": Object.assign(ctx, this.#attributeContext()); break;
      case "background": case "profession": case "class": Object.assign(ctx, await this.#pickContext(this.state.step)); break;
      case "feats": Object.assign(ctx, await this.#featContext()); break;
      case "equipment": Object.assign(ctx, await this.#equipmentContext()); break;
      case "finish": Object.assign(ctx, this.#finishContext()); break;
    }
    return ctx;
  }

  /** Which steps have what they need. */
  #completion() {
    const sys = this.actor.system;
    const has = (t) => this.actor.items.some(i => i.type === t);
    return {
      ruleset: !!this.actor.name && !!sys.details.sex,
      race: has("race"),
      body: !!sys.details.age && !!(sys.details.height.ft || sys.details.height.in),
      attributes: !!sys.generation?.used,
      background: has("background"),
      profession: has("profession"),
      class: has("class"),
      feats: this.method !== "hardcore" || this.actor.items.some(i => i.type === "feature" && i.system.featureType === "flaw"),
      equipment: !!this.state.equipmentGiven,
      finish: !!this.state.granted
    };
  }

  #rulesetContext() {
    const m = this.method;
    return {
      name: this.actor.name, sex: this.actor.system.details.sex, sexes: CONFIG.TOTT.sexes,
      rules: [
        { label: L("TOTT.Creator.Rules.Attributes"), text: L(`TOTT.Generation.${m}`) },
        { label: L("TOTT.Creator.Rules.Experience"), text: m === "hardcore" ? L("TOTT.Creator.Rules.XPHardcore") : game.i18n.format("TOTT.Creator.Rules.XPFixed", { xp: STARTING_XP[m] }) },
        { label: L("TOTT.Creator.Rules.Flaws"), text: L(m === "hardcore" ? "TOTT.Creator.Rules.FlawsHardcore" : "TOTT.Creator.Rules.FlawsOptional") },
        { label: L("TOTT.Creator.Rules.Feat"), text: L("TOTT.Creator.Rules.FeatText") },
        { label: L("TOTT.Creator.Rules.Wealth"), text: L("TOTT.Creator.Rules.WealthText") }
      ]
    };
  }

  async #raceContext() {
    const C = CONFIG.TOTT;
    const races = await this.#documents("race");
    const owned = this.#owned("race")[0] ?? null;
    return {
      owned, ethnicities: owned ? (owned.system.ethnicities ?? []).map((e, i) => ({ index: i, name: e.name, trait: e.trait, selected: owned.system.ethnicity === i })) : [],
      list: races.filter(r => r.system.playable !== false || game.user.isGM).map(r => ({
        uuid: r.uuid, name: r.name, img: r.img, picked: this.#isPicked(r, "race"),
        search: `${r.name} ${C.folkTypes[r.system.folk] ?? r.system.folk}`.toLowerCase(),
        summary: [C.folkTypes[r.system.folk] ?? r.system.folk, C.sizes[r.system.size]?.label, r.system.lifespan ? `${r.system.lifespan} yr` : null].filter(Boolean).join(" · "),
        notes: r.system.quickNotes || ""
      }))
    };
  }

  #bodyContext() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    const race = this.#owned("race")[0];
    const sex = sys.details.sex === "female" ? "female" : "male";
    const h = race?.system.height?.[sex] ?? { min: 0, max: 0 };
    const w = race?.system.bodyWeight?.[sex] ?? { min: 0, max: 0 };
    const ft = (i) => `${Math.floor(i / 12)}'${Math.round(i % 12)}"`;
    return {
      race, details: sys.details, lifeStage: sys.lifeStageLabel, lifespan: sys.lifespan,
      heightRange: h.max ? `${ft(h.min)} – ${ft(h.max)}` : "", weightRange: w.max ? `${w.min} – ${w.max} lb` : "",
      hasRanges: !!(h.max || w.max), size: sys.sizeLabel,
      stages: race ? C.lifeStages.map(k => ({ label: C.lifeStageLabels[k], value: race.system.stages?.[k] || "" })).filter(s => s.value) : []
    };
  }

  #attributeContext() {
    const C = CONFIG.TOTT;
    const rr = this.actor.raceRolls;
    const gen = this.actor.system.generation ?? {};
    const locked = !game.user.isGM && gen.used && !gen.unlocked;
    const keys = [...Object.keys(C.primaryAttributes).map(k => ({ group: "attributes", key: k, label: C.primaryAttributes[k].abbr })),
      ...Object.keys(C.compoundAttributes).map(k => ({ group: "compounds", key: k, label: C.compoundAttributes[k].abbr }))];
    return {
      hasRace: !!rr, locked, generated: !!gen.used,
      hint: L(`TOTT.Generation.${this.method}`),
      keys: keys.map(k => ({ ...k, formula: rr?.[k.group]?.[k.key]?.formula ?? "" })),
      current: keys.map(k => ({ ...k, value: this.actor.system[k.group][k.key].base })),
      sets: this.sets.map((s, i) => ({
        index: i, chosen: i === this.choice,
        values: keys.map(k => ({ ...k, value: s[k.group][k.key], picked: this.method === "heroic" && this.picks[k.key] === i }))
      })),
      rerolls: this.rerolls,
      canGenerate: !locked && (game.user.isGM || !this.sets.length),
      canPick: this.method === "heroic", canChoose: this.method === "standard",
      canReroll: this.method === "hardcore" && this.rerolls > 0 && this.sets.length
    };
  }

  async #pickContext(step) {
    const C = CONFIG.TOTT;
    const docs = await this.#documents(PICK_TYPES[step].type);
    const owned = this.#owned(PICK_TYPES[step].type);
    const describe = (d) => {
      const s = d.system;
      const skills = (s.subSkills ?? []).filter(x => x.name).map(x => x.name);
      const choice = (s.skillChoices ?? []).filter(x => x.category && x.count).map(x => `${C.skillCategories[x.category]} ×${x.count}`);
      if (step === "class") return [`${s.hitDie} Hit-Die`, C.classTypes?.[s.classType] ?? s.classType, (s.grants ?? []).filter(g => g.level <= 1).map(g => g.name).join(", ")].filter(Boolean).join(" · ");
      if (step === "profession") return [C.primaryAttributes[s.attribute]?.label, s.dailyWage ? `${s.dailyWage} IP/day` : null, skills.join(", ")].filter(Boolean).join(" · ");
      return [s.category, [...skills, ...choice].join(", ")].filter(Boolean).join(" · ");
    };
    return {
      owned, ownedNames: owned.map(i => i.name).join(", "),
      list: docs.map(d => ({ uuid: d.uuid, name: d.name, img: d.img, picked: this.#isPicked(d, PICK_TYPES[step].type), summary: describe(d), notes: d.system.quickNotes || "", search: `${d.name} ${describe(d)}`.toLowerCase() }))
    };
  }

  /** Free feats at creation: one, plus one per Flaw beyond the mandatory Hardcore Flaw. */
  #freeFeats() {
    const flaws = this.state.flaws.length;
    return 1 + Math.max(0, flaws - (this.method === "hardcore" ? 1 : 0));
  }

  async #featContext() {
    const feats = await this.#documents("feature", "feat");
    const flaws = await this.#documents("feature", "flaw");
    const ownedNames = new Set(this.actor.items.filter(i => i.type === "feature").map(i => i.name.toLowerCase()));
    const free = this.#freeFeats();
    const row = (d, kind) => {
      const check = this.actor.checkRequirements(d);
      const chosen = this.state[kind].includes(d.uuid);
      const owned = ownedNames.has(d.name.toLowerCase()) && !chosen;
      return {
        uuid: d.uuid, name: d.name, img: d.img, kind, chosen, owned, met: check.met, cost: d.system.xpCost || 0,
        category: d.system.category || "", req: d.system.requirements?.text || check.results.map(r => r.label).join(", "),
        notes: d.system.quickNotes || "", search: `${d.name} ${d.system.category ?? ""} ${d.system.quickNotes ?? ""}`.toLowerCase(),
        disabled: owned || (!chosen && kind === "feats" && this.state.feats.length >= free) || (!check.met && !game.user.isGM)
      };
    };
    return {
      free, chosenFeats: this.state.feats.length, flawCount: this.state.flaws.length,
      needFlaw: this.method === "hardcore" && !this.state.flaws.length,
      feats: feats.map(d => row(d, "feats")).sort((a, b) => (b.met - a.met) || a.name.localeCompare(b.name)),
      flaws: flaws.map(d => row(d, "flaws"))
    };
  }

  /** Split "A: x, y | B: z" starting-equipment text into its options. */
  static #options(text) {
    const out = {};
    const s = String(text ?? "").trim();
    if (!s) return out;
    const parts = s.split(/\|/);
    for (const p of parts) {
      const m = p.match(/^\s*([A-Z])\s*:\s*(.*)$/s);
      if (m) out[m[1].toLowerCase()] = m[2].trim();
      else out.a = (out.a ? `${out.a}, ` : "") + p.trim();
    }
    return out;
  }

  /** "Hemp Rope (25 ft.)" → { name: "Hemp Rope", qty: 1 }; "Rations (3)" → qty 3. */
  static #entries(text) {
    return String(text ?? "").replace(/\.\s*$/, "").split(/,(?![^(]*\))/).map(t => t.trim()).filter(Boolean).map(t => {
      const qty = Number(t.match(/\((\d+)\)\s*$/)?.[1]) || 1;
      return { text: t, name: t.replace(/\s*\([^)]*\)\s*$/, "").trim(), qty };
    });
  }

  async #equipmentIndex() {
    if (this.cache.equipIndex) return this.cache.equipIndex;
    const norm = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, "");
    const map = new Map();
    for (const t of CONFIG.TOTT.physicalTypes) for (const d of await this.#documents(t)) {
      const k = norm(d.name);
      if (!map.has(k)) map.set(k, d);
    }
    return (this.cache.equipIndex = { map, norm });
  }

  async #match(name) {
    const { map, norm } = await this.#equipmentIndex();
    const k = norm(name);
    if (!k) return null;
    if (map.has(k)) return map.get(k);
    if (k.endsWith("s") && map.has(k.slice(0, -1))) return map.get(k.slice(0, -1));
    if (map.has(`${k}s`)) return map.get(`${k}s`); // "Dagger" → the "Daggers" weapon entry
    if (map.has(`${k}es`)) return map.get(`${k}es`);
    if (map.has(`${k}set`)) return map.get(`${k}set`);
    // A single catalogue entry that starts with the name ("Torch" → "Torches"), else one that ends with it ("lantern" → "Hooded Lantern").
    const starts = [...map.entries()].filter(([n]) => n.startsWith(k));
    if (starts.length === 1) return starts[0][1];
    const ends = k.length >= 4 ? [...map.entries()].filter(([n]) => n.endsWith(k)) : [];
    return ends.length === 1 ? ends[0][1] : null;
  }

  async #equipmentContext() {
    const cls = this.#owned("class")[0];
    const prof = this.#owned("profession")[0];
    const bg = this.#owned("background")[0];
    const groups = [];
    const resolve = async (text) => Promise.all(CharacterCreator.#entries(text).map(async e => ({ ...e, match: await this.#match(e.name) })));
    if (cls?.system.startingEquipment) {
      const opts = CharacterCreator.#options(cls.system.startingEquipment);
      groups.push({ key: "class", label: `${cls.name} (${L("TYPES.Item.class")})`, options: await Promise.all(Object.entries(opts).map(async ([k, t]) => ({ key: k, label: k.toUpperCase(), checked: this.state.equipment.class === k, items: await resolve(t) }))) });
    }
    if (prof && (prof.system.toolsA || prof.system.toolsB)) {
      const opts = Object.entries({ a: prof.system.toolsA, b: prof.system.toolsB }).filter(([, t]) => t);
      groups.push({ key: "profession", label: `${prof.name} (${L("TYPES.Item.profession")})`, options: await Promise.all(opts.map(async ([k, t]) => ({ key: k, label: k.toUpperCase(), checked: this.state.equipment.profession === k, items: await resolve(t) }))) });
    }
    if (bg?.system.equipment) {
      groups.push({ key: "background", label: `${bg.name} (${L("TYPES.Item.background")})`, options: [{ key: "a", label: "", checked: true, items: await resolve(bg.system.equipment) }] });
    }
    return { groups, given: !!this.state.equipmentGiven, givenList: this.state.equipmentNotes ?? [] };
  }

  /** Starting XP and wealth, with their breakdowns. */
  #starting() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    const lines = [];
    // Experience (Chapter 6.1).
    let xp;
    if (this.method === "hardcore") {
      const mult = AGE_MULTIPLIERS[sys.lifeStage] ?? AGE_MULTIPLIERS.adult;
      const age = Number(sys.details.age) || 0;
      xp = Math.round((sys.attributes.wis.score * mult + age) * 100) / 100;
      lines.push(`${L("TOTT.Creator.StartingXP")}: (WIS ${sys.attributes.wis.score} × ${mult} ${C.lifeStageLabels[sys.lifeStage] ?? ""}) + ${L("TOTT.Character.Age")} ${age} = ${xp}`);
    } else {
      xp = STARTING_XP[this.method] ?? 100;
      lines.push(`${L("TOTT.Creator.StartingXP")}: ${C.rulesets[this.method]} ${xp}`);
    }
    // Wealth: months of the first Profession's wages by its Attribute Modifier (minimum one month), Chapter 10.
    const prof = this.#owned("profession")[0];
    const E = C.professionEconomy;
    let wealth = 0;
    const wealthLines = [];
    if (prof) {
      const attr = prof.system.attribute;
      const months = Math.max(1, sys.attributes[attr]?.mod ?? 0);
      const monthly = (prof.system.wages?.[prof.system.competency] ?? prof.system.dailyWage ?? 0) * E.daysPerMonth;
      wealth += monthly * months;
      wealthLines.push(`${prof.name}: ${Math.round(monthly * 100) / 100} IP/${L("TOTT.Creator.Month")} × ${months} (${C.primaryAttributes[attr]?.abbr ?? attr} ${L("TOTT.Creator.Modifier")}, min 1)`);
    }
    for (const bg of this.#owned("background")) {
      if (bg.system.basePay > 0) {
        wealth += bg.system.basePay * sys.attributes.wis.score;
        wealthLines.push(`${bg.name}: ${bg.system.basePay} IP × WIS ${sys.attributes.wis.score}`);
      }
    }
    let sexRules = true;
    try { sexRules = game.settings.get("tott", "sexModifiers"); } catch { /* not ready */ }
    const sexPct = sexRules && this.method !== "heroic" ? (C.sexModifiers[sys.details.sex]?.wealthPct ?? 0) : 0;
    if (sexPct) wealth += wealth * sexPct / 100;
    if (this.actor.items.some(i => i.type === "feature" && (i.system.identifier === "coin-pincher" || i.name === "Coin Pincher"))) {
      wealth *= 3;
      wealthLines.push(`Coin Pincher × 3`);
    }
    wealth = Math.floor(wealth);
    return { xp, wealth, xpLines: lines, wealthLines, coins: CharacterCreator.#coins(wealth) };
  }

  /** Break an amount of Iron Pieces into the largest coins (each coin is worth 100 of the one below). */
  static #coins(ip) {
    const out = {};
    let rest = Math.max(0, Math.floor(ip));
    const list = Object.entries(CONFIG.TOTT.currencies).sort((a, b) => b[1].value - a[1].value);
    for (const [k, c] of list) {
      const n = Math.floor(rest / c.value);
      if (n) { out[k] = n; rest -= n * c.value; }
    }
    return out;
  }

  #finishContext() {
    const C = CONFIG.TOTT;
    const s = this.#starting();
    const done = this.#completion();
    return {
      ...s, coinText: Object.entries(s.coins).map(([k, n]) => `${n} ${C.currencies[k].abbr}`).join(", ") || "0",
      granted: this.state.granted, missing: STEPS.filter(x => x.id !== "finish" && !done[x.id]).map(x => L(`TOTT.Creator.Step.${x.id}`))
    };
  }

  /* -------------------------------------------- */
  /*  Navigation                                  */
  /* -------------------------------------------- */

  async #save() {
    if (this.actor.isOwner) await this.actor.setFlag("tott", "creator", this.state);
  }

  async #go(step) {
    if (!STEPS.some(s => s.id === step)) return;
    this.state.step = step;
    await this.#save();
    this.render();
  }

  static #onGoto(event, target) { return this.#go(target.dataset.step); }

  static async #onNext() {
    const idx = STEPS.findIndex(s => s.id === this.state.step);
    const step = this.state.step;
    // Leaving a step applies what it chose.
    if (step === "race" && !this.actor.items.some(i => i.type === "race")) return ui.notifications.warn(L("TOTT.Creator.Warn.Race"));
    if (step === "class" && !this.actor.items.some(i => i.type === "class")) return ui.notifications.warn(L("TOTT.Creator.Warn.Class"));
    if (step === "feats") {
      if (this.method === "hardcore" && !this.state.flaws.length && !game.user.isGM) return ui.notifications.warn(L("TOTT.Creator.Warn.Flaw"));
      await this.#applyFeats();
    }
    if (step === "equipment") await this.#applyEquipment();
    return this.#go(STEPS[Math.min(STEPS.length - 1, idx + 1)].id);
  }

  static #onBack() {
    const idx = STEPS.findIndex(s => s.id === this.state.step);
    return this.#go(STEPS[Math.max(0, idx - 1)].id);
  }

  /** Form fields: actor details are saved straight away; creator choices go to the creator state. */
  static async #onSubmit(event, form, formData) {
    // Unnamed controls (filters, feat checkboxes) are handled by their own listeners or actions.
    if (event?.type === "change" && !event.target?.name) return;
    const data = foundry.utils.expandObject(formData.object);
    const update = {};
    if (typeof data.name === "string" && data.name.trim() && data.name !== this.actor.name) update.name = data.name.trim();
    if (data.system) Object.assign(update, foundry.utils.flattenObject({ system: data.system }));
    if (data.ethnicity !== undefined) {
      const race = this.#owned("race")[0];
      if (race && Number(data.ethnicity) !== race.system.ethnicity) await race.update({ "system.ethnicity": Number(data.ethnicity) });
    }
    if (data.creator?.equipment) Object.assign(this.state.equipment, data.creator.equipment);
    if (Object.keys(update).length) await this.actor.update(update);
    await this.#save();
    this.render();
  }

  static async #onView(event, target) {
    const doc = await fromUuid(target.closest("[data-uuid]").dataset.uuid);
    doc?.sheet.render(true);
  }

  /** Choose a race, background, profession or class: the owned one of that type is replaced. */
  static async #onSelect(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    const step = this.state.step;
    const type = PICK_TYPES[step]?.type;
    if (!type) return;
    const doc = await fromUuid(uuid);
    if (!doc) return;
    const owned = this.#owned(type);
    if (owned.some(i => CharacterCreator.#sourceOf(i) === uuid || i.name === doc.name)) return;
    if (type === "class" && owned.length > 1) return ui.notifications.warn(L("TOTT.Creator.Warn.Classes"));
    if (owned.length) await this.actor.deleteEmbeddedDocuments("Item", owned.map(i => i.id));
    const data = doc.toObject();
    delete data._id;
    foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
    foundry.utils.setProperty(data, "flags.tott.creatorSource", uuid);
    if (type === "class") Object.assign(data.system, { levels: 1, primary: true, hpRolls: [] });
    if (type === "race" && (data.system.ethnicities?.length ?? 0) && data.system.ethnicity < 0) data.system.ethnicity = 0;
    await this.actor.createEmbeddedDocuments("Item", [data]);
    this.render();
  }

  /* -------------------------------------------- */
  /*  Body                                        */
  /* -------------------------------------------- */

  /** Roll (or take the middle of) the race's height and weight range for the character's sex. */
  static async #onBodyRoll(event, target) {
    const race = this.#owned("race")[0];
    if (!race) return;
    const sex = this.actor.system.details.sex === "female" ? "female" : "male";
    const h = race.system.height?.[sex] ?? {};
    const w = race.system.bodyWeight?.[sex] ?? {};
    const middle = target.dataset.mode === "middle";
    const pick = async (r) => {
      if (!r?.max) return null;
      if (middle) return Math.round((r.min + r.max) / 2);
      return (await new foundry.dice.Roll(`1d${Math.max(1, r.max - r.min + 1)} + ${r.min - 1}`).evaluate()).total;
    };
    const hi = await pick(h);
    const wt = await pick(w);
    const update = {};
    if (hi !== null) { update["system.details.height.ft"] = Math.floor(hi / 12); update["system.details.height.in"] = hi % 12; }
    if (wt !== null) update["system.details.weight"] = wt;
    if (Object.keys(update).length) await this.actor.update(update);
    this.render();
  }

  /* -------------------------------------------- */
  /*  Attributes (same methods as the generator)  */
  /* -------------------------------------------- */

  static async #onGenerate() {
    const gen = this.actor.system.generation ?? {};
    if (!game.user.isGM && (this.sets.length || (gen.used && !gen.unlocked))) return ui.notifications.warn(L("TOTT.Generation.Once"));
    const n = this.method === "casual" || this.method === "hardcore" ? 1 : 3;
    this.sets = [];
    for (let i = 0; i < n; i++) this.sets.push(await this.actor.rollAttributeSet(this.method === "casual" ? "average" : "roll"));
    if (!this.sets[0]) { this.sets = []; return ui.notifications.warn(L("TOTT.Generation.NoRace")); }
    this.choice = 0;
    this.picks = {};
    this.rerolls = 3;
    if (!game.user.isGM) await this.actor.setFlag("tott", "generationSets", this.sets);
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

  static async #onApplyAttributes() {
    if (!this.sets.length) return;
    let set;
    if (this.method === "heroic") {
      set = { attributes: {}, compounds: {} };
      for (const group of ["attributes", "compounds"]) for (const k of Object.keys(this.sets[0][group])) set[group][k] = this.sets[this.picks[k] ?? 0][group][k];
    } else set = this.sets[this.choice];
    await this.actor.applyAttributeSet(set);
    await this.actor.update({ "system.generation.used": true, "system.generation.unlocked": false, "flags.tott.-=generationSets": null });
    this.sets = [];
    ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: `<div class="tott-card themed theme-light"><h3>${L("TOTT.Generation.Title")} (${CONFIG.TOTT.rulesets[this.method]})</h3><p>${Object.entries({ ...set.attributes, ...set.compounds }).map(([k, v]) => `<strong>${k.toUpperCase()}</strong> ${v}`).join(", ")}</p></div>`
    });
    this.render();
  }

  /* -------------------------------------------- */
  /*  Feats & Flaws                               */
  /* -------------------------------------------- */

  static #onToggleFeat(event, target) {
    const { uuid, kind } = target.closest("[data-uuid]").dataset;
    const list = this.state[kind];
    const i = list.indexOf(uuid);
    if (i >= 0) list.splice(i, 1);
    else {
      if (kind === "feats" && list.length >= this.#freeFeats()) return ui.notifications.warn(L("TOTT.Creator.Warn.FeatLimit"));
      list.push(uuid);
    }
    // Dropping flaws can lower the free feat count.
    while (this.state.feats.length > this.#freeFeats()) this.state.feats.pop();
    this.#save();
    this.render();
  }

  /** Add chosen feats and flaws; remove ones the creator added earlier that are no longer chosen. */
  async #applyFeats() {
    const chosen = new Set([...this.state.feats, ...this.state.flaws]);
    const added = this.actor.items.filter(i => i.getFlag("tott", "creatorFeat"));
    const remove = added.filter(i => !chosen.has(i.getFlag("tott", "creatorFeat"))).map(i => i.id);
    if (remove.length) await this.actor.deleteEmbeddedDocuments("Item", remove);
    const have = new Set(this.actor.items.filter(i => i.getFlag("tott", "creatorFeat")).map(i => i.getFlag("tott", "creatorFeat")));
    const create = [];
    for (const uuid of chosen) {
      if (have.has(uuid)) continue;
      const doc = await fromUuid(uuid);
      if (!doc) continue;
      if (this.actor.items.some(i => i.type === "feature" && i.name === doc.name)) continue;
      const data = doc.toObject();
      delete data._id;
      foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
      foundry.utils.setProperty(data, "flags.tott.creatorFeat", uuid);
      create.push(data);
    }
    if (create.length) await this.actor.createEmbeddedDocuments("Item", create, { tottPurchased: true });
  }

  /* -------------------------------------------- */
  /*  Equipment                                   */
  /* -------------------------------------------- */

  async #applyEquipment() {
    const ctx = await this.#equipmentContext();
    // Re-running replaces what the creator gave before.
    const old = this.actor.items.filter(i => i.getFlag("tott", "creatorEquipment")).map(i => i.id);
    if (old.length) await this.actor.deleteEmbeddedDocuments("Item", old);
    const create = [];
    const missing = [];
    for (const g of ctx.groups) {
      const opt = g.options.find(o => o.key === (g.key === "background" ? "a" : this.state.equipment[g.key])) ?? g.options[0];
      for (const e of opt?.items ?? []) {
        if (!e.match) { missing.push(e.text); continue; }
        const data = e.match.toObject();
        delete data._id;
        foundry.utils.setProperty(data, "_stats.compendiumSource", e.match.uuid);
        foundry.utils.setProperty(data, "flags.tott.creatorEquipment", true);
        if (e.qty > 1 && "quantity" in data.system) data.system.quantity = e.qty;
        create.push(data);
      }
    }
    if (create.length) await this.actor.createEmbeddedDocuments("Item", create);
    this.state.equipmentGiven = true;
    this.state.equipmentNotes = missing;
    await this.#save();
  }

  /* -------------------------------------------- */
  /*  Finish                                      */
  /* -------------------------------------------- */

  static async #onFinish() {
    const C = CONFIG.TOTT;
    const s = this.#starting();
    if (this.state.granted && !game.user.isGM) return ui.notifications.warn(L("TOTT.Creator.Warn.Granted"));
    if (this.state.granted) {
      const again = await DialogV2.confirm({ window: { title: L("TOTT.Creator.Title") }, content: `<p>${L("TOTT.Creator.GrantAgain")}</p>` });
      if (!again) return;
    }
    const sys = this.actor.system;
    const update = { "system.details.xp.available": (sys.details.xp.available || 0) + s.xp, "system.generation.used": true, "system.generation.unlocked": false, "system.details.finalized": true };
    for (const [k, n] of Object.entries(s.coins)) update[`system.currency.${k}`] = (sys.currency[k] || 0) + n;
    // A new character starts at full health and resources.
    update["system.resources.hp.value"] = sys.resources.hp.max;
    for (const r of C.accessResources) if (sys.access?.[r] && r !== "favor") update[`system.resources.${r}.value`] = sys.resources[r].max ?? 0;
    await this.actor.update(update);
    this.state.granted = true;
    await this.#save();
    const items = (t) => this.actor.items.filter(i => i.type === t).map(i => i.name).join(", ") || "—";
    const coinText = Object.entries(s.coins).map(([k, n]) => `${n} ${C.currencies[k].abbr}`).join(", ") || "0";
    ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: `<div class="tott-card themed theme-light"><h3>${esc(this.actor.name)}: ${L("TOTT.Creator.Created")}</h3>
        <p><strong>${L("TYPES.Item.race")}:</strong> ${esc(items("race"))} · <strong>${L("TYPES.Item.class")}:</strong> ${esc(items("class"))}</p>
        <p><strong>${L("TYPES.Item.background")}:</strong> ${esc(items("background"))} · <strong>${L("TYPES.Item.profession")}:</strong> ${esc(items("profession"))}</p>
        <p><strong>${L("TOTT.Creator.StartingXP")}:</strong> ${s.xp} · <strong>${L("TOTT.Creator.StartingWealth")}:</strong> ${coinText}</p>
        ${this.state.equipmentNotes?.length ? `<p class="hint"><strong>${L("TOTT.Creator.NotFound")}:</strong> ${esc(this.state.equipmentNotes.join(", "))}</p>` : ""}</div>`
    });
    this.render();
  }
}
