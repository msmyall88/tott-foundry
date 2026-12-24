/**
 * ToTT Weather: the Chapter 21.4 weather catalog as scene weather (Scene Configuration → Ambience → Weather, and the
 * calendar's weather controls), drawn with particle emitters, colour overlays and lightning.
 *
 * Each weather is a CONFIG.weatherEffects entry made of layers. A layer is a small container class built from a spec,
 * so Foundry can create it without any options. The scene's Weather Intensity (a ToTT scene flag set from the calendar)
 * scales how dense the particles are, together with Foundry's performance mode.
 */
import { WEATHER_CATALOG, WEATHER_INTENSITY } from "../data/weather-catalog.mjs";

const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const P = "systems/tott/assets/weather/";
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(String(i + 1).padStart(2, "0"), i + 1));
const TEX = {
  clouds: seq(16, n => `${P}clouds/cloud${n}.webp`),
  storm: seq(12, n => `${P}storm/storm${n}.webp`),
  lightning: seq(11, n => `${P}lightning/bolt${n}.webp`),
  cracks: seq(8, n => `${P}cracks/crack${n}.webp`),
  snow: seq(12, n => `${P}snow/flake${n}.webp`),
  leaves: seq(6, (n, i) => `${P}leaves/leaf${i}.webp`),
  fog: [`${P}fog.webp`], rain: [`${P}rain.webp`], heavyrain: [`${P}heavyrain.webp`], splash: [`${P}splash.webp`],
  hail: [`${P}hail.webp`], spark: [`${P}spark.webp`], streak: [`${P}streak.webp`], meteor: [`${P}meteor.webp`]
};
export const WEATHER_TEXTURES = TEX;

/* -------------------------------------------- */
/*  Layer specs                                 */
/* -------------------------------------------- */

const V = {
  clouds: (o) => ({ kind: "drift", textures: TEX.clouds, alpha: 0.35, scale: [0.8, 1.6], speed: [20, 50], perCells: 90, max: 40, ...o }),
  storm: (o) => ({ kind: "drift", textures: TEX.storm, alpha: 0.55, scale: [0.9, 1.8], speed: [40, 90], perCells: 50, max: 60, ...o }),
  fog: (o) => ({ kind: "drift", textures: TEX.fog, texW: 610, alpha: 0.45, scale: [2.5, 4.5], speed: [5, 15], perCells: 25, max: 120, ...o }),
  rain: (o) => ({ kind: "fall", textures: TEX.rain, alpha: [0.6, 0.15], scale: [0.6, 0.9], speed: [2600, 3300], angle: [72, 76], life: [0.45, 0.6], perCell: 0.6, max: 3000, ...o }),
  heavyRain: (o) => ({ kind: "fall", textures: TEX.heavyrain, alpha: [0.7, 0.25], scale: [0.8, 1.1], speed: [3800, 4600], angle: [70, 74], life: [0.3, 0.6], perCell: 1.4, max: 5000, ...o }),
  splash: (o) => ({ kind: "pop", textures: TEX.splash, alpha: [0.6, 0], scale: [0.25, 0.6], life: [0.25, 0.45], perCell: 0.15, max: 800, perf: 2, ...o }),
  snow: (o) => ({ kind: "fall", textures: TEX.snow, alpha: [0.9, 0.5], scale: [0.2, 0.5], speed: [90, 180], angle: [60, 110], life: [6, 9], perCell: 0.35, max: 2500, spin: [0, 120], prewarm: true, ...o }),
  hail: (o) => ({ kind: "fall", textures: TEX.hail, alpha: [0.95, 0.7], scale: [0.5, 0.9], speed: [1400, 1900], angle: [85, 95], life: [0.5, 0.8], perCell: 0.5, max: 3000, ...o }),
  leaves: (o) => ({ kind: "fall", textures: TEX.leaves, alpha: [0.9, 0.6], scale: [0.35, 0.7], speed: [60, 160], angle: [20, 70], life: [8, 12], perCell: 0.04, max: 400, spin: [100, 250], prewarm: true, ...o }),
  wind: (o) => ({ kind: "fall", textures: TEX.streak, alpha: [0.35, 0], scale: [1, 2.5], speed: [1600, 2400], angle: [-4, 4], life: [0.5, 0.9], perCell: 0.12, max: 600, ...o }),
  sparkle: (o) => ({ kind: "fall", textures: TEX.spark, alpha: [0.8, 0], scale: [0.2, 0.5], speed: [5, 25], angle: [0, 360], life: [1.5, 3], perCell: 0.05, max: 400, prewarm: true, ...o }),
  cracks: (o) => ({ kind: "pop", textures: TEX.cracks, alpha: [0.35, 0], scale: [0.4, 1.1], life: [0.25, 0.6], perCell: 0.03, max: 120, rotate: true, ...o }),
  meteors: (o) => ({ kind: "fall", textures: TEX.meteor, alpha: [1, 0], scale: [1.2, 2.4], speed: [900, 1500], angle: [28, 38], life: [1.2, 2], perCell: 0.01, max: 24, min: 3, ...o }),
  lightning: (o) => ({ kind: "lightning", textures: TEX.lightning, interval: [3, 9], ...o }),
  overlay: (color, alpha) => ({ kind: "overlay", color, alpha })
};

