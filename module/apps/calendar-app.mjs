import { applyTotTTheme } from "../helpers/theme.mjs";
import { calendar, clockContext, NOTE_COLORS, NOTE_CATEGORIES } from "../calendar/calendar.mjs";
import * as M from "../calendar/calendar-math.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const FDE = () => foundry.applications.ux?.FormDataExtended ?? globalThis.FormDataExtended;
const esc = (s) => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * The ToTT Calendar window: the month view, the selected day's notes and birthdays, and for the GM the time,
 * clock and weather controls.
 */
export default class TotTCalendarApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    const now = calendar.date();
    this.view = { year: now.year, month: now.month };
    this.selected = { year: now.year, month: now.month, day: now.day };
  }

  static DEFAULT_OPTIONS = {
    id: "tott-calendar",
    classes: ["tott", "tott-calendar"],
    window: { title: "TOTT.Calendar.Title", icon: "fa-solid fa-calendar-days", resizable: true },
    // The window is drawn at 70% of its size.
    position: { width: 760, height: "auto", scale: 0.7 },
    actions: {
      month: TotTCalendarApp.#onMonth,
      today: TotTCalendarApp.#onToday,
      selectDay: TotTCalendarApp.#onSelectDay,
      advance: TotTCalendarApp.#onAdvance,
      jump: TotTCalendarApp.#onJump,
      setDate: TotTCalendarApp.#onSetDate,
      fullMoon: TotTCalendarApp.#onFullMoon,
      addNote: TotTCalendarApp.#onAddNote,
      editNote: TotTCalendarApp.#onEditNote,
      deleteNote: TotTCalendarApp.#onDeleteNote,
      postWeather: TotTCalendarApp.#onPostWeather,
      syncAges: TotTCalendarApp.#onSyncAges,
      openSheet: TotTCalendarApp.#onOpenSheet
    }
  };

  static PARTS = { main: { template: "systems/tott/templates/apps/calendar.hbs" } };

  /** Open (or bring forward) the calendar. */
  static open(options = {}) {
    const existing = foundry.applications.instances.get("tott-calendar");
    if (existing) { existing.render({ force: true }); existing.bringToFront?.(); return existing; }
    return new TotTCalendarApp(options).render({ force: true });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    applyTotTTheme(this.element);
    for (const el of this.element.querySelectorAll("[data-change]")) el.addEventListener("change", (ev) => this.#onChange(ev));
  }

  async _prepareContext() {
    const now = calendar.date();
    const clock = clockContext();
    const { year, month } = this.view;
    const sel = this.selected;
    const season = M.SEASONS[Math.floor((month - 1) / 3)];
    const cells = [];
    for (let day = 1; day <= M.DAYS_PER_MONTH; day++) {
      const notes = calendar.notesOn(year, month, day);
      const birthdays = calendar.birthdaysOn(month, day).map(a => ({ name: a.name, img: a.img }));
      const cmp = (year - now.year) || (month - now.month) || (day - now.day);
      const colors = notes.map(n => NOTE_COLORS[n.color]).filter(Boolean);
      cells.push({
        day, today: cmp === 0, past: cmp < 0,
        selected: sel.year === year && sel.month === month && sel.day === day,
        notes: notes.length, multi: notes.length > 1,
        noteTip: notes.map(n => `${n.title}${n.category && n.category !== "other" ? ` (${L(`TOTT.Calendar.Category.${n.category}`)})` : ""}`).join(" · "),
        noteIcons: notes.slice(0, 3).map(n => ({ icon: NOTE_CATEGORIES[n.category] ?? NOTE_CATEGORIES.other, color: NOTE_COLORS[n.color] ?? "" })),
        highlight: colors.length ? `--day-note:${colors[0]};` : "", colored: colors.length > 0,
        moons: calendar.moonEventsOn(year, month, day),
        birthdays, birthdayTip: birthdays.map(b => F("TOTT.Calendar.BirthdayOf", { name: b.name })).join(" · ")
      });
    }
    const selNotes = calendar.notesOn(sel.year, sel.month, sel.day).map(n => ({
      ...n, text: n.text ?? "",
      timeLabel: (n.hour || n.minute) ? M.formatTime({ hour: n.hour ?? 0, minute: n.minute ?? 0 }) : "",
      repeatLabel: n.repeat && n.repeat !== "none" ? L(`TOTT.Calendar.Repeat.${n.repeat}`) : "",
      gmOnly: n.visibility === "gm",
      icon: NOTE_CATEGORIES[n.category] ?? NOTE_CATEGORIES.other, categoryLabel: L(`TOTT.Calendar.Category.${n.category ?? "other"}`),
      colorValue: NOTE_COLORS[n.color] ?? ""
    }));
    const selTime = calendar.time({ ...sel, hour: 23, minute: 59 });
    const selMoons = calendar.moons(sel.year === now.year && sel.month === now.month && sel.day === now.day ? game.time.worldTime : selTime - 12 * 3600, { size: 22 });
    const selBirthdays = calendar.birthdaysOn(sel.month, sel.day).map(a => {
      const b = a.system.details.birth;
      const age = (b.year !== null && b.year !== undefined) ? sel.year - b.year : null;
      return { id: a.id, name: a.name, img: a.img, age: age !== null && age >= 0 ? F("TOTT.Calendar.Turns", { age }) : "" };
    });
    const ctx = {
      isGM: game.user.isGM,
      now: { ...clock, full: calendar.format(now) },
      view: { year, month, monthName: calendar.monthName(month), yearLabel: F("TOTT.Calendar.YearN", { year }), season: season.toLowerCase(), seasonLabel: L(`TOTT.Calendar.Season.${season}`) },
      cells,
      selected: { label: calendar.format(sel), notes: selNotes, birthdays: selBirthdays, moons: selMoons, isToday: sel.year === now.year && sel.month === now.month && sel.day === now.day },
      moonsNow: clock.moons
    };
    if (game.user.isGM) {
      ctx.back = [
        { seconds: -M.SECONDS_PER_DAY, label: "−1d", tip: "TOTT.Calendar.Back1d" },
        { seconds: -3600, label: "−1h", tip: "TOTT.Calendar.Back1h" },
        { seconds: -600, label: "−10m", tip: "TOTT.Calendar.Back10m" },
        { seconds: -60, label: "−1m", tip: "TOTT.Calendar.Back1m" },
        { seconds: -6, label: "−1 rd", tip: "TOTT.Calendar.BackRound" },
        { seconds: -1, label: "−1s", tip: "TOTT.Calendar.Back1s" }
      ];
      ctx.forward = [
        { seconds: 1, label: "+1s", tip: "TOTT.Calendar.Fwd1s" },
        { seconds: 6, label: "+1 rd", tip: "TOTT.Calendar.FwdRound" },
        { seconds: 60, label: "+1m", tip: "TOTT.Calendar.Fwd1m" },
        { seconds: 600, label: "+10m", tip: "TOTT.Calendar.Fwd10m" },
        { seconds: 3600, label: "+1h", tip: "TOTT.Calendar.Fwd1h" },
        { seconds: M.SECONDS_PER_DAY, label: "+1d", tip: "TOTT.Calendar.Fwd1d" },
        { seconds: M.SECONDS_PER_MONTH, label: "+1 mo", tip: "TOTT.Calendar.Fwd1mo" }
      ];
      // Rest lengths (Chapter 13): After Combat 5 minutes, Short 1 hour, Long 8 hours, Extended 7 days.
      ctx.rests = [
        { seconds: 300, label: "TOTT.Calendar.AfterCombatRest", icon: "fa-heart-pulse", tip: "TOTT.Calendar.AfterCombatRestHint" },
        { seconds: 3600, label: "TOTT.Calendar.ShortRest", icon: "fa-mug-hot", tip: "TOTT.Calendar.ShortRestHint" },
        { seconds: 8 * 3600, label: "TOTT.Calendar.LongRest", icon: "fa-bed", tip: "TOTT.Calendar.LongRestHint" },
        { seconds: 7 * M.SECONDS_PER_DAY, label: "TOTT.Calendar.ExtendedRest", icon: "fa-house-chimney", tip: "TOTT.Calendar.ExtendedRestHint" }
      ];
      ctx.jumps = [
        { hour: 6, label: "TOTT.Calendar.TimeOfDay.dawn", icon: "fa-cloud-sun" },
        { hour: 12, label: "TOTT.Calendar.TimeOfDay.midday", icon: "fa-sun" },
        { hour: 18, label: "TOTT.Calendar.TimeOfDay.dusk", icon: "fa-cloud-moon" },
        { hour: 0, label: "TOTT.Calendar.Midnight", icon: "fa-moon" }
      ];
      const W = game.tott?.weather;
      const scene = canvas?.scene ?? null;
      if (W && scene) ctx.weather = { scene: scene.name, ...W.controls(scene) };
    }
    return ctx;
  }

  async #onChange(event) {
    const el = event.currentTarget;
    const W = game.tott?.weather;
    switch (el.dataset.change) {
      case "weather": if (canvas?.scene) await W?.setWeather(canvas.scene, el.value); break;
      case "intensity": if (canvas?.scene) await W?.setIntensity(canvas.scene, el.value); break;
      case "goto": {
        const [y, m] = [Number(this.element.querySelector("[name=gotoYear]")?.value), Number(this.element.querySelector("[name=gotoMonth]")?.value)];
        if (Number.isFinite(y)) this.view.year = y;
        if (m >= 1 && m <= 18) this.view.month = m;
        this.render();
        break;
      }
    }
  }

  static #onMonth(event, target) {
    const step = Number(target.dataset.step) || 0;
    let m = this.view.month + step, y = this.view.year;
    while (m < 1) { m += M.MONTHS_PER_YEAR; y -= 1; }
    while (m > M.MONTHS_PER_YEAR) { m -= M.MONTHS_PER_YEAR; y += 1; }
    if (target.dataset.unit === "year") { m = this.view.month; y = this.view.year + step; }
    this.view = { year: y, month: m };
    this.render();
  }

  static #onToday() {
    const now = calendar.date();
    this.view = { year: now.year, month: now.month };
    this.selected = { year: now.year, month: now.month, day: now.day };
    this.render();
  }

  static #onSelectDay(event, target) {
    this.selected = { year: this.view.year, month: this.view.month, day: Number(target.dataset.day) };
    this.render();
  }

  static #onAdvance(event, target) {
    return calendar.advance(Number(target.dataset.seconds));
  }

  static #onJump(event, target) {
    const t = M.nextHour(game.time.worldTime, Number(target.dataset.hour));
    return calendar.advance(t - game.time.worldTime);
  }

  /** Make a moon full on the selected day. */
  static async #onFullMoon(event, target) {
    await calendar.setFullMoon(target.dataset.moon, this.selected);
    this.render();
  }

  /** Set the date and time (prefilled with the selected day and the current time). */
  static async #onSetDate() {
    const now = calendar.date();
    const s = this.selected;
    const months = M.MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === s.month ? "selected" : ""}>${m}</option>`).join("");
    const content = `<div class="tott-dialog-form">
      <div class="form-group"><label>${L("TOTT.Calendar.Year")}</label><input type="number" name="year" value="${s.year}" step="1"></div>
      <div class="form-group"><label>${L("TOTT.Calendar.Month")}</label><select name="month">${months}</select></div>
      <div class="form-group"><label>${L("TOTT.Calendar.Day")}</label><input type="number" name="day" value="${s.day}" min="1" max="30" step="1"></div>
      <div class="form-group"><label>${L("TOTT.Calendar.Time")}</label><input type="number" name="hour" value="${now.hour}" min="0" max="23" step="1"> : <input type="number" name="minute" value="${now.minute}" min="0" max="59" step="1"></div>
      <div class="form-group"><label><input type="checkbox" name="age"> ${L("TOTT.Calendar.SetDateAge")}</label></div>
      <p class="hint">${L("TOTT.Calendar.SetDateHint")}</p></div>`;
    const data = await DialogV2.prompt({
      window: { title: L("TOTT.Calendar.SetDate"), icon: "fa-solid fa-calendar-check" }, content,
      ok: { label: L("TOTT.Calendar.SetDate"), callback: (ev, button) => new (FDE())(button.form).object }, rejectClose: false
    }).catch(() => null);
    if (!data) return;
    const target = calendar.time({
      year: Number(data.year), month: Math.clamp(Number(data.month) || 1, 1, 18), day: Math.clamp(Number(data.day) || 1, 1, 30),
      hour: Math.clamp(Number(data.hour) || 0, 0, 23), minute: Math.clamp(Number(data.minute) || 0, 0, 59)
    });
    const d = calendar.date(target);
    this.view = { year: d.year, month: d.month };
    this.selected = { year: d.year, month: d.month, day: d.day };
    await calendar.setTime(target, { age: !!data.age });
    this.render();
  }

  static async #noteDialog(note) {
    const s = this.selected;
    const n = note ?? { title: "", text: "", year: s.year, month: s.month, day: s.day, hour: 0, minute: 0, repeat: "none", visibility: "all", remind: false, color: "", category: "other" };
    const months = M.MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === n.month ? "selected" : ""}>${m}</option>`).join("");
    const opt = (v, cur, label) => `<option value="${v}" ${v === cur ? "selected" : ""}>${L(label)}</option>`;
    const content = `<div class="tott-dialog-form">
      <div class="form-group"><label>${L("TOTT.Calendar.NoteTitle")}</label><input type="text" name="title" value="${esc(n.title)}" autofocus></div>
      <div class="form-group stacked"><label>${L("TOTT.Calendar.NoteText")}</label><textarea name="text" rows="4">${esc(n.text)}</textarea></div>
      <div class="form-group"><label>${L("TOTT.Calendar.Date")}</label>
        <input type="number" name="day" value="${n.day}" min="1" max="30" step="1"> <select name="month">${months}</select> <input type="number" name="year" value="${n.year}" step="1"></div>
      <div class="form-group"><label>${L("TOTT.Calendar.Time")}</label><input type="number" name="hour" value="${n.hour ?? 0}" min="0" max="23" step="1"> : <input type="number" name="minute" value="${n.minute ?? 0}" min="0" max="59" step="1"></div>
      <div class="form-group"><label>${L("TOTT.Calendar.CategoryLabel")}</label><select name="category">${Object.keys(NOTE_CATEGORIES).map(k => `<option value="${k}" ${k === (n.category ?? "other") ? "selected" : ""}>${L(`TOTT.Calendar.Category.${k}`)}</option>`).join("")}</select></div>
      <div class="form-group"><label>${L("TOTT.Calendar.ColorLabel")}</label><div class="note-colors">
        <label class="note-color none" data-tooltip="${L("TOTT.Calendar.Color.none")}"><input type="radio" name="color" value="" ${!n.color ? "checked" : ""}><span></span></label>
        ${Object.entries(NOTE_COLORS).map(([k, c]) => `<label class="note-color" style="--c:${c}" data-tooltip="${L(`TOTT.Calendar.Color.${k}`)}"><input type="radio" name="color" value="${k}" ${n.color === k ? "checked" : ""}><span></span></label>`).join("")}
      </div></div>
      <div class="form-group"><label>${L("TOTT.Calendar.RepeatLabel")}</label><select name="repeat">${opt("none", n.repeat, "TOTT.Calendar.Repeat.none")}${opt("monthly", n.repeat, "TOTT.Calendar.Repeat.monthly")}${opt("yearly", n.repeat, "TOTT.Calendar.Repeat.yearly")}</select></div>
      <div class="form-group"><label>${L("TOTT.Calendar.Visibility")}</label><select name="visibility">${opt("all", n.visibility, "TOTT.Calendar.VisibleAll")}${opt("gm", n.visibility, "TOTT.Calendar.VisibleGM")}</select></div>
      <div class="form-group"><label><input type="checkbox" name="remind" ${n.remind ? "checked" : ""}> ${L("TOTT.Calendar.Remind")}</label></div></div>`;
    const data = await DialogV2.prompt({
      window: { title: L(note ? "TOTT.Calendar.EditNote" : "TOTT.Calendar.AddNote"), icon: "fa-solid fa-note-sticky" }, content,
      classes: ["tott", "tott-note-dialog"], position: { width: 480 },
      ok: { label: L("TOTT.Calendar.SaveNote"), callback: (ev, button) => new (FDE())(button.form).object }, rejectClose: false
    }).catch(() => null);
    if (!data || !String(data.title ?? "").trim()) return;
    await calendar.saveNote({
      ...(note ?? {}), title: String(data.title).trim(), text: String(data.text ?? ""),
      year: Number(data.year), month: Math.clamp(Number(data.month) || 1, 1, 18), day: Math.clamp(Number(data.day) || 1, 1, 30),
      hour: Math.clamp(Number(data.hour) || 0, 0, 23), minute: Math.clamp(Number(data.minute) || 0, 0, 59),
      repeat: data.repeat || "none", visibility: data.visibility || "all", remind: !!data.remind,
      color: data.color in NOTE_COLORS ? data.color : "", category: data.category in NOTE_CATEGORIES ? data.category : "other"
    });
  }

  static #onAddNote() { return TotTCalendarApp.#noteDialog.call(this, null); }

  static #onEditNote(event, target) {
    const note = (game.settings.get("tott", "calendarNotes") ?? {})[target.closest("[data-note]")?.dataset.note];
    if (note) return TotTCalendarApp.#noteDialog.call(this, note);
  }

  static async #onDeleteNote(event, target) {
    const id = target.closest("[data-note]")?.dataset.note;
    const note = (game.settings.get("tott", "calendarNotes") ?? {})[id];
    if (!note) return;
    const ok = await DialogV2.confirm({ window: { title: L("TOTT.Calendar.DeleteNote") }, content: `<p>${F("TOTT.Calendar.DeleteNoteConfirm", { title: esc(note.title) })}</p>`, rejectClose: false }).catch(() => false);
    if (ok) await calendar.deleteNote(id);
  }

  static #onPostWeather() {
    if (canvas?.scene) return game.tott?.weather?.postCard(canvas.scene);
  }

  static #onOpenSheet(event, target) {
    game.actors.get(target.dataset.actor)?.sheet?.render(true);
  }

  /** Ages from birth years, and birth years from ages where a character has none. */
  static async #onSyncAges() {
    const ok = await DialogV2.confirm({ window: { title: L("TOTT.Calendar.SyncAges") }, content: `<p>${L("TOTT.Calendar.SyncAgesHint")}</p>`, rejectClose: false }).catch(() => false);
    if (!ok) return;
    const now = calendar.date();
    let n = 0;
    for (const a of game.actors.filter(x => x.type === "character")) {
      const b = a.system.details?.birth;
      if (!b?.month || !b?.day) continue;
      if (b.year !== null && b.year !== undefined) {
        const age = M.ageOn(now, b);
        if (age >= 0 && age !== a.system.details.age) { await a.update({ "system.details.age": age }); n++; }
      } else if (Number(a.system.details.age) > 0) {
        await a.update({ "system.details.birth.year": M.birthYearFor(now, Number(a.system.details.age), b.month, b.day) }); n++;
      }
    }
    ui.notifications.info(F("TOTT.Calendar.SyncAgesDone", { n }));
  }
}
