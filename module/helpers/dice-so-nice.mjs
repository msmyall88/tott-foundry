/**
 * Dice So Nice! is built into the system (systems/tott/dsn, AGPL-3.0, see dsn/NOTICE.md).
 * This file adds the ToTT look to it:
 * - Two ToTT colour sets in the players' dice settings; Crimson & Gold is the starting look for new players.
 * - The d3 is the ToTT d3 model; the built-in copy registers it as the standard d3 (dsn/models/d3.glb).
 * If the stand-alone Dice So Nice module is also active, the built-in copy stands down and the GM is told
 * that the module replaces the ToTT d3.
 */
export function registerDiceSoNice() {
  Hooks.once("ready", () => {
    if (!game.user.isGM || !game.modules.get("dice-so-nice")?.active) return;
    ui.notifications.warn(game.i18n.localize("TOTT.Dice3D.ModuleActive"), { permanent: true });
  });

  Hooks.once("diceSoNiceReady", (dice3d) => {
    const group = "Tomes of Tales & Treasures";
    try {
      dice3d.addColorset({
        name: "tott-crimson", description: "ToTT Crimson & Gold", category: group,
        foreground: "#f4e4b8", background: "#7a1d1d", outline: "#2a1208", edge: "#c9a227", texture: "none", material: "metal", font: "Signika"
      });
      dice3d.addColorset({
        name: "tott-parchment", description: "ToTT Parchment & Ink", category: group,
        foreground: "#3b2412", background: "#e8d9b5", outline: "#f6ecd2", edge: "#8a6a3a", texture: "none", material: "wood", font: "Signika"
      });
      dice3d.addRole?.({ id: "basic", defaults: { global: { colorset: "tott-crimson" } } }, { package: "tott" });
    } catch (err) {
      console.warn("ToTT | Dice So Nice colour sets", err);
    }
  });
}
