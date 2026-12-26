# Changelog

## 0.3.7

### Conditions and attributes
- **Fatigue at its maximum makes a creature Unconscious** (until the Fatigue is healed below the maximum). The existing Unconscious condition is used.
- **Invigorated fixed**: Current HP typed above the maximum becomes the maximum, and the excess becomes Temporary HP (up to its cap), so the character shows Invigorated. Healing still stops at the maximum, as the rules say.
- **Luck** is now added to attack rolls.

### Movement and combat
- **Normal movement no longer spends a Move Action.** When a move would go past the movement left, it is stopped and the player is asked to **Hustle** or **Sprint** (each spends a Move Action, with their Fatigue); the GM can move anyway. Setting: *Enforce Movement*.
- **Prone**: standing up in combat spends a Move Action and uses up normal movement.
- **Unconscious** creatures cannot move (unless a feature allows it) and their turns are skipped in combat until it ends or they recover.
- **Difficult terrain**: a GM tool under Walls paints difficult squares (a dotted inner edge on the grid). Each one entered costs 5 ft more, except when flying, blinking or burrowing, or for creatures with a feature that ignores it.
- Combat Carousel: condition icons are no longer drawn on the portraits (they are in the hover panel); the movement row shows Hustle and Sprint.

### Equipment
- New equipment types: Ammunition, Consumable, Container, Fuel, Furniture, Goods, Misc, Perishable, Tool, Trade and Treasure, with sub-types for Consumables (Beverage, Food, Potion, Other), Perishables (Blood, Eggs, Fruit, Meat, Organs, Vegetable) and Ammunition. Existing items are converted (Object and Spell Component become Misc, Loot becomes Treasure), and the gear compendium is sorted into the new types.
- **Containers hold items**: drag an item onto a container's row; its contents are listed under it and add to its weight. Optional capacity with an over-capacity warning.
- **Items with several actions or modes** ask which to use: extra actions (now on weapons, armor, features and abilities too), one- or two-handed grips, and thrown attacks.

### Rests
- **Food and Drink** on Short and Long Rests: pick an item from the inventory. Eating or drinking uses one and adds 1 to Hunger or Thirst; going without on a Long Rest lowers each by 1. Starving and Dehydrated follow. Pregnancy's extra Hunger loss is applied.

### Race sheet and Character Creator
- Race sheets: a **Quick Description** and a **Miscellaneous** section; players see the Details laid out, the GM sees the editing fields. Ethnicities take a dropped trait, and race grants can be tied to an ethnicity; changing ethnicity swaps the traits.
- Creator: race headline (*Medium Size - Paw Folk - 7 Ethnicities - Lifespan 58 Years*) with an italic summary; folk descriptions; background, profession and class descriptions once chosen; **class banners** (put them in `assets/class-banners/`).
- **Choices at Creation** on features, races, classes, backgrounds and professions: extra feats, flaws, backgrounds, professions and items, besides spells, maneuvers and abilities, chosen in the creator. Classes can limit which spells and maneuvers their members learn.

### Chat cards
- Hover any roll's formula (on any card) for its **breakdown**.
- **Save** and **Roll Under** buttons; the DC is shown only to the GM and the item's owner (setting *Always Show Save DCs*).
- Attack cards list the weapon's keywords, with what each does on hover, without the damage and critical line.
- **Damage placards** with the damage type art and the result; click to expand, hover for the breakdown. Apply buttons are larger icons with their words on hover.

### Everywhere
- Dropdowns are alphabetical unless the list has an order of its own (sizes, levels, craft tiers…).
- Fields that list items (starting equipment, tool sets) suggest item names as you type.

## 0.3.6

### Character sheet
- **Misc values can be adjusted**: every Misc value (Breath Held, Hunger, Thirst, Sleep, Safe Fall, Hustle, Vision Range, Vision Angle, Grip, Grapple, Poison Tolerance, Temperature Range, Reading Speed, Fertility, Languages) has an adjust button in edit mode: add a bonus or set a fixed value. Adjusted values are marked and their hover says so.
- **Current Hit-Points** can never go above the maximum (healing, editing or effects). The GM can set a **Maximum HP Override** in the resource settings; Temporary HP is capped at the CON score.
- Resource colours: Fatigue light grey, Exhaustion dark grey, Influence a lighter pink.
- **Vision Angle** is now 10° per point of PER Score (minimum 90°); males +15° under the Hardcore sex rules.

