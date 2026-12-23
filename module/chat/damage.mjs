/**
 * ToTT damage application (Chapter 5 / 14).
 * Damage is calculated per recipient at application time using that recipient's DP and DR.
 *
 * A damage part (stored in chat-message flags):
 *   { type, label, formula, total, dice: [{ result, counted, active }] }
 */

/** DR value → multiplier using ToTT thresholds (fractional values combine before thresholding). */
export function drMultiplier(dr) {
  if (dr >= 2) return 0;
  if (dr >= 1) return 0.5;
  if (dr <= -2) return 3;
  if (dr <= -1) return 2;
  return 1;
}

/** Serialize the dice of an evaluated roll into a damage part. */
export function rollToPart(roll, { type = "untyped", label = "" } = {}) {
  const dice = [];
  for (const d of roll.dice) for (const r of d.results) dice.push({ result: r.result, counted: r.active ? (r.count ?? r.result) : 0, active: !!r.active });
  return { type, label, formula: roll.formula, total: roll.total, dice };
}

/**
 * Calculate the damage an actor takes from a set of parts.
 * @param {Actor} actor
 * @param {object[]} parts
 * @param {object} opts
 * @param {number} [opts.multiplier=1]   0.5 for glancing blows / half on save, 2 for double
 * @param {boolean} [opts.raw=false]     ignore DP and DR (GM only)
 * @param {boolean} [opts.penetration=false]  Penetration keyword: DR halved
 * @param {boolean} [opts.nonLethal=false]    all damage goes to the fatigue pool
 * @param {boolean} [opts.hit=true]      "minimum 1 damage after DP on a hit"
 * @returns {{hp:number, fatigue:number, exhaustion:number, healing:number, temp:number, lines:object[]}}
 */
export function calculateDamage(actor, parts, opts = {}) {
  const C = CONFIG.TOTT;
  const def = actor.system.defenses ?? {};
  const mult = opts.multiplier ?? 1;
  if (opts.ignoreDefenses) opts = { ...opts, raw: true, hit: false };
  const statuses = actor.statuses ?? new Set();
  const result = { hp: 0, fatigue: 0, exhaustion: 0, healing: 0, temp: 0, lines: [] };
  let anyHpDamage = false;
  let immuneAll = true;
  // Damage from a spell: its school and domain add their magic resistance step and Damage Protection.
  const magic = { dr: 0, dp: 0, notes: [] };
  for (const [kind, key] of [["school", opts.school], ["domain", opts.domain]]) {
    const k = String(key ?? "").trim().toLowerCase();
    const e = k ? def.magicFinal?.[kind]?.[k] : null;
    if (!e) continue;
    magic.dr += e.dr || 0;
    magic.dp += e.dp || 0;
    magic.notes.push(`${kind === "school" ? (C.spellSchools[k]?.label ?? k) : (C.spellDomains?.[k] ?? k)}: ${[e.dr ? C.drStates[String(e.dr)] : null, e.dp ? `DP ${e.dp}` : null].filter(Boolean).join(", ")}`);
  }

  for (const part of parts) {
    const type = part.type || "untyped";
    const cfg = C.damageTypes[type] ?? {};
    const line = { type, label: cfg.label ?? type, base: part.total, dp: 0, dr: 0, drState: "Normal", amount: 0 };
    if (cfg.healing) {
      line.amount = Math.floor(part.total * (opts.raw ? 1 : mult));
      if (type === "temphp") result.temp += line.amount; else result.healing += line.amount;
      result.lines.push(line);
      continue;
    }
    let amount = part.total;
    if (!opts.raw) {
      // Damage Protection: each individual die ≤ DP contributes 0.
      const dp = Number(def.dpFinal?.[type] ?? def.dp?.value ?? 0) + magic.dp;
      if (dp > 0) {
        const reduction = (part.dice ?? []).reduce((t, d) => t + ((d.active && d.result <= dp) ? d.counted : 0), 0);
        line.dp = reduction;
        amount = Math.max(0, amount - reduction);
      }
      // Damage Resistance thresholds.
      let dr = Math.clamp(Number(def.drFinal?.[type] ?? 0) + magic.dr, -2, 2);
      if (opts.penetration && dr > 0) dr = dr / 2;
      line.dr = dr;
      line.drState = C.drStates[String(Math.trunc(Math.max(-2, Math.min(2, dr))))] ?? "Normal";
      const m = drMultiplier(dr);
      if (m !== 0) immuneAll = false;
      amount = Math.floor(amount * m * mult);
    } else {
      immuneAll = false;
      amount = Math.floor(amount * mult);
    }
    line.amount = amount;
    const pool = opts.nonLethal ? "fatigue" : (cfg.pool ?? "hp");
    result[pool] += amount;
    if (pool === "hp") anyHpDamage = true;
    result.lines.push(line);
  }

  // Condition effects (Chapter 21.1).
  const CM = C.conditionMechanics;
  const notes = result.notes = [];
  if (!opts.raw && magic.notes.length) notes.push(...magic.notes);
  if (result.healing && CM.halfHealing.some(c => statuses.has(c))) {
    result.healing = Math.floor(result.healing / 2);
    notes.push(`${CM.halfHealing.filter(c => statuses.has(c)).map(c => C.conditions[c].name).join(", ")}: half healing`);
  }
  if (result.healing && statuses.has("irradiated") && actor.getConditionStacks) {
    const stacks = actor.getConditionStacks("irradiated");
    const absorbed = Math.min(stacks, result.healing);
    if (absorbed) { result.healing -= absorbed; result.irradiatedAbsorbed = absorbed; notes.push(`Irradiated: ${absorbed} healing absorbed (stacks removed)`); }
  }
  if (!opts.raw && result.hp > 0 && statuses.has("burned") && actor.getConditionStacks) {
    const stacks = actor.getConditionStacks("burned");
    if (stacks) { result.hp += stacks; notes.push(`Burned: +${stacks} damage`); }
  }
  for (const [cond, extra] of Object.entries(CM.extraFatigue ?? {})) {
    if (!statuses.has(cond)) continue;
    if (result.fatigue > 0) { result.fatigue += extra; notes.push(`${C.conditions[cond].name}: +${extra} Fatigue`); }
    if (result.exhaustion > 0) { result.exhaustion += extra; notes.push(`${C.conditions[cond].name}: +${extra} Exhaustion`); }
  }

  // Minimum 1 damage on a hit, unless every part was negated by immunity.
  const damaging = parts.some(p => !C.damageTypes[p.type]?.healing && p.total > 0);
  if (damaging && (opts.hit ?? true) && !opts.raw && !immuneAll && (result.hp + result.fatigue + result.exhaustion) < 1 && mult >= 1) {
    if (anyHpDamage || !(result.fatigue || result.exhaustion)) result[opts.nonLethal ? "fatigue" : "hp"] = 1;
  }
  return result;
}

