/**
 * Random portraits for the Character Creator, chosen by race, ethnicity and sex.
 *
 * Portraits live in the system at assets/portraits/<race>/<ethnicity>/<sex>-<n>.<ext> (race = the race's identifier,
 * ethnicity = its name in lower case with dashes, sex = male or female), listed in assets/portraits/index.json by
 * tools/portraits.py. A GM can also point the "Portrait Folder" setting at a folder of their own with the same layout
 * (for example worlds/my-world/portraits); its pictures are used first, so they survive system updates.
 */
const ROOT = "systems/tott/assets/portraits";
const IMG = /\.(webp|png|jpe?g|avif|gif|svg)$/i;
export const portraitSlug = (t) => String(t ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function registerPortraitSettings() {
  game.settings.register("tott", "portraitFolder", {
    name: "TOTT.Portraits.Setting.Folder", hint: "TOTT.Portraits.Setting.FolderHint", scope: "world", config: true, type: String, default: "",
    filePicker: "folder"
  });
}

let manifest = null;
async function loadManifest() {
  if (manifest) return manifest;
  try {
    const res = await fetch(`${ROOT}/index.json`, { cache: "no-cache" });
    manifest = res.ok ? await res.json() : {};
  } catch { manifest = {}; }
  return manifest;
}

/** Pictures for one race/ethnicity/sex in the world folder (if the user may browse files). */
async function browseWorld(folder, race, ethnicity, sexes) {
  const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  if (!FP?.browse) return [];
  const out = [];
  for (const dir of [`${folder}/${race}/${ethnicity}`, `${folder}/${race}`]) {
    try {
      const res = await FP.browse("data", dir);
      const files = (res?.files ?? []).filter(f => IMG.test(f) && sexes.some(s => decodeURIComponent(f.split("/").pop()).toLowerCase().startsWith(`${s}-`)));
      if (files.length) { out.push(...files); break; }
    } catch { /* folder missing or no permission */ }
  }
  return out;
}

/** Every portrait that fits; any sex other than male or female draws from both. */
export async function portraitsFor({ race, ethnicity, sex }) {
  const r = portraitSlug(race), e = portraitSlug(ethnicity);
  if (!r) return [];
  const sexes = sex === "male" || sex === "female" ? [sex] : ["male", "female"];
  let folder = "";
  try { folder = String(game.settings.get("tott", "portraitFolder") ?? "").replace(/\/+$/, ""); } catch { /* not registered */ }
  if (folder) {
    const own = await browseWorld(folder, r, e, sexes);
    if (own.length) return own;
  }
  const m = (await loadManifest())?.portraits ?? {};
  for (const key of [`${r}/${e}`, `${r}/_any`]) {
    const entry = m[key];
    if (!entry) continue;
    const files = sexes.flatMap(s => (entry[s] ?? []).map(f => `${ROOT}/${key}/${f}`));
    if (files.length) return files;
  }
  return [];
}

/** A random fitting portrait, avoiding `current` when there is a choice; null when there is none. */
export async function randomPortrait(opts, current = null) {
  const files = await portraitsFor(opts);
  const pool = files.length > 1 ? files.filter(f => f !== current) : files;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