/** The layers drawn for each weather. */
export const WEATHER_VISUALS = {
  acidRain: [V.storm({ tint: "a8c890" }), V.rain({ tint: "b6f08a" }), V.splash({ tint: "b6f08a" }), V.overlay(0x6a8a2a, 0.08)],
  blizzard: [V.fog({ tint: "e8f0ff", alpha: 0.45, speed: [60, 120] }), V.snow({ speed: [500, 900], angle: [15, 35], life: [2, 3], perCell: 1.2, max: 5000, prewarm: false }), V.wind({ alpha: [0.25, 0] }), V.overlay(0xdfe8f5, 0.18)],
  downpour: [V.storm(), V.heavyRain(), V.splash({ perCell: 0.3 }), V.overlay(0x1a2430, 0.12)],
  drizzle: [V.clouds({ tint: "cfd6dd" }), V.rain({ alpha: [0.35, 0.05], perCell: 0.2, speed: [1800, 2300], scale: [0.4, 0.6] })],
  dustStorm: [V.fog({ tint: "c9a77a", alpha: 0.45, speed: [120, 260], perCells: 18 }), V.wind({ tint: "d9b98a", alpha: [0.4, 0] }), V.overlay(0xb08a55, 0.18)],
  flashFlood: [V.storm(), V.heavyRain(), V.splash({ perCell: 0.35 }), V.overlay(0x3a3020, 0.12)],
  flooding: [V.clouds({ tint: "c0c8d0" }), V.rain({ perCell: 0.25 }), V.overlay(0x2a4a66, 0.12)],
  fog: [V.fog()],
  freezingTemperatures: [V.overlay(0xbfd8ff, 0.12), V.sparkle({ tint: "dff0ff" })],
  ghostWind: [V.fog({ tint: "b8fff0", alpha: 0.25, speed: [150, 260], perCells: 30 }), V.wind({ tint: "c8fff4", alpha: [0.3, 0] }), V.overlay(0x20403c, 0.1)],
  hail: [V.storm({ alpha: 0.45 }), V.hail(), V.splash({ perCell: 0.1 })],
  healingRain: [V.clouds({ tint: "fff1c2" }), V.rain({ tint: "ffe9a0", perCell: 0.4 }), V.sparkle({ tint: "ffe6a0", perCell: 0.08 }), V.overlay(0xfff0b0, 0.06)],
  heatWave: [V.overlay(0xff9a3c, 0.1), V.sparkle({ tint: "ffd2a0", alpha: [0.35, 0], speed: [10, 30], angle: [260, 280], perCell: 0.03 })],
  heavyFog: [V.fog({ alpha: 0.55, perCells: 20, max: 160 }), V.overlay(0xdde2e6, 0.14)],
  highWinds: [V.clouds({ speed: [150, 300] }), V.wind(), V.leaves({ angle: [-10, 15], speed: [400, 700], life: [3, 5], perCell: 0.03, prewarm: false })],
  hurricane: [V.storm({ speed: [200, 400], alpha: 0.65 }), V.heavyRain({ angle: [35, 50], speed: [4200, 5200], perCell: 1.8 }), V.wind({ alpha: [0.4, 0] }), V.lightning({ interval: [4, 12] }), V.overlay(0x101820, 0.2)],
  lightningStrikes: [V.storm({ alpha: 0.45 }), V.lightning({ interval: [2, 6] })],
  lunarEclipse: [V.overlay(0x5a1010, 0.25)],
  meteorShower: [V.meteors()],
  overcast: [V.clouds({ tint: "b8bec6", alpha: 0.45, perCells: 40, max: 70 }), V.overlay(0x606870, 0.1)],
  psychicStorm: [V.fog({ tint: "c39bff", alpha: 0.25, speed: [30, 80] }), V.cracks({ tint: "e0c8ff" }), V.overlay(0x5a2a8a, 0.12)],
  rain: [V.clouds({ tint: "c8ced6" }), V.rain(), V.splash()],
  sandstorm: [V.fog({ tint: "d8a860", alpha: 0.38, speed: [200, 380], perCells: 20, max: 160 }), V.wind({ tint: "e8c080", alpha: [0.5, 0], perCell: 0.25 }), V.overlay(0xc88a3a, 0.14)],
  shadowFog: [V.fog({ tint: "2a2440", alpha: 0.5, perCells: 15, max: 200 }), V.overlay(0x0a0814, 0.3)],
  sleet: [V.clouds({ tint: "c0c8d0" }), V.rain({ perCell: 0.35, alpha: [0.5, 0.1] }), V.hail({ perCell: 0.15, scale: [0.2, 0.4], tint: "e8f4ff" })],
  smog: [V.fog({ tint: "a7a27a", alpha: 0.45, perCells: 18 }), V.overlay(0x8a8460, 0.15)],
  snow: [V.snow()],
  solarEclipse: [V.overlay(0x000010, 0.45)],
  thunderstorm: [V.storm(), V.heavyRain({ perCell: 1.0 }), V.splash(), V.lightning(), V.overlay(0x141c26, 0.12)],
  tornado: [V.storm({ speed: [250, 450], alpha: 0.6 }), V.wind({ perCell: 0.25, alpha: [0.45, 0] }), V.leaves({ speed: [500, 900], angle: [0, 360], life: [2, 4], perCell: 0.06, prewarm: false }), V.fog({ tint: "8a8070", alpha: 0.25, speed: [200, 350] }), V.overlay(0x202020, 0.15)],
  tropicalStorm: [V.storm(), V.heavyRain({ angle: [55, 65], perCell: 1.4 }), V.wind(), V.splash(), V.overlay(0x14202a, 0.15)],
  // Scenery without rules of their own.
  clouds: [V.clouds()],
  leaves: [V.leaves({ perCell: 0.05 })],
  planarInterference: [V.cracks({ perCell: 0.06, alpha: [0.4, 0] }), V.overlay(0x3a1a5a, 0.06)]
};

