/**
 * Shared behaviour for every ToTT document sheet:
 *  • per-field saving — a changed input updates only its own data path (no whole-form validation failures);
 *  • an Edit Mode toggle in the window title bar;
 *  • helpers for tooltips.
 */
const F = () => foundry.data.fields;

/** Find the schema field for a document data path (handles array indices). */
export function fieldForPath(doc, path) {
  try {
    let schema = doc.schema;
    let rest = path;
    if (path.startsWith("system.") && doc.system?.schema) { schema = doc.system.schema; rest = path.slice(7); }
    const parts = rest.split(".");
    let field = schema;
    for (const p of parts) {
      if (!field) return null;
      if (field instanceof F().ArrayField) {
        field = field.element;
        if (/^\d+$/.test(p)) continue;
      }
      if (field instanceof F().SchemaField) field = field.fields[p];
      else if (field instanceof F().TypeDataField || field instanceof F().ObjectField) return null;
      else return null;
    }
    return field;
  } catch {
    return null;
  }
}

/** Convert an input's raw value to the type its schema field expects. Returns undefined to abort. */
export function coerceValue(field, raw, el) {
  const isNumberInput = el?.type === "number" || el?.type === "range" || el?.dataset?.dtype === "Number";
  if (field instanceof F().NumberField || (!field && isNumberInput)) {
    if (raw === "" || raw === null || raw === undefined) return field?.nullable ? null : (field?.initial ?? 0);
    let n = Number(String(raw).replace(",", "."));
    if (Number.isNaN(n)) return undefined;
    if (field?.integer) n = Math.round(n);
    if (field?.min !== undefined && n < field.min) n = field.min;
    if (field?.max !== undefined && n > field.max) n = field.max;
    return n;
  }
  if (field instanceof F().BooleanField) return !!raw;
  if (field instanceof F().ArrayField && typeof raw === "string") return raw.split(",").map(s => s.trim()).filter(Boolean);
  return raw;
}

/**
 * Update one data path of a document from a form element.
 * Supports: checkboxes, multi-selects, checkbox groups (data-array-value), array element paths and prose-mirror editors.
 */
export async function updateFromInput(doc, el) {
  const name = el.name ?? el.getAttribute?.("name");
  if (!name || !doc) return;
  // Checkbox groups that build an array of strings: <input type="checkbox" name="system.languages.spoken" data-array-value="anglish">
  if (el.dataset?.arrayValue !== undefined) {
    const current = new Set(foundry.utils.getProperty(doc.toObject(), name) ?? []);
    if (el.checked) current.add(el.dataset.arrayValue); else current.delete(el.dataset.arrayValue);
    return doc.update({ [name]: [...current] });
  }
  let raw;
  if (el.type === "checkbox") raw = el.checked;
  else if (el.tagName === "SELECT" && el.multiple) raw = [...el.selectedOptions].map(o => o.value);
  else raw = el.value;
  const field = fieldForPath(doc, name);
  const value = coerceValue(field, raw, el);
  if (value === undefined) return el.closest?.(".application") ? null : null;
  // Array element: update the whole array so validation sees a complete list.
  const m = name.match(/^(.*?)\.(\d+)(?:\.(.+))?$/);
  if (m) {
    const [, arrPath, idx, rest] = m;
    const source = doc.toObject();
    const arr = foundry.utils.deepClone(foundry.utils.getProperty(source, arrPath));
    if (Array.isArray(arr)) {
      const i = Number(idx);
      if (rest) {
        arr[i] ??= {};
        foundry.utils.setProperty(arr[i], rest, value);
      } else arr[i] = value;
      return doc.update({ [arrPath]: arr });
    }
  }
  return doc.update({ [name]: value });
}

/** Strip HTML and shorten for tooltips. */
export function plainText(html, max = 480) {
  const t = String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Escape a string for use inside an HTML attribute. */
export function escapeAttr(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Mixin for ActorSheetV2 / ItemSheetV2 subclasses.
 * @param {typeof foundry.applications.api.DocumentSheetV2} Base
 */
export function TotTSheetMixin(Base) {
  return class TotTSheet extends Base {
    static DEFAULT_OPTIONS = {
      form: { submitOnChange: false, closeOnSubmit: false, handler: TotTSheet.#onSubmit },
      actions: { toggleEdit: TotTSheet.#onToggleEdit, editImage: TotTSheet.#onEditImage }
    };

    /** Fields save individually; a form submit (Enter key) has nothing left to do. */
    static async #onSubmit() {}

    /** Image picker that saves directly (the core picker only saves when the whole form submits on change). */
    static async #onEditImage(event, target) {
      if (!this.isEditable) return;
      const attr = target.dataset.edit ?? "img";
      const current = foundry.utils.getProperty(this.document._source, attr);
      const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
      const fp = new FP({
        current, type: "image",
        callback: path => this.document.update({ [attr]: path }),
        position: { top: (this.position.top ?? 0) + 40, left: (this.position.left ?? 0) + 10 }
      });
      return fp.browse();
    }

    /** Edit mode: when off, the sheet shows values; when on, editable fields appear. */
    editMode = false;

    get isEditMode() { return this.editMode && this.isEditable; }

    /** Save only the field that changed. */
    async _onChangeForm(formConfig, event) {
      const el = event.target;
      if (!el || el.closest?.("[data-item-field]") || el.dataset?.noSubmit !== undefined) return;
      if (!el.name && !el.getAttribute?.("name")) return;
      if (!this.isEditable) return;
      try {
        await updateFromInput(this.document, el);
      } catch (err) {
        console.error("ToTT | Field update failed", err);
        ui.notifications.error(game.i18n.format("TOTT.Warn.UpdateFailed", { field: el.name, error: err.message }));
        this.render();
      }
    }

    /** Add the Edit Mode toggle to the title bar. */
    async _renderFrame(options) {
      const frame = await super._renderFrame(options);
      if (this.isEditable) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "header-control icon fa-solid fa-lock tott-edit-toggle";
        btn.dataset.action = "toggleEdit";
        btn.dataset.tooltip = game.i18n.localize("TOTT.Sheet.EditMode");
        btn.setAttribute("aria-label", game.i18n.localize("TOTT.Sheet.EditMode"));
        const close = frame.querySelector('.window-header [data-action="close"]');
        if (close) close.before(btn); else frame.querySelector(".window-header")?.append(btn);
      }
      return frame;
    }

    _onRender(context, options) {
      super._onRender(context, options);
      const btn = this.element.querySelector(".tott-edit-toggle");
      if (btn) {
        btn.classList.toggle("fa-lock", !this.isEditMode);
        btn.classList.toggle("fa-lock-open", this.isEditMode);
        btn.classList.toggle("active", this.isEditMode);
      }
      this.element.classList.toggle("edit-mode", this.isEditMode);
      this.element.classList.toggle("play-mode", !this.isEditMode);
    }

    static #onToggleEdit() {
      this.editMode = !this.editMode;
      this.render();
    }
  };
}
