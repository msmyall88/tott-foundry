/**
 * Effect durations follow the calendar. Every Active Effect with a duration ends once that much world time has
 * passed since it started: seconds as they are, Rounds as 6 seconds each, Turns as the core turn time
 * (combat rounds move world time, so effects counted in Rounds end with the round that finishes them).
 * Runs for the active GM whenever world time changes; time moved backwards does not bring effects back.
 */

/** World-time length of an effect's duration in seconds, or null when it has none. */
export function effectDurationSeconds(effect) {
  const d = effect?._source?.duration ?? effect?.duration ?? {};
  const roundTime = Number(CONFIG.time?.roundTime) || 6;
  const turnTime = Number(CONFIG.time?.turnTime) || 0;
  const seconds = Number(d.seconds) || 0;
  const rounds = Number(d.rounds) || 0;
  const turns = Number(d.turns) || 0;
  const total = seconds + rounds * roundTime + turns * turnTime;
  return total > 0 ? total : null;
}

/** World time at which an effect ends, or null. */
export function effectEndTime(effect) {
  const len = effectDurationSeconds(effect);
  const start = effect?._source?.duration?.startTime ?? effect?.duration?.startTime;
  if (len === null || !Number.isFinite(Number(start)) || start === null) return null;
  return Number(start) + len;
}

/** Actors to check: world actors plus unlinked tokens on every scene. */
function* actorsToCheck() {
  for (const a of game.actors ?? []) yield a;
  for (const scene of game.scenes ?? []) {
    for (const token of scene.tokens ?? []) {
      if (!token.actorLink && token.actor) yield token.actor;
    }
  }
}

/**
 * End every actor effect whose duration has run out.
 * @param {number} worldTime
 * @returns {Promise<number>} the number of effects ended
 */
export async function expireEffects(worldTime = game.time.worldTime) {
  if (!game.users.activeGM?.isSelf) return 0;
  let ended = 0;
  for (const actor of actorsToCheck()) {
    const done = [];
    for (const effect of actor.effects ?? []) {
      if (effect.disabled) continue;
      const end = effectEndTime(effect);
      if (end !== null && worldTime >= end) done.push(effect);
    }
    if (!done.length) continue;
    const names = done.map(e => e.name);
    await actor.deleteEmbeddedDocuments("ActiveEffect", done.map(e => e.id), { tottExpired: true });
    ended += done.length;
    const owners = game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);
    await ChatMessage.create({
      speaker: { alias: game.i18n.localize("TOTT.Calendar.Title") },
      whisper: owners,
      content: `<div class="tott-calendar-card"><i class="fa-solid fa-hourglass-end note-bell"></i><div><h3>${game.i18n.localize("TOTT.Calendar.EffectsEnded")}</h3>`
        + `<p>${game.i18n.format("TOTT.Calendar.EffectsEndedText", { name: actor.name, effects: names.join(", ") })}</p></div></div>`
    });
  }
  return ended;
}

/** Effects created without a start time get the current world time (so their duration can run out). */
export function registerEffectStartTime() {
  Hooks.on("preCreateActiveEffect", (effect, data) => {
    if (!(effect.parent instanceof Actor)) return;
    if (effectDurationSeconds(effect) === null) return;
    const start = data?.duration?.startTime;
    if (start === null || start === undefined) effect.updateSource({ "duration.startTime": game.time.worldTime });
  });
}
