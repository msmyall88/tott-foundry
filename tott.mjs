/**
 * Tomes of Tales & Treasures — Foundry Virtual Tabletop v14 game system.
 * Entry point.
 */
import { TOTT } from "./module/config.mjs";
import { registerSettings } from "./module/settings.mjs";
import * as actorModels from "./module/data/actor-models.mjs";
import * as itemModels from "./module/data/item-models.mjs";
import TotTActor from "./module/documents/actor.mjs";
import TotTItem from "./module/documents/item.mjs";
import TotTActiveEffect from "./module/documents/active-effect.mjs";
import { TotTCombat, TotTCombatant } from "./module/documents/combat.mjs";
import TotTDie from "./module/dice/tott-die.mjs";
import TotTRoll from "./module/dice/tott-roll.mjs";
import { compileFormula } from "./module/dice/compiler.mjs";
import { performRoll, quickRoll } from "./module/dice/rolls.mjs";
import { onRenderChatMessage, addFormulaTooltips, postRollCard, postInfoCard } from "./module/chat/cards.mjs";
import { registerSocket } from "./module/helpers/socket.mjs";
import { registerHandlebarsHelpers } from "./module/helpers/handlebars.mjs";
import { TotTCharacterSheet, TotTNPCSheet, TotTMountSheet } from "./module/sheets/actor-sheet.mjs";
import TotTStructureSheet from "./module/sheets/structure-sheet.mjs";
import TotTItemSheet from "./module/sheets/item-sheet.mjs";
import RollDialog from "./module/apps/roll-dialog.mjs";
import CharacterCreator from "./module/apps/character-creator.mjs";
import CompendiumBrowser from "./module/apps/compendium-browser.mjs";
import { onRenderEffectConfig } from "./module/helpers/effect-keys.mjs";
import { CONDITION_TEXT } from "./module/data/condition-text.mjs";
import { calendar, registerCalendarSettings, configureFoundryCalendar, registerCalendarHooks } from "./module/calendar/calendar.mjs";
import TotTCalendarApp from "./module/apps/calendar-app.mjs";
import { weather, registerWeather } from "./module/canvas/weather.mjs";
import { CombatCarousel, registerCarouselSettings } from "./module/apps/combat-carousel.mjs";
import { registerMovementSettings, registerMovementTracking } from "./module/combat/movement.mjs";
import { registerTokenHooks, registerTokenSettings, configureTokens } from "./module/canvas/token.mjs";
import { registerHotbarScale } from "./module/helpers/hotbar.mjs";
import { registerPortraitSettings } from "./module/helpers/portraits.mjs";
import { registerTerrain } from "./module/canvas/terrain.mjs";
import { registerAutocompleteHooks } from "./module/helpers/autocomplete.mjs";
import { registerSortedSelects } from "./module/helpers/sort-selects.mjs";
import { registerDiceSoNice } from "./module/helpers/dice-so-nice.mjs";

/* -------------------------------------------- */
/*  Init                                        */
/* -------------------------------------------- */

