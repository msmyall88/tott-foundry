#!/usr/bin/env python3
"""Assemble an installable Foundry VTT system package.

Produces:
  dist/tott/                  the folder to copy into  <Foundry Data>/systems/
  dist/tott.zip               the same files, zipped with system.json at the archive root (manifest "download")
  dist/tott-v<version>-manual-install.zip   the same files inside a "tott/" folder, to unzip into Data/systems/
  dist/system.json            copy of the manifest (host it next to the zip; this is the "manifest" URL)

Only runtime files are included: JSON pack sources, build tools and repo files are left out.

Usage:
  python3 tools/package.py                                  local build, system.json as it is in the repository
  python3 tools/package.py --repo OWNER/REPO --tag v0.2.0   release build: version, url, manifest and download
                                                            are filled in for a GitHub release of that tag
  ... --private                                             release build of a private repository: no manifest or
                                                            download URL, since Foundry cannot fetch them (it does
                                                            not sign in to GitHub); install with the manual zip
Rebuild the packs first (npm run build:packs) if you edited packs/_source.
"""
import argparse, json, shutil, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

ap = argparse.ArgumentParser()
ap.add_argument("--repo", help="GitHub OWNER/REPO the release is published from")
ap.add_argument("--tag", help="release tag, e.g. v0.2.0 (the version is taken from it)")
ap.add_argument("--private", action="store_true", help="the repository is private: leave out the manifest and download URLs")
args = ap.parse_args()

manifest = json.loads((ROOT / "system.json").read_text(encoding="utf-8"))
sid = manifest["id"]
if args.repo and args.tag:
    version = args.tag[1:] if args.tag.lower().startswith("v") else args.tag
    base = f"https://github.com/{args.repo}"
    manifest.update({
        "version": version,
        "url": base,
        "manifest": f"{base}/releases/latest/download/system.json",
        "download": f"{base}/releases/download/{args.tag}/{sid}.zip",
        "bugs": f"{base}/issues",
        "changelog": f"{base}/releases/tag/{args.tag}"
    })
    if args.private:
        # Foundry fetches manifests without signing in, so private-repository URLs always fail
        # ("No system manifest found"). Without them Foundry treats the system as manually updated.
        manifest.pop("manifest", None)
        manifest.pop("download", None)
elif args.repo or args.tag:
    sys.exit("--repo and --tag must be given together")

# What Foundry loads at runtime.
INCLUDE = ["README.md", "LICENSE", "CHANGELOG.md", *manifest["esmodules"], "module", "templates", "styles", "lang", "assets", "dsn"]
INCLUDE += [p["path"] for p in manifest.get("packs", [])]
# Files inside an included folder (dsn/main.js inside dsn) come with the folder.
_dirs = {i.rstrip("/") for i in INCLUDE if (ROOT / i).is_dir()}
INCLUDE = list(dict.fromkeys(i for i in INCLUDE if not any(i != d and i.startswith(d + "/") for d in _dirs)))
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
text = json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"
(target / "system.json").write_text(text, encoding="utf-8")
(DIST / "system.json").write_text(text, encoding="utf-8")

zip_path = DIST / f"{sid}.zip"
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(target.rglob("*")):
        z.write(f, f.relative_to(target).as_posix())   # system.json at the archive root (Foundry's installer)

# Manual install: everything inside a "tott/" folder, so it can be unzipped straight into Data/systems/.
manual_path = DIST / f"{sid}-v{manifest['version']}-manual-install.zip"
with zipfile.ZipFile(manual_path, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(target.rglob("*")):
        z.write(f, f.relative_to(DIST).as_posix())     # entries start with "tott/"

files = sum(1 for f in target.rglob("*") if f.is_file())
print(f"version {manifest['version']} (compatibility {manifest['compatibility']})\n{target}  ({files} files)")
for p in (zip_path, manual_path): print(f"{p}  ({p.stat().st_size // 1024} KiB)")
if manifest.get("manifest"):
    print(f"manifest: {manifest['manifest']}\ndownload: {manifest['download']}")
else:
    print("no manifest URL: install and update with the manual-install zip")
