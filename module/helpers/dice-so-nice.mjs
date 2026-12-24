/**
 * Dice So Nice! support (when that module is installed and active).
 * - Two ToTT colour sets in the players' dice settings; Crimson & Gold is the starting look for new players.
 * - A 3D d3: when CONFIG.TOTT.dice3d.d3Model names a .glb model, it is registered as the d3 of the
 *   "Tomes of Tales & Treasures" dice system and used for every d3 by default. Dice So Nice reads the face that
 *   ends on top, so the model must land face-up (for example a six-sided die numbered 1–3 twice, aligned to the
 *   d6 template that comes with Dice So Nice).
 */
export function registerDiceSoNice() {
  Hooks.once("diceSoNiceReady", async (dice3d) => {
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

    const model = CONFIG.TOTT.dice3d?.d3Model;
    if (!model) return;
    try {
      let system;
      try {
        const { DiceSystem } = await import("/modules/dice-so-nice/api.js");
        system = new DiceSystem("tott", group, "default", group);
        system.setRoleDefaults?.("basic", { d3: {} });
      } catch {
        system = { id: "tott", name: group };
      }
      dice3d.addSystem(system, "default");
      dice3d.addDicePreset({ type: "d3", modelFile: model, system: "tott" });
    } catch (err) {
      console.warn("ToTT | Dice So Nice d3 model", err);
    }
  });
}