Hooks.once("init", () => {
  console.log("ToTT | Initialising Tomes of Tales & Treasures");
  CONFIG.TOTT = TOTT;

  game.tott = {
    config: TOTT,
    TotTRoll, TotTDie, RollDialog, CharacterCreator, CompendiumBrowser, TotTCalendarApp, CombatCarousel,
    calendar, weather,
    openBrowser: (options) => CompendiumBrowser.open(options),
    openCalendar: (options) => TotTCalendarApp.open(options),
    compileFormula, performRoll, quickRoll, postRollCard, postInfoCard,
    rollItemMacro
  };

  registerSettings();
  registerCalendarSettings();
  registerCarouselSettings();
  registerMovementSettings();
  registerTokenSettings();
  registerHotbarScale();
  registerPortraitSettings();

  // Calendar, weather, combat carousel and Dice So Nice support.
  configureFoundryCalendar();
  registerCalendarHooks();
  registerWeather();
  CombatCarousel.init();
  registerMovementTracking();
  registerTokenHooks();
  configureTokens();
  registerTerrain();
  registerAutocompleteHooks();
  registerSortedSelects();
  registerDiceSoNice();

  // Documents
  CONFIG.Actor.documentClass = TotTActor;
  CONFIG.Item.documentClass = TotTItem;
  CONFIG.ActiveEffect.documentClass = TotTActiveEffect;
  CONFIG.Combat.documentClass = TotTCombat;
  CONFIG.Combatant.documentClass = TotTCombatant;
  CONFIG.ActiveEffect.legacyTransferral = false;

  // Data models
  Object.assign(CONFIG.Actor.dataModels, {
    character: actorModels.CharacterData, npc: actorModels.NPCData, mount: actorModels.MountData, structure: actorModels.StructureData
  });
  Object.assign(CONFIG.Item.dataModels, {
    race: itemModels.RaceData, class: itemModels.ClassData, background: itemModels.BackgroundData, profession: itemModels.ProfessionData,
    weapon: itemModels.WeaponData, armor: itemModels.ArmorData, equipment: itemModels.EquipmentData, feature: itemModels.FeatureData,
    maneuver: itemModels.ManeuverData, spell: itemModels.SpellData, ability: itemModels.AbilityData, faction: itemModels.FactionData,
    material: itemModels.MaterialData
  });

  // Trackable attributes for token bars
  const bars = ["resources.hp", "resources.stamina", "resources.mana", "resources.ki", "resources.influence", "resources.spellpower", "resources.fatigue"];
  const values = ["resources.favor.value", "resources.hp.temp", "resources.exhaustion.value", "movementFinal.remaining"];
  CONFIG.Actor.trackableAttributes = {
    character: { bar: bars, value: values },
    npc: { bar: bars, value: values },
    mount: { bar: bars, value: values },
    structure: { bar: ["hp"], value: [] }
  };

  // Combat & initiative
  CONFIG.Combat.initiative = { formula: "1d20 + @ini + 1d100/100", decimals: 2 };

  // Dice
  CONFIG.Dice.terms.d = TotTDie;
  CONFIG.Dice.rolls = [TotTRoll, ...CONFIG.Dice.rolls.filter(r => r !== TotTRoll)];

  // Conditions: Foundry's default status effects are replaced entirely by the ToTT condition catalogue (Chapter 21.1).
  CONFIG.statusEffects = Object.entries(TOTT.conditions).map(([id, c]) => ({
    id, name: c.name, img: c.img,
    description: `<p><strong>${c.desc ?? ""}</strong></p>${TOTT.conditionAutomation(id).length ? `<p><em>Automated: ${TOTT.conditionAutomation(id).join("; ")}.</em></p>` : ""}${CONDITION_TEXT[id]?.html ?? ""}`
  }));
  CONFIG.specialStatusEffects.DEFEATED = "dead";
  CONFIG.specialStatusEffects.BLIND = "blinded";
  // ToTT has no Invisible / Flying / Burrowing / Hovering conditions; point them at ids that do not exist.
  for (const k of ["INVISIBLE", "FLY", "BURROW", "HOVER"]) if (k in CONFIG.specialStatusEffects) CONFIG.specialStatusEffects[k] = `tott-none-${k.toLowerCase()}`;

  // Sheets
  const DSC = foundry.applications.apps.DocumentSheetConfig;
  try { DSC.unregisterSheet(Actor, "core", foundry.appv1?.sheets?.ActorSheet); } catch (e) { /* not registered */ }
  try { DSC.unregisterSheet(Item, "core", foundry.appv1?.sheets?.ItemSheet); } catch (e) { /* not registered */ }
  DSC.registerSheet(Actor, "tott", TotTCharacterSheet, { types: ["character"], makeDefault: true, label: "TOTT.Sheet.Character" });
  DSC.registerSheet(Actor, "tott", TotTNPCSheet, { types: ["npc"], makeDefault: true, label: "TOTT.Sheet.NPC" });
  DSC.registerSheet(Actor, "tott", TotTMountSheet, { types: ["mount"], makeDefault: true, label: "TOTT.Sheet.Mount" });
  DSC.registerSheet(Actor, "tott", TotTStructureSheet, { types: ["structure"], makeDefault: true, label: "TOTT.Sheet.Structure" });
  DSC.registerSheet(Item, "tott", TotTItemSheet, { makeDefault: true, label: "TOTT.Sheet.Item" });

  registerHandlebarsHelpers();
  preloadTemplates();
});

/* -------------------------------------------- */
/*  Setup / Ready                               */
/* -------------------------------------------- */

Hooks.once("i18nInit", () => {
  // Localize labels in config that are language keys.
  for (const c of Object.values(TOTT.conditions)) if (game.i18n.has(c.name)) c.name = game.i18n.localize(c.name);
});

Hooks.once("ready", () => {
  registerSocket();
});

Hooks.on("renderChatMessageHTML", (message, html) => { onRenderChatMessage(message, html); addFormulaTooltips(message, html); });

