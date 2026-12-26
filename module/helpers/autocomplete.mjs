/**
 * Comma-list autocomplete for text fields that name items (starting equipment, tool sets, background equipment).
 * Typing shows matching item names from the Item compendiums and world items under the field; clicking one
 * finishes the current entry and adds ", " for the next.
 * Mark a field with data-autocomplete="items" (optionally data-autocomplete-types="weapon,armor,equipment").
 */

const PHYSICAL = ["weapon", "armor", "equipment", "material"];
let namesPromise = null;

/** Every item name (with its type) from the world and the Item compendiums, sorted. Cached until reset. */
function itemNames() {
  namesPromise ??= (async () => {
    const seen = new Map();
    const add = (name, type) => { if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), { name, type }); };
    for (const i of game.items ?? []) add(i.name, i.type);
    for (const pack of game.packs ?? []) {
      if (pack.documentName !== "Item") continue;
      try { for (const e of await pack.getIndex({ fields: ["type"] })) add(e.name, e.type); } catch { /* ignore an unreadable pack */ }
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  })();
  return namesPromise;
}

/** Forget the cached names (an item or compendium changed). */
export function resetItemNames() { namesPromise = null; }

/** The entry being typed: the text after the last separator (",", ";", or "A:" / "B:" option labels). */
function currentEntry(value, caret) {
  const before = value.slice(0, caret);
  const m = /(?:^|[,;])\s*(?:[A-Z]\s*[:.)]\s+)?([^,;]*)$/.exec(before);
  const text = m ? m[1] : before;
  return { start: caret - text.length, text: text.replace(/^\s+/, ""), lead: text.length - text.replace(/^\s+/, "").length };
}

/**
 * Replace the entry being typed with name. Adds ", " for the next entry unless an option separator (";") follows.
 * @returns {{value: string, pos: number}} the new text and the caret position after the name
 */
export function completeEntry(value, caret, name) {
  const { start, lead } = currentEntry(value, caret);
  const head = value.slice(0, start + lead);
  const rest = value.slice(caret).replace(/^[^,;]*/, "");
  if (rest.startsWith(";")) return { value: `${head}${name}${rest}`, pos: head.length + name.length };
  const tail = rest.replace(/^,\s*/, "");
  const insert = `${name}, `;
  return { value: `${head}${insert}${tail}`, pos: head.length + insert.length };
}

/** Strip counts and notes so "Hemp Rope (50 ft.)" or "2 Torches" still match. */
const searchKey = (t) => t.toLowerCase().replace(/\([^)]*\)/g, "").replace(/^\s*\d+\s*[x×]?\s*/, "").trim();

/** Attach the autocomplete to every marked field under root. */
export function attachItemAutocomplete(root) {
  for (const input of root.querySelectorAll('input[data-autocomplete="items"]')) {
    if (input.dataset.autocompleteReady) continue;
    input.dataset.autocompleteReady = "1";
    input.setAttribute("autocomplete", "off");
    const types = (input.dataset.autocompleteTypes || PHYSICAL.join(",")).split(",").map(t => t.trim());
    const list = document.createElement("ul");
    list.className = "tott-autocomplete";
    list.hidden = true;
    input.insertAdjacentElement("afterend", list);
    let active = -1;
    const close = () => { list.hidden = true; list.replaceChildren(); active = -1; };
    const choose = (name) => {
      const { value, pos } = completeEntry(input.value, input.selectionStart ?? input.value.length, name);
      input.value = value;
      input.setSelectionRange(pos, pos);
      input.focus();
      close();
    };
    const show = async () => {
      const caret = input.selectionStart ?? input.value.length;
      const { text } = currentEntry(input.value, caret);
      const key = searchKey(text);
      if (key.length < 2) return close();
      const names = (await itemNames()).filter(n => types.includes(n.type));
      const starts = names.filter(n => n.name.toLowerCase().startsWith(key));
      const contains = names.filter(n => !n.name.toLowerCase().startsWith(key) && n.name.toLowerCase().includes(key));
      const matches = [...starts, ...contains].slice(0, 10);
      if (!matches.length || (matches.length === 1 && matches[0].name.toLowerCase() === key)) return close();
      list.replaceChildren(...matches.map((m, i) => {
        const li = document.createElement("li");
        li.dataset.name = m.name;
        li.innerHTML = `<span class="ac-name"></span> <span class="ac-type"></span>`;
        li.querySelector(".ac-name").textContent = m.name;
        li.querySelector(".ac-type").textContent = game.i18n.localize(CONFIG.Item.typeLabels?.[m.type] ?? m.type);
        // mousedown (not click) so the field keeps focus and does not submit first.
        li.addEventListener("mousedown", ev => { ev.preventDefault(); choose(m.name); });
        if (i === active) li.classList.add("active");
        return li;
      }));
      list.hidden = false;
    };
    input.addEventListener("input", show);
    input.addEventListener("keydown", ev => {
      if (list.hidden) return;
      const items = [...list.children];
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        active = (active + (ev.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items.forEach((li, i) => li.classList.toggle("active", i === active));
      } else if ((ev.key === "Enter" || ev.key === "Tab") && active >= 0) {
        ev.preventDefault();
        choose(items[active].dataset.name);
      } else if (ev.key === "Escape") close();
    });
    input.addEventListener("blur", () => setTimeout(close, 150));
  }
}

/** Reset the cache when items or compendium contents change. */
export function registerAutocompleteHooks() {
  for (const h of ["createItem", "deleteItem", "updateItem", "updateCompendium"]) Hooks.on(h, (doc) => { if (!doc?.parent) resetItemNames(); });
}
