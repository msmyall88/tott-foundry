# Random portraits

The Character Creator's **Random Name** button also picks a random portrait for the character's race, ethnicity and sex
(and the portrait next to the name rolls a new one).

Put pictures here as `<race>/<ethnicity>/<sex>-<n>.webp`, then run `python3 tools/portraits.py` to update `index.json`:

```
assets/portraits/dwarf/argung/male-1.webp
assets/portraits/dwarf/argung/female-1.webp
assets/portraits/human/half-elf/male-2.webp
```

- race: the race's identifier — `cat-kin`, `dog-kin`, `dwarf`, `halfling`, `human`, `ilfelm`, `kaptle`, `orc`, `saurian`
- ethnicity: its name in lower case with dashes (`cand-ador`, `half-elf`, `crystunfb`); `_any` holds portraits for the whole race
- sex: `male` or `female` (any other sex draws from both)

`python3 tools/portraits.py --skeleton` creates an empty folder for every race and ethnicity.

A GM can instead set **Portrait Folder** in the system settings to a folder of their own with the same layout (for example
`worlds/my-world/portraits`); its pictures are used first and are not lost when the system updates.
