/**
 * ToTT chat cards: rendering, interactive buttons and per-recipient damage application.
 */
import { calculateDamage, applyCalculated, undoReceipt, describeCalc } from "./damage.mjs";
import { requestGM } from "../helpers/socket.mjs";

const TEMPLATE = "systems/tott/templates/chat/roll-card.hbs";

/* -------------------------------------------- */
/*  Card Creation                               */
/* -------------------------------------------- */

/** Evaluate an attack roll against one target actor. */
export function attackOutcome(roll, tActor, acKey = "gac") {
  const def = tActor.system.defenses ?? {};
  const statuses = tActor.statuses ?? new Set();
  if (CONFIG.TOTT.conditionMechanics.flatAC.some(s => statuses.has(s))) acKey = "fac";
  const ac = Number(def[acKey]?.value ?? def.gac?.value ?? 10);
  const dac = Number(def.dac?.value ?? 0);
  const cp = Number(def.cp?.value ?? 0);
  const nat = roll.natural;
  const total = roll.total;
  const cs = Number(roll.d20?.options.critSuccess ?? roll.options.critSuccess ?? 20);
  const cf = Number(roll.d20?.options.critFailure ?? roll.options.critFailure ?? 1);
  const critical = nat === 20 || (nat !== null && nat >= cs && nat >= cs + cp);
  const fumble = nat !== null && nat <= cf;
  let result;
  if (fumble) result = "miss";
  else if (nat !== null && nat <= dac && !critical) result = "dodge";
  else if (critical) result = "critical";
  else if (total > ac) result = "hit";
  else if (total === ac) result = "glancing";
  else result = "miss";
  return { result, ac, acKey, dac, cp, critProtected: nat !== null && nat >= cs && !critical, label: game.i18n.localize(`TOTT.Outcome.${{ hit: "Hit", miss: "Miss", glancing: "Glancing", critical: "CriticalHit", dodge: "Dodged" }[result]}`) };
}

/** Collect target info for a card. */
export function currentTargets() {
  return Array.from(game.user.targets).map(t => t.actor ? { uuid: t.actor.uuid, tokenUuid: t.document.uuid, name: t.name, img: t.document.texture?.src ?? t.actor.img } : null).filter(Boolean);
}

async function rollContext(roll) {
  const o = roll.outcome ?? {};
  return {
    formula: roll.formula,
    total: Number.isInteger(roll.total) ? roll.total : Math.round(roll.total * 100) / 100,
    tooltip: await roll.getTooltip(),
    natural: o.natural,
    critical: o.critical,
    fumble: o.fumble,
    taken: o.taken,
    critProtected: o.critProtected,
    outcome: o.result,
    outcomeLabel: o.label,
    target: o.target,
    notes: roll.options.compileNotes ?? [],
    label: roll.options.label ?? "",
    damageType: roll.options.damageType ? (CONFIG.TOTT.damageTypes[roll.options.damageType]?.label ?? roll.options.damageType) : null
  };
}

/** Build the HTML content of a card from its flags and rolls. */
export async function renderCardContent(data) {
  return foundry.applications.handlebars.renderTemplate(TEMPLATE, data);
}

/**
 * Post a roll card to chat.
 * @param {object} args
 */
export async function postRollCard({ actor, item, rolls = [], title, flavor, rollType = "generic", rollMode, card = {}, flags = {}, modifiersUsed = [] }) {
  const C = CONFIG.TOTT;
  const speaker = ChatMessage.implementation.getSpeaker({ actor });
  const ctx = {
    actor: actor ? { name: actor.name, img: actor.img, uuid: actor.uuid } : null,
    item: item ? { name: item.name, img: item.img, uuid: item.uuid, type: item.type } : null,
    title: title ?? item?.name ?? C.rollTypes[rollType] ?? "Roll",
    subtitle: card.subtitle ?? C.rollTypes[rollType] ?? "",
    flavor,
    rolls: await Promise.all(rolls.map(rollContext)),
    description: card.description ?? "",
    tags: card.tags ?? [],
    cardNotes: card.notes ?? [],
    targets: card.targets ?? [],
    hideAC: game.settings.get("tott", "hideAC"),
    buttons: card.buttons ?? [],
    damage: flags.damage ? { parts: flags.damage.parts.map(p => ({ ...p, label: C.damageTypes[p.type]?.label ?? p.type })), total: flags.damage.parts.reduce((t, p) => t + p.total, 0), critical: flags.damage.critical, glancing: flags.damage.glancing } : null,
    modifiers: modifiersUsed.map(m => `${m.label}: ${m.type === "bonus" || m.type === "dice" ? m.value : `${C.modifierTypes[m.type] ?? m.type} ${m.value}`}`),
    footer: card.footer ?? ""
  };
  // Automatic damage buttons
  if (flags.damage) ctx.applyButtons = true;
  const content = await renderCardContent(ctx);
  const messageData = {
    speaker,
    content,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined,
    flags: { tott: { type: "card", rollType, actorUuid: actor?.uuid ?? null, itemUuid: item?.uuid ?? null, receipts: {}, ...flags, ...(item?._tottExtraFlags ?? {}) } }
  };
  const cls = ChatMessage.implementation;
  const mode = rollMode ?? game.settings.get("core", "rollMode");
  if (typeof cls.applyMode === "function") cls.applyMode(messageData, mode);
  else if (typeof cls.applyRollMode === "function") cls.applyRollMode(messageData, mode);
  return cls.create(messageData, { rollMode: mode });
}

