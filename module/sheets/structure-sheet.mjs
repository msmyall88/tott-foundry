import { fixArrays } from "../helpers/utils.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Structure / Property sheet: buildings, vehicles, ships and other properties a character can own.
 */
export default class TotTStructureSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["tott", "sheet", "actor", "structure"],
    position: { width: 760, height: 760 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      arrayAdd: TotTStructureSheet.#onArrayAdd,
      arrayRemove: TotTStructureSheet.#onArrayRemove,
      openLinked: TotTStructureSheet.#onOpenLinked,
      itemEdit: TotTStructureSheet.#onItemEdit,
      itemDelete: TotTStructureSheet.#onItemDelete
    }
  };

  static PARTS = { main: { template: "systems/tott/templates/actor/structure.hbs", scrollable: [""] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const C = CONFIG.TOTT;
    Object.assign(context, {
      actor, system: actor.system, source: actor.toObject().system, config: C, isGM: game.user.isGM, editable: this.isEditable,
      items: actor.items.map(i => ({ id: i.id, name: i.name, img: i.img, quantity: i.system.quantity, weight: i.system.weight })),
      currencies: Object.entries(C.currencies).map(([k, c]) => ({ key: k, abbr: c.abbr, label: c.label, value: actor.system.currency[k] || 0 })),
      enrichedDescription: await foundry.applications.ux.TextEditor.implementation.enrichHTML(actor.system.description, { relativeTo: actor }),
      enrichedNotes: await foundry.applications.ux.TextEditor.implementation.enrichHTML(actor.system.notes, { relativeTo: actor }),
      damageTypes: Object.fromEntries(Object.entries(C.damageTypes).filter(([, v]) => !v.healing).map(([k, v]) => [k, v.label]))
    });
    return context;
  }

  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    fixArrays(data, this.actor.toObject());
    return data;
  }

  async _onDropItem(event, item) {
    if (!this.actor.isOwner || !CONFIG.TOTT.physicalTypes.includes(item.type)) return null;
    if (item.parent === this.actor) return null;
    const data = item.toObject();
    data.system.location = "stored";
    return Item.implementation.create(data, { parent: this.actor });
  }

  async _onDropActor(event, dropped) {
    if (!this.actor.isOwner) return null;
    const occ = foundry.utils.deepClone(this.actor.system.occupants);
    if (!occ.some(o => o.uuid === dropped.uuid)) occ.push({ name: dropped.name, uuid: dropped.uuid, role: "", wage: 0, notes: "" });
    return this.actor.update({ "system.occupants": occ });
  }

  static async #onArrayAdd(event, target) {
    const path = target.dataset.path;
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(this.actor.toObject(), path) ?? []);
    arr.push(target.dataset.default ? JSON.parse(target.dataset.default) : {});
    return this.actor.update({ [path]: arr });
  }
  static async #onArrayRemove(event, target) {
    const path = target.dataset.path;
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(this.actor.toObject(), path) ?? []);
    arr.splice(Number(target.dataset.index), 1);
    return this.actor.update({ [path]: arr });
  }
  static async #onOpenLinked(event, target) { (await fromUuid(target.dataset.uuid))?.sheet?.render(true); }
  static #onItemEdit(event, target) { this.actor.items.get(target.closest("[data-item-id]").dataset.itemId)?.sheet.render(true); }
  static #onItemDelete(event, target) { this.actor.items.get(target.closest("[data-item-id]").dataset.itemId)?.delete(); }
}
