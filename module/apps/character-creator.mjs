import { randomPortrait } from "../helpers/portraits.mjs";
import { getRuleset } from "../data/derived.mjs";
import { applyTotTTheme } from "../helpers/theme.mjs";
import { skillInfo } from "../data/skill-info.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ""));
const lc = (t) => String(t ?? "").trim().toLowerCase();
const slug = (t) => lc(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * The creation steps, in the order the group plays them (Chapter 6, with the ruleset fixed by the GM's setting):
 * folk type, race & ethnicity → details → attributes → background → religion & deity → profession → class → skills → feats & flaws →
 * starting wealth → equipment purchases → spells / maneuvers / abilities → bonus languages → starting experience.
 */
const STEPS = [
  { id: "race", icon: "fa-solid fa-people-group" },
  { id: "details", icon: "fa-solid fa-id-card" },
  { id: "attributes", icon: "fa-solid fa-dice" },
  { id: "background", icon: "fa-solid fa-scroll" },
  { id: "religion", icon: "fa-solid fa-hands-praying" },
  { id: "profession", icon: "fa-solid fa-hammer" },
  { id: "class", icon: "fa-solid fa-shield-halved" },
  { id: "skills", icon: "fa-solid fa-list-check" },
  { id: "feats", icon: "fa-solid fa-star" },
  { id: "wealth", icon: "fa-solid fa-coins" },
  { id: "shop", icon: "fa-solid fa-store" },
  { id: "powers", icon: "fa-solid fa-wand-sparkles" },
  { id: "languages", icon: "fa-solid fa-language" },
  { id: "experience", icon: "fa-solid fa-flag-checkered" }
];

/** Hardcore starting experience multipliers by age group (Chapter 6.1). */
const AGE_MULTIPLIERS = { baby: 0.25, toddler: 0.75, child: 2.75, preteen: 5.5, teenager: 8.75, youngAdult: 10.25, adult: 13.5, matureAdult: 18.25, senior: 25.75, elder: 33.5 };
const STARTING_XP = { casual: 100, standard: 100, heroic: 200 };

/** The source item types of the skills step, in the order their duplicates are resolved (class first). */
const SKILL_SOURCES = ["class", "background", "profession"];

const defaults = () => ({
  step: "race", raceView: "", folk: "", classView: "", classType: "",
  filters: {
    race: { sort: "name", resist: "" },
    background: { category: "" },
    religion: { sort: "pantheon", pantheon: "", domain: "" },
    profession: { category: "", attribute: "", wageMin: "", wageMax: "", sex: "" },
    class: { type: "", resource: "", hitDie: "", sort: "name" },
    feats: { type: "", req: "", flawType: "" },
    shop: { type: "", sort: "name", category: "", slot: "" },
    powers: { kind: "spell", domain: "", school: "", level: "", classification: "", spellType: "", keyword: "", weapon: "", hands: "", sort: "level" }
  },
  equipment: { class: "a", profession: "a" },
  skillPicks: {},
  feats: [], flaws: [],
  wealth: null,
  packages: null,
  purchases: []
});

/** Average and highest result of a dice formula such as "6d4" or "3d6+2" (for sorting races). */
function diceStats(formula) {
  let avg = 0, max = 0;
  const f = String(formula ?? "").replace(/\s+/g, "");
  if (!f) return { avg: 0, max: 0 };
  for (const m of f.matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)(?!d)/g)) {
    if (m[3]) { const n = Number(m[2] || 1) * (m[1] === "-" ? -1 : 1); const d = Number(m[3]); avg += n * (d + 1) / 2; max += n * d; }
    else if (m[5]) { const k = Number(m[5]) * (m[4] === "-" ? -1 : 1); avg += k; max += k; }
  }
  return { avg, max };
}