const EXTRA = {
  clouds: { name: "Clouds", icon: "fa-cloud-sun" },
  leaves: { name: "Falling Leaves", icon: "fa-leaf" },
  planarInterference: { name: "Planar Interference", icon: "fa-burst" }
};

/* -------------------------------------------- */
/*  Emitter configs                             */
/* -------------------------------------------- */

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const avg = ([a, b]) => (a + b) / 2;

/** Particle density multiplier: the scene's weather intensity and Foundry's performance mode. */
export function weatherDensity() {
  let intensity = 1;
  try { intensity = WEATHER_INTENSITY[canvas.scene?.getFlag("tott", "weatherIntensity")]?.density ?? 1; } catch { /* no scene */ }
  let perf = 1;
  try { perf = [0.5, 0.75, 1, 1.25][game.settings.get("core", "performanceMode")] ?? 1; } catch { /* no setting */ }
  return intensity * perf;
}

/**
 * Build a @pixi/particle-emitter (v5) config from a layer spec, for a scene of the given dimensions.
 * @param {object} spec
 * @param {object} d        canvas.dimensions (sceneRect, size)
 * @param {number} density
 */
export function emitterConfig(spec, d, density = 1) {
  const r = d.sceneRect;
  const cells = Math.max(1, (r.width / d.size) * (r.height / d.size));
  const behaviors = [];
  const tex = spec.textures.length === 1
    ? { type: "textureSingle", config: { texture: spec.textures[0] } }
    : { type: "textureRandom", config: { textures: spec.textures } };
  const tint = spec.tint ? [{ type: "colorStatic", config: { color: spec.tint } }] : [];
  // Sprites scale with the grid so a 50 px grid and a 200 px grid look alike.
  const gs = clamp(d.size / 100, 0.5, 3);
  const scale = { type: "scaleStatic", config: { min: spec.scale[0] * gs, max: spec.scale[1] * gs } };

  if (spec.kind === "drift") {
    const pad = (spec.texW ?? 1024) * spec.scale[1] * gs * 0.6;
    const area = { x: r.x - pad, y: r.y - pad / 2, w: r.width + pad * 2, h: r.height + pad };
    const areaCells = (area.w / d.size) * (area.h / d.size);
    const count = Math.round(clamp((areaCells / spec.perCells) * density, 3, spec.max));
    const speed = spec.speed.map(s => s * gs);
    const life = area.w / avg(speed);
    behaviors.push(
      { type: "alpha", config: { alpha: { list: [{ time: 0, value: 0 }, { time: 0.1, value: spec.alpha }, { time: 0.9, value: spec.alpha }, { time: 1, value: 0 }] } } },
      { type: "moveSpeedStatic", config: { min: speed[0], max: speed[1] } },
      scale,
      { type: "rotationStatic", config: { min: -4, max: 4 } },
      tex, ...tint,
      { type: "spawnShape", config: { type: "rect", data: area } }
    );
    return { lifetime: { min: life * 0.6, max: life }, frequency: (life * 0.8) / count, maxParticles: count, pos: { x: 0, y: 0 }, addAtBack: false, behaviors, prewarm: true };
  }

  const count = Math.round(clamp(cells * spec.perCell * density, spec.min ?? 20, spec.max));
  const life = { min: spec.life[0], max: spec.life[1] };
  const alpha = { type: "alpha", config: { alpha: { list: [{ time: 0, value: spec.alpha[0] }, { time: 1, value: spec.alpha[1] }] } } };

  if (spec.kind === "pop") {
    behaviors.push(alpha, scale, { type: "rotationStatic", config: spec.rotate ? { min: 0, max: 360 } : { min: 0, max: 0 } }, tex, ...tint,
      { type: "spawnShape", config: { type: "rect", data: { x: r.x, y: r.y, w: r.width, h: r.height } } });
    return { lifetime: life, frequency: avg(spec.life) / count, maxParticles: count, pos: { x: 0, y: 0 }, behaviors };
  }

  // "fall": rain, snow, hail, leaves, wind streaks, sparkles and meteors. Spawn up-wind of the scene by the distance a
  // particle travels, so the whole scene is covered.
  const speed = spec.speed.map(s => s * gs);
  const travel = speed[1] * spec.life[1];
  const a = (avg(spec.angle) * Math.PI) / 180;
  const omni = spec.angle[1] - spec.angle[0] >= 180;
  const dx = omni ? 0 : -Math.cos(a) * travel, dy = omni ? 0 : -Math.sin(a) * travel;
  const area = { x: r.x + Math.min(0, dx), y: r.y + Math.min(0, dy), w: r.width + Math.abs(dx), h: r.height + Math.abs(dy) };
  const rotation = spec.spin
    ? { type: "rotation", config: { minStart: spec.angle[0], maxStart: spec.angle[1], minSpeed: spec.spin[0], maxSpeed: spec.spin[1], accel: 0 } }
    : { type: "rotationStatic", config: { min: spec.angle[0], max: spec.angle[1] } };
  behaviors.push(alpha, { type: "moveSpeedStatic", config: { min: speed[0], max: speed[1] } }, scale, rotation, tex, ...tint,
    { type: "spawnShape", config: { type: "rect", data: area } });
  const areaRatio = (area.w * area.h) / Math.max(1, r.width * r.height);
  const n = Math.round(clamp(count * areaRatio, spec.min ?? 20, spec.max * 1.5));
  return { lifetime: life, frequency: avg(spec.life) / n, maxParticles: n, pos: { x: 0, y: 0 }, behaviors, prewarm: !!spec.prewarm };
}

