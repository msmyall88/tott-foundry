# Changelog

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