/**
 * Post a plain informational card (item use without a roll, rest summaries, etc.).
 */
export async function postInfoCard({ actor, item, title, subtitle = "", description = "", tags = [], buttons = [], flags = {}, rollMode }) {
  return postRollCard({ actor, item, title, rollType: "generic", rollMode, card: { subtitle, description, tags, buttons }, flags });
}

/* -------------------------------------------- */
/*  Rendering Hook                              */
/* -------------------------------------------- */

export function onRenderChatMessage(message, html) {
  const flags = message.flags?.tott;
  if (!flags) return;
  const isGM = game.user.isGM;
  html.querySelectorAll("[data-gm-only]").forEach(el => { if (!isGM) el.remove(); });
  html.querySelectorAll("[data-owner-only]").forEach(el => { if (!(isGM || message.isAuthor)) el.remove(); });
  if (!isGM && game.settings.get("tott", "hideAC")) html.querySelectorAll(".target-ac").forEach(el => el.remove());
  // Show receipts
  const receipts = Object.values(flags.receipts ?? {});
  const list = html.querySelector(".tott-receipts");
  if (list && receipts.length) {
    list.innerHTML = receipts.filter(r => !r.undone).map(r => `<li>${escape(describeCalcText(r))}</li>`).join("");
  }
  html.querySelectorAll("[data-tott-action]").forEach(btn => btn.addEventListener("click", ev => onCardAction(ev, message)));
  // Collapsible dice tooltips
  html.querySelectorAll(".tott-card .dice-roll").forEach(el => el.addEventListener("click", ev => {
    if (ev.target.closest("button")) return;
    el.querySelector(".dice-tooltip")?.classList.toggle("expanded");
  }));
}

const escape = (t) => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function describeCalcText(r) {
  return `${r.actorName}: ${r.summary ?? ""}`;
}

/* -------------------------------------------- */
/*  Button Actions                              */
/* -------------------------------------------- */

/** Resolve recipients for an action. */
export function getRecipients(to) {
  let actors = [];
  if (to === "targets") actors = Array.from(game.user.targets).map(t => t.actor);
  else if (to === "me") actors = [game.user.character ?? canvas.tokens?.controlled[0]?.actor];
  else actors = (canvas.tokens?.controlled ?? []).map(t => t.actor);
  actors = actors.filter(Boolean);
  if (!actors.length) ui.notifications.warn(game.i18n.localize(to === "targets" ? "TOTT.Warn.NoTargets" : "TOTT.Warn.NoSelection"));
  return actors;
}

