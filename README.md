# Tomes of Tales & Treasures for Foundry VTT v14

A game system for playing **Tomes of Tales & Treasures (ToTT)** in Foundry Virtual Tabletop **v14**. Its sheets, roll workflow and chat-card automation are modelled on the D&D 5e system for Foundry.

> **Status: 0.2.3, in early testing in a running Foundry world.** The system was built against the Foundry v14 API reference (build 14.368) and declares support for Foundry **v13 and v14**; v13 uses the same APIs but is less certain. Every script passes a syntax check, every template compiles and renders in a test harness, every compendium document passes a schema check, and the dice compiler, derived-stat maths and damage engine pass standalone tests. Expect a round of small fixes on first launch: check the browser console (F12) for errors and report them as issues.

## Installation

This repository is **private**, so install and update the system with the **manual-install zip**.

Foundry's *Install System → Manifest URL* box cannot use this repository while it is private. Foundry downloads without signing in to GitHub, GitHub answers "404 Not Found", and Foundry reports **"No system manifest found"**. For the same reason the system's `system.json` has no manifest or download URL, so Foundry does not try to check GitHub for updates.

### Install or update by hand

1. Get the newest `tott-v<version>-manual-install.zip`: from this repository's **Releases** page (signed in to GitHub with access to the repository), or from whoever looks after the system for your group.
2. Close Foundry, or stop your server.
3. If there is already a `tott` folder in `Data/systems/`, delete it, so no old files are left behind. Your worlds, with their actors, items and journals, are stored in `Data/worlds/` and are kept. Edits made directly inside the system's own compendiums are replaced, so copy anything you changed there into a world compendium first.
4. Unzip the archive into your Foundry **Data** folder's `systems` directory. It contains a `tott` folder, so you end up with `Data/systems/tott/system.json`. The folder name must be exactly `tott`.
   - Windows: `%localappdata%/FoundryVTT/Data/systems/`
   - macOS: `~/Library/Application Support/FoundryVTT/Data/systems/`
   - Linux: `~/.local/share/FoundryVTT/Data/systems/`
   - Hosted servers (The Forge, Molten and others): upload the `tott` folder to `Data/systems/` with the host's file manager, or use the host's "install from zip" option if it has one.
5. Start Foundry. For a new install, create a world with **Tomes of Tales & Treasures**, then in the world open **Settings → System Settings**, pick the **Campaign Ruleset**, and read the **ToTT System Guide** journal in the *ToTT Rules Reference* compendium.

The Game Systems tab shows the installed version, so you can check the update worked.

### If the repository is made public