/* -------------------------------------------- */
/*  Layer classes                               */
/* -------------------------------------------- */

const Base = (() => {
  const C = globalThis.PIXI?.Container;
  if (!C) return class {};
  const mixin = globalThis.foundry?.canvas?.containers?.FullCanvasObjectMixin;
  return mixin ? mixin(C) : C;
})();

/** A weather layer: a full-canvas container that Foundry's weather layer creates, plays, stops and destroys. */
class TotTWeatherLayer extends Base {
  static spec = null;

  constructor(options = {}) {
    super();
    this.options = options;
    this.eventMode = "none";
    this.emitters = [];
    try { this.build(); } catch (err) { console.error("ToTT | weather layer", err); }
    // If Foundry does not start the layer itself, start it on the next frame.
    requestAnimationFrame(() => { if (!this._tottPlayed && !this.destroyed) this.play(); });
  }

  build() {}
  play() { this._tottPlayed = true; }
  stop() {}

  destroy(...args) {
    this.stop();
    for (const e of this.emitters) { try { e.destroy(); } catch { /* already gone */ } }
    this.emitters = [];
    return super.destroy(...args);
  }
}

class TotTParticleLayer extends TotTWeatherLayer {
  build() {
    const d = canvas.dimensions;
    const cfg = emitterConfig(this.constructor.spec, d, weatherDensity());
    const prewarm = cfg.prewarm;
    delete cfg.prewarm;
    cfg.autoUpdate = true;
    cfg.emit = false;
    const e = new PIXI.particles.Emitter(this, cfg);
    e._tottPrewarm = prewarm;
    this.emitters.push(e);
  }

