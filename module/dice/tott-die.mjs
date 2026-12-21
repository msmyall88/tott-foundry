/**
 * ToTT Die: core Foundry Die extended with the ToTT evaluation modifiers.
 *   pY   Protection — every die showing Y or less contributes 0 (natural result kept for display/crit purposes).
 *   tY   Doubt      — every die showing Y or more contributes 0.
 *   tkY  Take       — the die is set to Y instead of being rolled; flagged as not natural (cannot crit).
 *   crsY Critical success threshold annotation (natural ≥ Y).
 *   crfY Critical failure threshold annotation (natural ≤ Y).
 */
export default class TotTDie extends foundry.dice.terms.Die {
  static MODIFIERS = {
    ...foundry.dice.terms.Die.MODIFIERS,
    p: "protect",
    t: "doubt",
    tk: "takeNumber",
    crs: "critSuccessThreshold",
    crf: "critFailureThreshold"
  };

  /**
   * Take Number. The compiler always places tk first, so the results are replaced before any other modifier runs.
   * Taken results are flagged as not natural so they can never trigger a critical.
   */
  takeNumber(modifier) {
    const m = /^tk(\d+)$/i.exec(modifier);
    if (!m) return false;
    const value = Math.max(1, Math.min(Number(m[1]), this.faces));
    this.options.taken = value;
    for (const r of this.results) { r.result = value; r.taken = true; }
  }

  protect(modifier) {
    const m = /^p(\d+)$/i.exec(modifier);
    if (!m) return false;
    const y = Number(m[1]);
    this.options.protection = y;
    for (const r of this.results) {
      if (!r.active) continue;
      if (r.result <= y) { r.count = 0; r.protected = true; }
    }
  }

  doubt(modifier) {
    const m = /^t(\d+)$/i.exec(modifier);
    if (!m) return false;
    const y = Number(m[1]);
    this.options.doubt = y;
    for (const r of this.results) {
      if (!r.active) continue;
      if (r.result >= y) { r.count = 0; r.doubted = true; }
    }
  }

  critSuccessThreshold(modifier) {
    const m = /^crs(\d+)$/i.exec(modifier);
    if (!m) return false;
    this.options.critSuccess = Number(m[1]);
  }

  critFailureThreshold(modifier) {
    const m = /^crf(\d+)$/i.exec(modifier);
    if (!m) return false;
    this.options.critFailure = Number(m[1]);
  }

  /** Extra CSS for the dice tooltip. */
  getResultCSS(result) {
    const css = super.getResultCSS(result);
    if (result.protected) css.push("tott-protected");
    if (result.doubted) css.push("tott-doubted");
    if (result.taken) css.push("tott-taken");
    return css;
  }

  /** Active results that were not taken (natural rolls). */
  get naturalResults() {
    return this.results.filter(r => r.active && !r.taken).map(r => r.result);
  }
}
