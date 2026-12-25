/**
 * System socket: lets players request GM-authorised operations (applying damage to actors they do not own,
 * recording receipts on chat messages they did not author, toggling conditions on targets).
 */
const CHANNEL = "system.tott";
const pending = new Map();

export function registerSocket() {
  game.socket.on(CHANNEL, onMessage);
}

const isResponsibleGM = () => game.users.activeGM?.isSelf ?? game.user.isGM;

async function onMessage(msg) {
  if (msg?.type === "response") {
    const p = pending.get(msg.requestId);
    if (p && msg.userId === game.user.id) { pending.delete(msg.requestId); p(msg.result); }
    return;
  }
  // The built-in Dice So Nice shares this channel: only ToTT requests are ours.
  if (msg?.type !== "request" || !msg.requestId) return;
  if (!isResponsibleGM()) return;
  let result = null;
  try {
    const handler = HANDLERS[msg.action];
    if (handler) result = await handler(msg.payload ?? {}, game.users.get(msg.userId));
  } catch (err) {
    console.error("ToTT | socket handler failed", err);
    result = { error: String(err.message ?? err) };
  }
  game.socket.emit(CHANNEL, { type: "response", requestId: msg.requestId, userId: msg.userId, result });
}

/**
 * Run an action as the GM. If the current user is the responsible GM it runs locally.
 * @returns {Promise<any>}
 */
export function requestGM(action, payload = {}) {
  if (isResponsibleGM()) return HANDLERS[action]?.(payload, game.user);
  if (!game.users.activeGM) {
    ui.notifications.warn(game.i18n.localize("TOTT.Warn.NoGM"));
    return Promise.resolve(null);
  }
  const requestId = foundry.utils.randomID();
  return new Promise(resolve => {
    pending.set(requestId, resolve);
    game.socket.emit(CHANNEL, { type: "request", action, payload, requestId, userId: game.user.id });
    setTimeout(() => { if (pending.has(requestId)) { pending.delete(requestId); resolve(null); } }, 15000);
  });
}

const HANDLERS = {
  async applyDamage({ actorUuid, parts, opts, messageId, key }) {
    const { applyDamageFromCard } = await import("../chat/cards.mjs");
    return applyDamageFromCard({ actorUuid, parts, opts, messageId, key, asGM: true });
  },
  async recordReceipt({ messageId, key, receipt }) {
    const message = game.messages.get(messageId);
    if (!message) return null;
    await message.setFlag("tott", `receipts.${key}`, receipt);
    return true;
  },
  async toggleStatus({ actorUuid, status, active }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return null;
    await actor.toggleStatusEffect(status, { active });
    return true;
  },
  async updateMessage({ messageId, update }) {
    const message = game.messages.get(messageId);
    if (!message) return null;
    await message.update(update);
    return true;
  }
};