  play() {
    super.play();
    for (const e of this.emitters) {
      if (e._tottPrewarm && !e._tottWarmed) {
        e._tottWarmed = true;
        e.autoUpdate = false;
        e.emit = true;
        e.update(e.maxLifetime ?? 30);
        e.autoUpdate = true;
      }
      e.emit = true;
    }
  }

  stop() { for (const e of this.emitters) e.emit = false; }
}

/** A flat colour over the whole canvas (eclipses, heat, smog, storms). */
class TotTOverlayLayer extends TotTWeatherLayer {
  build() {
    const { color, alpha } = this.constructor.spec;
    const r = canvas.dimensions.rect;
    const g = new PIXI.Graphics();
    g.beginFill(color, 1).drawRect(r.x, r.y, r.width, r.height).endFill();
    g.alpha = alpha * clamp(weatherDensity(), 0.6, 1.6);
    this.addChild(g);
  }
}

/** Lightning: a bolt somewhere over the scene with a flash of light, at random intervals. */
class TotTLightningLayer extends TotTWeatherLayer {
  build() {
    const spec = this.constructor.spec;
    const r = canvas.dimensions.rect;
    this.flash = new PIXI.Graphics();
    this.flash.beginFill(0xf4f8ff, 1).drawRect(r.x, r.y, r.width, r.height).endFill();
    this.flash.alpha = 0;
    this.addChild(this.flash);
    this.bolts = this.addChild(new PIXI.Container());
    this.textures = spec.textures.map(t => PIXI.Texture.from(t));
    this.wait = rand(...spec.interval) / 2;
    this.echo = 0;
    let flashes = true, photo = false;
    try { flashes = game.settings.get("tott", "lightningFlashes"); } catch { /* default */ }
    try { photo = game.settings.get("core", "photosensitiveMode"); } catch { /* not in this version */ }
    this.flashes = flashes && !photo;
  }

  play() {
    super.play();
    if (this._ticking) return;
    this._ticking = true;
    canvas.app.ticker.add(this.tick, this);
  }

  stop() {
    if (!this._ticking) return;
    canvas.app?.ticker?.remove(this.tick, this);
    this._ticking = false;
  }

