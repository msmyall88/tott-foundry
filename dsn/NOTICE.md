# Dice So Nice! (built into Tomes of Tales & Treasures)

This folder holds **Dice So Nice!** 6.4.6 by Simone Ricciardi and JDW
(https://gitlab.com/riccisi/foundryvtt-dice-so-nice), licensed under the
GNU Affero General Public License v3 (see `LICENSE.md`).

It was modified on 2026-12-25 for the ToTT system:

- Runs inside the system instead of as a module: settings, keybindings and menus use the `tott`
  namespace (`dsn-<key>`), document flags live under `flags.tott.dsn`, the socket is `system.tott`,
  and assets load from `systems/tott/dsn/`. Its hooks stand down if the stand-alone Dice So Nice
  module is active.
- The standard d3 is the ToTT d3 model (`models/d3.glb`, converted from the supplied STL), with its
  own physics shape (`TotTDice.js`). It reads the value from the flat on the table, and the physics
  worker rolls it onto a flat before it may stop (`settleStep`). Its colours follow the player's dice
  appearance.
- Label-based presets of other dice systems keep the ordinary d6-shaped d3.

The complete modified source code, with the build configuration and the script that renamed the
namespace, is in `source/dsn-source.zip`. Build it with `npm install` and
`NODE_ENV=production npx rollup -c`.
The assets (textures, sounds, fonts, images, languages) are unchanged: copy them from this folder into
`module/` before building.
