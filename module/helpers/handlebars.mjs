import { signed } from "./utils.mjs";

export function registerHandlebarsHelpers() {
  const H = Handlebars;
  H.registerHelper("tottSigned", (n) => signed(n ?? 0));
  H.registerHelper("gt", (a, b) => Number(a) > Number(b));
  H.registerHelper("lt", (a, b) => Number(a) < Number(b));
  H.registerHelper("gte", (a, b) => Number(a) >= Number(b));
  H.registerHelper("lte", (a, b) => Number(a) <= Number(b));
  H.registerHelper("tottEq", (a, b) => a === b);
  H.registerHelper("tottNe", (a, b) => a !== b);
  H.registerHelper("tottOr", (...args) => args.slice(0, -1).some(Boolean));
  H.registerHelper("tottAnd", (...args) => args.slice(0, -1).every(Boolean));
  H.registerHelper("tottNot", (a) => !a);
  H.registerHelper("tottIncludes", (arr, v) => Array.isArray(arr) ? arr.includes(v) : (arr instanceof Set ? arr.has(v) : false));
  H.registerHelper("tottPct", (v, max) => (Number(max) ? Math.clamp(Math.round((Number(v) / Number(max)) * 100), 0, 100) : 0));
  H.registerHelper("tottConfig", (path) => foundry.utils.getProperty(CONFIG.TOTT, path));
  H.registerHelper("tottLookup", (obj, key) => obj?.[key]);
  H.registerHelper("tottJoin", (arr, sep) => Array.isArray(arr) ? arr.join(typeof sep === "string" ? sep : ", ") : "");
  H.registerHelper("tottRange", (n) => Array.from({ length: Number(n) || 0 }, (_, i) => i));
  H.registerHelper("tottAdd", (a, b) => Number(a) + Number(b));
  H.registerHelper("tottMath", (a, op, b) => {
    a = Number(a); b = Number(b);
    return ({ "+": a + b, "-": a - b, "*": a * b, "/": b ? a / b : 0 })[op];
  });
  H.registerHelper("tottDefault", (v, d) => (v === undefined || v === null || v === "" ? d : v));
}