  tick() {
    const dt = Math.min(0.1, (canvas.app.ticker.deltaMS || 16) / 1000);
    this.wait -= dt;
    if (this.wait <= 0) {
      this.strike();
      const [a, b] = this.constructor.spec.interval;
      this.wait = rand(a, b) / clamp(weatherDensity(), 0.5, 2);
    }
    if (this.echo > 0) { this.echo -= dt; if (this.echo <= 0 && this.flashes) this.flash.alpha = 0.3; }
    this.flash.alpha = Math.max(0, this.flash.alpha - dt * 2.4);
    for (const s of [...this.bolts.children]) {
      s.alpha -= dt * (this.flashes ? 1.8 : 0.9);
      if (s.alpha <= 0) s.destroy();
    }
  }

  strike() {
    const d = canvas.dimensions;
    const r = d.sceneRect;
    const s = new PIXI.Sprite(this.textures[Math.floor(Math.random() * this.textures.length)]);
    s.anchor.set(0.5, 0);
    s.position.set(rand(r.x, r.x + r.width), rand(r.y - 0.05 * r.height, r.y + 0.45 * r.height));
    s.scale.set(rand(0.7, 1.5) * clamp(d.size / 100, 0.5, 3));
    s.blendMode = PIXI.BLEND_MODES.ADD;
    s.alpha = this.flashes ? 1 : 0.7;
    this.bolts.addChild(s);
    if (this.flashes) {
      this.flash.alpha = 0.45;
      if (Math.random() < 0.4) this.echo = 0.14;
    }
  }
}

function layerClass(spec, weather, i) {
  const base = { overlay: TotTOverlayLayer, lightning: TotTLightningLayer }[spec.kind] ?? TotTParticleLayer;
  const cls = class extends base { static spec = spec; };
  Object.defineProperty(cls, "name", { value: `TotTWeather_${weather}_${i}` });
  return cls;
}

/* -------------------------------------------- */
/*  Registration                                */
/* -------------------------------------------- */

const ID = (key) => `tott.${key}`;
const keyOf = (id) => (typeof id === "string" && id.startsWith("tott.") ? id.slice(5) : null);
const info = (key) => WEATHER_CATALOG[key] ?? EXTRA[key] ?? null;

export function registerWeather() {
  game.settings.register("tott", "weatherChat", {
    name: "TOTT.Weather.Setting.Chat", hint: "TOTT.Weather.Setting.ChatHint", scope: "world", config: true, type: String, default: "public",
    choices: { public: "TOTT.Weather.Setting.ChatPublic", gm: "TOTT.Weather.Setting.ChatGM", off: "TOTT.Weather.Setting.ChatOff" }
  });
  game.settings.register("tott", "lightningFlashes", {
    name: "TOTT.Weather.Setting.Flashes", hint: "TOTT.Weather.Setting.FlashesHint", scope: "client", config: true, type: Boolean, default: true
  });

  if (!CONFIG.weatherEffects) return;
  const entries = {};
  for (const [key, layers] of Object.entries(WEATHER_VISUALS)) {
    const w = info(key);
    entries[ID(key)] = {
      id: ID(key),
      label: `ToTT · ${w.name}`,
      effects: layers.map((spec, i) => ({ id: `${ID(key)}.${i}`, effectClass: layerClass(spec, key, i), ...(spec.perf ? { performanceLevel: spec.perf } : {}) }))
    };
  }
  CONFIG.weatherEffects = { ...(CONFIG.weatherEffects ?? {}), ...entries };

  Hooks.on("updateScene", onUpdateScene);
}

function onUpdateScene(scene, changes) {
  // A new intensity changes particle density: rebuild the weather of the scene being viewed.
  if (foundry.utils.hasProperty(changes, "flags.tott.weatherIntensity") && scene.id === canvas?.scene?.id) {
    try { canvas.weather?.initializeEffects?.(); } catch (err) { console.warn("ToTT | weather refresh", err); }
  }
  if (!("weather" in changes) || !game.users.activeGM?.isSelf) return;
  if (game.settings.get("tott", "weatherChat") === "off" || !WEATHER_CATALOG[keyOf(scene.weather)]) return;
  weather.postCard(scene);
}

