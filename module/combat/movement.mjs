/**
 * Movement tracking in combat (Chapter 15.1).
 *
 * While a combat is running, every foot a combatant's token moves is added to `system.movementUsed` for the round.
 * Each Move Action gives one allowance equal to the creature's highest speed: when movement runs past the allowance
 * already paid for, another Move Action is spent automatically (if "Track Action Economy" is on). Once no Move
 * Action is left, further movement is a Hustle: up to the Hustle distance (DEX score rounded down to 5 ft), costing
 * 1 Fatigue Damage per 5 ft. Movement beyond that is flagged to the mover but not blocked (the GM has the last word).
 *
 * Everything resets at the start of each round with the creature's actions.
 */

const F = (k, d) => game.i18n.format(k, d);
const setting = (key, fallback) => { try { return game.settings.get("tott", key); } catch { return fallback; } };

export function registerMovementSettings() {
  game.settings.register("tott", "trackMovement", {
    name: "TOTT.Movement.Setting.Track", hint: "TOTT.Movement.Setting.TrackHint", scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register("tott", "hustleFatigue", {
    name: "TOTT.Movement.Setting.HustleFatigue", hint: "TOTT.Movement.Setting.HustleFatigueHint", scope: "world", config: true, type: Boolean, default: true
  });
}

/**
 * The update that moving `ft` feet makes to a creature this round.
 * @returns {{update: object, fatigue: number, over: number, actionsSpent: number, hustle: number}}
 */
export function movementUpdate(actor, ft, { spendActions = true } = {}) {
  const sys = actor.system;
  const mf = sys.movementFinal ?? {};
  const A = Number(mf.max) || 0;
  const H = Number(mf.hustle) || 0;
  const used = Math.max(0, (Number(sys.movementUsed) || 0) + ft);
  let spent = Math.max(0, Number(sys.moveActionsUsed) || 0);
  let avail = Math.max(0, Number(sys.actions?.move?.value) || 0);
  const startAvail = avail;
  // Spend Move Actions only while movement runs past what has been paid for (the first step spends the first one).
  if (ft > 0 && A > 0) while (used > spent * A && avail > 0) { spent++; avail--; }
  const update = { "system.movementUsed": used, "system.moveActionsUsed": spent };
  if (spendActions && avail !== startAvail) update["system.actions.move.value"] = avail;
  const allowance = spent * A;
  const canHustle = H > 0 && spent > 0;
  const hustle = canHustle ? Math.clamp(used - allowance, 0, H) : 0;
  const owed = Math.ceil(hustle / 5);
  const paid = Math.max(0, Number(sys.hustleFatigue) || 0);
  const fatigue = ft > 0 ? Math.max(0, owed - paid) : 0;
  if (fatigue) update["system.hustleFatigue"] = owed;
  const over = Math.max(0, used - allowance - (canHustle ? H : 0));
  return { update, fatigue, over, actionsSpent: startAvail - avail, hustle };
}

/** Whether this token is fighting in the running combat. */
function inCombat(tokenDoc) {
  const combat = game.combat;
  if (!combat?.started) return false;
  return combat.combatants.some(c => c.tokenId === tokenDoc.id && (!c.sceneId || c.sceneId === tokenDoc.parent?.id));
}

/** Add `ft` feet of movement to the token's creature (negative to take movement back). */
export async function trackMovement(tokenDoc, ft) {
  if (!ft || !setting("trackMovement", true) || !inCombat(tokenDoc)) return;
  const actor = tokenDoc.actor;
  if (!actor?.isCreature || actor.type === "structure" || !actor.isOwner) return;
  if (ft < 0) return actor.update({ "system.movementUsed": Math.max(0, (Number(actor.system.movementUsed) || 0) + ft) });
  const res = movementUpdate(actor, ft, { spendActions: setting("autoActions", true) });
  await actor.update(res.update);
  if (res.fatigue && setting("hustleFatigue", true)) {
    await actor.applyDamage(res.fatigue, "fatigue", { ignoreDefenses: true, source: game.i18n.localize("TOTT.Movement.Hustle") });
  }
  if (res.over) ui.notifications?.warn(F("TOTT.Movement.OverLimit", { name: tokenDoc.name, ft: res.over }));
}

export function registerMovementTracking() {
  // Foundry 13+: the token movement API reports what each move cost (difficult terrain included).
  Hooks.on("moveToken", (doc, movement, operation, user) => {
    const mover = user ?? movement?.user;
    if (mover && mover.id !== game.user.id) return;
    if (!mover && !game.users?.activeGM?.isSelf) return;
    if (["config", "paste"].includes(movement?.method)) return;
    const passed = movement?.passed ?? {};
    const ft = Number(passed.cost ?? passed.distance) || 0;
    if (!Number.isFinite(ft) || ft <= 0) return;
    trackMovement(doc, movement.method === "undo" ? -ft : ft).catch(err => console.error("ToTT | movement", err));
  });
  // Older cores: measure the straight path between the old and new position.
  if ((game.release?.generation ?? 13) >= 13) return;
  const from = new Map();
  Hooks.on("preUpdateToken", (doc, change, options, userId) => {
    if (userId === game.user.id && ("x" in change || "y" in change)) from.set(doc.id, { x: doc.x, y: doc.y });
  });
  Hooks.on("updateToken", (doc, change, options, userId) => {
    const a = from.get(doc.id);
    from.delete(doc.id);
    if (!a || userId !== game.user.id || options.teleport) return;
    const b = { x: doc.x, y: doc.y };
    const d = canvas.grid?.measurePath?.([a, b])?.distance ?? 0;
    if (d > 0) trackMovement(doc, Math.round(d)).catch(err => console.error("ToTT | movement", err));
  });
}
