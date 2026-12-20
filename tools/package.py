#!/usr/bin/env python3
"""Assemble an installable Foundry VTT system package.

Produces:
  dist/tott/                  the folder to copy into  <Foundry Data>/systems/
  dist/tott-v<version>.zip    the same folder, zipped (manual install or manifest "download")
  dist/system.json            copy of the manifest (to host next to the zip)

Only runtime files are included: JSON pack sources, build tools and repo files are left out.
Run from anywhere:  python3 tools/package.py   (rebuild packs first if you edited packs/_source)
"""
import json, shutil, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
manifest = json.loads((ROOT / "system.json").read_text(encoding="utf-8"))
sid, version = manifest["id"], manifest["version"]

# What Foundry loads at runtime.
INCLUDE = ["system.json", "README.md", "LICENSE", *manifest["esmodules"], "module", "templates", "styles", "lang", "assets"]
INCLUDE += [p["path"] for p in manifest.get("packs", [])]
SKIP_NAMES = {"LOCK", "LOG", "LOG.old", ".DS_Store", "Thumbs.db"}

def problems():
    """Every path the manifest names must exist before we package."""
    need = [*manifest["esmodules"], *manifest.get("styles", []), *[l["path"] for l in manifest.get("languages", [])]]
    out = [f"missing file: {p}" for p in need if not (ROOT / p).is_file()]
    for p in manifest.get("packs", []):
        d = ROOT / p["path"]
        if not (d / "CURRENT").is_file():
            out.append(f"pack not compiled: {p['path']} (run: npm run build:packs)")
    return out

errs = problems()
if errs:
    print("\n".join(errs)); sys.exit(1)

shutil.rmtree(DIST, ignore_errors=True)
target = DIST / sid
for rel in INCLUDE:
    src = ROOT / rel
    if not src.exists():
        continue
    dst = target / rel
    if src.is_dir():
        shutil.copytree(src, dst, ignore=shutil.ignore_patterns(*SKIP_NAMES))
    else:
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)

zip_path = DIST / f"{sid}-v{version}.zip"
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(target.rglob("*")):
        z.write(f, f.relative_to(DIST).as_posix())   # entries start with "tott/"
shutil.copy2(ROOT / "system.json", DIST / "system.json")

files = sum(1 for f in target.rglob("*") if f.is_file())
print(f"{target}  ({files} files)\n{zip_path}  ({zip_path.stat().st_size // 1024} KiB)")