/* -------------------------------------------- */
/*  API                                         */
/* -------------------------------------------- */

export const weather = {
  catalog: WEATHER_CATALOG,
  intensities: WEATHER_INTENSITY,
  visuals: WEATHER_VISUALS,
  textures: TEX,
  idFor: ID,
  keyOf,

  /** The weather of a scene: { id, key, label, icon, intensity, intensityLabel, tooltip }, or null for none. */
  current(scene = canvas?.scene) {
    const id = scene?.weather;
    if (!id) return null;
    const key = keyOf(id);
    const w = key ? info(key) : null;
    const core = CONFIG.weatherEffects?.[id];
    const intensity = scene.getFlag?.("tott", "weatherIntensity") ?? "moderate";
    const intensityLabel = w && WEATHER_CATALOG[key] ? L(`TOTT.Weather.Intensity.${intensity}`) : "";
    const plain = w?.html ? w.html.replace(/<[^>]+>/g, "") : "";
    return {
      id, key, label: w?.name ?? (core?.label ? L(core.label) : id), icon: w?.icon ?? "fa-cloud-sun", intensity, intensityLabel,
      tooltip: [w?.name ?? "", intensityLabel ? `(${intensityLabel})` : "", plain].filter(Boolean).join(" ")
    };
  },

  /** Choices for the calendar's weather controls. */
  controls(scene) {
    const current = scene?.weather ?? "";
    const tott = [], core = [];
    for (const [id, e] of Object.entries(CONFIG.weatherEffects ?? {})) {
      const key = keyOf(id);
      const opt = { id, label: key ? info(key)?.name ?? id : L(e.label ?? id), selected: id === current };
      (key ? tott : core).push(opt);
    }
    tott.sort((a, b) => a.label.localeCompare(b.label));
    core.sort((a, b) => a.label.localeCompare(b.label));
    const groups = [{ label: L("TOTT.Weather.GroupToTT"), options: tott }];
    if (core.length) groups.push({ label: L("TOTT.Weather.GroupCore"), options: core });
    return {
      groups,
      intensities: Object.fromEntries(Object.keys(WEATHER_INTENSITY).map(k => [k, L(`TOTT.Weather.Intensity.${k}`)])),
      intensity: scene?.getFlag?.("tott", "weatherIntensity") ?? "moderate",
      hasRules: !!WEATHER_CATALOG[keyOf(current)]
    };
  },

  async setWeather(scene, id) {
    if (!game.user.isGM || !scene) return;
    return scene.update({ weather: id ?? "" });
  },

  async setIntensity(scene, value) {
    if (!game.user.isGM || !scene || !WEATHER_INTENSITY[value]) return;
    return scene.setFlag("tott", "weatherIntensity", value);
  },

  /** Chat card with the scene weather's rules (Chapter 21.4). */
  async postCard(scene = canvas?.scene) {
    const key = keyOf(scene?.weather);
    const w = WEATHER_CATALOG[key];
    if (!w) return;
    const ik = scene.getFlag?.("tott", "weatherIntensity") ?? "moderate";
    const I = WEATHER_INTENSITY[ik];
    const mode = game.settings.get("tott", "weatherChat");
    const content = `<div class="tott-weather-card">
      <header><i class="fa-solid ${w.icon}"></i><h3>${w.name}</h3>${w.supernatural ? `<span class="tag">${L("TOTT.Weather.Supernatural")}</span>` : ""}</header>
      <p>${w.html}</p>
      <p class="intensity"><strong>${L(`TOTT.Weather.Intensity.${ik}`)}</strong> · ${F("TOTT.Weather.IntensityLine", { dc: I.dc, travel: I.travel, exposure: I.exposure })}</p>
      <p class="hint">${F("TOTT.Weather.CardScene", { scene: scene.name })}</p></div>`;
    return ChatMessage.create({
      speaker: { alias: L("TOTT.Weather.Title") }, content,
      whisper: mode === "gm" ? game.users.filter(u => u.isGM).map(u => u.id) : []
    });
  }
};