### Calendar
- The calendar window is about 30% smaller; the clock now sits between the player list and the hotbar.
- **Seconds**: the clock and calendar keep time to the second; ±1 second and ±1 Round buttons. A combat Round moves the clock 6 seconds.
- **Moons**: Tarn (full every 38 days), Heth (every 162 days) and Larot (every 3 years and 4 days) with their phases on the clock and calendar, full and new moons marked on the days, and a GM button to set when a moon is full.
- **Rests on the calendar**: After Combat Rest (+5 minutes) and Extended Rest (+7 days) join Short and Long Rest.
- **Effects end with time**: Active Effects with a duration end when that much game time has passed, from the calendar, rests or combat Rounds; owners and the GM are told in chat.
- **Notes**: a category with its symbol (Holiday, Major Event, Minor Event, War, Due Date, Festival, Meeting, Travel, Religious, Celestial, Royal / Court, Quest, Market / Fair, Death / Memorial, Other) and a colour (Green, Blue, Purple, Pink, Red, Orange, Yellow, Black) that highlights the day. Hover the clock to see today's and upcoming notes (as each player may see them).
- The real-time clock is gone: time only moves when the GM moves it.

### Combat
- **Actions recover at the start of each round** for every creature, not at the start of each creature's turn.
- **Movement tracking**: feet moved each round count against the creature's movement; the first step spends a Move Action, more movement spends the next; with no Move Action left it is a Hustle (DEX score, 1 Fatigue per 5 ft, applied automatically).
- **Fixed**: several tokens from one monster's sheet were tracked as one character. NPCs and mounts now make unlinked tokens, and a second token of a linked monster is made unlinked.

### Combat Carousel
- Drag it anywhere by its grip (double-click the grip to dock it again).
- Action pips disappear as actions are spent (click to spend, right-click to get one back).
- Movement used and remaining this round, then Hustle left.
- Only owners and the GM see bars, pips and hover details; everyone else sees how hurt the creature looks (Invigorated, Uninjured, Bruised, Injured, Badly Injured, Bloodied, Unconscious, Dying, Dead).
- Condition icons on each card, with a black outline. Fatigue and Exhaustion bars.

### Dice
- **Dice So Nice is built in** (6.4.6, AGPL-3.0): 3D dice roll without installing the module. If the stand-alone module is active the built-in copy stands aside.
- The **d3** is the supplied ToTT d3 model: it settles on one of its three flats and reads the number on the band opposite, in the player's dice colours.

### Tokens
- **Vision automation**: token sight follows the character sheet (Vision Range, Vision Angle, Lowlight, Duskvision, Darkvision, Blindsight, Truesight, Tremorsense), conditions (Asleep, Unconscious, Dead), scene weather (fog, storms, blizzards…) and moonlight from the calendar (full moon: dim light to Vision Range; half moon: 20%, or full with Lowlight). A creature always sees its own square. The Vision tab shows a ToTT Vision panel; automation can be switched off per token, and scenes can be marked Indoors.
- **Four bars**: Top, Bottom, Left and Right (the side bars are vertical), each with a Show toggle in the Resources tab.

### Interface
- The hotbar is 35% smaller (setting: Hotbar Size, per player).

### Character Creator
- **Random Name** also picks a random portrait for the race, ethnicity and sex; click the portrait to roll another. Portraits go in `assets/portraits/<race>/<ethnicity>/male-1.webp`… (run `tools/portraits.py`), or a world folder set in *Portrait Folder*.

## 0.3.5

### Calendar & Time (built in)
- **ToTT Calendar**: 18 months of 30 days (Early, Mid and Late Spring, Summer, Monsoon, Autumn, Fall, Winter), 540 days a year, on top of Foundry's world time. Foundry's own calendar is set to the same months; a combat Round is 6 seconds.
- **Clock** at the top of the screen: date, year, season, time of day and the scene's weather; GM quick buttons (±10 minutes, ±1 hour, start/stop the real-time clock). Click it, or the calendar button in the Token controls, to open the calendar.
- **Calendar window**: month grid with notes and birthdays; GM time buttons (−1 day … +1 month, +1 Round), jump to Dawn / Midday / Dusk / Midnight, Short Rest (+1 h) and Long Rest (+8 h), Set Date, real-time clock with a speed, weather controls.
- **Birthdays**: characters age by one year each time the calendar passes their birth month and day (and lose it again if time goes back), with a birthday message. *Set Date* can move the campaign date without aging anyone. *Ages from birth years* recalculates ages. The Character tab shows today's date and the next birthday.
- **Notes**: one-off, monthly or yearly, for everyone or GM only, with optional chat reminders.
- Optional: scene darkness follows the time of day.

### Weather (built in)
- The Chapter 21.4 weather catalog (31 weathers, from Acid Rain to Tropical Storm) as scene weather, plus Clouds, Falling Leaves and Planar Interference. Drawn with the supplied cloud, storm-cloud, fog, rain, snow, lightning, crack and leaf art, plus wind, hail, sparks and meteors.
- **Weather Intensity** per scene (Mild to Catastrophic) sets how dense it looks and the DC / travel / exposure line on its card.
- A **rules card** is posted when a scene's weather changes (setting: everyone, GM only, off). Lightning flashes can be turned off, and are off in Foundry's photosensitive mode.

