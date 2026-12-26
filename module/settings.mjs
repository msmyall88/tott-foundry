export function registerSettings() {
  const reg = (key, data) => game.settings.register("tott", key, { scope: "world", config: true, ...data });

  reg("ruleset", {
    name: "Campaign Ruleset",
    hint: "Determines AC bases, initiative behaviour, carry weight, attribute generation and other Ruleset differences (Chapter 19).",
    type: String, choices: CONFIG.TOTT.rulesets, default: "standard",
    onChange: () => { for (const a of game.actors) a.reset(); for (const app of foundry.applications.instances.values()) if (app.document instanceof Actor) app.render(); }
  });
  reg("tieResolution", {
    name: "Initiative Tie Resolution",
    hint: "How identical initiative results are ordered.",
    type: String, default: "playerPriority",
    choices: { playerPriority: "Player Priority", attributePriority: "Attribute Priority (Agility, Initiative, Dexterity)", stable: "Stable Order" }
  });
  reg("autoDying", { name: "Automate Dying Progression", hint: "Double negative Hit-Points at the start of each dying creature's turn and apply Dying / Dead conditions.", type: Boolean, default: true });
  reg("autoActions", { name: "Track Action Economy", hint: "Refresh every creature's actions and movement at the start of each round, and spend them when powers or weapons are used or a token moves.", type: Boolean, default: true });
  reg("enforceCosts", { name: "Enforce Resource Costs", hint: "Prevent activation of powers when the actor lacks the required resource or actions (GM may always override).", type: Boolean, default: true });
  reg("confirmDamage", { name: "Damage Confirmation Popup", hint: "Show the recipient-specific calculation before applying damage.", type: String, default: "never", choices: { never: "Never", significant: "When it would cause Dying or Death", always: "Always" } });
  reg("revealSaveDC", { name: "TOTT.Setting.RevealDC", hint: "TOTT.Setting.RevealDCHint", type: Boolean, default: false });
  reg("hideAC", { name: "Hide Armor Class Results", hint: "Players see only Hit / Glancing Blow / Miss — never the target's AC.", type: Boolean, default: true });
  reg("skipDialogDefault", { name: "Quick Rolls (Shift+Click for the Roll Window)", hint: "On (default): a click rolls straight away and Shift+Click opens the roll window to add bonus dice, bonuses, advantage or disadvantage. Off: a click opens the roll window and Shift+Click rolls straight away. Ctrl+Click always opens the advanced window.", type: Boolean, default: true, scope: "client" });
  reg("classLevelCost", {
    name: "Class Level Cost Rule",
    hint: "The Players Guide gives two readings. Character Level: next level costs (Character Level + 1) × 100 XP. Flat: 100 XP per level.",
    type: String, default: "characterLevel", choices: { characterLevel: "(Character Level + 1) × 100", flat: "100 XP per level" }
  });
  reg("encumbranceAutomation", { name: "Automate Encumbrance Condition", hint: "Toggle the Encumbered condition automatically when Carry Weight is exceeded.", type: Boolean, default: true });
  reg("sexModifiers", {
    name: "Apply Sex-Based Modifiers",
    hint: "Apply the group's male / female adjustments (lifespan, Influence, Mana, Spellpower, vision, hunger, Hit-Points, Stamina, Endurance, Poise, carry and equip weight, and 1-rerolls during attribute generation).",
    type: Boolean, default: true, onChange: () => { for (const a of game.actors) a.reset(); }
  });
  reg("enforceRequirements", { name: "Enforce Feature Requirements", hint: "Block features whose \"Enforce requirements\" box is checked from being added to characters who do not meet them (GMs may override).", type: Boolean, default: true });
  reg("erp", {
    name: "Erotic Roleplay (ERP) Content",
    hint: "When enabled, player character sheets show an ERP tab. The tab is empty for now and is reserved for future content.",
    type: Boolean, default: false, requiresReload: false,
    // The tab list changes, so open character sheets are closed and reopened.
    onChange: async () => {
      for (const app of [...foundry.applications.instances.values()]) {
        if (app.document?.type !== "character" || !app.rendered) continue;
        await app.close();
        app.render({ force: true });
      }
    }
  });
}