async function onCardAction(event, message) {
  event.preventDefault();
  const btn = event.currentTarget;
  const action = btn.dataset.tottAction;
  const flags = message.flags.tott;
  let item = flags.itemUuid ? await fromUuid(flags.itemUuid) : null;
  if (item && flags.extraAction && item.buildExtraActionItem) item = item.buildExtraActionItem(flags.extraAction);
  const actor = flags.actorUuid ? await fromUuid(flags.actorUuid) : null;
  btn.disabled = true;
  try {
    switch (action) {
      case "checkTargets": return await checkTargets(message);
      case "damage": return await item?.rollDamage?.({ critical: btn.dataset.critical === "true", glancing: btn.dataset.glancing === "true", event, sourceMessage: message });
      case "healing": return await item?.rollDamage?.({ healing: true, event, sourceMessage: message });
      case "channelDamage": return await item?.rollDamage?.({ channel: true, event, sourceMessage: message });
      case "channelHealing": return await item?.rollDamage?.({ channel: true, healing: true, event, sourceMessage: message });
      case "collectWages": {
        const actor = item?.actor;
        if (!actor?.isOwner) return;
        if (message.getFlag("tott", "collected")) return ui.notifications.warn(game.i18n.localize("TOTT.Profession.AlreadyCollected"));
        await actor.update({ "system.currency.ip": (actor.system.currency.ip || 0) + Math.floor(Number(btn.dataset.amount) || 0) });
        if (message.isOwner) await message.setFlag("tott", "collected", true);
        return ui.notifications.info(game.i18n.format("TOTT.Profession.Collected", { amount: Math.floor(Number(btn.dataset.amount) || 0), name: actor.name }));
      }
      case "apply": return await applyFromCard(message, btn.dataset.mode ?? "full", btn.dataset.to ?? "selected");
      case "undo": return await undoFromCard(message);
      case "save": return await rollSaveFromCard(message, btn.dataset, event);
      case "cover": return await rollCoverFromCard(message, event);
      case "mac": return await rollMACFromCard(message, event);
      case "condition": return await applyConditionFromCard(btn.dataset.status, btn.dataset.to ?? "targets");
      case "use": return await item?.use?.({ event });
      case "recover": return actor?.isOwner ? await actor.combatRecovery() : ui.notifications.warn(game.i18n.localize("TOTT.Warn.NotOwner"));
      case "consume": return await actor?.consumeResource?.(btn.dataset.resource, Number(btn.dataset.amount));
    }
  } finally {
    btn.disabled = false;
  }
}

/** Re-check an attack card against the user's current targets. */
async function checkTargets(message) {
  const roll = message.rolls[0];
  if (!roll) return;
  const flags = message.flags.tott;
  const targets = currentTargets();
  if (!targets.length) return ui.notifications.warn(game.i18n.localize("TOTT.Warn.NoTargets"));
  const results = [];
  for (const t of targets) {
    const a = await fromUuid(t.uuid);
    if (!a) continue;
    results.push({ ...t, ...attackOutcome(roll, a, flags.attack?.acKey ?? "gac") });
  }
  const lines = results.map(r => `<li class="outcome-${r.result}"><img src="${r.img}" width="24" height="24"/> <strong>${r.name}</strong>: ${r.label}${(!game.settings.get("tott", "hideAC") || game.user.isGM) ? ` <span class="target-ac">(AC ${r.ac})</span>` : ""}</li>`).join("");
  ChatMessage.implementation.create({
    speaker: message.speaker,
    content: `<div class="tott-card tott-target-check themed theme-light"><h4>${game.i18n.localize("TOTT.Chat.TargetCheck")}</h4><ul class="tott-target-list">${lines}</ul></div>`,
    whisper: game.settings.get("tott", "hideAC") ? ChatMessage.implementation.getWhisperRecipients("GM").map(u => u.id).concat(game.user.id) : []
  });
}

/** Apply damage/healing from a damage card to recipients. */
async function applyFromCard(message, mode, to) {
  const flags = message.flags.tott;
  const dmg = flags.damage;
  if (!dmg?.parts?.length) return;
  const recipients = getRecipients(to);
  const opts = {
    multiplier: mode === "half" ? 0.5 : mode === "double" ? 2 : mode === "quarter" ? 0.25 : (dmg.glancing ? 0.5 : 1),
    raw: mode === "raw",
    penetration: !!dmg.penetration,
    nonLethal: !!dmg.nonLethal,
    school: dmg.school ?? "",
    domain: dmg.domain ?? "",
    hit: true
  };
  if (mode === "heal") dmg.parts = dmg.parts.map(p => ({ ...p, type: "healing" }));
  for (const actor of recipients) {
    const key = `${message.id}-${mode}-${actor.uuid}`.replace(/\./g, "_");
    if (flags.receipts?.[key] && !flags.receipts[key].undone) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("TOTT.Chat.AlreadyApplied") },
        content: `<p>${game.i18n.format("TOTT.Chat.AlreadyAppliedText", { name: actor.name })}</p>`
      });
      if (!ok) continue;
    }
    const confirmMode = game.settings.get("tott", "confirmDamage");
    const preview = calculateDamage(actor, dmg.parts, opts);
    const hpAfter = actor.system.resources.hp.value + Math.min(0, actor.system.resources.hp.temp - preview.hp) + preview.healing;
    if (confirmMode === "always" || (confirmMode === "significant" && hpAfter < 0)) {
      const calc = preview;
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("TOTT.Chat.ConfirmDamage") },
        content: `<p>${describeCalc(actor, calc)}</p>`
      });
      if (!ok) continue;
    }
    await applyDamageFromCard({ actorUuid: actor.uuid, parts: dmg.parts, opts, messageId: message.id, key });
  }
}

