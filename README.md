# Tomes of Tales & Treasures for Foundry VTT v14

A game system for playing **Tomes of Tales & Treasures (ToTT)** in Foundry Virtual Tabletop **v14**. Its sheets, roll workflow and chat-card automation are modelled on the D&D 5e system for Foundry.

> **Status: 0.1.0, untested in Foundry.** The system was built against the Foundry v14 API reference. Every script passes a syntax check, every template compiles, and the dice compiler, derived-stat maths and damage engine pass standalone tests. It has **not** been loaded in a running Foundry v14 world yet. Expect a round of small fixes on first launch: check the browser console (F12) for errors and report them.

## Installation

The ready-to-install package is `dist/tott-v0.1.0.zip`. It contains a single `tott/` folder.

**Manual install**
1. Close Foundry.
2. Unzip `tott-v0.1.0.zip` into your Foundry **Data** folder's `systems` directory, so you end up with `Data/systems/tott/system.json`. The folder name must be exactly `tott`, matching the `id` in `system.json`.
   - Windows: `%localappdata%/FoundryVTT/Data/systems/`
   - macOS: `~/Library/Application Support/FoundryVTT/Data/systems/`
   - Linux: `~/.local/share/FoundryVTT/Data/systems/`
   - On a hosted server, upload the `tott` folder to `Data/systems/`.
3. Start Foundry. **Tomes of Tales & Treasures** now appears under *Game Systems*. Create a world with it.
4. In the world, open **Settings → System Settings** and pick the **Campaign Ruleset**.
5. Open the **ToTT System Guide** journal in the *ToTT Rules Reference* compendium.

**Install from a manifest URL (optional)**

To let Foundry install and update the system by itself, upload `dist/system.json` and the zip to a public host, such as a GitHub release. Then set these fields in `system.json` and rebuild:
- `manifest`: the public URL of `system.json`;
- `download`: the public URL of the zip.

Players and other GMs can then paste the manifest URL into *Install System*.

**Folder layout inside the package**
```
tott/
├── system.json        manifest
├── tott.mjs           entry script
├── module/            system code
├── templates/         sheet and chat HTML
├── styles/tott.css
├── lang/en.json
└── packs/             compiled compendiums (weapons, armor, races, rules, macros)
```

## What's included

### Actors
| Type | Sheet |
|---|---|
| Character | 10 tabs: Overview, Attributes, Combat, Skills, Powers, Equipment, Character, Roleplay, Advancement, Effects |
| NPC | Compact stat-block sheet |
| Mount | Riders, allowed-item restrictions, mount stats |
| Structure | Buildings, ships and vehicles: sections, rooms, facilities, staff |

### Items
Race, Class, Background, Profession, Weapon, Armor, Equipment, Feature, Maneuver, Spell, Ability, Faction. Every type can be created and edited from scratch, and every type has:
- a **Modifiers** list read by the roll engine: bonuses, extra dice, advantage, upgrades, protection, doubt, rerolls, explosions, crit range, take-a-number;
- **Active Effects**, suppressed automatically while the item is unequipped or the feature is disabled;
- **Grants**: drag items onto it to grant them when it is added, at a chosen class level, optionally with a player choice. Removing the source removes what it granted.

### Automation
- **Dice engine**: ToTT notation on top of Foundry dice, such as `1d20a2`, `1d8u1`, `3d6p1`, `1d20tk10` and `1d20+5 vs dc15`. See *Dice Notation* in the guide.
- **Roll dialog**: optional modifiers, advantage, upgrades, target and roll mode, with a live formula preview. Shift-click quick-rolls; Ctrl-click opens the advanced options.
- **Attacks**: per-target outcome on the chat card: Dodge, Hit, Glancing Blow, Miss or Critical. Uses Critical Protection, GAC/FAC/DAC, and handedness-based attack attributes. A fumble degrades the weapon.
- **Damage**: each recipient applies its own DP and DR per damage type, plus Penetration, Non-Lethal, temporary HP and dying thresholds. Apply buttons for full, half, double, quarter, heal and raw. The GM can undo. Players' damage on tokens they don't own is relayed to the GM over a socket.
- **Saves, checks and skills**: knowing the sub-skill gives advantage, rank 0 means a flat d20, and DR state can give advantage or automatic success.
- **Spellcasting**: arcane spends mana by casting level, with Mana Burn; divine spends favor, with a minimum casting level from DIS; eldritch requires preparation. Upcasting is supported.
- **Combat**: Initiative or Enthusiasm initiative (social encounters), configurable tie-breaking, extra turn on a natural 20, skipped turn on a natural 1, Hardcore per-round rerolls, action-economy refresh, dying progression, and post-combat recovery cards.
- **Rests**: Combat Recovery, Short, Long and Extended, with chat summaries.
- **Advancement**: XP purchases of attributes, sub-skills, weapon and armor proficiencies, and class levels. Every purchase is recorded and can be reversed for a refund.
- **Attribute generator**: Casual, Standard, Heroic and Hardcore methods using the race's formulas.
- **Health & conditions**: all conditions are token status effects; Unconscious, Dying, Stable and Dead are set automatically from HP; Encumbered is set from carry weight.

