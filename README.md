# Tomes of Tales & Treasures for Foundry VTT v14

A game system for playing **Tomes of Tales & Treasures (ToTT)** in Foundry Virtual Tabletop **v14**. Its sheets, roll workflow and chat-card automation are modelled on the D&D 5e system for Foundry.

> **Status: 0.2.2, in early testing in a running Foundry world.** The system was built against the Foundry v14 API reference (build 14.368) and declares support for Foundry **v13 and v14**; v13 uses the same APIs but is less certain. Every script passes a syntax check, every template compiles and renders in a test harness, every compendium document passes a schema check, and the dice compiler, derived-stat maths and damage engine pass standalone tests. Expect a round of small fixes on first launch: check the browser console (F12) for errors and report them as issues.

## Installation

### From the manifest URL (recommended)

1. In Foundry's setup screen, open **Game Systems → Install System**.
2. Paste this into **Manifest URL** at the bottom and click **Install**:

   ```
   https://github.com/msmyall88/tott-foundry/releases/latest/download/system.json
   ```

3. Create a world with **Tomes of Tales & Treasures**.
4. In the world, open **Settings → System Settings** and pick the **Campaign Ruleset**.
5. Open the **ToTT System Guide** journal in the *ToTT Rules Reference* compendium.

Foundry checks the same URL for updates, so new releases show up under *Update* on the Game Systems tab.

The repository must be **public** for this to work: Foundry downloads the files without signing in to GitHub.

### Manual install

