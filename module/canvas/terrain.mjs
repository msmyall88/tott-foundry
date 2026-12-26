/**
 * Difficult terrain painted per grid square (Walls controls → Difficult Terrain).
 *
 * The squares are stored on the scene (flags.tott.terrain, a list of "i,j" grid offsets) and drawn as a dotted line
 * just inside each square's edge. A creature moving into one spends 5 ft more movement (combat movement tracking),
 * unless it ignores difficult terrain (Active Effect flag flags.tott.ignoreDifficultTerrain = true) or a feature
 * changes the cost (flags.tott.difficultTerrainCost = feet per square). Flying, blinking and displacement ignore it.
 */
const L = (k) => game.i18n.localize(k);
const TOOL = "tottTerrain";
const FREE_ACTIONS = new Set(["fly", "blink", "displace", "burrow"]);

export const terrainKey = (o) => `${o.i},${o.j}`;

/** The scene's difficult squares as a Set of "i,j" keys. */
export function terrainSet(scene) {
  const list = scene?.getFlag?.("tott", "terrain");
  return new Set(Array.isArray(list) ? list : []);
}

/** The centre of a token placed at a waypoint (top-left x/y, size in grid units). */
function centerOf(doc, w) {
  if (!w) return null;
  if (typeof doc?.getCenterPoint === "function") {
    try { return doc.getCenterPoint(w); } catch { /* older signature */ }
  }
  const size = globalThis.canvas?.dimensions?.size ?? 100;
  return { x: w.x + ((w.width ?? doc?.width ?? 1) * size) / 2, y: w.y + ((w.height ?? doc?.height ?? 1) * size) / 2, action: w.action };
}

/**
 * Extra movement (ft) for the difficult squares entered along a path.
 * @param {TokenDocument} doc
 * @param {object[]} waypoints  origin first, then the waypoints passed (top-left positions)
 */
export function terrainCost(doc, waypoints, actor = doc?.actor) {
  const canvas = globalThis.canvas;
  const set = terrainSet(doc?.parent);
  if (!set.size || !canvas?.grid || canvas.grid.isGridless || typeof canvas.grid.getDirectPath !== "function") return 0;
  if (actor?.flags?.tott?.ignoreDifficultTerrain) return 0;
  const per = Number.isFinite(Number(actor?.flags?.tott?.difficultTerrainCost)) ? Number(actor.flags.tott.difficultTerrainCost) : 5;
  const pts = waypoints.filter(Boolean);
  let count = 0;
  for (let k = 1; k < pts.length; k++) {
    if (FREE_ACTIONS.has(pts[k].action)) continue;
    const a = centerOf(doc, pts[k - 1]), b = centerOf(doc, pts[k]);
    if (!a || !b) continue;
    const spaces = canvas.grid.getDirectPath([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]) ?? [];
    for (const o of spaces.slice(1)) if (set.has(terrainKey(o))) count++;
  }
  return count * per;
}

/* -------------------------------------------- */
/*  Drawing                                     */
/* -------------------------------------------- */

let gfx = null;

function dashedLine(g, a, b, dash = 6, gap = 4) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (!len) return;
  const ux = dx / len, uy = dy / len;
  for (let t = 0; t < len; t += dash + gap) {
    const e = Math.min(t + dash, len);
    g.moveTo(a.x + ux * t, a.y + uy * t).lineTo(a.x + ux * e, a.y + uy * e);
  }
}

/** The square's corners pulled in towards its centre. */
function insetVertices(offset) {
  const grid = canvas.grid;
  const c = grid.getCenterPoint(offset);
  const verts = typeof grid.getVertices === "function" ? grid.getVertices(offset) : (() => {
    const tl = grid.getTopLeftPoint(offset), s = grid.size;
    return [{ x: tl.x, y: tl.y }, { x: tl.x + s, y: tl.y }, { x: tl.x + s, y: tl.y + s }, { x: tl.x, y: tl.y + s }];
  })();
  return verts.map(v => ({ x: c.x + (v.x - c.x) * 0.82, y: c.y + (v.y - c.y) * 0.82 }));
}

