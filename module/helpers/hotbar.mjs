/**
 * Hotbar size: the macro hotbar is drawn smaller (65% by default, a client setting), leaving room for the calendar
 * clock between it and the player list.
 */
export function registerHotbarScale() {
  game.settings.register("tott", "hotbarScale", {
    name: "TOTT.Hotbar.Setting.Scale", hint: "TOTT.Hotbar.Setting.ScaleHint", scope: "client", config: true, type: Number, default: 0.65,
    range: { min: 0.4, max: 1, step: 0.05 },
    onChange: () => applyHotbarScale()
  });
  Hooks.once("ready", () => applyHotbarScale());
  Hooks.on("renderHotbar", () => applyHotbarScale(false));
}

export function applyHotbarScale(notify = true) {
  let v = 0.65;
  try { v = Number(game.settings.get("tott", "hotbarScale")) || 0.65; } catch { /* not ready */ }
  document.documentElement.style.setProperty("--tott-hotbar-scale", String(Math.clamp(v, 0.4, 1)));
  if (notify) requestAnimationFrame(() => Hooks.callAll("tottHotbarScaled", v));
}