/**
 * Apply calculated damage/healing to an actor. Returns an undo receipt.
 * Requires permission to update the actor (use the socket otherwise).
 */
export async function applyCalculated(actor, calc, { source = "" } = {}) {
  const res = actor.system.resources;
  const before = { hp: res.hp.value, temp: res.hp.temp, fatigue: res.fatigue.value, exhaustion: res.exhaustion.value, dyingRounds: res.hp.dyingRounds };
  let hp = res.hp.value;
  let temp = res.hp.temp;
  const conScore = actor.system.attributes?.con?.score ?? 10;

  // Temporary HP (max = Con score) – does not stack, take the higher.
  if (calc.temp) temp = Math.min(conScore, Math.max(temp, calc.temp));

  // Damage: temp HP absorbs first.
  let dmg = calc.hp;
  if (dmg > 0 && temp > 0) {
    const absorbed = Math.min(temp, dmg);
    temp -= absorbed;
    dmg -= absorbed;
  }
  hp -= dmg;

  // Healing. Healing a dying creature to exactly 0 stabilises it.
  if (calc.healing) hp = Math.min(res.hp.max, hp + calc.healing);

  const update = {
    "system.resources.hp.value": hp,
    "system.resources.hp.temp": temp,
    "system.resources.fatigue.value": Math.max(0, res.fatigue.value + calc.fatigue),
    "system.resources.exhaustion.value": Math.max(0, res.exhaustion.value + calc.exhaustion)
  };
  if (hp >= 0) update["system.resources.hp.dyingRounds"] = 0;
  await actor.update(update, { tottDamage: true });
  if (calc.irradiatedAbsorbed && actor.setConditionStacks) await actor.setConditionStacks("irradiated", actor.getConditionStacks("irradiated") - calc.irradiatedAbsorbed);
  if (actor.updateHealthStatuses) await actor.updateHealthStatuses();

  const after = { hp, temp, fatigue: update["system.resources.fatigue.value"], exhaustion: update["system.resources.exhaustion.value"] };
  return { actorUuid: actor.uuid, actorName: actor.name, before, after, calc, source, time: Date.now() };
}

/** Revert an applied receipt. */
export async function undoReceipt(receipt) {
  const actor = await fromUuid(receipt.actorUuid);
  if (!actor) return false;
  const b = receipt.before;
  await actor.update({
    "system.resources.hp.value": b.hp, "system.resources.hp.temp": b.temp,
    "system.resources.fatigue.value": b.fatigue, "system.resources.exhaustion.value": b.exhaustion,
    "system.resources.hp.dyingRounds": b.dyingRounds ?? 0
  }, { tottDamage: true });
  if (actor.updateHealthStatuses) await actor.updateHealthStatuses();
  return true;
}

/** Human-readable summary of a calculation for notifications / the damage receipt. */
export function describeCalc(actor, calc) {
  const bits = [];
  if (calc.hp) bits.push(`${calc.hp} damage`);
  if (calc.fatigue) bits.push(`${calc.fatigue} fatigue`);
  if (calc.exhaustion) bits.push(`${calc.exhaustion} exhaustion`);
  if (calc.healing) bits.push(`${calc.healing} healing`);
  if (calc.temp) bits.push(`${calc.temp} temp HP`);
  const detail = calc.lines.filter(l => l.dp || (l.dr && l.drState !== "Normal")).map(l => `${l.label}: ${l.dp ? `DP −${l.dp}` : ""}${l.dr ? ` ${l.drState}` : ""}`.trim());
  return `${actor.name}: ${bits.join(", ") || "no effect"}${detail.length ? ` (${detail.join("; ")})` : ""}`;
}
