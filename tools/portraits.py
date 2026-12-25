#!/usr/bin/env python3
"""
Build assets/portraits/index.json, the list of random portraits the Character Creator picks from.

Layout:  assets/portraits/<race>/<ethnicity>/<sex>-<n>.<ext>
  race       the race's identifier (dwarf, cat-kin, human, ...)
  ethnicity  the ethnicity's name in lower case with dashes (argung, half-elf, cand-ador, ...), or _any for the whole race
  sex        male or female;  n = 1, 2, 3, ...;  ext = webp, png, jpg, jpeg, avif

  python3 tools/portraits.py              # write index.json from the folders
  python3 tools/portraits.py --skeleton   # also create an empty folder for every race and ethnicity in the compendium
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORTRAITS = ROOT / "assets" / "portraits"
RACES = ROOT / "packs" / "_source" / "races"
IMG = re.compile(r"^(male|female)-.+\.(webp|png|jpe?g|avif)$", re.I)


def slug(text):
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", str(text).lower()))


def natural(name):
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", name.lower())]


def skeleton():
    made = 0
    for f in sorted(RACES.glob("*.json")):
        data = json.loads(f.read_text(encoding="utf-8"))
        eths = data.get("system", {}).get("ethnicities") or []
        if not eths:
            continue
        race = data["system"].get("identifier") or slug(data["name"])
        for e in eths:
            d = PORTRAITS / race / slug(e["name"])
            if not d.exists():
                d.mkdir(parents=True)
                made += 1
    print(f"created {made} folders")


def build():
    portraits = {}
    for d in sorted(p for p in PORTRAITS.glob("*/*") if p.is_dir()):
        entry = {"male": [], "female": []}
        for f in sorted(d.iterdir(), key=lambda p: natural(p.name)):
            m = IMG.match(f.name)
            if m:
                entry[m.group(1).lower()].append(f.name)
        if entry["male"] or entry["female"]:
            portraits[f"{d.parent.name}/{d.name}"] = entry
    out = {"version": 1, "portraits": portraits}
    (PORTRAITS / "index.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    n = sum(len(v["male"]) + len(v["female"]) for v in portraits.values())
    print(f"index.json: {n} portraits in {len(portraits)} race/ethnicity folders")


if __name__ == "__main__":
    PORTRAITS.mkdir(parents=True, exist_ok=True)
    if "--skeleton" in sys.argv:
        skeleton()
    build()
