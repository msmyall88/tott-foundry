/**
 * ToTT ActiveEffect: effects transferred from physical items apply only while the item is equipped
 * (and attuned, where attunement is required); effects from disabled features are suppressed.
 */
export default class TotTActiveEffect extends ActiveEffect {
  /** @override */
  get isSuppressed() {
    if (super.isSuppressed) return true;
    const item = this.parent;
    if (!(item instanceof Item) || !this.transfer) return false;
    if (CONFIG.TOTT.physicalTypes.includes(item.type)) {
      if (item.system.location !== "equipped") return true;
      if (item.system.requiresAttunement && !item.system.attuned) return true;
    }
    if (item.type === "feature" && item.system.disabled) return true;
    return false;
  }
}