/** Evaluate a count such as "3", "@dis", "@attributes.luk.score" or "floor(@attributes.dis.score / 2)". */
function evalCount(formula, data) {
  const raw = String(formula ?? "").trim();
  if (!raw) return 0;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  const replaced = foundry.dice.Roll.replaceFormulaData(raw, data, { missing: "0" });
  const expr = replaced.replace(/\b(floor|ceil|round|min|max|abs)\(/g, "Math.$1(");
  if (!/^[\d\s+\-*/().,]*(Math\.(floor|ceil|round|min|max|abs)[\d\s+\-*/().,]*)*$/.test(expr)) return 0;
  try { return Number(Function(`"use strict"; return (${expr});`)()) || 0; } catch { return 0; }
}

/** HTML to plain text for tooltips (content links keep their label). */
function plainText(html, max = 700) {
  const text = String(html ?? "").replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1").replace(/@\w+\[([^\]]*)\]/g, "$1")
    .replace(/<\/(p|li|h\d|tr)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Enrich HTML for display in the creator (links, inline rolls). */
async function enrich(html) {
  if (!html) return "";
  const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
  try { return await TE.enrichHTML(html, { secrets: false }); } catch { return html; }
}

/** A class's banner art: its own, else assets/class-banners/<identifier>.webp. */
export function classBanner(cls) {
  const s = cls?.system ?? {};
  if (s.banner) return s.banner;
  const id = s.identifier || String(cls?.name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return id ? `systems/tott/assets/class-banners/${id}.webp` : "";
}

/** The first paragraph of an HTML text. */
function firstParagraph(html) {
  const m = /<p>(.*?)<\/p>/s.exec(String(html ?? ""));
  return m ? m[1] : "";
}

/**
 * Generate Character: a step-by-step character creator.
 * Each choice is applied to the actor as it is made, so the sheet updates as the player goes; progress is kept
 * on the actor so the creator can be closed and reopened. Finishing grants starting experience and hides the button.
 */
export default class CharacterCreator extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor({ actor, ...options } = {}) {
    super({ id: `tott-creator-${actor.id}`, ...options });
    this.actor = actor;
    const saved = actor.getFlag("tott", "creator") ?? {};
    // A finished creation that the GM reopened starts again from the first step.
    this.progress = foundry.utils.mergeObject(defaults(), saved.finished ? { reopened: true } : saved, { inplace: false });
    if (!STEPS.some(s => s.id === this.progress.step)) this.progress.step = "race";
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
    position: { width: 920, height: 740 },
    form: { handler: CharacterCreator.#onSubmit, submitOnChange: true, closeOnSubmit: false },
    actions: {
      goto: CharacterCreator.#onGoto,
      next: CharacterCreator.#onNext,
      back: CharacterCreator.#onBack,
      select: CharacterCreator.#onSelect,
      view: CharacterCreator.#onView,
      raceView: CharacterCreator.#onRaceView,
      folk: CharacterCreator.#onFolk,
      classView: CharacterCreator.#onClassView,
      classType: CharacterCreator.#onClassType,
      ethnicity: CharacterCreator.#onEthnicity,
      deity: CharacterCreator.#onDeity,
      randomName: CharacterCreator.#onRandomName,
      randomPortrait: CharacterCreator.#onRandomPortrait,
      bodyRoll: CharacterCreator.#onBodyRoll,
      generate: CharacterCreator.#onGenerate,
      choose: CharacterCreator.#onChoose,
      pick: CharacterCreator.#onPick,
      reroll: CharacterCreator.#onReroll,
      applyAttributes: CharacterCreator.#onApplyAttributes,
      toggleFeat: CharacterCreator.#onToggleFeat,
      generateWealth: CharacterCreator.#onGenerateWealth,
      buy: CharacterCreator.#onBuy,
      refund: CharacterCreator.#onRefund,
      learn: CharacterCreator.#onLearn,
      unlearn: CharacterCreator.#onUnlearn,
      learnChoice: CharacterCreator.#onLearnChoice,
      language: CharacterCreator.#onLanguage,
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
    if (filter) {
      if (this._search) filter.value = this._search;
      const apply = () => {
        const q = (this._search = filter.value.trim().toLowerCase());
        for (const row of this.element.querySelectorAll(".pick-row[data-search]")) row.hidden = !!q && !row.dataset.search.includes(q);
        for (const g of this.element.querySelectorAll(".pick-group")) g.hidden = !g.querySelector(".pick-row:not([hidden])");
      };
      filter.addEventListener("input", apply);
      apply();
    }
  }

  /* -------------------------------------------- */
  /*  Data                                        */
  /* -------------------------------------------- */

  /** Every item of a type from the world and all Item compendiums, world copies first. */
  async #documents(type, featureType = null) {
    const key = `${type}:${featureType ?? ""}`;
    if (this.cache[key]) return this.cache[key];
    const out = [];
    const seen = new Set();
    const keep = (d) => d.type === type && (!featureType || d.system.featureType === featureType);
    for (const d of game.items.filter(keep)) { out.push(d); seen.add(lc(d.name)); }
    for (const pack of game.packs.filter(p => p.documentName === "Item" && (p.visible || game.user.isGM))) {
      let docs = [];
      try { docs = await pack.getDocuments({ type }); } catch { docs = (await pack.getDocuments()).filter(d => d.type === type); }
      for (const d of docs.filter(keep)) {
        if (seen.has(lc(d.name))) continue;
        seen.add(lc(d.name));
        out.push(d);
      }
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return (this.cache[key] = out);
  }

  #owned(type) {
    return this.actor.items.filter(i => i.type === type);
  }

  /** The race / background / profession / class picked on its own step (not one taken as an extra choice). */
  #main(type) {
    return this.#owned(type).filter(i => !i.getFlag?.("tott", "creatorPower"));
  }

  static #sourceOf(item) {
    return item?._stats?.compendiumSource ?? item?.flags?.core?.sourceId ?? item?.getFlag?.("tott", "creatorSource") ?? null;
  }

  #isPicked(doc, type) {
    return this.#owned(type).some(i => CharacterCreator.#sourceOf(i) === doc.uuid || i.name === doc.name);
  }

  #sexRules() {
    try { return game.settings.get("tott", "sexModifiers"); } catch { return true; }
  }

  async _prepareContext() {
    const C = CONFIG.TOTT;
    const step = this.progress.step;
    const stepIdx = Math.max(0, STEPS.findIndex(s => s.id === step));
    const done = this.#completion();
    const ctx = {
      actor: this.actor, isGM: game.user.isGM, step, stepLabel: L(`TOTT.Creator.Step.${step}`), stepHint: L(`TOTT.Creator.Hint.${step}`),
      steps: STEPS.map((s, i) => ({ ...s, label: L(`TOTT.Creator.Step.${s.id}`), active: i === stepIdx, done: done[s.id], index: i + 1 })),
      isFirst: stepIdx === 0, isLast: stepIdx === STEPS.length - 1,
      method: this.method, methodLabel: C.rulesets[this.method], rulesTooltip: this.#rulesTooltip(),
      reopened: !!this.progress.reopened, filters: this.progress.filters, config: C
    };
    ctx[`is_${step}`] = true;
    switch (step) {
      case "race": Object.assign(ctx, await this.#raceContext()); break;
      case "details": Object.assign(ctx, this.#detailsContext()); break;
      case "attributes": Object.assign(ctx, this.#attributeContext()); break;
      case "background": Object.assign(ctx, await this.#backgroundContext()); break;
      case "religion": Object.assign(ctx, await this.#religionContext()); break;
      case "profession": Object.assign(ctx, await this.#professionContext()); break;
      case "class": Object.assign(ctx, await this.#classContext()); break;
      case "skills": Object.assign(ctx, this.#skillsContext()); break;
      case "feats": Object.assign(ctx, await this.#featContext()); break;
      case "wealth": Object.assign(ctx, this.#wealthContext()); break;
      case "shop": Object.assign(ctx, await this.#shopContext()); break;
      case "powers": Object.assign(ctx, await this.#powersContext()); break;
      case "languages": Object.assign(ctx, this.#languagesContext()); break;
      case "experience": Object.assign(ctx, this.#experienceContext()); break;
    }
    return ctx;
  }

  /** Which steps have what they need (check marks in the step list). */
  #completion() {
    const sys = this.actor.system;
    const has = (t) => this.actor.items.some(i => i.type === t);
    const race = this.#owned("race")[0];
    return {
      race: !!race && (!(race.system.ethnicities?.length) || race.system.ethnicity >= 0),
      details: !!this.actor.name && !!sys.details.sex && !!sys.details.age,
      attributes: !!sys.generation?.used,
      background: has("background"),
      religion: !!sys.details.faith?.name || !!this.progress.religionSeen,
      profession: has("profession"),
      class: has("class"),
      skills: !!this.progress.skillsApplied,
      feats: !!this.progress.featsApplied && (this.method !== "hardcore" || this.actor.items.some(i => i.type === "feature" && i.system.featureType === "flaw")),
      wealth: !!this.progress.wealth,
      shop: !!this.progress.packages,
      powers: !!this.progress.powersSeen,
      languages: !!this.progress.languagesSeen,
      experience: false
    };
  }

  #rulesTooltip() {
    const m = this.method;
    return [
      `<strong>${CONFIG.TOTT.rulesets[m]}</strong>`,
      `${L("TOTT.Creator.Rules.Attributes")}: ${L(`TOTT.Generation.${m}`)}`,
      `${L("TOTT.Creator.Rules.Experience")}: ${m === "hardcore" ? L("TOTT.Creator.Rules.XPHardcore") : F("TOTT.Creator.Rules.XPFixed", { xp: STARTING_XP[m] })}`,
      `${L("TOTT.Creator.Rules.Flaws")}: ${L(m === "hardcore" ? "TOTT.Creator.Rules.FlawsHardcore" : "TOTT.Creator.Rules.FlawsOptional")}`
    ].join("<br>");
  }

  /* ---------- 4a Folk type → race → ethnicity ---------- */

  /** Which race screen is showing: the folk types, the races of one folk type, or the chosen race's ethnicities. */
  #raceView(owned) {
    const view = this.progress.raceView;
    if (view === "folk" || (view === "races" && this.progress.folk)) return view;
    return owned ? "ethnicity" : (this.progress.folk ? "races" : "folk");
  }

  /** The folk racial of a folk type: its folk feature (name and text), else the text on one of its races. */
  static #folkRacial(key, features, races) {
    const C = CONFIG.TOTT;
    const label = C.folkTypes[key] ?? key;
    const feature = features.find(f => f.system.identifier?.endsWith(`-${key}-folk`) || f.name.endsWith(`(${label})`));
    if (feature) return { name: feature.name.replace(` (${label})`, ""), text: feature.system.description || feature.system.quickNotes || "", uuid: feature.uuid };
    const html = races.map(r => r.system.folkRacial).find(Boolean) ?? "";
    return html ? { name: "", text: html, uuid: "" } : null;
  }

  /** A race's Race Feat: its granted racial feature (name and text), else the race's own racial text. */
  static #raceFeat(race, featureDocs) {
    const s = race.system;
    for (const g of s.grants ?? []) {
      const doc = featureDocs.get(g.uuid);
      if (doc && doc.system.featureType !== "folk" && (doc.system.featureType === "racial" || !doc.system.featureType)) {
        return { name: doc.name.replace(/\s*\([^)]*\)$/, ""), text: doc.system.description || doc.system.quickNotes || s.raceRacial || "" };
      }
    }
    const g = (s.grants ?? []).find(x => x.name && !/\(.+ Folk\)$/.test(x.name));
    return s.raceRacial || g ? { name: g?.name ?? "", text: s.raceRacial || "" } : null;
  }

  async #raceContext() {
    const C = CONFIG.TOTT;
    const f = this.progress.filters.race;
    const owned = this.#owned("race")[0] ?? null;
    const view = this.#raceView(owned);
    const races = (await this.#documents("race")).filter(r => r.system.playable !== false || game.user.isGM);
    const ctx = { owned, raceView: view, [`raceView_${view}`]: true };

    if (view === "folk") {
      const features = await this.#documents("feature", "folk");
      ctx.allRaces = races.length;
      ctx.folks = Object.entries(C.folkTypes).map(([key, label]) => {
        const members = races.filter(r => r.system.folk === key);
        return {
          key, label, img: `systems/tott/assets/folk/${key}.webp`, races: members.map(r => r.name).sort().join(", "),
          description: plainText(C.folkDescriptions?.[key] ?? "", 900),
          available: members.length > 0, racial: members.length ? CharacterCreator.#folkRacial(key, features, members) : null,
          picked: owned?.system.folk === key
        };
      }).sort((a, b) => (b.available - a.available) || a.label.localeCompare(b.label));
      return ctx;
    }

    const folk = view === "races" ? this.progress.folk : (owned?.system.folk ?? "");
    const all = folk === "all";
    ctx.folk = all ? { key: "all", label: L("TOTT.Creator.AllRaces"), all: true } : { key: folk, label: C.folkTypes[folk] ?? folk, img: `systems/tott/assets/folk/${folk}.webp`, description: C.folkDescriptions?.[folk] ?? "" };

    if (view === "ethnicity") {
      ctx.banners = (owned.system.banners ?? []).filter(Boolean);
      ctx.raceInfo = { headline: owned.system.headline, blurb: owned.system.blurb, description: await enrich(owned.system.description) };
      ctx.ethnicities = (owned.system.ethnicities ?? []).map((e, i) => ({
        index: i, name: e.name, trait: e.trait, selected: owned.system.ethnicity === i,
        bonuses: Object.entries(e.bonuses ?? {}).filter(([, v]) => v).map(([k, v]) => `${(C.primaryAttributes[k] ?? C.compoundAttributes[k])?.abbr ?? k} ${v > 0 ? "+" : ""}${v}`).join(", "),
        grants: (e.grants ?? []).map(g => g.name).filter(Boolean).join(", ")
      }));
      ctx.needEthnicity = !!ctx.ethnicities.length && owned.system.ethnicity < 0;
      return ctx;
    }

    const featureDocs = new Map((await this.#documents("feature")).map(d => [d.uuid, d]));
    let rows = races.filter(r => all || r.system.folk === folk).map(r => {
      const s = r.system;
      const attrs = Object.entries(C.primaryAttributes).map(([k, a]) => {
        const formula = s.attributes?.[k]?.formula ?? "";
        return { key: k, abbr: a.abbr, formula, ...diceStats(formula) };
      });
      const resist = Object.entries(s.drTypes ?? {}).filter(([, v]) => v).map(([t, v]) => ({ type: t, value: v, cls: v > 0 ? "good" : "bad",
        label: `${C.damageTypes[t]?.label ?? t} ${C.drStates[String(v)] ?? v}` }));
      const dp = Object.entries(s.dpTypes ?? {}).filter(([, v]) => v).map(([t, v]) => ({ cls: "good", label: `DP ${C.damageTypes[t]?.label ?? t} ${v}` }));
      return {
        uuid: r.uuid, name: r.name, img: r.img, folk: s.folk, size: C.sizes[s.size]?.label ?? "",
        lifespan: s.lifespan, attrs, defenses: [...resist, ...dp], resistScore: resist.reduce((n, x) => n + x.value, 0) + dp.length,
        drTypes: s.drTypes ?? {}, picked: owned && (CharacterCreator.#sourceOf(owned) === r.uuid || owned.name === r.name),
        ethnicityCount: (s.ethnicities ?? []).length, folkLabel: C.folkTypes[s.folk] ?? s.folk,
        racial: CharacterCreator.#raceFeat(r, featureDocs),
        headline: s.headline ?? "", blurb: s.blurb || "", description: plainText(s.description, 900),
        notes: s.quickNotes || "", search: `${r.name} ${C.folkTypes[s.folk] ?? s.folk}`.toLowerCase()
      };
    });
    if (f.resist) rows = rows.filter(r => (r.drTypes[f.resist] ?? 0) > 0);
    const sort = f.sort === "folk" && !all ? "name" : (f.sort || "name");
    rows.sort((a, b) => {
      if (sort === "folk") return a.folkLabel.localeCompare(b.folkLabel) || a.name.localeCompare(b.name);
      if (sort === "resist") return b.resistScore - a.resistScore || a.name.localeCompare(b.name);
      if (sort.startsWith("attr:")) {
        const k = sort.slice(5);
        const x = a.attrs.find(t => t.key === k), y = b.attrs.find(t => t.key === k);
        return (y.avg - x.avg) || (y.max - x.max) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
    for (const r of rows) if (sort.startsWith("attr:")) for (const t of r.attrs) t.sorted = t.key === sort.slice(5);
    const features = await this.#documents("feature", "folk");
    if (!all) ctx.folk.racial = CharacterCreator.#folkRacial(folk, features, races.filter(r => r.system.folk === folk));
    ctx.list = rows;
    ctx.folkSelect = { all: L("TOTT.Creator.AllRaces"), ...Object.fromEntries([...new Set(races.map(r => r.system.folk))].filter(Boolean)
      .map(k => [k, C.folkTypes[k] ?? k]).sort((a, b) => a[1].localeCompare(b[1]))) };
    ctx.sorts = { name: L("TOTT.Creator.Sort.Name"), ...(all ? { folk: L("TOTT.Creator.Sort.Folk") } : {}), resist: L("TOTT.Creator.Sort.Resist"),
      ...Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, a]) => [`attr:${k}`, F("TOTT.Creator.Sort.Attr", { attr: a.label })])) };
    ctx.resistChoices = Object.fromEntries(Object.entries(C.damageTypes).map(([k, d]) => [k, d.label]));
    return ctx;
  }

  /* ---------- 4b Details ---------- */

  #detailsContext() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    const race = this.#owned("race")[0];
    const sex = sys.details.sex === "female" ? "female" : "male";
    const h = race?.system.height?.[sex] ?? { min: 0, max: 0 };
    const w = race?.system.bodyWeight?.[sex] ?? { min: 0, max: 0 };
    const ft = (i) => `${Math.floor(i / 12)}'${Math.round(i % 12)}"`;
    return {
      race, name: this.actor.name, portrait: this.actor.img, details: sys.details, lifeStage: sys.lifeStageLabel, lifespan: sys.lifespan,
      sexes: C.sexes, sexualities: C.sexualities, alignments: C.alignments,
      heightRange: h.max ? `${ft(h.min)} – ${ft(h.max)}` : "", weightRange: w.max ? `${w.min} – ${w.max} lb` : "",
      hasRanges: !!(h.max || w.max), size: sys.sizeLabel,
      stages: race ? C.lifeStages.map(k => ({ label: C.lifeStageLabels[k], value: race.system.stages?.[k] || "" })).filter(s => s.value) : []
    };
  }

  /* ---------- 4c Attributes ---------- */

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

  /* ---------- 4d Background ---------- */

  #skillText(s) {
    const C = CONFIG.TOTT;
    const skills = (s.subSkills ?? []).filter(x => x.name).map(x => x.name);
    const choice = (s.skillChoices ?? []).filter(x => x.category && x.count).map(x => F("TOTT.Creator.AnyOf", { n: x.count, category: C.skillCategories[x.category] }));
    return [...skills, ...choice].join(", ");
  }

  /** Group rows by a label, groups and rows sorted by name. */
  static #group(rows, key) {
    const map = new Map();
    for (const r of rows) {
      const g = r[key] || L("TOTT.Creator.Other");
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(r);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([label, list]) => ({ label, rows: list.sort((a, b) => a.name.localeCompare(b.name)) }));
  }

  /** The chosen background / profession / class: name, art, summary and its description. */
  async #chosenPanel(item, extra = {}) {
    if (!item) return null;
    const C = CONFIG.TOTT;
    const s = item.system;
    const summary = item.type === "class" ? [C.classTypes[s.classType] ?? s.classType, s.hitDie].filter(Boolean).join(" · ")
      : item.type === "profession" ? [C.primaryAttributes[s.attribute]?.label, this.#skillText(s)].filter(Boolean).join(" · ")
        : [s.category, this.#skillText(s)].filter(Boolean).join(" · ");
    return { name: item.name, img: item.img, summary, notes: s.quickNotes || "", description: await enrich(s.description), ...extra };
  }

  async #backgroundContext() {
    const f = this.progress.filters.background;
    const docs = await this.#documents("background");
    let rows = docs.map(d => ({
      uuid: d.uuid, name: d.name, img: d.img, category: d.system.category || "", picked: this.#isPicked(d, "background"),
      summary: this.#skillText(d.system), notes: d.system.quickNotes || "", search: `${d.name} ${d.system.category ?? ""} ${this.#skillText(d.system)}`.toLowerCase()
    }));
    const categories = Object.fromEntries([...new Set(rows.map(r => r.category).filter(Boolean))].sort().map(c => [c, c]));
    if (f.category) rows = rows.filter(r => r.category === f.category);
    return { owned: this.#owned("background"), chosen: await this.#chosenPanel(this.#main("background")[0]), extra: await this.#extraChoices(["background"]), groups: CharacterCreator.#group(rows, "category"), categories };
  }

  /* ---------- Religion & deity ---------- */

  async #religionContext() {
    const f = this.progress.filters.religion;
    const faith = this.actor.system.details.faith ?? {};
    const docs = (await this.#documents("faction")).filter(d => d.system.factionType === "religious");
    const split = (t) => String(t ?? "").split(/[,;]/).map(x => x.trim().replace(/\.$/, "")).filter(Boolean);
    let rows = docs.map(d => {
      const s = d.system;
      return {
        uuid: d.uuid, name: d.name, img: d.img, symbolImg: s.holySymbolImg || "", pantheon: s.pantheon || "",
        domains: split(s.domains).join(", "), domainList: split(s.domains), chosenSkills: s.chosenSkills || "", chosenWeapons: (s.chosenWeapons || "").split(/;\s*/).join(", "),
        holySymbol: s.holySymbol || "", dogma: s.dogma || "", notes: s.quickNotes || "",
        picked: !!faith.name && (faith.uuid === d.uuid || faith.name === d.name),
        search: `${d.name} ${s.pantheon ?? ""} ${s.domains ?? ""} ${s.chosenWeapons ?? ""} ${s.chosenSkills ?? ""}`.toLowerCase()
      };
    });
    const pantheons = Object.fromEntries([...new Set(rows.map(r => r.pantheon).filter(Boolean))].sort().map(p => [p, p]));
    const domains = Object.fromEntries([...new Set(rows.flatMap(r => r.domainList))].sort().map(p => [p, p]));
    if (f.pantheon) rows = rows.filter(r => r.pantheon === f.pantheon);
    if (f.domain) rows = rows.filter(r => r.domainList.includes(f.domain));
    const groups = f.sort === "name" ? [{ label: "", rows: rows.sort((a, b) => a.name.localeCompare(b.name)) }] : CharacterCreator.#group(rows, "pantheon");
    return {
      groups, pantheons, domains, faith, noFaith: !faith.name && !!this.progress.religionSeen,
      religionSorts: { pantheon: L("TOTT.Creator.Sort.Pantheon"), name: L("TOTT.Creator.Sort.Name") }
    };
  }

  /* ---------- 4e Profession ---------- */

  /** A profession's type: its own Type field, else the category of most of its sub-skills. */
  static #professionType(s) {
    if (s.category) return s.category;
    const cats = (s.subSkills ?? []).map(x => x.category).filter(Boolean);
    if (!cats.length) return "";
    const n = (c) => cats.filter(x => x === c).length;
    return cats.reduce((best, c) => (n(c) > n(best) ? c : best), cats[0]);
  }

  async #professionContext() {
    const C = CONFIG.TOTT;
    const f = this.progress.filters.profession;
    const sex = this.actor.system.details.sex;
    const docs = await this.#documents("profession");
    let rows = docs.map(d => {
      const s = d.system;
      const type = CharacterCreator.#professionType(s);
      const wage = Number(s.wages?.base) || Number(s.wages?.[s.competency]) || 0;
      const restricted = !!s.sex && !!sex && s.sex !== sex;
      return {
        uuid: d.uuid, name: d.name, img: d.img, type, typeLabel: C.skillCategories[type] ?? "", attribute: s.attribute,
        wage, wageText: `${wage} IP/${L("TOTT.Creator.Day")}`, sex: s.sex || "", sexLabel: s.sex ? C.sexes[s.sex] ?? s.sex : "",
        picked: this.#isPicked(d, "profession"), restricted, disabled: restricted && !game.user.isGM,
        summary: [C.primaryAttributes[s.attribute]?.label, this.#skillText(s)].filter(Boolean).join(" · "),
        notes: s.quickNotes || "", search: `${d.name} ${C.skillCategories[type] ?? ""} ${this.#skillText(s)}`.toLowerCase()
      };
    });
    const types = Object.fromEntries([...new Set(rows.map(r => r.type).filter(Boolean))].map(t => [t, C.skillCategories[t] ?? t]).sort((a, b) => a[1].localeCompare(b[1])));
    if (f.category) rows = rows.filter(r => r.type === f.category);
    if (f.attribute) rows = rows.filter(r => r.attribute === f.attribute);
    if (f.wageMin !== "" && f.wageMin !== null && !Number.isNaN(Number(f.wageMin))) rows = rows.filter(r => r.wage >= Number(f.wageMin));
    if (f.wageMax !== "" && f.wageMax !== null && Number(f.wageMax) > 0) rows = rows.filter(r => r.wage <= Number(f.wageMax));
    if (f.sex === "open") rows = rows.filter(r => !r.sex);
    else if (f.sex) rows = rows.filter(r => r.sex === f.sex);
    const prof = this.#main("profession")[0];
    let sets = [];
    if (prof && (prof.system.toolsA || prof.system.toolsB)) {
      sets = await Promise.all(Object.entries({ a: prof.system.toolsA, b: prof.system.toolsB }).filter(([, t]) => t)
        .map(async ([k, t]) => ({ key: k, label: k.toUpperCase(), checked: this.progress.equipment.profession === k, items: await this.#resolve(t) })));
    }
    return {
      owned: this.#owned("profession"), chosen: await this.#chosenPanel(prof), extra: await this.#extraChoices(["profession"]), groups: CharacterCreator.#group(rows, "typeLabel"), types, sets, setGroup: "profession",
      attributes: Object.fromEntries(Object.entries(C.primaryAttributes).map(([k, a]) => [k, a.label])),
      sexFilters: { female: L("TOTT.Creator.FemaleOnly"), male: L("TOTT.Creator.MaleOnly"), open: L("TOTT.Creator.OpenToAll") }
    };
  }

  /* ---------- 4f Class ---------- */

  /** Which class screen is showing: the class types, or the classes of one type (or all of them). */
  #classView(owned) {
    const view = this.progress.classView;
    if (view === "types" || (view === "classes" && this.progress.classType)) return view;
    return owned ? "classes" : (this.progress.classType ? "classes" : "types");
  }

  /** A class type's card text: icon, label, resources, strengths, weaknesses and description. */
  static #classTypeInfo(key) {
    const C = CONFIG.TOTT;
    const k = (part) => { const id = `TOTT.ClassType.${key}.${part}`; const t = L(id); return t === id ? "" : t; };
    return { key, label: C.classTypes[key] ?? key, img: C.classTypeIcons?.[key] ?? "", resources: k("Resources"), strengths: k("Strengths"),
      weaknesses: k("Weaknesses"), description: k("Description") };
  }

  async #classContext() {
    const C = CONFIG.TOTT;
    const f = this.progress.filters.class;
    const docs = await this.#documents("class");
    const owned = this.#owned("class")[0] ?? null;
    const view = this.#classView(owned);
    const base = { classView: view, [`classView_${view}`]: true, allClassesImg: C.creatorIcons?.allClasses, ownedClass: owned };
    if (view === "types") {
      const known = Object.keys(C.classTypes);
      const extra = [...new Set(docs.map(d => d.system.classType).filter(t => t && !known.includes(t)))];
      base.classTypes = [...known, ...extra].map(key => {
        const members = docs.filter(d => d.system.classType === key);
        return { ...CharacterCreator.#classTypeInfo(key), classes: members.map(d => d.name).sort().join(", "), available: members.length > 0,
          picked: owned?.system.classType === key };
      }).sort((a, b) => (b.available - a.available) || known.indexOf(a.key) - known.indexOf(b.key));
      base.allClasses = docs.length;
      return base;
    }
    const type = view === "classes" && this.progress.classType ? this.progress.classType : (owned?.system.classType || "all");
    const all = type === "all";
    const featureDocs = new Map((await this.#documents("feature")).map(d => [d.uuid, d]));
    let rows = docs.map(d => {
      const s = d.system;
      // Features by level, each with its text for the tooltip.
      const byLevel = new Map();
      for (const g of s.grants ?? []) {
        if (!g.name) continue;
        const lvl = Number(g.level ?? 1) || 1;
        const doc = featureDocs.get(g.uuid);
        const tip = plainText(doc?.system.description || doc?.system.quickNotes || "") || g.name;
        if (!byLevel.has(lvl)) byLevel.set(lvl, []);
        byLevel.get(lvl).push({ name: g.name, uuid: g.uuid ?? "", tip });
      }
      const levels = [...byLevel.entries()].sort((a, b) => a[0] - b[0]).map(([level, list]) => ({ level, list }));
      const resources = C.accessResources.filter(r => s.resources?.[r]?.access);
      const faces = Number(String(s.hitDie).replace(/\D/g, "")) || 0;
      return {
        uuid: d.uuid, name: d.name, img: d.img, type: s.classType || "", typeLabel: C.classTypes[s.classType] ?? (s.classType || ""),
        hitDie: s.hitDie, faces, resources, resourceText: resources.map(r => C.resources[r]?.label ?? r).join(", "),
        starting: levels.filter(l => l.level <= 1).flatMap(l => l.list), levels, description: s.description || "",
        intro: firstParagraph(s.description),
        picked: this.#isPicked(d, "class"), notes: s.quickNotes || "", search: `${d.name} ${s.classType ?? ""}`.toLowerCase()
      };
    });
    const typeSelect = { all: L("TOTT.Creator.AllClasses"), ...Object.fromEntries(Object.entries(C.classTypes).filter(([k]) => rows.some(r => r.type === k))) };
    const dice = Object.fromEntries([...new Set(rows.map(r => r.hitDie).filter(Boolean))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).map(d => [d, d]));
    if (!all) rows = rows.filter(r => r.type === type);
    if (f.resource) rows = rows.filter(r => r.resources.includes(f.resource));
    if (f.hitDie) rows = rows.filter(r => r.hitDie === f.hitDie);
    const sort = f.sort === "type" && !all ? "name" : (f.sort || "name");
    rows.sort((a, b) => sort === "hitDie" ? (b.faces - a.faces || a.name.localeCompare(b.name))
      : sort === "type" ? (a.typeLabel.localeCompare(b.typeLabel) || a.name.localeCompare(b.name)) : a.name.localeCompare(b.name));
    const cls = this.#owned("class")[0];
    let sets = [];
    if (cls?.system.startingEquipment) {
      const opts = CharacterCreator.#options(cls.system.startingEquipment);
      sets = await Promise.all(Object.entries(opts).filter(([, t]) => t).map(async ([k, t]) => ({ key: k, label: k.toUpperCase(), checked: this.progress.equipment.class === k, items: await this.#resolve(t) })));
    }
    return {
      ...base, owned: this.#owned("class"), chosen: await this.#chosenPanel(cls, { banner: classBanner(cls) }), list: rows, typeSelect, dice, sets, setGroup: "class",
      classType: all ? { key: "all", label: L("TOTT.Creator.AllClasses"), img: C.creatorIcons?.allClasses, all: true } : CharacterCreator.#classTypeInfo(type),
      resourceChoices: Object.fromEntries(C.accessResources.map(r => [r, C.resources[r]?.label ?? r])),
      sorts: { name: L("TOTT.Creator.Sort.Name"), hitDie: L("TOTT.Creator.Sort.HitDie"), ...(all ? { type: L("TOTT.Creator.Sort.Type") } : {}) }
    };
  }

  /* ---------- 4g Skills ---------- */

  /**
   * Every sub-skill granted by the class, background and profession. A sub-skill already known from another source
   * gives a free pick in the same category instead (Chapter 8.10); "any N of choice" entries are picks too.
   */
  #skillPlan() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    const sources = SKILL_SOURCES.map(t => this.#owned(t)[0]).filter(Boolean);
    const names = new Set(sources.map(s => s.name));
    const known = new Map();
    for (const [cat, sk] of Object.entries(sys.skills ?? {})) for (const s of sk.list) if (!names.has(s.source)) known.set(`${cat}|${lc(s.name)}`, s.source || L("TOTT.Creator.YourSheet"));
    const canonical = (cat, name) => (C.subSkills[cat] ?? []).find(([n]) => lc(n) === lc(name))?.[0] ?? name;
    const grants = [];
    const slots = [];
    for (const src of sources) {
      (src.system.subSkills ?? []).forEach((x, i) => {
        if (!x.name || !sys.skills?.[x.category]) return;
        const k = `${x.category}|${lc(x.name)}`;
        if (known.has(k)) slots.push({ id: `dup|${src.type}|${i}`, kind: "duplicate", category: x.category, source: src, dupOf: canonical(x.category, x.name), from: known.get(k) });
        else { known.set(k, src.name); grants.push({ category: x.category, name: canonical(x.category, x.name), source: src }); }
      });
      (src.system.skillChoices ?? []).forEach((x, j) => {
        if (!x.category || !x.count || !sys.skills?.[x.category]) return;
        for (let i = 0; i < x.count; i++) slots.push({ id: `choice|${src.type}|${j}|${i}`, kind: "choice", category: x.category, source: src });
      });
    }
    for (const slot of slots) {
      const pick = this.progress.skillPicks[slot.id];
      const valid = pick && (C.subSkills[slot.category] ?? []).some(([n]) => n === pick) && !known.has(`${slot.category}|${lc(pick)}`);
      slot.pick = valid ? pick : "";
      if (valid) known.set(`${slot.category}|${lc(pick)}`, slot.source.name);
    }
    for (const slot of slots) {
      slot.options = (C.subSkills[slot.category] ?? []).map(([n]) => n).filter(n => n === slot.pick || !known.has(`${slot.category}|${lc(n)}`));
    }
    return { sources, grants, slots };
  }

  /** Tooltip for a sub-skill: its hint and attributes, then its category's description. */
  static skillTip(category, name) {
    const C = CONFIG.TOTT;
    const entry = (C.subSkills[category] ?? []).find(([n]) => n === name);
    const attrs = (entry?.[1] ?? []).map(a => C.primaryAttributes[a]?.label ?? a).join(", ");
    const info = skillInfo(name);
    const cat = C.skillCategoryText?.[category] ?? "";
    const firstSentence = cat.split(/(?<=\.)\s/)[0] ?? "";
    return [`${name}${info?.desc ? ` — ${info.desc}` : ""}`, info?.uses ? `${L("TOTT.Skill.Uses")}: ${info.uses}` : "",
      attrs ? `${L("TOTT.Creator.Attributes")}: ${attrs}` : "", firstSentence ? `${C.skillCategories[category]}: ${firstSentence}` : ""].filter(Boolean).join("\n");
  }

  #skillsContext() {
    const C = CONFIG.TOTT;
    const plan = this.#skillPlan();
    return {
      categoryInfo: [...new Set([...plan.grants, ...plan.slots].map(x => x.category))].map(k => ({ label: C.skillCategories[k], text: C.skillCategoryText?.[k] ?? "" })),
      skillSources: plan.sources.map(src => ({
        name: src.name, typeLabel: L(`TYPES.Item.${src.type}`),
        grants: plan.grants.filter(g => g.source === src).map(g => ({ label: `${g.name} (${C.skillCategories[g.category]})`, tip: CharacterCreator.skillTip(g.category, g.name) })),
        slots: plan.slots.filter(s => s.source === src).map(s => ({
          id: s.id, kind: s.kind, category: C.skillCategories[s.category], pick: s.pick,
          options: s.options.map(n => ({ name: n, tip: CharacterCreator.skillTip(s.category, n) })),
          pickTip: s.pick ? CharacterCreator.skillTip(s.category, s.pick) : "",
          dupTip: s.kind === "duplicate" ? CharacterCreator.skillTip(s.category, s.dupOf) : "",
          label: s.kind === "duplicate" ? F("TOTT.Creator.Duplicate", { skill: s.dupOf, from: s.from, category: C.skillCategories[s.category] }) : F("TOTT.Creator.ChoiceSlot", { category: C.skillCategories[s.category] })
        }))
      })),
      openSlots: plan.slots.filter(s => !s.pick).length,
      applied: !!this.progress.skillsApplied
    };
  }

  async #applySkills() {
    const plan = this.#skillPlan();
    for (const src of plan.sources) await this.actor.removeSubSkills(src);
    for (const src of plan.sources) {
      const list = [...plan.grants.filter(g => g.source === src), ...plan.slots.filter(s => s.source === src && s.pick).map(s => ({ category: s.category, name: s.pick }))];
      if (list.length) await this.actor.grantSubSkills(src, list.map(x => ({ category: x.category, name: x.name })));
    }
    this.progress.skillsApplied = true;
  }

  /* ---------- 4h Feats & flaws ---------- */

  /** Free feats at creation: one, plus one per Flaw beyond the mandatory Hardcore Flaw. */
  #freeFeats() {
    const flaws = this.progress.flaws.length;
    return 1 + Math.max(0, flaws - (this.method === "hardcore" ? 1 : 0));
  }

  /** A feat's requirement tags for the requirement filter: none, firstLevel, level, attr:str, comp:app, other. */
  static #requirementTags(d) {
    const list = d.system.requirements?.list ?? [];
    if (!list.length) return d.system.requirements?.text ? ["other"] : ["none"];
    return [...new Set(list.map(r => (r.type === "attr" || r.type === "comp") ? `${r.type}:${r.key}` : (r.type === "firstLevel" || r.type === "level") ? r.type : "other"))];
  }

  async #featContext() {
    const C = CONFIG.TOTT;
    const f = this.progress.filters.feats ??= { type: "", req: "", flawType: "" };
    const allFeats = await this.#documents("feature", "feat");
    const allFlaws = await this.#documents("feature", "flaw");
    const typesOf = (d) => String(d.system.category ?? "").split(/\s*,\s*/).filter(Boolean);
    // Filter choices from what the compendiums hold.
    const featTypes = Object.fromEntries([...new Set(allFeats.flatMap(typesOf))].sort().map(t => [t, t]));
    const reqSeen = new Set(allFeats.flatMap(d => CharacterCreator.#requirementTags(d)));
    const reqLabel = (t) => {
      if (t === "none") return L("TOTT.Creator.Req.None");
      if (t === "firstLevel") return L("TOTT.Creator.Req.FirstLevel");
      if (t === "level") return L("TOTT.Creator.Req.Level");
      if (t === "other") return L("TOTT.Creator.Req.Other");
      const [kind, key] = t.split(":");
      return F("TOTT.Creator.Req.Attribute", { attr: (kind === "attr" ? C.primaryAttributes[key] : C.compoundAttributes[key])?.label ?? key });
    };
    const order = ["none", "firstLevel", "level", ...Object.keys(C.primaryAttributes).map(k => `attr:${k}`), ...Object.keys(C.compoundAttributes).map(k => `comp:${k}`), "other"];
    const reqChoices = Object.fromEntries([["met", L("TOTT.Creator.Req.Met")], ...order.filter(t => reqSeen.has(t)).map(t => [t, reqLabel(t)])]);
    const flawTypes = Object.fromEntries([...new Set(allFlaws.map(d => d.system.category).filter(Boolean))].sort().map(t => [t, t]));
    let feats = allFeats;
    if (f.type) feats = feats.filter(d => typesOf(d).includes(f.type));
    if (f.req && f.req !== "met") feats = feats.filter(d => CharacterCreator.#requirementTags(d).includes(f.req));
    let flaws = allFlaws;
    if (f.flawType) flaws = flaws.filter(d => d.system.category === f.flawType);
    const ownedNames = new Set(this.actor.items.filter(i => i.type === "feature" && !i.getFlag("tott", "creatorFeat")).map(i => lc(i.name)));
    const free = this.#freeFeats();
    const row = (d, kind) => {
      const check = this.actor.checkRequirements(d);
      const chosen = this.progress[kind].includes(d.uuid);
      const owned = ownedNames.has(lc(d.name));
      return {
        uuid: d.uuid, name: d.name, img: d.img, kind, chosen, owned, met: check.met,
        category: d.system.category || "", req: check.results.map(r => `${r.met ? "✔" : "✘"} ${r.label}`).join(" · ") || d.system.requirements?.text || "",
        notes: d.system.quickNotes || "", search: `${d.name} ${d.system.category ?? ""} ${d.system.quickNotes ?? ""}`.toLowerCase(),
        // Requirements are enforced for everyone at creation; the XP cost is not paid.
        disabled: owned || (!chosen && !check.met) || (!chosen && kind === "feats" && this.progress.feats.length >= free)
      };
    };
    return {
      extra: await this.#extraChoices(["feat", "flaw"]),
      free, chosenFeats: this.progress.feats.length, flawCount: this.progress.flaws.length,
      needFlaw: this.method === "hardcore" && !this.progress.flaws.length, featTypes, reqChoices, flawTypes,
      feats: feats.map(d => row(d, "feats")).filter(r => f.req !== "met" || r.met || r.chosen).sort((a, b) => (b.met - a.met) || a.name.localeCompare(b.name)),
      flaws: flaws.map(d => row(d, "flaws")).sort((a, b) => (b.met - a.met) || a.name.localeCompare(b.name))
    };
  }

  /** Add chosen feats and flaws; remove ones the creator added earlier that are no longer chosen. */
  async #applyFeats() {
    const chosen = new Set([...this.progress.feats, ...this.progress.flaws]);
    const added = this.actor.items.filter(i => i.getFlag("tott", "creatorFeat"));
    const remove = added.filter(i => !chosen.has(i.getFlag("tott", "creatorFeat"))).map(i => i.id);
    if (remove.length) await this.actor.deleteEmbeddedDocuments("Item", remove);
    const have = new Set(this.actor.items.filter(i => i.getFlag("tott", "creatorFeat")).map(i => i.getFlag("tott", "creatorFeat")));
    const create = [];
    for (const uuid of chosen) {
      if (have.has(uuid)) continue;
      const doc = await fromUuid(uuid);
      if (!doc) continue;
      if (this.actor.items.some(i => i.type === "feature" && lc(i.name) === lc(doc.name))) continue;
      const data = doc.toObject();
      delete data._id;
      foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
      foundry.utils.setProperty(data, "flags.tott.creatorFeat", uuid);
      create.push(data);
    }
    if (create.length) await this.actor.createEmbeddedDocuments("Item", create, { tottPurchased: true });
    this.progress.featsApplied = true;
  }

  /* ---------- 4i Starting wealth ---------- */

  /**
   * Starting wealth (Chapters 6.12 and 10): months of the first Profession's wages, one per point of its Attribute
   * Modifier (minimum one month), plus a Background's base pay × Wisdom; Coin Pincher triples it.
   */
  #startingWealth() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    const lines = [];
    let wealth = 0;
    const prof = this.#owned("profession")[0];
    if (prof) {
      const attr = prof.system.attribute;
      const months = Math.max(1, sys.attributes[attr]?.mod ?? 0);
      const daily = prof.system.wages?.[prof.system.competency] || prof.system.wages?.base || 0;
      const monthly = daily * C.professionEconomy.daysPerMonth;
      wealth += monthly * months;
      lines.push(F("TOTT.Creator.WealthProfession", { name: prof.name, daily, days: C.professionEconomy.daysPerMonth, monthly: Math.round(monthly * 100) / 100, months, attr: C.primaryAttributes[attr]?.abbr ?? attr }));
    }
    for (const bg of this.#owned("background")) {
      if (bg.system.basePay > 0) {
        wealth += bg.system.basePay * sys.attributes.wis.score;
        lines.push(F("TOTT.Creator.WealthBackground", { name: bg.name, pay: bg.system.basePay, wis: sys.attributes.wis.score }));
      }
    }
    const sexPct = this.#sexRules() && this.method !== "heroic" ? (C.sexModifiers[sys.details.sex]?.wealthPct ?? 0) : 0;
    if (sexPct) wealth += wealth * sexPct / 100;
    if (this.actor.items.some(i => i.type === "feature" && (i.system.identifier === "coin-pincher" || i.name === "Coin Pincher"))) {
      wealth *= 3;
      lines.push(L("TOTT.Creator.WealthCoinPincher"));
    }
    return { ip: Math.floor(wealth), lines };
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

  static #coinText(ip) {
    const C = CONFIG.TOTT;
    return Object.entries(CharacterCreator.#coins(ip)).map(([k, n]) => `${n} ${C.currencies[k].abbr}`).join(", ") || `0 ${C.currencies.ip.abbr}`;
  }

  #purse() {
    const C = CONFIG.TOTT;
    return Object.entries(C.currencies).reduce((n, [k, c]) => n + (Number(this.actor.system.currency?.[k]) || 0) * c.value, 0);
  }

  async #setPurse(ip) {
    const coins = CharacterCreator.#coins(ip);
    const update = {};
    for (const k of Object.keys(CONFIG.TOTT.currencies)) update[`system.currency.${k}`] = coins[k] ?? 0;
    await this.actor.update(update);
  }

  #wealthContext() {
    const w = this.#startingWealth();
    const granted = this.progress.wealth;
    return {
      wealthIP: w.ip, wealthText: CharacterCreator.#coinText(w.ip), wealthLines: w.lines, hasProfession: !!this.#owned("profession").length,
      granted: !!granted, grantedText: granted ? CharacterCreator.#coinText(granted.ip) : "", changed: !!granted && granted.ip !== w.ip,
      purseText: CharacterCreator.#coinText(this.#purse())
    };
  }

  async #grantWealth() {
    const w = this.#startingWealth();
    const previous = this.progress.wealth?.ip ?? 0;
    await this.#setPurse(Math.max(0, this.#purse() - previous) + w.ip);
    this.progress.wealth = { ip: w.ip };
  }

  /* ---------- 4j Starting equipment & purchases ---------- */

  /** Split "A: x, y | B: z" starting-equipment text into its options. */
  static #options(text) {
    const out = {};
    const s = String(text ?? "").trim();
    if (!s) return out;
    for (const p of s.split(/\|/)) {
      const m = p.match(/^\s*([A-Z])\s*[:.]\s*(.*)$/s);
      if (m) out[m[1].toLowerCase()] = m[2].trim();
      else out.a = (out.a ? `${out.a}, ` : "") + p.trim();
    }
    return out;
  }

  /** "Hemp Rope (25 ft.)" → { name: "Hemp Rope", qty: 1 }; "Rations (3)" → qty 3. */
  static #entries(text) {
    return String(text ?? "").replace(/\.\s*$/, "").split(/[,;](?![^(]*\))/).map(t => t.trim()).filter(Boolean).map(t => {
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

  async #resolve(text) {
    return Promise.all(CharacterCreator.#entries(text).map(async e => ({ ...e, match: await this.#match(e.name) })));
  }

  /** The starting equipment packages chosen in the class and profession steps, plus the background's equipment. */
  async #packageItems() {
    const cls = this.#owned("class")[0];
    const prof = this.#owned("profession")[0];
    const bg = this.#owned("background")[0];
    const groups = [];
    if (cls?.system.startingEquipment) {
      const opts = CharacterCreator.#options(cls.system.startingEquipment);
      const key = opts[this.progress.equipment.class] ? this.progress.equipment.class : Object.keys(opts)[0];
      if (opts[key]) groups.push({ label: `${cls.name} (${key.toUpperCase()})`, items: await this.#resolve(opts[key]) });
    }
    if (prof) {
      const key = this.progress.equipment.profession === "b" && prof.system.toolsB ? "b" : "a";
      const text = key === "b" ? prof.system.toolsB : (prof.system.toolsA || prof.system.toolsB);
      if (text) groups.push({ label: `${prof.name} (${key.toUpperCase()})`, items: await this.#resolve(text) });
    }
    if (bg?.system.equipment) groups.push({ label: bg.name, items: await this.#resolve(bg.system.equipment) });
    return groups;
  }

  /** Give the starting packages; doing it again replaces what the creator gave before. */
  async #applyPackages() {
    const groups = await this.#packageItems();
    const sig = JSON.stringify(groups.map(g => [g.label, g.items.map(i => i.text)]));
    if (this.progress.packages?.sig === sig) return;
    const old = this.actor.items.filter(i => i.getFlag("tott", "creatorEquipment")).map(i => i.id);
    if (old.length) await this.actor.deleteEmbeddedDocuments("Item", old);
    const create = [];
    const missing = [];
    for (const g of groups) for (const e of g.items) {
      if (!e.match) { missing.push(e.text); continue; }
      const data = e.match.toObject();
      delete data._id;
      foundry.utils.setProperty(data, "_stats.compendiumSource", e.match.uuid);
      foundry.utils.setProperty(data, "flags.tott.creatorEquipment", true);
      if (e.qty > 1 && "quantity" in data.system) data.system.quantity = e.qty;
      create.push(data);
    }
    if (create.length) await this.actor.createEmbeddedDocuments("Item", create);
    this.progress.packages = { sig, missing, given: groups.map(g => ({ label: g.label, items: g.items.filter(i => i.match).map(i => i.text) })) };
  }

  async #shopContext() {
    const C = CONFIG.TOTT;
    await this.#applyPackages();
    const f = this.progress.filters.shop;
    const docs = [];
    for (const t of ["weapon", "armor", "equipment"]) docs.push(...(await this.#documents(t)));
    const purse = this.#purse();
    let rows = docs.filter(d => (Number(d.system.value) || 0) > 0).map(d => {
      const s = d.system;
      const price = Number(s.value) || 0;
      const catKey = d.type === "equipment" ? (s.equipmentType ?? "") : (s.category ?? "");
      const cat = d.type === "weapon" ? C.weaponCategories?.[s.category]?.label ?? C.weaponCategories?.[s.category] ?? s.category
        : d.type === "armor" ? C.armorCategories?.[s.category]?.label ?? C.armorCategories?.[s.category] ?? s.category
          : C.equipmentTypes?.[s.equipmentType] ?? s.equipmentType ?? "";
      return {
        uuid: d.uuid, name: d.name, img: d.img, type: d.type, typeLabel: L(`TYPES.Item.${d.type}`), category: typeof cat === "string" ? cat : "",
        catKey, slot: d.type === "armor" ? (s.slot ?? "") : "", slotLabel: d.type === "armor" && s.slot && s.slot !== "none" ? (C.equipSlots[s.slot] ?? s.slot) : "",
        hands: d.type === "weapon" ? (C.weaponHands[s.hands] ?? "") : "",
        price, priceText: CharacterCreator.#coinText(price), weight: s.weight ?? 0, affordable: price <= purse,
        search: `${d.name} ${typeof cat === "string" ? cat : ""}`.toLowerCase()
      };
    });
    if (f.type) rows = rows.filter(r => r.type === f.type);
    // Sub-type choices for the chosen item type: weapon category; armor type and slot; equipment type.
    const present = (key) => [...new Set(rows.map(r => r[key]).filter(k => k && k !== "none"))];
    const labelFor = (k) => f.type === "weapon" ? (C.weaponCategories[k] ?? k) : f.type === "armor" ? (C.armorCategories[k] ?? k) : (C.equipmentTypes[k] ?? k);
    const categoryChoices = f.type ? Object.fromEntries(present("catKey").map(k => [k, labelFor(k)]).sort((a, b) => a[1].localeCompare(b[1]))) : {};
    const slotChoices = f.type === "armor" ? Object.fromEntries(present("slot").map(k => [k, C.equipSlots[k] ?? k]).sort((a, b) => a[1].localeCompare(b[1]))) : {};
    if (f.type && f.category) rows = rows.filter(r => r.catKey === f.category);
    if (f.type === "armor" && f.slot) rows = rows.filter(r => r.slot === f.slot);
    const sort = f.sort || "name";
    const byName = (a, b) => a.name.localeCompare(b.name);
    rows.sort((a, b) => sort === "price" ? (a.price - b.price || byName(a, b)) : sort === "priceDesc" ? (b.price - a.price || byName(a, b))
      : sort === "category" ? (a.typeLabel.localeCompare(b.typeLabel) || a.category.localeCompare(b.category) || byName(a, b))
        : sort === "slot" ? ((a.slotLabel || "~").localeCompare(b.slotLabel || "~") || byName(a, b)) : byName(a, b));
    const bought = this.progress.purchases.filter(p => this.actor.items.has(p.itemId)).map(p => ({ ...p, priceText: CharacterCreator.#coinText(p.cost) }));
    return {
      extra: await this.#extraChoices(["item"]),
      packages: this.progress.packages?.given ?? [], missing: this.progress.packages?.missing ?? [],
      purse, purseText: CharacterCreator.#coinText(purse), store: rows, bought,
      shopTypes: { weapon: L("TYPES.Item.weapon"), armor: L("TYPES.Item.armor"), equipment: L("TYPES.Item.equipment") },
      categoryChoices, slotChoices, hasCategories: !!Object.keys(categoryChoices).length,
      categoryLabel: L(f.type === "weapon" ? "TOTT.Creator.WeaponCategory" : f.type === "armor" ? "TOTT.Creator.ArmorType" : "TOTT.Creator.EquipmentType"),
      shopSorts: { name: L("TOTT.Creator.Sort.Name"), price: L("TOTT.Creator.Sort.PriceLow"), priceDesc: L("TOTT.Creator.Sort.PriceHigh"),
        category: L(f.type === "weapon" ? "TOTT.Creator.WeaponCategory" : f.type === "armor" ? "TOTT.Creator.ArmorType" : f.type === "equipment" ? "TOTT.Creator.EquipmentType" : "TOTT.Creator.Sort.Type"),
        ...(f.type === "armor" ? { slot: L("TOTT.Creator.Slot") } : {}) }
    };
  }

  /* ---------- 4k Spells, maneuvers & abilities ---------- */

  /** What the character's features let them learn now. */
  #allowances(kinds = null) {
    const data = this.actor.getRollData();
    const faith = String(this.actor.system.details?.faith?.domains ?? "").split(/[,;]/).map(lc).filter(Boolean);
    const out = [];
    for (const it of this.actor.items) {
      // Features, races, classes, backgrounds and professions can each let the character choose things.
      if (!it.system?.learns?.length || (it.type === "feature" && it.system.disabled)) continue;
      (it.system.learns ?? []).forEach((l, i) => {
        const count = Math.max(0, Math.floor(evalCount(l.count, data)));
        if (!count) return;
        const tokens = String(l.filter ?? "").split(/[,;]/).map(lc).filter(Boolean);
        const filters = tokens.flatMap(t => t === "faith" ? faith : [t]);
        if (kinds && !kinds.includes(l.kind)) return;
        out.push({ id: `${it.id}.${i}`, kind: l.kind, count, minLevel: l.minLevel ?? 0, maxLevel: l.maxLevel ?? 10, filters, faithOnly: tokens.includes("faith"), source: it.name, note: l.note });
      });
    }
    return out;
  }

  /** Whether a document is of an allowance's kind (feat / flaw are features; item is any weapon, armor or equipment). */
  static #isKind(doc, kind) {
    if (kind === "feat" || kind === "flaw") return doc.type === "feature" && doc.system.featureType === kind;
    if (kind === "item") return ["weapon", "armor", "equipment"].includes(doc.type);
    return doc.type === kind;
  }

  static #fits(doc, a) {
    if (!CharacterCreator.#isKind(doc, a.kind)) return false;
    const power = a.kind in CONFIG.TOTT.powerKinds;
    const lvl = Number(doc.system.level) || 0;
    if (power && (lvl < a.minLevel || lvl > a.maxLevel)) return false;
    if (!a.filters.length) return !a.faithOnly;
    const s = doc.system;
    if (!power) {
      // Name, category, type, sub-type, weapon or armor category and keywords.
      const C = CONFIG.TOTT;
      const tags = [doc.name, ...String(s.category ?? "").split(/\s*,\s*/), s.equipmentType, s.subtype, s.classType, C.equipmentTypes?.[s.equipmentType],
        C.weaponCategories?.[s.category]?.label ?? C.weaponCategories?.[s.category], C.armorCategories?.[s.category]?.label ?? C.armorCategories?.[s.category],
        C.skillCategories?.[s.category], ...(s.keywords ?? [])].filter(x => typeof x === "string" && x).map(lc);
      return a.filters.some(f => tags.includes(f));
    }
    const keys = doc.type === "spell" ? [s.domain, s.school, s.subschool] : doc.type === "maneuver" ? [s.school] : [s.classification];
    const tags = keys.flatMap(k => String(k ?? "").split(/[,;]/)).map(lc).filter(Boolean);
    const labels = tags.map(t => lc(CONFIG.TOTT.spellDomains[t] ?? CONFIG.TOTT.spellSchools[t]?.label ?? CONFIG.TOTT.maneuverSchools[t] ?? t));
    return a.filters.some(f => tags.includes(f) || labels.includes(f));
  }

  /** Learned items are assigned to the first allowance they fit that still has room. */
  #learnedPlan(allowances) {
    const left = new Map(allowances.map(a => [a.id, a.count]));
    const learned = this.actor.items.filter(i => i.getFlag("tott", "creatorPower"));
    for (const it of learned) {
      const a = allowances.find(x => left.get(x.id) > 0 && CharacterCreator.#fits(it, x));
      if (a) left.set(a.id, left.get(a.id) - 1);
    }
    return { left, learned };
  }

  /**
   * Extra choices that features, the race, class, background or profession allow on this step (feats, flaws,
   * backgrounds, professions, items): each with what is left and the matching compendium entries.
   */
  async #extraChoices(kinds) {
    const allowances = this.#allowances(kinds);
    if (!allowances.length) return null;
    const { left, learned } = this.#learnedPlan(allowances);
    const docsFor = async (kind) => kind === "item" ? [...await this.#documents("weapon"), ...await this.#documents("armor"), ...await this.#documents("equipment")]
      : (kind === "feat" || kind === "flaw") ? await this.#documents("feature", kind) : await this.#documents(kind);
    const cache = new Map();
    const owned = new Set(this.actor.items.map(i => `${i.type}:${lc(i.name)}`));
    const rows = [];
    for (const a of allowances) {
      if (!cache.has(a.kind)) cache.set(a.kind, await docsFor(a.kind));
      const options = cache.get(a.kind).filter(d => CharacterCreator.#fits(d, a) && (a.kind === "item" || !owned.has(`${d.type}:${lc(d.name)}`)))
        .map(d => ({ uuid: d.uuid, name: d.name })).sort((x, y) => x.name.localeCompare(y.name));
      rows.push({ ...a, left: left.get(a.id), kindLabel: CONFIG.TOTT.learnKinds[a.kind] ?? a.kind, filterText: a.filters.join(", "), options });
    }
    const chosen = learned.filter(i => allowances.some(a => CharacterCreator.#isKind(i, a.kind)))
      .map(i => ({ id: i.id, name: i.name, img: i.img })).sort((x, y) => x.name.localeCompare(y.name));
    return { rows, chosen };
  }

  async #powersContext() {
    const C = CONFIG.TOTT;
    const f = this.progress.filters.powers;
    const kind = f.kind in C.powerKinds ? f.kind : "spell";
    const allowances = this.#allowances(Object.keys(C.powerKinds));
    const { left, learned: allLearned } = this.#learnedPlan(allowances);
    const learned = allLearned.filter(i => i.type in C.powerKinds);
    const can = (d) => game.user.isGM || allowances.some(a => left.get(a.id) > 0 && CharacterCreator.#fits(d, a));
    const docs = await this.#documents(kind);
    const ownedNames = new Set(this.actor.items.filter(i => i.type === kind).map(i => lc(i.name)));
    let rows = docs.map(d => {
      const s = d.system;
      const weaponText = kind === "maneuver" ? [C.weaponHands[s.handsRequirement], (s.weaponRequirement ?? []).map(k => C.weaponCategories[k] ?? k).join(" / ")].filter(Boolean).join(" ") : "";
      const tags = kind === "spell" ? [C.spellTypes[s.spellType] ?? s.spellType, C.spellSchools[s.school]?.label, C.spellSchools[s.school]?.subschools?.[s.subschool], C.spellDomains[s.domain] ?? s.domain]
        : kind === "maneuver" ? [C.maneuverSchools[s.school] ?? s.school, weaponText, (s.keywordRequirement ?? []).join(", ")] : [C.abilityClassifications[s.classification] ?? s.classification];
      return {
        uuid: d.uuid, name: d.name, img: d.img, level: s.level ?? 0, levelLabel: kind === "spell" ? (C.spellLevels[s.level] ?? s.level) : `${L("TOTT.Level")} ${s.level ?? 0}`,
        summary: tags.filter(Boolean).join(" · "), notes: s.quickNotes || "", owned: ownedNames.has(lc(d.name)), canLearn: can(d),
        school: s.school, domain: s.domain, classification: s.classification, spellType: s.spellType,
        weapons: s.weaponRequirement ?? [], hands: s.handsRequirement ?? "", keywords: s.keywordRequirement ?? [],
        schoolLabel: kind === "spell" ? (C.spellSchools[s.school]?.label ?? "") : (C.maneuverSchools[s.school] ?? s.school ?? ""),
        weaponLabel: (s.weaponRequirement ?? []).map(k => C.weaponCategories[k] ?? k).sort().join(" / "), keywordLabel: [...(s.keywordRequirement ?? [])].sort().join(", "),
        search: `${d.name} ${tags.filter(Boolean).join(" ")}`.toLowerCase()
      };
    });
    if (f.level !== "" && f.level !== null && f.level !== undefined) rows = rows.filter(r => String(r.level) === String(f.level));
    if (kind === "spell" && f.domain) rows = rows.filter(r => String(r.domain ?? "").split(/[,;]/).map(lc).includes(f.domain));
    if ((kind === "spell" || kind === "maneuver") && f.school) rows = rows.filter(r => r.school === f.school);
    if (kind === "ability" && f.classification) rows = rows.filter(r => r.classification === f.classification);
    if (kind === "spell" && f.spellType) rows = rows.filter(r => r.spellType === f.spellType);
    if (kind === "maneuver") {
      // Maneuvers that require the chosen keyword, weapon category or grip.
      if (f.keyword) rows = rows.filter(r => r.keywords.includes(f.keyword));
      if (f.weapon) rows = rows.filter(r => r.weapons.includes(f.weapon));
      if (f.hands) rows = rows.filter(r => r.hands === f.hands);
    }
    const sort = f.sort || "level";
    const byLevel = (a, b) => (a.level - b.level) || a.name.localeCompare(b.name);
    const last = (x) => x || "\uffff";
    rows.sort((a, b) => sort === "name" ? a.name.localeCompare(b.name)
      : sort === "school" ? (last(a.schoolLabel).localeCompare(last(b.schoolLabel)) || byLevel(a, b))
        : sort === "weapon" ? (last(a.weaponLabel).localeCompare(last(b.weaponLabel)) || byLevel(a, b))
          : sort === "keyword" ? (last(a.keywordLabel).localeCompare(last(b.keywordLabel)) || byLevel(a, b)) : byLevel(a, b));
    return {
      kind, kinds: C.powerKinds, allowances: allowances.map(a => ({ ...a, left: left.get(a.id), kindLabel: C.learnKinds[a.kind],
        levels: a.minLevel === a.maxLevel ? `${a.minLevel}` : `${a.minLevel}–${a.maxLevel}`, filterText: a.filters.join(", ") })),
      hasAllowance: allowances.length > 0, learned: learned.map(i => ({ id: i.id, name: i.name, img: i.img, typeLabel: L(`TYPES.Item.${i.type}`) })),
      rows, showList: allowances.length > 0 || game.user.isGM,
      levels: kind === "spell" ? C.spellLevels : Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i, `${i}`])),
      domains: C.spellDomains, schools: kind === "spell" ? Object.fromEntries(Object.entries(C.spellSchools).map(([k, v]) => [k, v.label])) : C.maneuverSchools,
      classifications: C.abilityClassifications, spellTypes: C.spellTypes,
      keywords: Object.fromEntries(Object.keys(C.weaponKeywords).sort().map(k => [k, k])), weaponCategories: C.weaponCategories, hands: C.weaponHands,
      powerSorts: { level: L("TOTT.Creator.Sort.Level"), name: L("TOTT.Creator.Sort.Name"), ...(kind !== "ability" ? { school: L("TOTT.Creator.School") } : {}),
        ...(kind === "maneuver" ? { weapon: L("TOTT.Creator.WeaponCategory"), keyword: L("TOTT.Creator.Keyword") } : {}) }
    };
  }

  /* ---------- 4l Bonus languages ---------- */

  #languagesContext() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    const info = sys.languageInfo ?? { extraSpoken: 0, extraWritten: 0, native: [] };
    const native = new Set(info.native ?? []);
    const spoken = new Set(sys.languages?.spoken ?? []);
    const written = new Set(sys.languages?.written ?? []);
    const free = { spoken: new Set(sys.freeLanguages?.spoken ?? []), written: new Set(sys.freeLanguages?.written ?? []) };
    const left = { spoken: Math.max(0, (info.extraSpoken ?? 0) - free.spoken.size), written: Math.max(0, (info.extraWritten ?? 0) - free.written.size) };
    return {
      left, any: (info.extraSpoken ?? 0) + (info.extraWritten ?? 0) > 0, extraTooltip: sys.misc?.languages?.tooltip ?? "",
      languageRows: Object.entries(C.languages).map(([k, l]) => ({
        key: k, label: l.label, speakers: l.speakers, native: native.has(k),
        spoken: native.has(k) || spoken.has(k), written: native.has(k) || written.has(k),
        freeSpoken: free.spoken.has(k), freeWritten: free.written.has(k)
      }))
    };
  }

  /* ---------- 4m Starting experience ---------- */

  #startingXP() {
    const C = CONFIG.TOTT;
    const sys = this.actor.system;
    if (this.method === "hardcore") {
      const mult = AGE_MULTIPLIERS[sys.lifeStage] ?? AGE_MULTIPLIERS.adult;
      const age = Number(sys.details.age) || 0;
      const xp = Math.round((sys.attributes.wis.score * mult + age) * 100) / 100;
      return { xp, line: F("TOTT.Creator.XPHardcoreLine", { wis: sys.attributes.wis.score, mult, stage: C.lifeStageLabels[sys.lifeStage] ?? "", age, xp }) };
    }
    const xp = STARTING_XP[this.method] ?? 100;
    return { xp, line: F("TOTT.Creator.XPFixedLine", { ruleset: C.rulesets[this.method], xp }) };
  }

  #experienceContext() {
    const done = this.#completion();
    const s = this.#startingXP();
    return {
      xp: s.xp, xpLine: s.line, purseText: CharacterCreator.#coinText(this.#purse()),
      missing: STEPS.filter(x => !["experience", "religion", "powers", "languages", "shop"].includes(x.id) && !done[x.id]).map(x => L(`TOTT.Creator.Step.${x.id}`))
    };
  }

  /* -------------------------------------------- */
  /*  Navigation                                  */
  /* -------------------------------------------- */

  async #save() {
    if (this.actor.isOwner) await this.actor.setFlag("tott", "creator", foundry.utils.deepClone(this.progress));
  }

  async #go(step) {
    if (!STEPS.some(s => s.id === step)) return;
    this.progress.step = step;
    this._search = "";
    await this.#save();
    this.render();
  }

  static #onGoto(event, target) { return this.#go(target.dataset.step); }

  /** Leaving a step checks and applies what it chose. */
  static async #onNext() {
    const idx = STEPS.findIndex(s => s.id === this.progress.step);
    const step = this.progress.step;
    const gm = game.user.isGM;
    const warn = (k) => { ui.notifications.warn(L(k)); return true; };
    switch (step) {
      case "race": {
        const race = this.#owned("race")[0];
        if (!race && warn("TOTT.Creator.Warn.Race")) return;
        if (race.system.ethnicities?.length && race.system.ethnicity < 0) {
          // Take the player to the ethnicities if they are still on the folk or race screen.
          if (this.progress.raceView) { this.progress.raceView = ""; this.render(); }
          warn("TOTT.Creator.Warn.Ethnicity");
          return;
        }
        this.progress.raceView = "";
        break;
      }
      case "details":
        if (!this.actor.system.details.sex && !gm && warn("TOTT.Creator.Warn.Sex")) return;
        break;
      case "attributes":
        if (!this.actor.system.generation?.used && !gm && warn("TOTT.Creator.Warn.Attributes")) return;
        break;
      case "background": if (!this.#owned("background").length && !gm && warn("TOTT.Creator.Warn.Background")) return; break;
      case "religion": this.progress.religionSeen = true; break;
      case "profession": if (!this.#owned("profession").length && !gm && warn("TOTT.Creator.Warn.Profession")) return; break;
      case "class": if (!this.#owned("class").length && warn("TOTT.Creator.Warn.Class")) return; break;
      case "skills": {
        const open = this.#skillPlan().slots.filter(s => !s.pick).length;
        if (open && !gm && warn("TOTT.Creator.Warn.Skills")) return;
        await this.#applySkills();
        break;
      }
      case "feats":
        if (this.method === "hardcore" && !this.progress.flaws.length && !gm && warn("TOTT.Creator.Warn.Flaw")) return;
        await this.#applyFeats();
        break;
      case "wealth": if (!this.progress.wealth) await this.#grantWealth(); break;
      case "powers": this.progress.powersSeen = true; break;
      case "languages": this.progress.languagesSeen = true; break;
    }
    return this.#go(STEPS[Math.min(STEPS.length - 1, idx + 1)].id);
  }

  static #onBack() {
    const idx = STEPS.findIndex(s => s.id === this.progress.step);
    return this.#go(STEPS[Math.max(0, idx - 1)].id);
  }

  /** Form fields: actor details are saved straight away; creator choices and filters go to the creator's progress. */
  static async #onSubmit(event, form, formData) {
    // Unnamed controls (text filter, feat checkboxes) are handled by their own listeners or actions.
    if (event?.type === "change" && !event.target?.name) return;
    const data = foundry.utils.expandObject(formData.object);
    const update = {};
    if (typeof data.name === "string" && data.name.trim() && data.name !== this.actor.name) {
      update.name = data.name.trim();
      update["prototypeToken.name"] = data.name.trim();
    }
    if (data.system) Object.assign(update, foundry.utils.flattenObject({ system: data.system }));
    if (data.creator?.equipment) Object.assign(this.progress.equipment, data.creator.equipment);
    if (typeof data.creator?.folk === "string" && data.creator.folk) { this.progress.folk = data.creator.folk; this.progress.raceView = "races"; this._search = ""; }
    if (typeof data.creator?.classType === "string" && data.creator.classType) { this.progress.classType = data.creator.classType; this.progress.classView = "classes"; this._search = ""; }
    if (data.filter) {
      const before = { shop: this.progress.filters.shop?.type, kind: this.progress.filters.powers?.kind };
      for (const [k, v] of Object.entries(data.filter)) Object.assign(this.progress.filters[k] ??= {}, v);
      if (data.filter.shop?.type !== undefined && data.filter.shop.type !== before.shop) Object.assign(this.progress.filters.shop, { category: "", slot: "", ...(this.progress.filters.shop.sort === "slot" ? { sort: "name" } : {}) });
      if (data.filter.powers?.kind !== undefined && data.filter.powers.kind !== before.kind) Object.assign(this.progress.filters.powers, { school: "", sort: "level" });
    }
    if (data.skill) {
      for (const [id, v] of Object.entries(data.skill)) this.progress.skillPicks[id] = v;
      this.progress.skillsApplied = false;
    }
    if (Object.keys(update).length) await this.actor.update(update);
    await this.#save();
    this.render();
  }

  static async #onView(event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    const doc = uuid ? await fromUuid(uuid) : this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    doc?.sheet.render(true);
  }

  /** Choose a race, background, profession or class: the owned one of that type is replaced. */
  static async #onSelect(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    const type = { race: "race", background: "background", profession: "profession", class: "class" }[this.progress.step];
    if (!type) return;
    const doc = await fromUuid(uuid);
    if (!doc) return;
    const owned = this.#main(type);
    if (this.#owned(type).some(i => CharacterCreator.#sourceOf(i) === uuid || i.name === doc.name)) return;
    if (type === "class" && owned.length > 1) return ui.notifications.warn(L("TOTT.Creator.Warn.Classes"));
    if (type === "profession" && doc.system.sex && this.actor.system.details.sex && doc.system.sex !== this.actor.system.details.sex && !game.user.isGM) {
      return ui.notifications.warn(F("TOTT.Creator.Warn.ProfessionSex", { sex: CONFIG.TOTT.sexes[doc.system.sex] ?? doc.system.sex }));
    }
    if (owned.length) await this.actor.deleteEmbeddedDocuments("Item", owned.map(i => i.id));
    const data = doc.toObject();
    delete data._id;
    foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
    foundry.utils.setProperty(data, "flags.tott.creatorSource", uuid);
    if (type === "class") Object.assign(data.system, { levels: 1, primary: true, hpRolls: [] });
    // The player picks the ethnicity next; nothing is applied until they do.
    if (type === "race" && data.system.ethnicities?.length) data.system.ethnicity = -1;
    await this.actor.createEmbeddedDocuments("Item", [data], { tottCreator: true });
    if (type === "race") { this.progress.raceView = ""; this.progress.folk = doc.system.folk ?? ""; }
    if (["class", "background", "profession"].includes(type)) this.progress.skillsApplied = false;
    if (type === "class") { this.progress.equipment.class = "a"; this.progress.classView = ""; this.progress.classType = doc.system.classType || this.progress.classType; }
    if (type === "profession") this.progress.equipment.profession = "a";
    await this.#save();
    this.render();
  }

  /** Race screens: "folk" (all folk types), "races" (the races of the current folk type) or "" (the chosen race). */
  static async #onRaceView(event, target) {
    const view = target.dataset.view ?? "";
    this.progress.raceView = view;
    if (target.dataset.folk) this.progress.folk = target.dataset.folk;
    if (view === "races" && !this.progress.folk) this.progress.folk = this.#owned("race")[0]?.system.folk ?? "";
    if (view === "races" && !this.progress.folk) this.progress.raceView = "folk";
    this._search = "";
    await this.#save();
    this.render();
  }

  /** Class screens: "types" (all class types), "classes" (the classes of the current type) or "" (the chosen class). */
  static async #onClassView(event, target) {
    this.progress.classView = target.dataset.view ?? "";
    if (target.dataset.type) this.progress.classType = target.dataset.type;
    if (this.progress.classView === "classes" && !this.progress.classType) this.progress.classType = this.#owned("class")[0]?.system.classType || "all";
    this._search = "";
    await this.#save();
    this.render();
  }

  /** Pick a class type (or All Classes) and go on to its classes. Types without classes are "Coming Soon". */
  static async #onClassType(event, target) {
    const card = target.closest("[data-type]");
    if (!card || card.classList.contains("unavailable")) return;
    this.progress.classType = card.dataset.type;
    this.progress.classView = "classes";
    this._search = "";
    await this.#save();
    this.render();
  }

  /** Pick a folk type and go on to its races. Folk types without races are "Coming Soon". */
  static async #onFolk(event, target) {
    const card = target.closest("[data-folk]");
    if (!card || card.classList.contains("unavailable")) return;
    this.progress.folk = card.dataset.folk;
    this.progress.raceView = "races";
    this._search = "";
    await this.#save();
    this.render();
  }

  /** Religion & Deity: follow a deity (stored as the character's Faith), or none. */
  static async #onDeity(event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    this.progress.religionSeen = true;
    if (!uuid) {
      await this.actor.update({ "system.details.faith": { uuid: "", name: "", img: "", domains: "", pantheon: "" } });
    } else {
      const doc = await fromUuid(uuid);
      if (!doc) return;
      await this.actor.update({ "system.details.faith": { uuid: doc.uuid, name: doc.name, img: doc.system.holySymbolImg || doc.img,
        domains: doc.system.domains ?? "", pantheon: doc.system.pantheon ?? "" } });
    }
    await this.#save();
    this.render();
  }

  /** 4a1: pick the race's ethnicity; the previous ethnicity's granted trait is removed. */
  static async #onEthnicity(event, target) {
    const race = this.#owned("race")[0];
    if (!race) return;
    const index = Number(target.closest("[data-index]").dataset.index);
    if (index === race.system.ethnicity) return;
    const old = race.system.ethnicities?.[race.system.ethnicity];
    const oldUuids = new Set((old?.grants ?? []).map(g => g.uuid).filter(Boolean));
    if (oldUuids.size) {
      const remove = this.actor.items.filter(i => i.getFlag("tott", "sourceId") === race.id && oldUuids.has(i.getFlag("tott", "grantUuid"))).map(i => i.id);
      if (remove.length) await this.actor.deleteEmbeddedDocuments("Item", remove);
    }
    await race.update({ "system.ethnicity": index });
    this.render();
  }

  /* ---------- Names ---------- */

  async #nameTables() {
    if (this.cache.nameTables) return this.cache.nameTables;
    const tables = [...game.tables].map(t => ({ table: t, world: true }));
    for (const pack of game.packs.filter(p => p.documentName === "RollTable" && (p.visible || game.user.isGM))) {
      try { for (const t of await pack.getDocuments()) tables.push({ table: t, world: false }); } catch { /* unreadable pack */ }
    }
    return (this.cache.nameTables = tables);
  }

  /**
   * Draw a name from the race's table, else the folk type's; world tables are used before compendium ones.
   * First names come from the male or female table for the character's sex (either one, at random, for any other sex).
   */
  async #drawName(keys, part, sex) {
    const tables = await this.#nameTables();
    const info = (t) => t.flags?.tott?.nameTable ?? null;
    const binary = sex === "male" || sex === "female";
    const order = new Map();
    for (const key of keys) {
      const candidates = tables.filter(({ table }) => info(table)?.key === key && info(table)?.part === part && (!info(table).sex || !binary || info(table).sex === sex))
        .map(c => (order.set(c, Math.random()), c))
        .sort((a, b) => (b.world - a.world) || (!!info(b.table).sex - !!info(a.table).sex) || (order.get(a) - order.get(b)));
      for (const { table } of candidates) {
        const results = [...(table.results ?? [])].filter(r => !r.drawn || table.replacement !== false);
        if (!results.length) continue;
        const total = results.reduce((n, r) => n + (Number(r.weight) || 1), 0);
        let roll = Math.random() * total;
        const r = results.find(x => (roll -= (Number(x.weight) || 1)) < 0) ?? results[0];
        const text = String(r.name || r.text || r.description || "").replace(/<[^>]+>/g, "").trim();
        if (text) return text;
      }
    }
    return "";
  }

  static async #onRandomName() {
    const race = this.#owned("race")[0];
    if (!race) return ui.notifications.warn(L("TOTT.Creator.Warn.Race"));
    const keys = [`race:${race.system.identifier || slug(race.name)}`, `folk:${race.system.folk}`];
    const sex = this.actor.system.details.sex;
    const first = await this.#drawName(keys, "first", sex);
    const last = await this.#drawName(keys, "last", sex);
    if (!first && !last) return ui.notifications.warn(F("TOTT.Creator.NoNames", { race: race.name, folk: CONFIG.TOTT.folkTypes[race.system.folk] ?? race.system.folk }));
    const name = [first, last].filter(Boolean).join(" ");
    const update = { name, "prototypeToken.name": name };
    // A random portrait to go with the name, for the race, ethnicity and sex.
    const img = await this.#pickPortrait(race, sex);
    if (img) Object.assign(update, { img, "prototypeToken.texture.src": img });
    await this.actor.update(update);
    this.render();
  }

  /** A random portrait for the race's chosen ethnicity and the character's sex (null when none is supplied). */
  async #pickPortrait(race, sex) {
    const ethnicity = race.system.ethnicities?.[race.system.ethnicity]?.name ?? "";
    return randomPortrait({ race: race.system.identifier || slug(race.name), ethnicity, sex }, this.actor.img);
  }

  static async #onRandomPortrait() {
    const race = this.#owned("race")[0];
    if (!race) return ui.notifications.warn(L("TOTT.Creator.Warn.Race"));
    const img = await this.#pickPortrait(race, this.actor.system.details.sex);
    if (!img) return ui.notifications.info(L("TOTT.Portraits.None"));
    await this.actor.update({ img, "prototypeToken.texture.src": img });
    this.render();
  }

  /* ---------- Body ---------- */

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

  /* ---------- Attributes ---------- */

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

  /* ---------- Feats ---------- */

  static async #onToggleFeat(event, target) {
    const { uuid, kind } = target.closest("[data-uuid]").dataset;
    const list = this.progress[kind];
    const i = list.indexOf(uuid);
    if (i >= 0) list.splice(i, 1);
    else {
      if (kind === "feats" && list.length >= this.#freeFeats()) { target.checked = false; return ui.notifications.warn(L("TOTT.Creator.Warn.FeatLimit")); }
      const doc = await fromUuid(uuid);
      if (doc && !this.actor.checkRequirements(doc).met) { target.checked = false; return ui.notifications.warn(F("TOTT.Warn.RequirementsNotMet", { name: doc.name })); }
      list.push(uuid);
    }
    // Dropping flaws can lower the free feat count.
    while (this.progress.feats.length > this.#freeFeats()) this.progress.feats.pop();
    this.progress.featsApplied = false;
    await this.#save();
    this.render();
  }

  /* ---------- Wealth & shop ---------- */

  static async #onGenerateWealth() {
    await this.#grantWealth();
    await this.#save();
    this.render();
  }

  static async #onBuy(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    const doc = await fromUuid(uuid);
    if (!doc) return;
    const qty = event.shiftKey ? 5 : 1;
    const cost = (Number(doc.system.value) || 0) * qty;
    const purse = this.#purse();
    if (cost > purse) return ui.notifications.warn(F("TOTT.Creator.Warn.Money", { name: doc.name, cost: CharacterCreator.#coinText(cost) }));
    const data = doc.toObject();
    delete data._id;
    foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
    if (qty > 1 && "quantity" in data.system) data.system.quantity = qty;
    const [created] = await this.actor.createEmbeddedDocuments("Item", [data]);
    if (!created) return;
    await this.#setPurse(purse - cost);
    this.progress.purchases.push({ itemId: created.id, uuid, name: doc.name, qty, cost });
    await this.#save();
    this.render();
  }

  static async #onRefund(event, target) {
    const id = target.closest("[data-item-id]").dataset.itemId;
    const p = this.progress.purchases.find(x => x.itemId === id);
    if (!p) return;
    if (this.actor.items.has(id)) await this.actor.deleteEmbeddedDocuments("Item", [id]);
    await this.#setPurse(this.#purse() + p.cost);
    this.progress.purchases = this.progress.purchases.filter(x => x.itemId !== id);
    await this.#save();
    this.render();
  }

  /* ---------- Powers ---------- */

  static async #onLearn(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    const doc = await fromUuid(uuid);
    if (!doc) return;
    const allowances = this.#allowances();
    const { left } = this.#learnedPlan(allowances);
    if (!game.user.isGM && !allowances.some(a => left.get(a.id) > 0 && CharacterCreator.#fits(doc, a))) return ui.notifications.warn(L("TOTT.Creator.Warn.NoAllowance"));
    if (this.actor.items.some(i => i.type === doc.type && lc(i.name) === lc(doc.name))) return;
    const data = doc.toObject();
    delete data._id;
    foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
    foundry.utils.setProperty(data, "flags.tott.creatorPower", uuid);
    await this.actor.createEmbeddedDocuments("Item", [data]);
    this.render();
  }

  /** Take an extra choice (feat, background, item…) from the dropdown of its allowance. */
  static async #onLearnChoice(event, target) {
    const row = target.closest("[data-allowance]");
    const uuid = row?.querySelector("select")?.value;
    if (!uuid) return ui.notifications.warn(L("TOTT.Creator.Warn.PickFirst"));
    const doc = await fromUuid(uuid);
    if (!doc) return;
    const allowances = this.#allowances();
    const a = allowances.find(x => x.id === row.dataset.allowance);
    const { left } = this.#learnedPlan(allowances);
    if (!game.user.isGM && (!a || !(left.get(a.id) > 0) || !CharacterCreator.#fits(doc, a))) return ui.notifications.warn(L("TOTT.Creator.Warn.NoAllowance"));
    const data = doc.toObject();
    delete data._id;
    foundry.utils.setProperty(data, "_stats.compendiumSource", uuid);
    foundry.utils.setProperty(data, "flags.tott.creatorPower", uuid);
    if (CONFIG.TOTT.physicalTypes.includes(data.type)) data.system.location = "carried";
    await this.actor.createEmbeddedDocuments("Item", [data], { tottCreator: true });
    if (["background", "profession"].includes(data.type)) this.progress.skillsApplied = false;
    await this.#save();
    this.render();
  }

  static async #onUnlearn(event, target) {
    const id = target.closest("[data-item-id]").dataset.itemId;
    if (this.actor.items.has(id)) await this.actor.deleteEmbeddedDocuments("Item", [id]);
    this.render();
  }

  /* ---------- Languages ---------- */

  /** Learn (or give back) a bonus language half with an extra-language slot from Intelligence / Wisdom. */
  static async #onLanguage(event, target) {
    const { key, mode } = target.dataset;
    const sys = this.actor.system;
    const known = new Set(sys.languages?.[mode] ?? []);
    const free = new Set(sys.freeLanguages?.[mode] ?? []);
    if (free.has(key)) { known.delete(key); free.delete(key); }
    else {
      const slots = mode === "written" ? (sys.languageInfo?.extraWritten ?? 0) : (sys.languageInfo?.extraSpoken ?? 0);
      if (free.size >= slots) return ui.notifications.warn(L("TOTT.Creator.Warn.NoLanguageSlots"));
      if (known.has(key)) return;
      known.add(key); free.add(key);
    }
    await this.actor.update({ [`system.languages.${mode}`]: [...known], [`system.freeLanguages.${mode}`]: [...free] });
    this.render();
  }

  /* ---------- Finish (4m / 4n) ---------- */

  static async #onFinish() {
    const C = CONFIG.TOTT;
    const s = this.#startingXP();
    const missing = this.#experienceContext().missing;
    if (missing.length && !game.user.isGM) return ui.notifications.warn(`${L("TOTT.Creator.Missing")}: ${missing.join(", ")}`);
    const ok = await DialogV2.confirm({ window: { title: L("TOTT.Creator.Title") }, content: `<p>${F("TOTT.Creator.FinishConfirm", { xp: s.xp })}</p>` });
    if (!ok) return;
    if (!this.progress.wealth) await this.#grantWealth();
    const sys = this.actor.system;
    const update = {
      "system.details.xp.available": (sys.details.xp.available || 0) + s.xp,
      "system.generation.used": true, "system.generation.unlocked": false, "system.details.finalized": true
    };
    // A new character starts at full health and resources.
    update["system.resources.hp.value"] = sys.resources.hp.max;
    for (const r of C.accessResources) if (sys.access?.[r] && r !== "favor") update[`system.resources.${r}.value`] = sys.resources[r].max ?? 0;
    await this.actor.update(update);
    await this.actor.setFlag("tott", "creator", { finished: true, xp: s.xp, wealth: this.progress.wealth?.ip ?? 0 });
    const items = (t) => this.actor.items.filter(i => i.type === t).map(i => i.name).join(", ") || "—";
    const missingGear = this.progress.packages?.missing ?? [];
    ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: `<div class="tott-card themed theme-light"><h3>${esc(this.actor.name)}: ${L("TOTT.Creator.Created")}</h3>
        <p><strong>${L("TYPES.Item.race")}:</strong> ${esc(items("race"))} · <strong>${L("TYPES.Item.class")}:</strong> ${esc(items("class"))}</p>
        <p><strong>${L("TYPES.Item.background")}:</strong> ${esc(items("background"))} · <strong>${L("TYPES.Item.profession")}:</strong> ${esc(items("profession"))}</p>
        <p><strong>${L("TOTT.Creator.StartingXP")}:</strong> ${s.xp} · <strong>${L("TOTT.Creator.Purse")}:</strong> ${CharacterCreator.#coinText(this.#purse())}</p>
        ${missingGear.length ? `<p class="hint"><strong>${L("TOTT.Creator.NotFound")}:</strong> ${esc(missingGear.join(", "))}</p>` : ""}</div>`
    });
    ui.notifications.info(F("TOTT.Creator.Done", { name: this.actor.name }));
    return this.close();
  }
}
