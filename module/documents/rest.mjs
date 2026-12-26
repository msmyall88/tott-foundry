/**
 * Short and Long Rests (Chapter 5.12–5.14).
 *
 * Both rests open a window where the player sets how well they rested and chooses which Hit-Dice to spend and which
 * temporary Attribute Damage those dice repair. The rules applied:
 *   Short Rest: 10% Max HP; up to one Hit-Die (Campfire Recovery: three) + CON Modifier once; 1 Attribute point per die;
 *     Stamina full; Mana = unexpended Hit-Dice × faces + level; Favor toward ½ DIS; Ki with 1 hour of meditation;
 *     Fatigue −(END Score + Hit-Die results); Exhaustion −(1 + Hit-Dice rolled).
 *   Long Rest: 33% of (Max HP + CON Score); up to half the available Hit-Dice + CON Modifier once; 1 Attribute point per die;
 *     Mana = LUK Score + unexpended Hit-Dice roll; Stamina full; Favor to its minimum; uncast Spellpower refunded;
 *     Ki with meditation; Fatigue removed; Exhaustion −(CON Mod + END Mod + unexpended roll, minimum 4);
 *     then regain 1 + ½ CON Modifier Hit-Dice (minimum 1), choosing which.
 *   Quality: a full 8 hours gives +25% healing and recovery; half-benefit rests halve every number (round down,
 *   "restore fully" becomes half the missing amount); a failed rest gives nothing. Medium armor halves a Long Rest,
 *   heavy armor gives nothing; Starving or Dehydrated stops Short Rest recovery and halves Long Rests.
 *   Temporary Hit-Points end after any rest.
 */
import TotTRoll from "../dice/tott-roll.mjs";
import { postInfoCard } from "../chat/cards.mjs";

const { DialogV2 } = foundry.applications.api;
const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const signed = (n) => `${n >= 0 ? "+" : ""}${n}`;

/** Damaged attributes (temporary damage only) as { path, label, damage }. */
function damagedAttributes(actor) {
  const C = CONFIG.TOTT;
  const out = [];
  for (const [k, cfg] of Object.entries(C.primaryAttributes)) {
    const d = actor.system.attributes[k]?.damage || 0;
    if (d > 0) out.push({ key: k, path: `system.attributes.${k}.damage`, label: cfg.label, damage: d });
  }
  for (const [k, cfg] of Object.entries(C.compoundAttributes)) {
    const d = actor.system.compounds[k]?.damage || 0;
    if (d > 0) out.push({ key: k, path: `system.compounds.${k}.damage`, label: cfg.label, damage: d });
  }
  return out;
}

/** The heaviest armor category worn: "medium" or "heavy" matter for Long Rests. */
function wornArmor(actor) {
  const cats = actor.items.filter(i => i.type === "armor" && i.system.location === "equipped").map(i => i.system.category);
  if (cats.includes("heavy")) return "heavy";
  if (cats.includes("medium")) return "medium";
  return "none";
}

