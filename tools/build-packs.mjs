// Compile packs/_source/<pack>/*.json into Foundry LevelDB packs.
// Usage: npm install && npm run build:packs     (close Foundry first)
// Reverse (after editing packs inside Foundry): npm run extract:packs
import { compilePack, extractPack } from "@foundryvtt/foundryvtt-cli";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const packs = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8")).packs.map(p => p.name);
const extract = process.argv.includes("--extract");

for (const name of packs) {
  const src = path.join(root, "packs/_source", name);
  const dest = path.join(root, "packs", name);
  if (extract) {
    fs.rmSync(src, { recursive: true, force: true });
    await extractPack(dest, src, { log: false });
  } else {
    fs.rmSync(dest, { recursive: true, force: true });
    await compilePack(src, dest, { log: false });
  }
  console.log(`${extract ? "extracted" : "compiled"} ${name}`);
}
