/**
 * Movement in combat (Chapter 15.1).
 *
 *  - Normal movement, up to the creature's highest speed each round, costs no action. Every foot a combatant's token
 *    moves (plus 5 ft for each difficult square entered) is counted in `system.movementUsed`.
 *  - When a move would go past what is left, it is stopped and the mover is asked whether to spend a Move Action to
 *    Hustle (the Hustle distance more; 1 Fatigue per 5 ft beyond normal movement) or Sprint (twice the Hustle movement
 *    for the round; 1 Fatigue per 5 ft of the whole distance). The GM can also let the move through.
 *  - Standing up from Prone spends a Move Action and the round's normal movement.
 *  - Unconscious creatures cannot move (unless an effect sets flags.tott.canMoveUnconscious).
 *  - Everything resets at the start of each round with the creature's actions.
 */
import { terrainCost } from "../canvas/terrain.mjs";

const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const setting = (key, fallback) => { try { return game.settings.get("tott", key); } catch { return fallback; } };
const allowOnce = new Set();

export function registerMovementSettings() {
  game.settings.register("tott", "trackMovement", {
    name: "TOTT.Movement.Setting.Track", hint: "TOTT.Movement.Setting.TrackHint", scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register("tott", "hustleFatigue", {
    name: "TOTT.Movement.Setting.HustleFatigue", hint: "TOTT.Movement.Setting.HustleFatigueHint", scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register("tott", "enforceMovement", {
    name: "TOTT.Movement.Setting.Enforce", hint: "TOTT.Movement.Setting.EnforceHint", scope: "world", config: true, type: Boolean, default: true
  });
}

/** Fatigue owed for the round's movement in the current mode. */
function fatigueOwed(mode, used, normal) {
  if (mode === "sprint") return Math.ceil(used / 5);
  if (mode === "hustle") return Math.ceil(Math.max(0, used - normal) / 5);
  return 0;
}

/**
 * The update that moving `ft` feet makes to a creature this round.
 * @returns {{update: object, fatigue: number, over: number}}
 */
export function movementUpdate(actor, ft) {
  const sys = actor.system;
  const mf = sys.movementFinal ?? {};
  const used = Math.max(0, (Number(sys.movementUsed) || 0) + ft);
  const mode = sys.movementMode || "";
  const update = { "system.movementUsed": used };
  const owed = fatigueOwed(mode, used, Number(mf.max) || 0);
  const paid = Math.max(0, Number(sys.hustleFatigue) || 0);
  const fatigue = ft > 0 ? Math.max(0, owed - paid) : 0;
  if (fatigue) update["system.hustleFatigue"] = owed;
  const A = Number(mf.max) || 0, H = Number(mf.hustle) || 0;
  const allowance = mode === "sprint" ? 2 * (A + H) : mode === "hustle" ? A + H : A;
  return { update, fatigue, over: Math.max(0, used - allowance) };
}

/**
 * The update for spending a Move Action to Hustle or Sprint.
 * @returns {{update: object, fatigue: number, allowance: number}|null}  null when it is not possible
 */
export function modeUpdate(actor, mode) {
  const sys = actor.system;
  const mf = sys.movementFinal ?? {};
  const moves = Math.max(0, Number(sys.actions?.move?.value) || 0);
  if (moves <= 0 || (sys.movementMode || "") === mode || sys.movementMode === "sprint") return null;
  if (mode === "hustle" && !mf.canHustle) return null;
  if (mode === "sprint" && !mf.canSprint) return null;
  const A = Number(mf.max) || 0, H = Number(mf.hustle) || 0;
  const used = Math.max(0, Number(sys.movementUsed) || 0);
  const update = {
    "system.movementMode": mode, "system.moveActionsUsed": (Number(sys.moveActionsUsed) || 0) + 1
  };
  if (setting("autoActions", true)) update["system.actions.move.value"] = moves - 1;
  const owed = fatigueOwed(mode, used, A);
  const paid = Math.max(0, Number(sys.hustleFatigue) || 0);
  const fatigue = Math.max(0, owed - paid);
  if (fatigue) update["system.hustleFatigue"] = owed;
  return { update, fatigue, allowance: mode === "sprint" ? 2 * (A + H) : A + H };
}

/** Whether this token is fighting in the running combat. */
function inCombat(tokenDoc) {
  const combat = game.combat;
  if (!combat?.started) return false;
  return combat.combatants.some(c => c.tokenId === tokenDoc.id && (!c.sceneId || c.sceneId === tokenDoc.parent?.id));
}

/** Whether this actor is fighting in the running combat. */
function actorInCombat(actor) {
  const combat = game.combat;
  return !!combat?.started && combat.combatants.some(c => c.actor === actor);
}

/** What a move costs: the distance (with Foundry's own terrain costs) plus ToTT difficult squares. */
export function moveCost(doc, movement) {
  const passed = movement?.passed ?? {};
  let base = Number(passed.cost ?? passed.distance);
  if (!Number.isFinite(base)) {
    const a = movement?.origin, b = movement?.destination;
    base = a && b ? (globalThis.canvas?.grid?.measurePath?.([a, b])?.distance ?? 0) : 0;
  }
  const waypoints = [movement?.origin, ...(passed.waypoints ?? [])];
  const terrain = terrainCost(doc, waypoints, doc.actor);
  return { base: Math.max(0, base || 0), terrain, total: Math.max(0, base || 0) + terrain };
}

/** Can this move go ahead? */
export function checkMove(doc, movement) {
  if (!setting("trackMovement", true) || !setting("enforceMovement", true)) return { ok: true };
  if (["config", "paste", "undo"].includes(movement?.method)) return { ok: true };
  if (!inCombat(doc)) return { ok: true };
  const actor = doc.actor;
  if (!actor?.isCreature || actor.type === "structure") return { ok: true };
  const mf = actor.system.movementFinal ?? {};
  const cost = moveCost(doc, movement);
  if (cost.total <= 0) return { ok: true };
  if (actor.statuses?.has("unconscious") && !actor.flags?.tott?.canMoveUnconscious) return { ok: false, reason: "unconscious", cost, mf };
  if (!(mf.max > 0)) return { ok: false, reason: "cannotMove", cost, mf };
  if ((mf.used ?? 0) + cost.total > (mf.allowance ?? mf.max)) return { ok: false, reason: "out", cost, mf };
  return { ok: true, cost };
}

/** The waypoints to repeat a stopped move. */
function repeatWaypoints(movement) {
  const pts = [...(movement?.passed?.waypoints ?? []), ...(movement?.pending?.waypoints ?? [])];
  const list = pts.length ? pts : (movement?.destination ? [movement.destination] : []);
  return list.map(w => ({ x: w.x, y: w.y, elevation: w.elevation, action: w.action, snapped: w.snapped, explicit: w.explicit, checkpoint: w.checkpoint }))
    .map(w => Object.fromEntries(Object.entries(w).filter(([, v]) => v !== undefined)));
}

async function repeatMove(doc, movement) {
  allowOnce.add(doc.id);
  try {
    const waypoints = repeatWaypoints(movement);
    if (typeof doc.move === "function" && waypoints.length) await doc.move(waypoints, { method: movement?.method ?? "api" });
    else if (waypoints.length) { const d = waypoints.at(-1); await doc.update({ x: d.x, y: d.y }); }
  } finally { setTimeout(() => allowOnce.delete(doc.id), 1000); }
}

/** Ask what to do about a move that was stopped. */
async function promptMove(doc, movement, check) {
  const actor = doc.actor;
  const { mf, cost } = check;
  const name = doc.name;
  const DialogV2 = foundry.applications.api.DialogV2;
  const buttons = [];
  let content;
  if (check.reason === "unconscious" || check.reason === "cannotMove") {
    content = `<p>${F(check.reason === "unconscious" ? "TOTT.Movement.Unconscious" : "TOTT.Movement.CannotMove", { name })}</p>`;
  } else {
    const moves = Math.max(0, Number(actor.system.actions?.move?.value) || 0);
    content = `<p>${F("TOTT.Movement.OutOfMovement", { name, left: mf.remaining ?? 0, used: mf.used ?? 0, allowance: mf.allowance ?? mf.max, cost: cost.total })}</p>`;
    if (cost.terrain) content += `<p class="hint">${F("TOTT.Movement.TerrainCost", { ft: cost.terrain })}</p>`;
    if (moves > 0) {
      if (!mf.mode && mf.canHustle) buttons.push({ action: "hustle", icon: "fa-solid fa-person-running", label: F("TOTT.Movement.HustleButton", { ft: mf.hustle }) });
      if (mf.mode !== "sprint" && mf.canSprint) buttons.push({ action: "sprint", icon: "fa-solid fa-wind", label: F("TOTT.Movement.SprintButton", { ft: mf.sprint }) });
      content += `<p class="hint">${L("TOTT.Movement.ModeHint")}</p>`;
    } else content += `<p class="hint">${L("TOTT.Movement.NoMoveAction")}</p>`;
  }
  if (game.user.isGM) buttons.push({ action: "anyway", icon: "fa-solid fa-person-walking-arrow-right", label: L("TOTT.Movement.MoveAnyway") });
  buttons.push({ action: "cancel", icon: "fa-solid fa-xmark", label: L("Cancel"), default: true });
  const choice = await DialogV2.wait({
    window: { title: F("TOTT.Movement.Title", { name }), icon: "fa-solid fa-shoe-prints" }, content, buttons, rejectClose: false
  });
  if (!choice || choice === "cancel") return;
  if (choice === "anyway") return repeatMove(doc, movement);
  const res = modeUpdate(actor, choice);
  if (!res) return;
  await actor.update(res.update);
  if (res.fatigue && setting("hustleFatigue", true)) {
    await actor.applyDamage(res.fatigue, "fatigue", { ignoreDefenses: true, source: L(choice === "sprint" ? "TOTT.Movement.Sprint" : "TOTT.Movement.Hustle") });
  }
  if ((actor.system.movementUsed || 0) + cost.total > res.allowance) {
    return ui.notifications?.warn(F("TOTT.Movement.StillTooFar", { name, left: Math.max(0, res.allowance - (actor.system.movementUsed || 0)) }));
  }
  return repeatMove(doc, movement);
}

/** Add `ft` feet of movement to the token's creature (negative to take movement back). */
export async function trackMovement(tokenDoc, ft) {
  if (!ft || !setting("trackMovement", true) || !inCombat(tokenDoc)) return;
  const actor = tokenDoc.actor;
  if (!actor?.isCreature || actor.type === "structure" || !actor.isOwner) return;
  if (ft < 0) return actor.update({ "system.movementUsed": Math.max(0, (Number(actor.system.movementUsed) || 0) + ft) });
  const res = movementUpdate(actor, ft);
  await actor.update(res.update);
  if (res.fatigue && setting("hustleFatigue", true)) {
    const src = L(actor.system.movementMode === "sprint" ? "TOTT.Movement.Sprint" : "TOTT.Movement.Hustle");
    await actor.applyDamage(res.fatigue, "fatigue", { ignoreDefenses: true, source: src });
  }
  if (res.over) ui.notifications?.warn(F("TOTT.Movement.OverLimit", { name: tokenDoc.name, ft: res.over }));
}

export function registerMovementTracking() {
  // Stop moves that go past the round's movement (Foundry 13+ movement API).
  Hooks.on("preMoveToken", (doc, movement) => {
    if (allowOnce.has(doc.id)) return;
    let check;
    try { check = checkMove(doc, movement); } catch (err) { console.error("ToTT | movement check", err); return; }
    if (check.ok) return;
    promptMove(doc, movement, check).catch(err => console.error("ToTT | movement prompt", err));
    return false;
  });
  // Count what each move cost.
  Hooks.on("moveToken", (doc, movement, operation, user) => {
    const mover = user ?? movement?.user;
    if (mover && mover.id !== game.user.id) return;
    if (!mover && !game.users?.activeGM?.isSelf) return;
    if (["config", "paste"].includes(movement?.method)) return;
    const { total } = moveCost(doc, movement);
    if (!Number.isFinite(total) || total <= 0) return;
    trackMovement(doc, movement.method === "undo" ? -total : total).catch(err => console.error("ToTT | movement", err));
  });

  // Standing up from Prone spends a Move Action and the round's normal movement.
  Hooks.on("preDeleteActiveEffect", (effect, options, userId) => {
    if (userId !== game.user.id || options.tottNoStandCost || !effect.statuses?.has?.("prone")) return;
    const actor = effect.parent;
    if (!actor?.isCreature || !actorInCombat(actor) || !setting("autoActions", true) || game.user.isGM) return;
    if ((Number(actor.system.actions?.move?.value) || 0) <= 0) {
      ui.notifications?.warn(F("TOTT.Movement.StandNeedsMove", { name: actor.name }));
      return false;
    }
  });
  Hooks.on("deleteActiveEffect", (effect, options, userId) => {
    if (userId !== game.user.id || options.tottNoStandCost || !effect.statuses?.has?.("prone")) return;
    const actor = effect.parent;
    if (!actor?.isCreature || !actorInCombat(actor) || !setting("trackMovement", true)) return;
    const sys = actor.system;
    const update = { "system.movementUsed": Math.max(Number(sys.movementUsed) || 0, Number(sys.movementFinal?.max) || 0) };
    if (setting("autoActions", true)) update["system.actions.move.value"] = Math.max(0, (Number(sys.actions?.move?.value) || 0) - 1);
    actor.update(update).then(() => ui.notifications?.info(F("TOTT.Movement.Stood", { name: actor.name })));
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