### Combat Carousel (built in)
- Turn order as portraits across the top of the screen: current creature first, next-round marker, defeated greyed out.
- Always shown: Hit-Points and each accessible resource (Stamina, Mana, Favor, Spellpower, Ki, Influence), and action dots per action type that owners click to spend or restore.
- Hover: GAC, FAC, DAC, MAC, CP, DP, cover, Temporary HP, Fatigue, Exhaustion, movement, resistances with Damage Protection, condition defenses and conditions.
- GM controls (turns, begin/end, roll NPCs, hide, defeated) and an End Turn button for the player whose turn it is. A world setting chooses what players see of creatures they do not own; enemy Armor Classes follow *Hide Armor Class Results*.

### Dice So Nice
- Two ToTT dice looks (Crimson & Gold, Parchment & Ink) when Dice So Nice is active. A 3D d3 model can be plugged in (it must land face-up); the supplied prism model always lands edge-up, so it is not used yet.

## 0.3.4

### Character Creator
- **Class** is now two screens, like races. First, all 13 class types (Arcane, Civilian, Command, Divine, Eldritch, Martial, Mystic, Psionic, Social, Stealth, Technical, Wilder, Special), each with its icon, its classes in italics, its primary resources and its description; types with no classes yet are greyed out as *Coming Soon*. An **All Classes** card lists every class. Then the classes of that type, with the type's description, primary resources, strengths and weaknesses above them.
- **All Races** uses its new icon.
- **Names:** the race name tables are filled in with male first names, female first names and last names for Human, Ilfelm (Elven), Dwarf, Halfling, Orc, Cat-Kin, Dog-Kin, Kaptle and Saurian. The Orc last-name list was empty in the source, so Orc characters get a first name only.

### Content
- Class types: Command, Mystic, Psionic, Technical, Wilder and Special added to the list, with their descriptions.

## 0.3.3

### Character Creator
- **Races:** each race now shows its Race Feat. An **All Races** choice (on the folk type screen and in the race list's Folk Type menu) lists every race, with a Folk Type sort.
- **Religion & Deity:** all 22 deities have their holy symbol art (also used as the deity's icon).
- **Class:** each class shows its description, its level-1 features and a "Class description and features by level" panel. Hover any feature to read what it does.
- **Starting Skills:** hover a sub-skill (granted or in the pick lists) to see what it is used for, its attributes and its category. An "About these skill categories" panel has the Players Guide's category descriptions.
- **Feat & Flaws:** filter feats by type (Ability, Attribute, Combat, General, Magical, Roleplay, Skill) and by requirement (No Requirements, 1st Level Only, Level, each attribute and compound attribute, Other, or only those you meet). Filter flaws by type (Addiction, Developmental Disorder, Disability, Health Disorder, Mania, Mental Disorder, Philia, Phobia, Prejudice, Vow).
- **Spells & Maneuvers:** spells filter by spell type (Arcane, Divine, Eldritch, Runic, Spell-Like, Universal). Maneuvers filter by required weapon category, grip and keyword, and sort by level, name, school, weapon category or keyword.
- **Equipment:** weapons filter and sort by weapon category; armor by armor, shield or accessory type and by slot; equipment by type (consumable, tool, container, object).
- **Names:** every race and folk type now has separate male and female first-name tables.

### Items
- Maneuvers have two new requirement fields: **Required Grip** (one-, half- or two-handed) and **Required Weapon Keywords**. A weapon maneuver now attacks with the first equipped weapon that meets its category, grip and keyword requirements.

## 0.3.2

### Character Creator
- **Folk, Race & Ethnicity** is now three screens. First, every folk type with its symbol, its races in italics and its Folk Racial; folk types with no races yet are greyed out as *Coming Soon*. Then the races of the chosen folk type (sort and resistance filter as before). Then the ethnicities, with the race's banner above them showing what each ethnicity looks like.
- New **Religion & Deity** step after Background. Deities are grouped by pantheon (or sorted by name), filter by pantheon and domain, and show their pantheon, domains, chosen skills, chosen weapons, holy symbol and dogma. A space for each deity's holy symbol art is ready. *No deity* is allowed. The choice becomes the character's Faith.
- **Birth season** replaces the birth month number: Early, Mid or Late Spring, Summer, Monsoon, Autumn, Fall or Winter. **Birth day** is limited to 1–30. The same applies on the Character tab.

### Player character sheet
- Being over **Equip Weight** now only affects skill checks that use the Strength, Dexterity or Constitution modifier. Attack rolls, saving throws and attribute checks are no longer affected.
- New **armor proficiency** weight reductions at full rank: Clothing −65%, Cloth Armor −55%, Light −45%, Medium −40%, Heavy −30%, Light Shields −35%, Medium Shields −25%, Heavy Shields −15%. They are spread evenly over the ten ranks and always rounded down.

### Content
- Races have an **Ethnicity Banners** list. The nine races have their banners from the Players Guide; Dog-Kin has two.
- Deities (religious factions) have **Pantheon**, **Chosen Skills**, **Chosen Weapons**, **Holy Symbol**, **Holy Symbol Image** and **Dogma** fields, filled in for all 22 deities.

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