/** Owned items that can be eaten (list = CONFIG.TOTT.restFood) or drunk (restDrink) during a rest, by name. */
export function mealItems(actor, list) {
  return actor.items.filter(i => i.type === "equipment" && (Number(i.system.quantity) || 0) > 0
    && list.some(([t, st]) => i.system.equipmentType === t && (st === "*" || i.system.subtype === st)))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

/**
 * Eat and drink at the end of a rest (Chapter 15.6). Eating an item raises Hunger by 1 (up to its maximum) and
 * drinking raises Thirst by 1. Going without on a Long Rest lowers each by 1. Starving / Dehydrated follow
 * Hunger / Thirst below half.
 */
async function eatAndDrink(actor, kind, choice, update, lines) {
  const needs = actor.system.needs;
  if (!needs) return;
  const C = CONFIG.TOTT;
  let food = Number(needs.food.value) || 0, water = Number(needs.water.value) || 0;
  const consume = async (id) => {
    const it = id ? actor.items.get(id) : null;
    if (!it || (Number(it.system.quantity) || 0) <= 0) return null;
    const q = (Number(it.system.quantity) || 0) - 1;
    if (q <= 0 && it.system.destroyOnEmpty) await it.delete();
    else await it.update({ "system.quantity": q });
    return it.name;
  };
  const ate = await consume(choice.food);
  if (ate) {
    food = Math.min(needs.food.max, food + 1);
    update["system.needs.daysWithoutFood"] = 0;
    lines.push(F("TOTT.Rest.Line.Ate", { item: ate, value: food, max: needs.food.max }));
  } else if (kind === "long") {
    food -= 1;
    update["system.needs.daysWithoutFood"] = (needs.daysWithoutFood || 0) + 1;
    lines.push(F("TOTT.Rest.Line.NoFood", { value: food, max: needs.food.max }));
  }
  const drank = await consume(choice.drink);
  if (drank) {
    water = Math.min(needs.water.max, water + 1);
    update["system.needs.daysWithoutWater"] = 0;
    lines.push(F("TOTT.Rest.Line.Drank", { item: drank, value: water, max: needs.water.max }));
  } else if (kind === "long") {
    water -= 1;
    update["system.needs.daysWithoutWater"] = (needs.daysWithoutWater || 0) + 1;
    lines.push(F("TOTT.Rest.Line.NoDrink", { value: water, max: needs.water.max }));
  }
  // Conditions that cost extra Hunger each rest (Pregnant, 2nd and 3rd Trimester).
  for (const [cond, n] of Object.entries(C.conditionMechanics.restHungerLoss?.[kind] ?? {})) {
    if (actor.statuses.has(cond)) { food -= n; lines.push(F("TOTT.Rest.Line.ExtraHunger", { n, condition: C.conditions[cond]?.name ?? cond })); }
  }
  update["system.needs.food.value"] = food;
  update["system.needs.water.value"] = water;
  choice._needs = { food, water, foodMax: needs.food.max, waterMax: needs.water.max };
}

/** Starving below half Hunger, Dehydrated below half Thirst (after a rest). */
async function syncNeeds(actor, n) {
  if (!n || !actor.isOwner) return;
  const set = async (id, on) => { if (CONFIG.TOTT.conditions[id] && actor.statuses.has(id) !== on) await actor.toggleStatusEffect(id, { active: on }); };
  await set("starving", n.food < n.foodMax / 2);
  await set("dehydrated", n.water < n.waterMax / 2);
}

/** The rest window: returns { quality, armor, dice: {faces: n}, attrs: {path: n}, meditate, food, drink } or null. */
async function restDialog(actor, kind) {
  const sys = actor.system;
  const C = CONFIG.TOTT;
  const pools = sys.resources.hitDice.pools.filter(p => p.available > 0);
  const limit = kind === "short" ? (sys.rest?.shortHitDice ?? 1) : Math.ceil(sys.resources.hitDice.value / 2);
  const damaged = damagedAttributes(actor);
  const blocked = C.conditionMechanics.noShortRest.filter(c => actor.statuses.has(c)).map(c => C.conditions[c].name);
  const armor = wornArmor(actor);
  const qualities = kind === "short"
    ? { full: L("TOTT.Rest.Quality.full"), half: L("TOTT.Rest.Quality.half"), failed: L("TOTT.Rest.Quality.failed") }
    : { eight: L("TOTT.Rest.Quality.eight"), full: L("TOTT.Rest.Quality.six"), half: L("TOTT.Rest.Quality.half"), failed: L("TOTT.Rest.Quality.failed") };
  const defQuality = kind === "short" && blocked.length ? "failed" : kind === "long" ? "full" : "full";
  const opt = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${v}</option>`).join("");
  const diceRows = pools.map(p => `<div class="form-group"><label>${p.die} <small>(${p.available} ${L("TOTT.Rest.Available")})</small></label>
    <input type="number" name="hd-${p.faces}" value="0" min="0" max="${Math.min(p.available, limit)}" data-hd></div>`).join("") || `<p class="hint">${L("TOTT.Rest.NoHitDiceLeft")}</p>`;
  const attrRows = damaged.length ? `<fieldset><legend>${L("TOTT.Rest.RestoreAttributes")}</legend><p class="hint">${L("TOTT.Rest.RestoreAttributesHint")}</p>
    ${damaged.map(a => `<div class="form-group"><label>${a.label} <small>(−${a.damage})</small></label><input type="number" name="attr|${a.path}" value="0" min="0" max="${a.damage}" data-attr></div>`).join("")}</fieldset>` : "";
  const meal = (list, name, label, noneLabel) => {
    const items = mealItems(actor, list);
    return `<div class="form-group"><label>${L(label)}</label><select name="${name}"><option value="">${L(noneLabel)}</option>${items.map(i => `<option value="${i.id}">${foundry.utils.escapeHTML?.(i.name) ?? i.name} (${i.system.quantity})</option>`).join("")}</select></div>`;
  };
  const mealRows = sys.needs ? `<fieldset><legend>${L("TOTT.Rest.Meals")}</legend>
    ${meal(C.restFood, "food", "TOTT.Rest.Food", kind === "long" ? "TOTT.Rest.NoFoodLong" : "TOTT.Rest.NoMeal")}
    ${meal(C.restDrink, "drink", "TOTT.Rest.Drink", kind === "long" ? "TOTT.Rest.NoDrinkLong" : "TOTT.Rest.NoMeal")}
    <p class="hint">${F(kind === "long" ? "TOTT.Rest.MealsHintLong" : "TOTT.Rest.MealsHintShort", { food: sys.needs.food.value, foodMax: sys.needs.food.max, water: sys.needs.water.value, waterMax: sys.needs.water.max })}</p></fieldset>` : "";
  const armorRow = kind === "long" ? `<div class="form-group"><label>${L("TOTT.Rest.ArmorWorn")}</label><select name="armor" data-keep-order>${opt({ none: L("TOTT.Rest.Armor.none"), medium: L("TOTT.Rest.Armor.medium"), heavy: L("TOTT.Rest.Armor.heavy") }, armor)}</select></div>` : "";
  const content = `<div class="tott-rest-dialog">
    <p class="hint">${L(kind === "short" ? "TOTT.Rest.ShortHint" : "TOTT.Rest.LongHint")}</p>
    ${blocked.length ? `<p class="warning">${F(kind === "short" ? "TOTT.Rest.NoRecovery" : "TOTT.Rest.HalfRecovery", { conditions: blocked.join(", ") })}</p>` : ""}
    <div class="form-group"><label>${L(kind === "short" ? "TOTT.Rest.RestQuality" : "TOTT.Rest.SleepQuality")}</label><select name="quality" data-keep-order>${opt(qualities, defQuality)}</select></div>
    ${armorRow}
    ${mealRows}
    <fieldset><legend>${F("TOTT.Rest.SpendHitDiceUpTo", { max: limit })}</legend>${diceRows}</fieldset>
    ${attrRows}
    <div class="form-group"><label>${L("TOTT.Rest.Meditate")}</label><input type="checkbox" name="meditate" ${sys.access?.ki ? "" : "disabled"}></div>
    <p class="rest-warning warning" hidden></p>
  </div>`;
  return DialogV2.prompt({
    window: { title: `${L(kind === "short" ? "TOTT.Rest.Short" : "TOTT.Rest.Long")}: ${actor.name}` },
    position: { width: 440 },
    content,
    render: (ev, dialog) => {
      const el = dialog.element;
      const warn = el.querySelector(".rest-warning");
      const check = () => {
        const dice = [...el.querySelectorAll("[data-hd]")].reduce((t, i) => t + (Number(i.value) || 0), 0);
        const pts = [...el.querySelectorAll("[data-attr]")].reduce((t, i) => t + (Number(i.value) || 0), 0);
        const msg = dice > limit ? F("TOTT.Rest.TooManyDice", { max: limit }) : pts > dice ? L("TOTT.Rest.TooManyPoints") : "";
        warn.hidden = !msg;
        warn.textContent = msg;
        const ok = el.querySelector('button[data-action="ok"]');
        if (ok) ok.disabled = !!msg;
      };
      el.addEventListener("input", check);
      check();
    },
    ok: {
      label: L(kind === "short" ? "TOTT.Rest.Short" : "TOTT.Rest.Long"),
      callback: (ev, btn) => {
        const f = btn.form;
        const dice = {};
        for (const i of f.querySelectorAll("[data-hd]")) { const n = Number(i.value) || 0; if (n > 0) dice[i.name.slice(3)] = n; }
        const attrs = {};
        for (const i of f.querySelectorAll("[data-attr]")) { const n = Number(i.value) || 0; if (n > 0) attrs[i.name.split("|")[1]] = n; }
        return { quality: f.elements.quality.value, armor: f.elements.armor?.value ?? "none", dice, attrs, meditate: !!f.elements.meditate?.checked,
          food: f.elements.food?.value || "", drink: f.elements.drink?.value || "" };
      }
    },
    rejectClose: false
  });
}

/** Recovery factor from the rest quality and circumstances, with the reasons. */
function restFactor(actor, kind, choice) {
  const C = CONFIG.TOTT;
  const notes = [];
  let f = { eight: 1.25, full: 1, half: 0.5, failed: 0 }[choice.quality] ?? 1;
  if (choice.quality === "eight") notes.push(L("TOTT.Rest.Note.eight"));
  if (choice.quality === "half") notes.push(L("TOTT.Rest.Note.half"));
  const starving = C.conditionMechanics.noShortRest.filter(c => actor.statuses.has(c)).map(c => C.conditions[c].name);
  if (starving.length) {
    if (kind === "short") f = 0;
    else f *= 0.5;
    notes.push(F(kind === "short" ? "TOTT.Rest.NoRecovery" : "TOTT.Rest.HalfRecovery", { conditions: starving.join(", ") }));
  }
  if (kind === "long" && choice.armor === "medium") { f *= 0.5; notes.push(L("TOTT.Rest.Note.medium")); }
  if (kind === "long" && choice.armor === "heavy") { f = 0; notes.push(L("TOTT.Rest.Note.heavy")); }
  if (choice.quality === "failed") notes.push(L("TOTT.Rest.Note.failed"));
  return { f, notes };
}

/** Scale a recovery amount by the rest factor, rounding down. */
const scale = (n, f) => Math.floor(n * f);
/** "Restore fully" under a factor: f ≥ 1 restores all, otherwise that share of the missing amount. */
const restoreTo = (current, target, f) => current >= target ? current : current + (f >= 1 ? target - current : Math.floor((target - current) * f));

/** Roll the chosen Hit-Dice: { total, count, lines, spent } (spent = updated hitDice.spent map). */
async function spendDice(actor, dice) {
  const spent = foundry.utils.deepClone(actor.system.resources.hitDice.spent ?? {});
  let total = 0, count = 0;
  const lines = [];
  const rolls = [];
  for (const p of actor.system.resources.hitDice.pools) {
    const n = Math.min(Number(dice[p.faces]) || 0, p.available);
    if (!n) continue;
    const roll = await new TotTRoll(`${n}d${p.faces}`).evaluate();
    rolls.push(roll);
    total += roll.total;
    count += n;
    spent[p.faces] = (Number(spent[p.faces]) || 0) + n;
    lines.push(`${n}d${p.faces}: ${roll.dice[0]?.results.map(r => r.result).join(", ") ?? roll.total}`);
  }
  return { total, count, lines, spent, rolls };
}

/** Temporary Attribute Damage repaired by spent Hit-Dice. */
function attributeRepair(actor, attrs, points) {
  const update = {};
  const lines = [];
  let left = points;
  for (const [path, n] of Object.entries(attrs)) {
    if (left <= 0) break;
    const cur = foundry.utils.getProperty(actor, path) || 0;
    const fix = Math.min(n, cur, left);
    if (!fix) continue;
    update[path] = cur - fix;
    left -= fix;
    const key = path.split(".")[2];
    lines.push(`${CONFIG.TOTT.primaryAttributes[key]?.label ?? CONFIG.TOTT.compoundAttributes[key]?.label ?? key} +${fix}`);
  }
  return { update, lines };
}

/** Short Rest (Chapter 5.12). */
export async function shortRest(actor, { dialog = true, choice = null } = {}) {
  const sys = actor.system;
  const r = sys.resources;
  choice ??= dialog ? await restDialog(actor, "short") : { quality: "full", dice: {}, attrs: {}, meditate: false };
  if (!choice) return null;
  const { f, notes } = restFactor(actor, "short", choice);
  const lines = [...notes];
  const update = { "system.resources.hp.temp": 0 };
  if (f > 0) {
    const realMax = r.hp.realMax ?? r.hp.max;
    const conMod = sys.attributes.con.mod;
    const base = scale(Math.ceil(realMax * 0.1), f);
    lines.push(`${L("TOTT.Rest.Line.HP10")}: +${base}`);
    const hd = await spendDice(actor, choice.dice);
    let heal = base;
    if (hd.count) {
      const fromDice = scale(Math.max(0, hd.total + conMod), f);
      heal += fromDice;
      lines.push(`${L("TOTT.Resource.HitDice")} ${hd.lines.join("; ")} ${signed(conMod)} CON = +${fromDice} HP`);
      update["system.resources.hitDice.spent"] = hd.spent;
    }
    update["system.resources.hp.value"] = Math.min(r.hp.max, Math.max(r.hp.value, r.hp.value + heal));
    const repair = attributeRepair(actor, choice.attrs, scale(hd.count, f));
    Object.assign(update, repair.update);
    if (repair.lines.length) lines.push(`${L("TOTT.Rest.Line.Attributes")}: ${repair.lines.join(", ")}`);
    if (sys.access?.stamina) { update["system.resources.stamina.value"] = restoreTo(r.stamina.value, r.stamina.max, f); lines.push(L(f >= 1 ? "TOTT.Rest.Line.StaminaFull" : "TOTT.Rest.Line.StaminaHalf")); }
    if (sys.access?.mana) {
      const unexpended = r.hitDice.pools.reduce((t, p) => t + Math.max(0, p.available - (Number(choice.dice[p.faces]) || 0)) * p.faces, 0);
      const gain = scale(unexpended + (sys.level || 0), f);
      update["system.resources.mana.value"] = Math.min(r.mana.max, r.mana.value + gain);
      lines.push(`${L("TOTT.Resource.Mana")} +${gain}`);
    }
    if (sys.access?.favor) {
      const threshold = Math.floor(sys.attributes.dis.score / 2);
      update["system.resources.favor.value"] = restoreTo(r.favor.value, threshold, f);
      if (r.favor.value < threshold) lines.push(`${L("TOTT.Resource.Favor")} → ${update["system.resources.favor.value"]}`);
    }
    if (choice.meditate && sys.access?.ki) { update["system.resources.ki.value"] = restoreTo(r.ki.value, r.ki.max, f); lines.push(L("TOTT.Rest.Line.Ki")); }
    const fatigue = scale(sys.compounds.end.score + hd.total, f);
    const exhaustion = scale(1 + hd.count, f);
    update["system.resources.fatigue.value"] = Math.max(0, r.fatigue.value - fatigue);
    update["system.resources.exhaustion.value"] = Math.max(0, r.exhaustion.value - exhaustion);
    lines.push(`${L("TOTT.Resource.Fatigue")} −${fatigue}`, `${L("TOTT.Resource.Exhaustion")} −${exhaustion}`);
  }
  if (r.hp.temp) lines.push(L("TOTT.Rest.Line.TempHP"));
  await eatAndDrink(actor, "short", choice, update, lines);
  await actor.update(update);
  await syncNeeds(actor, choice._needs);
  if (f > 0) {
    await actor.resetUses(["round", "encounter", "short"]);
    await actor.refreshActions({ encounter: true });
  }
  return postInfoCard({ actor, title: `${L("TOTT.Rest.Short")}${choice.quality !== "full" ? ` (${L(`TOTT.Rest.Quality.${choice.quality}`)})` : ""}`, description: `<ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul>` });
}

/** Choose which expended Hit-Dice come back at the end of a Long Rest. */
async function chooseRegain(actor, spent, count) {
  const pools = actor.system.resources.hitDice.pools.map(p => ({ ...p, used: Math.min(p.total, Number(spent[p.faces]) || 0) })).filter(p => p.used > 0);
  const totalUsed = pools.reduce((t, p) => t + p.used, 0);
  count = Math.min(count, totalUsed);
  if (!count) return {};
  // One die size, or every spent die comes back: no choice to make.
  if (pools.length === 1 || count >= totalUsed) return Object.fromEntries(pools.map(p => [p.faces, Math.min(p.used, pools.length === 1 ? count : p.used)]));
  let left = count;
  const defaults = Object.fromEntries(pools.map(p => { const n = Math.min(p.used, left); left -= n; return [p.faces, n]; }));
  const content = `<p>${F("TOTT.Rest.RegainHint", { n: count })}</p>${pools.map(p => `<div class="form-group"><label>${p.die} <small>(${p.used} ${L("TOTT.Rest.Expended")})</small></label><input type="number" name="r-${p.faces}" value="${defaults[p.faces]}" min="0" max="${p.used}" data-r></div>`).join("")}<p class="rest-warning warning" hidden></p>`;
  const result = await DialogV2.prompt({
    window: { title: `${L("TOTT.Rest.RegainTitle")}: ${actor.name}` }, content, position: { width: 380 },
    render: (ev, dialog) => {
      const el = dialog.element;
      const warn = el.querySelector(".rest-warning");
      el.addEventListener("input", () => {
        const n = [...el.querySelectorAll("[data-r]")].reduce((t, i) => t + (Number(i.value) || 0), 0);
        warn.hidden = n <= count;
        warn.textContent = F("TOTT.Rest.TooManyRegain", { n: count });
        el.querySelector('button[data-action="ok"]').disabled = n > count;
      });
    },
    ok: { callback: (ev, btn) => Object.fromEntries([...btn.form.querySelectorAll("[data-r]")].map(i => [i.name.slice(2), Number(i.value) || 0])) },
    rejectClose: false
  });
  return result ?? defaults;
}

/** Long Rest (Chapter 5.12). */
export async function longRest(actor, { dialog = true, choice = null } = {}) {
  const sys = actor.system;
  const r = sys.resources;
  const C = CONFIG.TOTT;
  choice ??= dialog ? await restDialog(actor, "long") : { quality: "full", armor: "none", dice: {}, attrs: {}, meditate: false };
  if (!choice) return null;
  const { f, notes } = restFactor(actor, "long", choice);
  const lines = [...notes];
  const update = { "system.resources.hp.temp": 0 };
  if (f > 0) {
    const realMax = r.hp.realMax ?? r.hp.max;
    const conMod = sys.attributes.con.mod;
    const base = scale(Math.ceil((realMax + sys.attributes.con.score) * 0.33), f);
    lines.push(`${L("TOTT.Rest.Line.HP33")}: +${base}`);
    const hd = await spendDice(actor, choice.dice);
    let heal = base;
    if (hd.count) {
      const fromDice = scale(Math.max(0, hd.total + conMod), f);
      heal += fromDice;
      lines.push(`${L("TOTT.Resource.HitDice")} ${hd.lines.join("; ")} ${signed(conMod)} CON = +${fromDice} HP`);
    }
    update["system.resources.hp.value"] = Math.min(r.hp.max, Math.max(r.hp.value, r.hp.value + heal));
    const repair = attributeRepair(actor, choice.attrs, scale(hd.count, f));
    Object.assign(update, repair.update);
    if (repair.lines.length) lines.push(`${L("TOTT.Rest.Line.Attributes")}: ${repair.lines.join(", ")}`);
    // Unexpended Hit-Dice: rolled after spending, before regaining (not consumed).
    const unexp = r.hitDice.pools.map(p => ({ f: p.faces, n: p.total - (Number(hd.spent[p.faces]) || 0) })).filter(x => x.n > 0);
    const unexpRoll = unexp.length ? (await new TotTRoll(unexp.map(x => `${x.n}d${x.f}`).join(" + ")).evaluate()).total : 0;
    if (sys.access?.mana) {
      const gain = scale(sys.attributes.luk.score + unexpRoll, f);
      update["system.resources.mana.value"] = Math.min(r.mana.max + r.mana.burn, r.mana.value + gain);
      update["system.resources.mana.burn"] = 0;
      lines.push(`${L("TOTT.Resource.Mana")} +${gain} (LUK ${sys.attributes.luk.score} + ${L("TOTT.Rest.Unexpended")} ${unexpRoll})`);
    }
    if (sys.access?.stamina) update["system.resources.stamina.value"] = restoreTo(r.stamina.value, r.stamina.max, f);
    if (sys.access?.favor) update["system.resources.favor.value"] = restoreTo(r.favor.value, r.favor.min, f);
    if (sys.access?.spellpower) { update["system.resources.spellpower.value"] = r.spellpower.max; update["system.resources.spellpower.committed"] = 0; }
    if (choice.meditate && sys.access?.ki) { update["system.resources.ki.value"] = restoreTo(r.ki.value, r.ki.max, f); lines.push(L("TOTT.Rest.Line.Ki")); }
    update["system.resources.influence.value"] = r.influence.max;
    update["system.resources.fatigue.value"] = f >= 1 ? 0 : Math.max(0, r.fatigue.value - Math.floor(r.fatigue.value * f));
    const exhaustion = scale(Math.max(4, conMod + sys.compounds.end.mod + unexpRoll), f);
    update["system.resources.exhaustion.value"] = Math.max(0, r.exhaustion.value - exhaustion);
    lines.push(L(f >= 1 ? "TOTT.Rest.Line.FatigueGone" : "TOTT.Rest.Line.FatigueHalf"), `${L("TOTT.Resource.Exhaustion")} −${exhaustion}`);
    // Regain 1 + ½ CON Modifier Hit-Dice (minimum 1), the player choosing which.
    const regainN = scale(Math.max(1, 1 + Math.floor(conMod / 2)), f);
    const back = await chooseRegain(actor, hd.spent, regainN);
    const spent = { ...hd.spent };
    let regained = 0;
    for (const [faces, n] of Object.entries(back)) {
      const used = Number(spent[faces]) || 0;
      const k = Math.min(used, n);
      spent[faces] = used - k;
      regained += k;
    }
    update["system.resources.hitDice.spent"] = spent;
    lines.push(`${L("TOTT.Rest.Line.Regained")} ${regained} ${L("TOTT.Resource.HitDice")}${Object.entries(back).filter(([, n]) => n).map(([fc, n]) => ` (${n}d${fc})`).join("")}`);
    // Irradiated: permanent Maximum HP loss equal to the remaining stacks.
    for (const cond of C.conditionMechanics.longRestPermanentHP ?? []) {
      const stacks = actor.statuses.has(cond) ? actor.getConditionStacks(cond) : 0;
      if (stacks) { update["system.resources.hp.permLoss"] = (r.hp.permLoss || 0) + stacks; lines.push(F("TOTT.Rest.Line.PermLoss", { n: stacks, condition: C.conditions[cond].name })); }
    }
  }
  if (r.hp.temp) lines.push(L("TOTT.Rest.Line.TempHP"));
  const prepared = f > 0 ? actor.items.filter(i => i.type === "spell" && i.system.prepared) : [];
  await eatAndDrink(actor, "long", choice, update, lines);
  await actor.update(update);
  await syncNeeds(actor, choice._needs);
  if (prepared.length) await actor.updateEmbeddedDocuments("Item", prepared.map(i => ({ _id: i.id, "system.prepared": false })));
  if (f > 0) {
    await actor.resetUses(["round", "encounter", "short", "long", "day"]);
    await actor.refreshActions({ encounter: true });
  }
  return postInfoCard({ actor, title: `${L("TOTT.Rest.Long")}${choice.quality !== "full" ? ` (${L(`TOTT.Rest.Quality.${choice.quality}`)})` : ""}`, description: `<ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul>` });
}

/** Spend Hit-Dice outside a rest: choose how many of a die size, heal the total + CON Modifier once. */
export async function spendHitDiceDialog(actor, faces) {
  const pool = actor.system.resources.hitDice.pools.find(p => p.faces === Number(faces));
  if (!pool?.available) return ui.notifications.warn(L("TOTT.Warn.NoHitDice"));
  const n = await DialogV2.prompt({
    window: { title: `${F("TOTT.Roll.HitDie", { die: pool.die })}: ${actor.name}` }, position: { width: 340 },
    content: `<div class="form-group"><label>${L("TOTT.Rest.HowMany")} <small>(${pool.available} ${L("TOTT.Rest.Available")})</small></label><input type="number" name="n" value="1" min="1" max="${pool.available}" autofocus></div>`,
    ok: { label: L("TOTT.Roll.Roll"), callback: (ev, btn) => Math.clamp(Number(btn.form.elements.n.value) || 0, 0, pool.available) },
    rejectClose: false
  });
  if (!n) return null;
  const hd = await spendDice(actor, { [pool.faces]: n });
  const conMod = actor.system.attributes.con.mod;
  const heal = Math.max(0, hd.total + conMod);
  const r = actor.system.resources;
  await actor.update({ "system.resources.hitDice.spent": hd.spent, "system.resources.hp.value": Math.min(r.hp.max, Math.max(r.hp.value, r.hp.value + heal)) });
  return postInfoCard({ actor, title: F("TOTT.Roll.HitDie", { die: `${n}${pool.die}` }), description: `<p>${hd.lines.join("; ")} ${signed(conMod)} CON = <strong>+${heal} HP</strong></p>` });
}