Installing from a link only works when the repository is public (anyone can then see and download the system, including the compendium text). Once it is public and a release has been published (see [Releasing a new version](#releasing-a-new-version)), paste this into **Manifest URL**:

```
https://github.com/msmyall88/tott-foundry/releases/latest/download/system.json
```

Releases built from a public repository carry that manifest URL, so Foundry then offers updates on the Game Systems tab.

### Troubleshooting

- **"No system manifest found" when installing from the manifest URL.** The repository is private or has no published release. Use the manual-install zip as described above.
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
- **Rolls**: click rolls at once; Shift+Click opens the roll window (bonus dice and values, optional modifiers, advantage and disadvantage, upgrades, target, roll mode, live formula preview). Attribute, compound attribute, skill category and sub-skill names are all clickable; sub-skills with several related attributes ask which one to use. Being over Equip Weight only penalises skill checks that use the STR, DEX or CON modifier; attack rolls, saving throws and attribute checks are not affected.
- **Chat cards**: hover any roll's formula for its breakdown (dice, numbers, parts and modifiers). Damage shows a placard per damage type with its art and the result; apply buttons are icons with their words on hover. Save and Roll Under buttons appear when something asks for them; save DCs are shown only to the GM and the item's owner unless a setting reveals them.
- **Attacks**: `1d20 + proficiency die + attribute modifier + Luck modifier`. They work with or without targets. With a target, the card shows Dodge, Hit, Glancing Blow, Miss or Critical, using Critical Protection and GAC/FAC/DAC. Weapon keywords feed into the roll (listed on the card with their rules on hover), ammunition is chosen from the inventory and consumed, and a fumble degrades the weapon. Items with several actions or modes (extra actions, one- or two-handed grips, thrown) ask which to use.
- **Damage**: each recipient applies its own DP and immunity, resistance, weakness or vulnerability per damage type, plus Penetration, Non-Lethal, temporary HP and dying thresholds. The GM can undo. Players' damage on tokens they don't own is relayed to the GM.
- **Saves, checks, skills and success rolls**: a 20 is a fumble and a 1 a critical success only on roll-under checks. The Success Roll window handles normal and crafting success rolls with any number of dice.
- **Spellcasting**: arcane spends mana with Mana Burn, divine spends favor, eldritch requires preparation. Upcasting asks for the level and uses each spell's upcast step; channelled spells have damage and healing per channel.
- **Combat**: Initiative or Enthusiasm initiative (social encounters), tie-breaking, extra turn on a natural 20, skipped turn on a natural 1, Hardcore per-round rerolls, action economy with its sources shown (every creature's actions and movement come back at the start of each round), movement tracking (normal movement is free; going further asks to Hustle or Sprint, each a Move Action with Fatigue; Prone crawls and standing costs a Move Action; difficult terrain painted by the GM costs 5 ft more per square), Unconscious creatures (0 HP or Fatigue at its maximum) cannot move and their turns are skipped, dying progression and post-combat recovery. Several tokens of one monster are separate creatures.
- **Rests**: Combat Recovery, Short, Long and Extended. Short and Long Rests ask for sleep quality, armor worn, food and drink from the inventory (Hunger and Thirst go up when you eat or drink and down when you go without on a Long Rest) and which Hit Dice to roll (and how many), then let you choose which Hit Dice to regain. Exhaustion lowers the healing ceiling only, and kills at the real maximum HP.
- **Advancement**: XP purchases of attributes, sub-skills, proficiencies, class levels, extra actions (1000 XP; one extra Focus Action), languages (500 XP per half, less 5 per point of rolled WIS and INT, 200 less when the other half is known; extra languages from INT/WIS are free) and feats from the Buy Feat list, with requirement checks. Every purchase is recorded and can be reversed.
- **Character creation**: the Generate Character wizard follows the GM's ruleset through folk type, race and ethnicity (with the folk symbols and race banners), details (with a name randomizer), attributes, background, religion and deity, profession, class and equipment set, starting skills (duplicates become free picks), feat and flaws, starting wealth, an equipment shop, spells / maneuvers / abilities allowed by features and classes, extra feats, backgrounds, professions and items allowed by the race, class or features, bonus languages and starting experience. Folk types, races, backgrounds, professions and classes show their descriptions, and a chosen class shows its banner. The button hides once the character is finished (a GM can reopen it). Sex-based modifiers (optional setting) apply without being shown on the sheet; life stage comes from age and race; size from the race.
- **Misc statistics**: breath, hunger, thirst, sleep, safe fall, hustle, vision range and angle, grip, grapple size, poison tolerance, comfortable temperature range, reading speed and fertility, each with its formula on hover, changeable by modifiers, and adjustable on the sheet (a bonus or a fixed value). Current Hit-Points are capped at the maximum, which the GM can override.
- **Calendar & time**: 18 months of 30 days (Early/Mid/Late of the six seasons) on Foundry's world time, to the second; the three moons Tarn, Heth and Larot with their phases; a clock between the player list and the hotbar with a notes popup; a calendar window with coloured, categorised notes and reminders, GM time controls and rests (After Combat, Short, Long, Extended). Combat Rounds move the clock, and Active Effects end when their time is up. Characters age on their birthday; scene darkness can follow the time of day.
- **Weather**: the Chapter 21.4 weather catalog as scene weather with an intensity per scene, drawn with clouds, rain, snow, fog, storms and lightning, and a rules card in chat.
- **Combat Carousel**: the turn order as portraits you can drag anywhere, with HP, Fatigue, Exhaustion, resources, action pips that disappear as they are spent, movement used and remaining (then Hustle) and condition icons; defenses, movement and resistances on hover. Only owners and the GM see the numbers; everyone else sees a health word (Uninjured, Bruised, …).
- **Dice So Nice** (built in): 3D dice without installing the module, two ToTT dice looks, and the ToTT d3 model that rests on a flat and is read from the band opposite.
- **Token vision**: sight from the character sheet (Vision Range, Vision Angle, Lowlight, Duskvision, Darkvision, Blindsight, Truesight, Tremorsense), conditions, scene weather and moonlight; shown in the token's Vision tab and switchable per token.
- **Tokens and hotbar**: four token bars (Top, Bottom, Left, Right) with on/off toggles; the hotbar is drawn 35% smaller.
- **Random portraits**: the Character Creator's random name also picks a portrait for the race, ethnicity and sex (supplied portraits go in `assets/portraits`).
- **Equipment and containers**: equipment types and sub-types (Consumable, Perishable, Ammunition, Tool, Fuel, Container, Furniture, Goods, Trade, Treasure, Misc). Containers hold items, listed under them on the sheet, and carry their weight.
- **Sheets**: race sheets show players a read-only summary and the GM the editing fields; race ethnicities grant their traits; item-list fields suggest item names as you type; dropdowns are alphabetical unless the list has its own order.
- **Conditions**: Foundry's default status effects are replaced by the ToTT conditions, with their mechanics and stacks, toggled from the token or the sheet. Each condition's tooltip lists what is automated. Unconscious, Dying, Stable and Dead follow HP; Encumbered follows carry weight.

### Compendiums
| Pack | Contents |
|---|---|
| Races | 9 races with ethnicity banners, ethnicities, height and weight ranges, senses, languages, defenses, and 83 racial, folk and ethnic features granted automatically |
| Classes & Class Features | 11 classes with hit-die, resources, class sub-skills, "of choice" skills, action progression and progression table, and 209 class features granted by level, upgrades replacing earlier ranks |
| Backgrounds | 63 backgrounds with sub-skills, uses attribute and their 63 features |
| Professions | 100 professions with attribute, sub-skills, wages per competency and tool sets |
| Feats | 130 feats with XP cost, requirements enforced at purchase, and modifiers where the effect is a plain bonus |
| Blessings & Curses | 35 blessings and 35 curses with domains and positive / negative effects |
| Character Flaws | 77 flaws by category |
| Deities & Pantheons | 22 deities of the Human & Elven Pantheon, Fae Idols and Scale Pantheon, with domains, chosen skills and weapons, holy symbol (with art) and dogma |
| Weapons | 76 weapons and foci, by category |
| Armor, Shields & Accessories | 26 armor sets, 11 shields (light, medium, heavy), 60 accessories |
| Adventuring Gear | 159 items of gear, by category |
| Name Tables | Empty male first-name, female first-name and last-name tables for every race and folk type, used by the Character Creator's name randomizer |
| ToTT Rules Reference | System Guide, all Conditions, and the Skill Categories with their sub-skills |
| ToTT Macros | Rests, Combat Recovery, Award XP, Quick Roll, Social Encounter, Stabilize Target, Compendium Browser |

The **Compendium Browser** (button in the Items and Compendium sidebars) searches all of these by any number of criteria, e.g. spells of a given school and level, or races with base Strength 16 or more.

**Not included yet:** spells, maneuvers, abilities, materials and monsters, which the Player Guide does not list. Create them as items; the guide's *Items & Automation* page shows how.

## Design decisions and assumptions

These are places where the rules were ambiguous or needed a mechanical interpretation:

- **Class level cost** has two readings in the book. A setting picks one: *(Character Level + 1) × 100 XP* or a flat 100 XP per level.
- **Push, drag and lift** have no formula in the book. Drag is 1.5 × carry weight (from the hauling rule); push (2 × carry) and lift (1.25 × carry) are placeholders, set in `CONFIG.TOTT.heavyLoads`.
- **Starting money** in the Character Creator is one month of the profession's base wage (daily wage × 26) for each point of its attribute modifier (at least one month), plus the background's base pay × Wisdom score.
- **Grapple size** follows the group formula literally: height × (1 + 10% per point of STR above or below 10) + STR score in inches, compared with the size table's heights.
- **Language costs** use the rolled (original) Wisdom and Intelligence, so later attribute purchases do not make languages cheaper.
- **Weapon and armor proficiency** ranks cost `100 × (next rank)` XP. This is an assumption.
- **Item damage**: armor loses AC, DP, CP, MAC and DR in proportion to lost HP. Weapons lose 1 damage per 2 HP missing unless they are *Reliable*.
- **Class feature ranks** follow the base class paths (1st → 5th → 10th, 2nd → 4th → 8th, 3rd → 6th → 9th). Where the book's numeral disagrees with that path (e.g. "Bloodied Fury II" at 9th level), the path rank is used. Crusader's *Divine Weapon II* replaces *Consecrated Arms I*.
- **Half actions** (Slowed and similar) round up, to a minimum of 1.
- **Temporary HP** is capped at the Constitution score.
- **Critical damage**: a weapon's listed crit damage is used; if it has none, the damage dice are doubled.
- **Feature text** was transcribed from the rulebook. Effects that are plain bonuses have modifiers; conditional ones are included switched off (statistics) or optional (rolls), so you turn them on when they apply. Everything else is descriptive text to read at the table.
- **"Common"** in race language lists is kept as text; the language table has no Common entry.
- Gear weights are not listed in the gear tables, so gear items have weight 0. Containers have no capacity in the book either; set one on the container (0 means no limit).
- **Current HP above the maximum**: HP cannot be healed past the maximum. Typing a value above it on the sheet sets HP to the maximum and turns the excess into Temporary HP (up to its cap), which shows as Invigorated.
- **Fatigue**: when Fatigue reaches its maximum (the maximum HP), the creature falls Unconscious until the Fatigue is healed below it.
- **Luck on attacks**: the Luck modifier is added to attack rolls, as asked, though the rules text names only the attribute modifier.
- **Hunger and Thirst** start full. Eating or drinking during a rest adds 1; going without on a Long Rest lowers each by 1.

## Releasing a new version

1. Commit and push your changes, with the new version in `system.json`, `package.json` and `CHANGELOG.md`.
2. On GitHub, open **Releases → Draft a new release**, create a tag of the form `v0.2.3` on `main`, and click **Publish release**. Do not tick *Set as a pre-release*.
3. The **Release** workflow compiles the packs, sets the version from the tag and attaches `tott-v<version>-manual-install.zip`, `tott.zip` and `system.json` to the release about a minute later.
   - Private repository: the build has no manifest or download URL. Members download the manual-install zip from the release.
   - Public repository: the build carries the manifest and download URLs, and Foundry offers the update by itself.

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
module/helpers/        Socket relay, Handlebars helpers, effect keys, Dice So Nice setup, hotbar, portraits, utilities
module/calendar/       Calendar, moons, effect expiry
module/canvas/         Weather, token vision and bars
module/combat/         Movement tracking
dsn/                   Built-in Dice So Nice (AGPL-3.0; licence, changes and source in dsn/)
templates/  styles/  lang/  assets/  packs/_source/
.github/workflows/     Check (every push) and Release (on publishing a release)
```

Scripts can use `game.tott`, which exposes `performRoll`, `quickRoll`, `compileFormula`, `postRollCard`, `postInfoCard`, `rollItemMacro` and `openBrowser`.

## Legal

Tomes of Tales & Treasures game content belongs to its authors. This system is a fan-made tool for groups who own the books.

The system includes a modified copy of **Dice So Nice** 6.4.6 by Simone Ricciardi, JDW and contributors, licensed under the GNU Affero General Public License v3.0. Because it is distributed as part of the system, the system as a whole is distributed under the AGPL-3.0. The licence is in `dsn/LICENSE.md`, the changes in `dsn/NOTICE.md`, and the modified source in `dsn/source/dsn-source.zip`.