### Compendiums
| Pack | Contents |
|---|---|
| Weapons | 76 weapons and foci, sorted into folders by category |
| Armor | 26 armor sets, 11 shields, 60 accessories |
| Races | 9 playable races with ethnicities, plus their racial, folk and ethnic trait features, linked through grants |
| Rules | *ToTT System Guide*, a journal explaining how to use the system |
| Macros | Short, Long and Extended Rest; Combat Recovery; Award XP; Quick Roll; Toggle Social Encounter; Stabilize Target |

**Not included:** classes, spells, feats, maneuvers, backgrounds, professions and monsters. Create these as items; the guide's *Items & Automation* page shows how to wire up their modifiers, effects and grants.

## Design decisions and assumptions

These are places where the rules were ambiguous or needed a mechanical interpretation:

- **Class level cost** has two readings in the book. A setting picks one: *(Character Level + 1) × 100 XP* or a flat 100 XP per level.
- **Weapon and armor proficiency** ranks cost `100 × (next rank)` XP. This is an assumption.
- **Armor degradation**: armor's AC and DP scale with its remaining HP fraction, and broken armor gives nothing. Weapons lose 1 damage per 2 HP missing unless they are *Reliable*.
- **Half actions** (Slowed and similar) round up, to a minimum of 1.
- **Temporary HP** is capped at the Constitution score.
- **Critical damage**: a weapon's listed crit damage is used; if it has none, the damage dice are doubled.
- **Racial trait text** was transcribed from the rulebook. Most traits are descriptive features to read at the table. Their numeric effects, such as speed bonuses, extra resistances and attribute choices, are not all encoded as Active Effects yet. Add effects to the trait features in the Races pack as your group needs them.
- Ethnicity choices like "+2 to any one Primary Attribute" are shown as text; apply them by hand.

## Building from source

The source repository holds dev-only files that are not shipped: `packs/_source/` (pack contents as JSON), `tools/` and `package.json`.

1. Edit the code, or the pack JSON in `packs/_source/<pack>/`.
2. If you changed packs, compile them (close Foundry first):

```bash
npm install
```

```bash
npm run build:packs
```

3. Assemble the installable folder and zip in `dist/`:

```bash
python3 tools/package.py
```

To write changes made to the compendiums inside Foundry back to JSON (unlock the pack first, close Foundry afterwards):

```bash
npm run extract:packs
```

## Project layout

```
system.json            manifest (data models via documentTypes; no template.json)
tott.mjs               entry point: init/ready hooks, game.tott API
module/config.mjs      CONFIG.TOTT: attributes, damage types, conditions, rulesets…
module/data/           TypeDataModels and derived-stat calculations
module/dice/           ToTT die, roll class, formula compiler, roll pipeline
module/documents/      Actor, Item, Combat, ActiveEffect classes
module/sheets/         ApplicationV2 sheets
module/apps/           Roll dialog, attribute generator
module/chat/           Chat cards and damage application
module/helpers/        Socket relay, Handlebars helpers, utilities
templates/  styles/  lang/  packs/
```

Scripts can use `game.tott`, which exposes `performRoll`, `quickRoll`, `compileFormula`, `postRollCard`, `postInfoCard` and `rollItemMacro`.

## Legal

Tomes of Tales & Treasures game content belongs to its authors. This system is a fan-made tool for groups who own the books.