/** Active Effect attribute-key autocomplete. */
Hooks.on("renderActiveEffectConfig", (app, html) => onRenderEffectConfig(app, html));

/** Compendium Browser button in the Compendium and Items sidebars. */
for (const hook of ["renderCompendiumDirectory", "renderItemDirectory"]) Hooks.on(hook, (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".tott-browser-button")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tott-browser-button";
  btn.innerHTML = `<i class="fa-solid fa-magnifying-glass"></i> ${game.i18n.localize("TOTT.Browser.Title")}`;
  btn.addEventListener("click", () => CompendiumBrowser.open());
  const target = root.querySelector(".header-actions, .directory-header") ?? root;
  target.append(btn);
});

/** Calendar button in the Token controls (the on-screen clock also opens it). */
Hooks.on("getSceneControlButtons", (controls) => {
  if (Array.isArray(controls)) return;
  const tools = controls.tokens?.tools ?? controls.token?.tools;
  if (!tools) return;
  tools.tottCalendar = {
    name: "tottCalendar", title: "TOTT.Calendar.Title", icon: "fa-solid fa-calendar-days", button: true, order: 90,
    onChange: () => TotTCalendarApp.open()
  };
});

/** Drag an owned item to the hotbar to create a "use item" macro. */
Hooks.on("hotbarDrop", (bar, data, slot) => {
  if (data.type !== "Item") return;
  createItemMacro(data, slot);
  return false;
});

/** Social encounter toggle in the combat tracker (initiative uses Entrancement instead of Initiative). */
Hooks.on("renderCombatTracker", (app, html) => {
  const combat = app.viewed;
  if (!combat || !game.user.isGM) return;
  const root = html instanceof HTMLElement ? html : html[0];
  const header = root?.querySelector(".encounter-controls, .combat-tracker-header, header");
  if (!header || header.querySelector(".tott-social-toggle")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `inline-control icon fa-solid fa-comments tott-social-toggle ${combat.isSocial ? "active" : ""}`;
  btn.dataset.tooltip = game.i18n.localize(combat.isSocial ? "TOTT.Combat.SocialOn" : "TOTT.Combat.SocialOff");
  btn.addEventListener("click", () => combat.setFlag("tott", "social", !combat.isSocial));
  header.append(btn);
});

async function createItemMacro(data, slot) {
  const item = await fromUuid(data.uuid);
  if (!item?.actor) return ui.notifications.warn(game.i18n.localize("TOTT.Warn.MacroOwned"));
  const command = `game.tott.rollItemMacro("${item.uuid}");`;
  let macro = game.macros.find(m => m.name === item.name && m.command === command);
  if (!macro) macro = await Macro.implementation.create({ name: item.name, type: "script", img: item.img, command, flags: { "tott.itemMacro": true } });
  game.user.assignHotbarMacro(macro, slot);
}

/** Use an item by uuid (or by name on the selected/assigned character). */
async function rollItemMacro(uuidOrName) {
  let item = uuidOrName.includes(".") ? await fromUuid(uuidOrName) : null;
  if (!item) {
    const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
    item = actor?.items.getName(uuidOrName);
  }
  if (!item) return ui.notifications.warn(game.i18n.format("TOTT.Warn.ItemNotFound", { name: uuidOrName }));
  return item.use({ event: window.event });
}

function preloadTemplates() {
  const base = "systems/tott/templates";
  const parts = [
    "actor/parts/header", "actor/parts/tabs", "actor/parts/item-row", "actor/parts/item-table", "actor/parts/overview", "actor/parts/attributes",
    "actor/parts/combat", "actor/parts/skills", "actor/parts/powers", "actor/parts/equipment", "actor/parts/character",
    "actor/parts/roleplay", "actor/parts/advancement", "actor/parts/effects", "actor/parts/npc", "actor/parts/mount", "actor/structure",
    "item/header", "item/description", "item/details", "item/modifiers", "item/effects",
    "item/parts/physical", "item/parts/damage", "item/parts/activation", "item/parts/resolution",
    "item/crafting", "item/parts/extra-actions", "item/parts/subskills", "item/parts/skill-choices", "item/parts/race-view", "item/parts/learns", "apps/roll-dialog", "apps/character-creator", "apps/feat-shop", "apps/compendium-browser", "chat/roll-card", "actor/parts/erp", "parts/edit-toggle", "apps/calendar", "apps/combat-carousel"
  ];
  return foundry.applications.handlebars.loadTemplates(parts.map(p => `${base}/${p}.hbs`));
}