/**
 * Apply damage to an actor and record a receipt on the message. Delegates to the GM if needed.
 */
export async function applyDamageFromCard({ actorUuid, parts, opts, messageId, key, asGM = false }) {
  const actor = await fromUuid(actorUuid);
  if (!actor) return null;
  if (!actor.isOwner && !asGM) return requestGM("applyDamage", { actorUuid, parts, opts, messageId, key });
  const calc = calculateDamage(actor, parts, opts);
  const receipt = await applyCalculated(actor, calc, { source: messageId });
  receipt.summary = describeCalc(actor, calc).replace(`${actor.name}: `, "");
  const message = game.messages.get(messageId);
  if (message) {
    if (message.isOwner) await message.setFlag("tott", `receipts.${key}`, receipt);
    else await requestGM("recordReceipt", { messageId, key, receipt });
  }
  ui.notifications.info(describeCalc(actor, calc));
  return receipt;
}

/** GM: undo every receipt on a card. */
async function undoFromCard(message) {
  if (!game.user.isGM) return;
  const receipts = message.flags.tott.receipts ?? {};
  const update = {};
  for (const [k, r] of Object.entries(receipts)) {
    if (r.undone) continue;
    if (await undoReceipt(r)) update[`flags.tott.receipts.${k}.undone`] = true;
  }
  if (Object.keys(update).length) await message.update(update);
  ui.notifications.info(game.i18n.localize("TOTT.Chat.Undone"));
}

/** Roll a saving throw for each selected/owned actor against the card's save. */
async function rollSaveFromCard(message, dataset, event) {
  const save = dataset.save || message.flags.tott.save?.type;
  const dc = Number(dataset.dc ?? message.flags.tott.save?.dc ?? 0);
  let actors = (canvas.tokens?.controlled ?? []).map(t => t.actor).filter(a => a?.isOwner);
  if (!actors.length && game.user.character) actors = [game.user.character];
  if (!actors.length) return ui.notifications.warn(game.i18n.localize("TOTT.Warn.NoSelection"));
  for (const a of actors) await a.rollSave(save, { dc, event, damageType: message.flags.tott.save?.damageType });
}

/** Roll a cover check (d100 must exceed cover %). */
async function rollCoverFromCard(message, event) {
  const tgt = Array.from(game.user.targets)[0]?.actor;
  const def = Number(tgt?.system.defenses?.cover ?? 0) + Number(tgt?.system.defenses?.armor?.cover ?? 0);
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("TOTT.Chat.Cover") },
    content: `<div class="form-group"><label>${game.i18n.localize("TOTT.Chat.CoverPct")}</label><input type="number" name="cover" value="${def}" autofocus></div>`,
    ok: { callback: (ev, button) => Number(button.form.elements.cover.value) || 0 }
  });
  if (value === null || value === undefined) return;
  const { performRoll } = await import("../dice/rolls.mjs");
  return performRoll({ parts: ["1d100"], rollType: "cover", title: game.i18n.localize("TOTT.Chat.Cover"), target: { type: "cover", value }, skipDialog: true, isD20: false });
}

/** Roll MAC for spell attacks (d100 must exceed the target's MAC or the spell is negated). */
async function rollMACFromCard(message, event) {
  const { performRoll } = await import("../dice/rolls.mjs");
  for (const t of Array.from(game.user.targets)) {
    const mac = Number(t.actor?.system.defenses?.mac?.value ?? 0);
    if (!mac) continue;
    await performRoll({ parts: ["1d100"], rollType: "mac", title: `${game.i18n.localize("TOTT.Chat.MAC")}: ${t.name}`, target: { type: "mac", value: mac }, skipDialog: true, isD20: false });
  }
}

async function applyConditionFromCard(status, to) {
  if (!status) return;
  for (const actor of getRecipients(to)) {
    if (actor.isOwner) await actor.toggleStatusEffect(status, { active: true });
    else await requestGM("toggleStatus", { actorUuid: actor.uuid, status, active: true });
  }
}
