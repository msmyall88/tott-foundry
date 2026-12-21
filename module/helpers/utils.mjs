/**
 * Convert numeric-keyed objects produced by form serialisation back into arrays
 * for every path that is an array in the document's current source data.
 * @param {object} expanded   expanded form data (foundry.utils.expandObject)
 * @param {object} source     the document's current source data at the same level
 */
export function fixArrays(expanded, source) {
  if (!expanded || typeof expanded !== "object") return expanded;
  for (const [k, v] of Object.entries(expanded)) {
    const src = source?.[k];
    if (Array.isArray(src) && v && typeof v === "object" && !Array.isArray(v)) {
      const arr = foundry.utils.deepClone(src);
      for (const [i, entry] of Object.entries(v)) {
        const idx = Number(i);
        if (!Number.isInteger(idx)) continue;
        if (entry && typeof entry === "object" && arr[idx] && typeof arr[idx] === "object") arr[idx] = foundry.utils.mergeObject(arr[idx], fixArrays(entry, arr[idx]), { inplace: false });
        else arr[idx] = entry;
      }
      expanded[k] = arr;
    } else if (v && typeof v === "object" && !Array.isArray(v) && src && typeof src === "object") {
      fixArrays(v, src);
    }
  }
  return expanded;
}

/** Signed number string. */
export const signed = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `${Number(n)}`);

/** Localize-or-return helper. */
export const loc = (k) => (game.i18n.has(k) ? game.i18n.localize(k) : k);
