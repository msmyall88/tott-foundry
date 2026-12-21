import { compileFormula } from "./compiler.mjs";

/**
 * ToTT Roll.
 * - Resolves @data, then compiles ToTT notation (advantage, upgrades, "vs" instructions) into a Foundry formula.
 * - After evaluation determines natural result, criticals (with Critical Protection) and the resolution outcome.
 *
 * Options understood:
 *   rollType        attribute|save|rollUnder|skill|attack|damage|healing|initiative|hitDie|cover|mac|success|generic
 *   critSuccess     lowest natural d20 that crits (default 20)
 *   critFailure     highest natural d20 that fumbles (default 1)
 *   critProtection  target's CP (removes the lowest values of the crit range; natural 20 always crits)
 *   dac             target's Dodge AC (natural roll ≤ DAC always misses)
 *   resolution      {type, target}
 *   autoSuccess / autoFailure  (immunity / vulnerability)
 *   damageType, damageTypes, penetration, nonLethal  (damage rolls)
 */
export default class TotTRoll extends foundry.dice.Roll {
  constructor(formula, data = {}, options = {}) {
    const prepared = TotTRoll.prepareFormula(formula, data, options);
    super(prepared.formula, data, prepared.options);
  }

  /** Resolve data references and compile ToTT notation. Idempotent on already-compiled formulas. */
  static prepareFormula(formula, data = {}, options = {}) {
    let text = String(formula ?? "0");
    if (text.includes("@")) text = foundry.dice.Roll.replaceFormulaData(text, data, { missing: "0", warn: false });
    const compiled = compileFormula(text, { allowExtremeAdvantage: options.allowExtremeAdvantage });
    const opts = foundry.utils.deepClone(options);
    if (compiled.resolution && !opts.resolution) opts.resolution = compiled.resolution;
    if (compiled.notes.length) opts.compileNotes = [...(opts.compileNotes ?? []), ...compiled.notes];
    if (compiled.errors.length) opts.compileErrors = compiled.errors;
    if (opts.originalFormula === undefined) opts.originalFormula = String(formula ?? "");
    return { formula: compiled.formula || "0", options: opts };
  }

  /** Validate a formula without evaluating it. */
  static validateToTT(formula, data = {}) {
    let text = String(formula ?? "");
    if (text.includes("@")) text = foundry.dice.Roll.replaceFormulaData(text, data, { missing: "0", warn: false });
    const compiled = compileFormula(text);
    if (!compiled.errors.length && !foundry.dice.Roll.validate(compiled.formula)) compiled.errors.push(`"${compiled.formula}" is not a valid formula.`);
    return compiled;
  }

  /* -------------------------------------------- */

  async evaluate(options = {}) {
    if (this.options.compileErrors?.length) {
      for (const e of this.options.compileErrors) ui.notifications?.warn(e);
    }
    await super.evaluate(options);
    this._resolveToTT();
    return this;
  }

  evaluateSync(options = {}) {
    super.evaluateSync(options);
    this._resolveToTT();
    return this;
  }

  /* -------------------------------------------- */

  /** The primary d20 (first d20 term), if any. */
  get d20() {
    return this.dice.find(d => d.faces === 20) ?? null;
  }

  /** The natural result of the primary d20 (active kept die), null if taken or absent. */
  get natural() {
    const d = this.d20;
    if (!d?._evaluated && !this._evaluated) return null;
    const r = d?.results.find(x => x.active);
    if (!r || r.taken) return null;
    return r.result;
  }

  get isTaken() {
    return this.dice.some(d => d.results.some(r => r.taken));
  }

  get isCritical() { return this.options.outcome?.critical === true; }
  get isFumble() { return this.options.outcome?.fumble === true; }
  get outcome() { return this.options.outcome ?? null; }

  /** Total of a damage roll after the target's per-die Damage Protection. */
  totalAfterProtection(dp = 0) {
    if (!dp || !this._evaluated) return this.total;
    let reduction = 0;
    for (const die of this.dice) {
      for (const r of die.results) {
        if (!r.active || r.protected || r.doubted) continue;
        const counted = r.count ?? r.result;
        if (r.result <= dp) reduction += counted;
      }
    }
    return Math.max(0, this.total - reduction);
  }

  /* -------------------------------------------- */

  _resolveToTT() {
    const o = this.options;
    const out = { natural: this.natural, taken: this.isTaken, critical: false, fumble: false, result: null, label: null };
    const d20 = this.d20;
    if (d20 && out.natural !== null) {
      const cs = Number(d20.options.critSuccess ?? o.critSuccess ?? 20);
      const cf = Number(d20.options.critFailure ?? o.critFailure ?? 1);
      const cp = Number(o.critProtection ?? 0);
      const effective = cs + Math.max(0, cp);
      out.critRange = cs;
      out.critical = (out.natural === 20) || (out.natural >= cs && out.natural >= effective && out.natural <= 20);
      out.critProtected = !out.critical && out.natural >= cs;
      out.fumble = out.natural <= cf;
      // Roll Under checks invert the extremes: a natural 1 is the critical success, a natural 20 the fumble.
      if (o.resolution?.type === "under") {
        out.critical = out.natural === 1;
        out.fumble = out.natural === 20;
        out.critProtected = false;
      }
    }
    const res = o.resolution;
    if (res && Number.isFinite(Number(res.target))) {
      const target = Number(res.target);
      const total = this.total;
      out.target = target;
      switch (res.type) {
        case "dc": case "save": case "skill": case "opposed":
          if (o.autoSuccess) out.result = "success";
          else if (o.autoFailure) out.result = "failure";
          else out.result = total >= target ? "success" : "failure";
          break;
        case "under": {
          const nat = d20?.results.find(r => r.active)?.result ?? total;
          out.result = out.critical ? "success" : out.fumble ? "failure" : (nat < target ? "success" : "failure");
          break;
        }
        case "ac": {
          const dac = Number(o.dac ?? 0);
          if (out.natural !== null && dac && out.natural <= dac && !out.critical) out.result = "dodge";
          else if (out.fumble) out.result = "miss";
          else if (out.critical) out.result = "critical";
          else if (total > target) out.result = "hit";
          else if (total === target) out.result = "glancing";
          else out.result = "miss";
          break;
        }
        case "cover": case "mac":
          out.result = total > target ? "success" : "failure";
          break;
      }
      out.label = TotTRoll.outcomeLabel(out.result);
    }
    o.outcome = out;
    return out;
  }

  static outcomeLabel(result) {
    const key = { success: "Success", failure: "Failure", hit: "Hit", miss: "Miss", glancing: "Glancing", critical: "CriticalHit", dodge: "Dodged" }[result];
    return key ? game.i18n.localize(`TOTT.Outcome.${key}`) : null;
  }

  /** Plain-data dice breakdown for chat cards. */
  get breakdown() {
    return this.dice.map(d => ({
      formula: d.expression ?? `${d.number}d${d.faces}`,
      faces: d.faces,
      total: d.total,
      results: d.results.map(r => ({
        result: r.result,
        css: d.getResultCSS(r).filter(Boolean).join(" "),
        counted: r.active ? (r.count ?? r.result) : null
      }))
    }));
  }
}