export function drawTerrain(set = terrainSet(canvas?.scene)) {
  if (!canvas?.ready || !canvas.interface) return;
  if (!gfx || gfx.destroyed) {
    gfx = new PIXI.Graphics();
    gfx.name = "tottTerrain";
    gfx.eventMode = "none";
    gfx.zIndex = -100;
    canvas.interface.sortableChildren = true;
    canvas.interface.addChild(gfx);
  }
  gfx.clear();
  if (canvas.grid.isGridless) return;
  const s = Math.max(1, canvas.grid.size / 100);
  const dash = 6 * s, gap = 4 * s;
  for (const pass of [{ w: 3 * s, c: 0x000000, a: 0.55 }, { w: 1.5 * s, c: 0xf3e3b5, a: 0.95 }]) {
    gfx.lineStyle(pass.w, pass.c, pass.a);
    for (const key of set) {
      const [i, j] = key.split(",").map(Number);
      const v = insetVertices({ i, j });
      for (let k = 0; k < v.length; k++) dashedLine(gfx, v[k], v[(k + 1) % v.length], dash, gap);
    }
  }
}

/* -------------------------------------------- */
/*  Painting                                    */
/* -------------------------------------------- */

let painter = null;

function startPainting() {
  if (!game.user.isGM || !canvas?.ready || painter) return;
  const working = terrainSet(canvas.scene);
  let mode = null;
  const overlay = new PIXI.Container();
  overlay.name = "tottTerrainPainter";
  overlay.eventMode = "static";
  overlay.cursor = "crosshair";
  overlay.hitArea = canvas.dimensions.rect;
  overlay.zIndex = 1000;
  const paint = (ev) => {
    const p = ev.getLocalPosition(canvas.stage);
    const key = terrainKey(canvas.grid.getOffset(p));
    mode ??= working.has(key) ? "erase" : "paint";
    if (mode === "paint") working.add(key); else working.delete(key);
    drawTerrain(working);
  };
  const finish = async () => {
    if (mode === null) return;
    mode = null;
    await canvas.scene.setFlag("tott", "terrain", [...working]);
  };
  overlay.on("pointerdown", (ev) => { if (ev.button !== 0) return; ev.stopPropagation(); paint(ev); });
  overlay.on("pointermove", (ev) => { if (mode) { ev.stopPropagation(); paint(ev); } });
  overlay.on("pointerup", (ev) => { ev.stopPropagation(); finish(); });
  overlay.on("pointerupoutside", () => finish());
  canvas.interface.sortableChildren = true;
  canvas.interface.addChild(overlay);
  painter = overlay;
  ui.notifications?.info(L("TOTT.Terrain.PaintHint"));
}

function stopPainting() {
  if (!painter) return;
  painter.destroy({ children: true });
  painter = null;
}

const activeTool = () => game.activeTool ?? ui.controls?.tool?.name ?? ui.controls?.activeTool;

function syncPainter() {
  const layer = ui.controls?.control?.name ?? ui.controls?.activeControl;
  if (activeTool() === TOOL && (layer === "walls" || layer === undefined)) startPainting();
  else stopPainting();
}

export function registerTerrain() {
  Hooks.on("getSceneControlButtons", (controls) => {
    if (!game.user.isGM) return;
    const tool = { name: TOOL, title: "TOTT.Terrain.Tool", icon: "fa-solid fa-mountain-sun", order: 50, button: false, visible: true };
    if (Array.isArray(controls)) {
      const walls = controls.find(c => c.name === "walls");
      walls?.tools?.push(tool);
      walls?.tools?.push({ name: "tottTerrainClear", title: "TOTT.Terrain.Clear", icon: "fa-solid fa-eraser", button: true, onClick: clearTerrain, visible: true });
    } else if (controls?.walls?.tools) {
      controls.walls.tools[TOOL] = { ...tool, onChange: () => setTimeout(syncPainter, 0) };
      controls.walls.tools.tottTerrainClear = { name: "tottTerrainClear", title: "TOTT.Terrain.Clear", icon: "fa-solid fa-eraser", order: 51, button: true, visible: true, onChange: clearTerrain };
    }
  });
  Hooks.on("renderSceneControls", () => setTimeout(syncPainter, 0));
  Hooks.on("canvasReady", () => { gfx = null; stopPainting(); drawTerrain(); syncPainter(); });
  Hooks.on("canvasTearDown", () => { stopPainting(); gfx = null; });
  Hooks.on("updateScene", (scene, change) => {
    if (scene.id === canvas?.scene?.id && foundry.utils.hasProperty(change, "flags.tott")) drawTerrain();
  });
}

async function clearTerrain() {
  if (!game.user.isGM || !canvas?.scene) return;
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: L("TOTT.Terrain.Clear") }, content: `<p>${L("TOTT.Terrain.ClearConfirm")}</p>`, rejectClose: false
  });
  if (ok) await canvas.scene.setFlag("tott", "terrain", []);
}
