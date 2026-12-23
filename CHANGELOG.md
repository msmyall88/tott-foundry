# Changelog

## 0.3.1

### Fixes
- **Generate Character now opens.** The creator, the Compendium Browser (and with it the old Buy Feat path) and the Shift+Click roll window all failed to open in Foundry because they reused a property name Foundry reserves for windows.

### Player character sheet
- Combat tab: damage types are listed only when they have DP or are not Normal; general DP (from armor) is shown once as "All damage types". Weapons and armor show only what is equipped.
- The Equipment tab is renamed **Inventory**.
- The Generate Character button disappears once the character is finished; a GM can tick Reopen to show it again.

### Character Creator
- New order: race and ethnicity, details (with a name randomizer), attributes, background, profession, class, starting skills, feat and flaws, starting wealth, equipment shop, spells / maneuvers / abilities, bonus languages, starting experience. The ruleset is the one the GM set.
- Races sort by the highest rolls of any attribute, by resistances or by folk type; then you choose an ethnicity.
- Backgrounds and professions are grouped by type. Professions filter by type, attribute, wage and who may take them; classes sort and filter by type, resource and Hit-Die. Equipment set A or B is chosen with the class and the profession.
- Starting skills from all sources are added together; a duplicate gives a free pick in the same category.
- Starting wealth is generated, starting equipment is given, and extra items can be bought (and returned) with the money.
- Spells, maneuvers and abilities can be learned where a feature allows it. Features have a new **Learns at Creation** list; the martial and elemental class features are filled in.

### Content
- New **Name Tables** compendium: an empty first-name and last-name table for every race and folk type.
- Professions have a Type (filled from their skills) and a "who may take it" field.

## 0.3.0

Player character sheet.

### Character creation
- **Generate Character** replaces Generate Attributes. It opens a step-by-step Character Creator: ruleset, race, body, attributes, background, profession, class, starting feats, starting equipment (option A or B, matched against the compendiums), then starting XP and starting money. Progress is saved; a GM can reopen it.
- Sex-based bonuses still apply but are no longer shown anywhere on the sheet.

### Top of the sheet and Overview
- Exhaustion only lowers the healing ceiling: the health state is measured against the real maximum HP, and the character dies when exhaustion reaches it.
- Actions panel is now **Favorite Actions**: star any weapon, spell, maneuver, ability, feature or usable item on another tab to show it here. Weapons have an attack button.
- Misc panel spans the sheet in three columns and adds Sleep Rating, Vision Radius, Grip / Deadhang, Grapple Size, Poison Tolerance, Temp Range, Pages / Min and Fertility, each with its formula on hover and changeable by modifiers.
- Conditions: six columns, larger icons, tied to the token, with their mechanics automated (tooltip lists what is automated).
- Short and Long Rests ask for sleep quality, armor and which Hit Dice to roll (and how many), and follow the recovery rules; after a Long Rest you choose which Hit Dice to regain.

### Attributes, Combat, Skills
- Compound attributes laid out like Body, Mind and Soul; clicking any attribute name rolls 1d20 + modifier.
- Defenses: Bonuses & Penalties list; DP shown for every damage type; new Magic Resistances column for spell schools and domains, used by damage cards; hovering "Equip Over" lists the penalties.
- Skill categories and sub-skills roll the right formula, asking which attribute when several apply. Only STR, DEX and CON checks are penalised for being over Equip Weight. Click rolls at once, Shift+Click opens the roll window.

### Equipment, Character, Roleplay, Advancement
- Armor tables have a Slot column; Push, Drag and Lift weights are shown with Equip and Carry.
- Birth month, day and year; Faith slot in Origins (drop a deity) replaces the deity field; size is set by the race; wider Honorific.
- Languages moved to the Character tab, with the new costs and free extra languages from INT and WIS.
- Needs maximums come from the hunger, thirst and sleep formulas.
- One extra Focus Action can be bought for 1000 XP. **Buy Feat** now opens a list of every feat with an XP cost, with requirements checked; bought feats show in the Feats box. Armor and weapon proficiencies in two columns.

### Content
- The unnamed deity in the Deities compendium is now Slithsorn, Immortal of Calamities.
- Races have a comfortable temperature range (defaults 59–89 °F when not set).

## 0.2.3
- `system.json` no longer names a manifest or download URL. The repository is private, so Foundry could not fetch them and reported "No system manifest found". Install and update with the manual-install zip.
- Releases built from a private repository leave those URLs out; releases built after the repository is made public put them back, so Foundry can install and update from the link.
- README: installation rewritten around the manual-install zip, with update steps and troubleshooting for "No system manifest found".

## 0.2.2
- The Edit button is back on the character sheet. Every sheet (character, NPC, mount, item, structure) now has the same Edit button next to its name, in place of the title-bar lock that did not show.
- Headings use one colour and font everywhere: panel titles, sub-headings, fieldset titles, item-table titles, skill names, tabs and chat-card titles.
- ToTT windows and chat cards keep their parchment colours when Foundry's interface uses its dark theme.
- The structure sheet follows edit mode: the name and the add / remove buttons of its lists are locked in play mode.

## 0.2.1
- Declares compatibility with Foundry v13 as well as v14, so the system no longer shows "Compatibility Unknown" and is offered when creating a world on v13.
- Active Effect key autocomplete works with both the v13 and v14 effect forms.
- Releases include a manual-install zip with a `tott/` folder inside, to unzip straight into `Data/systems/`.

## 0.2.0

### Content
- New compendiums: Classes & Class Features (11 classes, 209 features granted by level), Backgrounds (63, with their features), Professions (100), Feats (130), Blessings & Curses (70), Character Flaws (77), Deities & Pantheons (22), Adventuring Gear (159).
- Races updated: height and weight ranges by sex, all senses, languages, condition defenses, folk art.
- Rules Reference adds Conditions and Skill Categories journals; the System Guide is updated.
- Compendium Browser: search any compendium by many criteria at once; buy feats with XP from it.

### Sheets
- Edit-mode lock button on every sheet; portraits 35% larger; section titles fixed.
- Character: Misc box, Recovery box, clickable attributes and skills, sub-skill descriptions on hover, success-roll window, resources, actions with sources, senses, damage and condition defenses with immunity / resistance / weakness / vulnerability, languages, relationships with factions and actors, fame, feat and action purchases, GM-only history, optional ERP tab.
- Items: Quick Notes, Hidden Description and GM Notes; craft-level colours; damaged and broken marks; Crafting tab with materials; new Material item type; structured feature requirements; spell schools and subschools, ritual component, upcast step, channelling; maneuver extra effects; equipment extra actions; class "of choice" skills and "+1 at level N" actions; profession wages per competency.

### Rules
- Foundry's default conditions replaced by the ToTT conditions.
- Modifiers can change statistics (HP, resources, lifespan, attributes, AC, movement, senses, actions, weight limits…), not only rolls.
- Optional sex-based modifiers; roll-under criticals; armor proficiency weight reduction; coin weight.

### Installation
- Releases are built by GitHub Actions; install with the manifest URL in the README.

## 0.1.0
- First version.