1. Download `tott-v<version>-manual-install.zip` from the [latest release](https://github.com/msmyall88/tott-foundry/releases/latest).
2. Close Foundry. Unzip the archive into your Foundry **Data** folder's `systems` directory. It contains a `tott` folder, so you end up with `Data/systems/tott/system.json`. The folder name must be exactly `tott`.
   - Windows: `%localappdata%/FoundryVTT/Data/systems/`
   - macOS: `~/Library/Application Support/FoundryVTT/Data/systems/`
   - Linux: `~/.local/share/FoundryVTT/Data/systems/`
   - Hosted servers: upload the `tott` folder to `Data/systems/` with the host's file manager.
3. Start Foundry and create a world with the system.

If you already have a `tott` folder there, delete it first so no old files are left behind.

### Troubleshooting

- **"Compatibility Unknown" and the system is missing from *Create World*.** Your Foundry is older than the versions this system supports. Check the version number on Foundry's setup screen and use v13 or v14.
- **The system does not appear at all.** Check that the path is exactly `Data/systems/tott/system.json`, not `Data/systems/tott/tott/system.json`.
- **A sheet or button misbehaves.** Press F12, open the *Console* tab, and send the red error lines.

## What's included

### Actors
| Type | Sheet |
|---|---|
| Character | Overview, Attributes, Combat, Skills, Powers, Equipment, Character, Roleplay, Advancement, Effects, plus an ERP tab when that setting is on |
| NPC | Compact stat-block sheet |
| Mount | Riders, allowed-item restrictions, mount stats |
| Structure | Buildings, ships and vehicles: sections, rooms, facilities, staff |

### Items
Race, Class, Background, Profession, Weapon, Armor, Equipment, Material, Feature, Maneuver, Spell, Ability and Faction. Every type can be created and edited from scratch, and every type has:
- **Quick Notes, Description, Hidden Description and GM Notes**. Quick notes appear in the Note column on character sheets; the hidden description is visible to the GM, and to the owner once the item is identified;
- a **Modifiers** list. It can change rolls (bonuses, extra dice, advantage, upgrades, protection, doubt, rerolls, explosions, crit range, take-a-number) and statistics (maximum HP and resources, lifespan, attributes, compound attributes, AC, movement, senses, actions, carry weight and more);
- **Active Effects** with attribute-key autocomplete, suppressed while the item is unequipped or the feature is disabled;
- **Grants**: items it adds when it is added, at a chosen class level, optionally with a player choice. Upgrades ("Name II") replace the earlier rank, or the feature named in *Replaces*. Removing the source removes what it granted.

Weapons, armor and equipment also have a **Crafting** tab: drop Materials on it and set each one's share of the item. Craft level and materials adjust weight, value, HP, durability, AC, DP, CP, damage and resistances. Item names are coloured by craft level; damaged items get a red outline and broken items a red strike-through.

### Automation
- **Dice engine**: ToTT notation on top of Foundry dice, such as `1d20a2`, `1d8u1`, `3d6p1`, `1d20tk10` and `1d20+5 vs dc15`. See *Dice Notation* in the guide.
- **Roll dialog**: optional modifiers, advantage, upgrades, bonuses and penalties, target and roll mode, with a live formula preview. Sub-skills with several related attributes ask which one to use.
- **Attacks**: work with or without targets. With a target, the card shows Dodge, Hit, Glancing Blow, Miss or Critical, using Critical Protection and GAC/FAC/DAC. Weapon keywords feed into the roll, ammunition is chosen from the inventory and consumed, and a fumble degrades the weapon.
- **Damage**: each recipient applies its own DP and immunity, resistance, weakness or vulnerability per damage type, plus Penetration, Non-Lethal, temporary HP and dying thresholds. The GM can undo. Players' damage on tokens they don't own is relayed to the GM.
- **Saves, checks, skills and success rolls**: a 20 is a fumble and a 1 a critical success only on roll-under checks. The Success Roll window handles normal and crafting success rolls with any number of dice.
- **Spellcasting**: arcane spends mana with Mana Burn, divine spends favor, eldritch requires preparation. Upcasting asks for the level and uses each spell's upcast step; channelled spells have damage and healing per channel.
- **Combat**: Initiative or Enthusiasm initiative (social encounters), tie-breaking, extra turn on a natural 20, skipped turn on a natural 1, Hardcore per-round rerolls, action economy with its sources shown, dying progression and post-combat recovery.
- **Rests**: Combat Recovery, Short, Long and Extended, with chat summaries.
- **Advancement**: XP purchases of attributes, sub-skills, proficiencies, class levels, extra actions (1000 XP), languages (100 XP to speak, 100 XP to read and write) and feats, through the compendium browser with requirement checks. Every purchase is recorded and can be reversed.
- **Character creation**: one-time attribute generator in the sheet header (a GM can reopen it), sex-based modifiers (optional setting), life stage from age and race, and class, background and profession sub-skills transferred automatically.
- **Conditions**: Foundry's default status effects are replaced by the ToTT conditions, with their mechanics and stacks. Unconscious, Dying, Stable and Dead follow HP; Encumbered follows carry weight.

### Compendiums
| Pack | Contents |
|---|---|
| Races | 9 races with ethnicities, height and weight ranges, senses, languages, defenses, and 83 racial, folk and ethnic features granted automatically |
| Classes & Class Features | 11 classes with hit-die, resources, class sub-skills, "of choice" skills, action progression and progression table, and 209 class features granted by level, upgrades replacing earlier ranks |
| Backgrounds | 63 backgrounds with sub-skills, uses attribute and their 63 features |
| Professions | 100 professions with attribute, sub-skills, wages per competency and tool sets |
| Feats | 130 feats with XP cost, requirements enforced at purchase, and modifiers where the effect is a plain bonus |
| Blessings & Curses | 35 blessings and 35 curses with domains and positive / negative effects |
| Character Flaws | 77 flaws by category |
| Deities & Pantheons | 22 deities of the Human & Elven Pantheon, Fae Idols and Scale Pantheon, with domains, chosen skills and weapons, holy symbol and dogma |
| Weapons | 76 weapons and foci, by category |
| Armor, Shields & Accessories | 26 armor sets, 11 shields (light, medium, heavy), 60 accessories |
| Adventuring Gear | 159 items of gear, by category |
| ToTT Rules Reference | System Guide, all Conditions, and the Skill Categories with their sub-skills |
| ToTT Macros | Rests, Combat Recovery, Award XP, Quick Roll, Social Encounter, Stabilize Target, Compendium Browser |

The **Compendium Browser** (button in the Items and Compendium sidebars) searches all of these by any number of criteria, e.g. spells of a given school and level, or races with base Strength 16 or more.

**Not included yet:** spells, maneuvers, abilities, materials and monsters, which the Player Guide does not list. Create them as items; the guide's *Items & Automation* page shows how.

## Design decisions and assumptions

These are places where the rules were ambiguous or needed a mechanical interpretation:

- **Class level cost** has two readings in the book. A setting picks one: *(Character Level + 1) × 100 XP* or a flat 100 XP per level.
- **Weapon and armor proficiency** ranks cost `100 × (next rank)` XP. This is an assumption.
- **Item damage**: armor loses AC, DP, CP, MAC and DR in proportion to lost HP. Weapons lose 1 damage per 2 HP missing unless they are *Reliable*.
- **Class feature ranks** follow the base class paths (1st → 5th → 10th, 2nd → 4th → 8th, 3rd → 6th → 9th). Where the book's numeral disagrees with that path (e.g. "Bloodied Fury II" at 9th level), the path rank is used. Crusader's *Divine Weapon II* replaces *Consecrated Arms I*.
- **Half actions** (Slowed and similar) round up, to a minimum of 1.
- **Temporary HP** is capped at the Constitution score.
- **Critical damage**: a weapon's listed crit damage is used; if it has none, the damage dice are doubled.
- **Feature text** was transcribed from the rulebook. Effects that are plain bonuses have modifiers; conditional ones are included switched off (statistics) or optional (rolls), so you turn them on when they apply. Everything else is descriptive text to read at the table.
- **"Common"** in race language lists is kept as text; the language table has no Common entry.
- Gear weights are not listed in the gear tables, so gear items have weight 0.

## Releasing a new version

1. Commit and push your changes.
2. On GitHub, create a release with a tag of the form `v0.2.2` and publish it.
3. The **Release** workflow compiles the packs, sets the version from the tag, fills in the manifest and download URLs, and attaches `system.json` and `tott.zip` to the release. Foundry then offers the update.

## Building from source

The repository holds dev-only files that are not shipped: `packs/_source/` (compendium contents as JSON), `tools/` and `package.json`. The compiled packs are built from the JSON and are not stored in git.

```bash
npm install
```

```bash
npm run build
```

This compiles the packs into `packs/` and assembles `dist/tott/` and `dist/tott.zip`. For a local test you can copy `dist/tott/` into `Data/systems/`. Close Foundry before compiling packs.

To write changes made to the compendiums inside Foundry back to JSON (unlock the pack first, close Foundry afterwards):

```bash
npm run extract:packs
```

## Project layout

```
system.json            manifest (data models via documentTypes; no template.json)
tott.mjs               entry point: init/ready hooks, game.tott API
module/config.mjs      CONFIG.TOTT: attributes, damage types, conditions, languages, craft levels…
module/data/           TypeDataModels, derived-stat calculations, skill and condition text
module/dice/           ToTT die, roll class, formula compiler, roll pipeline
module/documents/      Actor, Item, Combat, ActiveEffect classes
module/sheets/         ApplicationV2 sheets
module/apps/           Roll dialog, attribute generator, compendium browser
module/chat/           Chat cards and damage application
module/helpers/        Socket relay, Handlebars helpers, effect keys, utilities
templates/  styles/  lang/  assets/  packs/_source/
.github/workflows/     Check (every push) and Release (on publishing a release)
```

Scripts can use `game.tott`, which exposes `performRoll`, `quickRoll`, `compileFormula`, `postRollCard`, `postInfoCard`, `rollItemMacro` and `openBrowser`.

## Legal

Tomes of Tales & Treasures game content belongs to its authors. This system is a fan-made tool for groups who own the books.
