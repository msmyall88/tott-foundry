/**
 * ToTT Calendar: the in-game date and time, built on Foundry's world time.
 *
 * - 18 months of 30 days (Early / Mid / Late of Spring, Summer, Monsoon, Autumn, Fall and Winter), 540 days a year.
 * - Characters age by one year each time the calendar passes their birthday (Character tab: birth month and day).
 * - Calendar notes (one-off, monthly or yearly) with optional chat reminders.
 * - Optional real-time clock and scene darkness that follows the time of day.
 * - A small clock on screen; the full calendar window opens from it.
 */
import * as M from "./calendar-math.mjs";

const L = (k) => game.i18n.localize(k);
const F = (k, d) => game.i18n.format(k, d);
const S = (k) => game.settings.get("tott", k);

/* -------------------------------------------- */
/*  Public API                                  */
/* -------------------------------------------- */

export const calendar = {
  math: M,
  get yearZero() { try { return Number(S("calendarYearZero")) || 0; } catch { return 0; } },
  /** The calendar date of a world time (default: now). */
  date(time = game.time.worldTime) { return M.toDate(time, this.yearZero); },
  /** World time of a calendar date. */
  time(date) { return M.fromDate(date, this.yearZero); },
  monthName(month) { return M.MONTHS[(month - 1 + M.MONTHS_PER_YEAR) % M.MONTHS_PER_YEAR]; },
  /** "14 Mid Monsoon, Year 1022" */
  format(date, { year = true, time = false } = {}) {
    const d = typeof date === "number" ? this.date(date) : date;
    let s = F(year ? "TOTT.Calendar.DateFormat" : "TOTT.Calendar.DateFormatShort", { day: d.day, month: this.monthName(d.month), year: d.year });
    if (time) s += `, ${M.formatTime(d)}`;
    return s;
  },
  /** Advance world time (GM only). */
  async advance(seconds) {
    if (!game.user.isGM || !seconds) return;
    return game.time.advance(seconds);
  },
  /** Move world time to `target`. Without `age`, characters keep their age and no reminders are posted. */
  async setTime(target, { age = false } = {}) {
    if (!game.user.isGM) return;
    const delta = Math.round(target - game.time.worldTime);
    if (!delta) return;
    if (!age) await game.settings.set("tott", "calendarSkip", { time: Math.round(target) });
    return game.time.advance(delta);
  },
  /** Notes visible to this user, with their occurrence on a given day. */
  notes() {
    const all = Object.values(S("calendarNotes") ?? {});
    return game.user.isGM ? all : all.filter(n => n.visibility !== "gm");
  },
  notesOn(year, month, day) {
    return this.notes().filter(n => noteOccursOn(n, year, month, day))
      .sort((a, b) => (a.hour ?? 0) * 60 + (a.minute ?? 0) - ((b.hour ?? 0) * 60 + (b.minute ?? 0)));
  },
  async saveNote(note) {
    if (!game.user.isGM) return;
    const notes = foundry.utils.deepClone(S("calendarNotes") ?? {});
    note.id ??= foundry.utils.randomID();
    notes[note.id] = note;
    await game.settings.set("tott", "calendarNotes", notes);
    return note;
  },
  async deleteNote(id) {
    if (!game.user.isGM) return;
    const notes = foundry.utils.deepClone(S("calendarNotes") ?? {});
    delete notes[id];
    await game.settings.set("tott", "calendarNotes", notes);
  },
  /** Characters whose birthday is on a given day. */
  birthdaysOn(month, day) {
    return (game.actors ?? []).filter(a => a.type === "character" && a.testUserPermission?.(game.user, "LIMITED")
      && a.system.details?.birth?.month === month && a.system.details?.birth?.day === day);
  },
  /** Birthday line for the Character tab. */
  birthdayInfo(actor) {
    const b = actor?.system?.details?.birth;
    const now = this.date();
    const info = { today: this.format(now, { time: true }) };
    if (b?.month && b?.day) {
      const days = M.daysUntil(now, b.month, b.day);
      info.next = days === 0 ? L("TOTT.Calendar.BirthdayToday") : F("TOTT.Calendar.BirthdayIn", { days, date: this.format({ day: b.day, month: b.month }, { year: false }) });
      if (b.year !== null && b.year !== undefined) info.computedAge = M.ageOn(now, b);
    }
    return info;
  },
  open(options) { return game.tott.TotTCalendarApp?.open(options); }
};

function noteOccursOn(n, year, month, day) {
  switch (n.repeat) {
    case "yearly": return n.month === month && n.day === day;
    case "monthly": return n.day === day;
    default: return n.year === year && n.month === month && n.day === day;
  }
}

/* -------------------------------------------- */
/*  Settings                                    */
/* -------------------------------------------- */

export function registerCalendarSettings() {
  const reg = (key, data) => game.settings.register("tott", key, { scope: "world", config: true, ...data });
  const rerender = () => refreshCalendarViews();
  reg("calendarAging", { name: "TOTT.Calendar.Setting.Aging", hint: "TOTT.Calendar.Setting.AgingHint", type: Boolean, default: true });
  reg("calendarBirthdayChat", { name: "TOTT.Calendar.Setting.BirthdayChat", hint: "TOTT.Calendar.Setting.BirthdayChatHint", type: Boolean, default: true });
  reg("calendarDarkness", { name: "TOTT.Calendar.Setting.Darkness", hint: "TOTT.Calendar.Setting.DarknessHint", type: Boolean, default: false });
  reg("calendarYearZero", { name: "TOTT.Calendar.Setting.YearZero", hint: "TOTT.Calendar.Setting.YearZeroHint", type: Number, default: 1, onChange: rerender });
  reg("calendarClock", { name: "TOTT.Calendar.Setting.Clock", hint: "TOTT.Calendar.Setting.ClockHint", type: Boolean, default: true, scope: "client", onChange: () => renderClock() });
  reg("calendarNotes", { type: Object, default: {}, config: false, onChange: rerender });
  reg("calendarRealtime", { type: Object, default: { running: false, ratio: 1 }, config: false, onChange: rerender });
  reg("calendarSkip", { type: Object, default: {}, config: false });
}

/**
 * Tell Foundry's own calendar about the ToTT months, so that anything in core or other packages that formats world
 * time agrees with the ToTT Calendar. Built from the default calendar's structure and checked before it is used.
 */
export function configureFoundryCalendar() {
  try {
    const T = CONFIG.time;
    if (!T?.worldCalendarConfig) return;
    const base = foundry.utils.deepClone(T.worldCalendarConfig);
    const monthTpl = { ...(base.months?.values?.[0] ?? {}) };
    delete monthTpl.leapDays; delete monthTpl.dayOffset;
    const seasonTpl = { ...(base.seasons?.values?.[0] ?? {}) };
    delete seasonTpl.dayStart; delete seasonTpl.dayEnd;
    const dayTpl = { ...(base.days?.values?.[0] ?? {}) };
    Object.assign(base, { name: "Tomes of Tales & Treasures", description: "18 months of 30 days: Early, Mid and Late Spring, Summer, Monsoon, Autumn, Fall and Winter." });
    base.years = { ...(base.years ?? {}), yearZero: 0, firstWeekday: 0, leapYear: null };
    base.months = { ...(base.months ?? {}), values: M.MONTHS.map((name, i) => ({ ...monthTpl, name, abbreviation: name.split(" ").map(w => w[0]).join(""), ordinal: i + 1, days: M.DAYS_PER_MONTH })) };
    base.days = {
      ...(base.days ?? {}), values: [{ ...dayTpl, name: "Day", abbreviation: "Day", ordinal: 1 }],
      daysPerYear: M.DAYS_PER_YEAR, hoursPerDay: M.HOURS_PER_DAY, minutesPerHour: M.MINUTES_PER_HOUR, secondsPerMinute: M.SECONDS_PER_MINUTE
    };
    base.seasons = { ...(base.seasons ?? {}), values: M.SEASONS.map((name, i) => ({ ...seasonTpl, name, monthStart: i * 3 + 1, monthEnd: i * 3 + 3 })) };
    if (T.worldCalendarClass) new T.worldCalendarClass(base);
    T.worldCalendarConfig = base;
  } catch (err) {
    console.warn("ToTT | Foundry's calendar was left unchanged:", err);
  }
  // A combat Round is 6 seconds (Chapter 12).
  if (CONFIG.time) CONFIG.time.roundTime = 6;
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

export function registerCalendarHooks() {
  Hooks.on("updateWorldTime", onUpdateWorldTime);
  Hooks.once("ready", () => {
    renderClock();
    startRealtimeClock();
  });
  Hooks.on("updateScene", (scene, changes) => { if ("weather" in changes || foundry.utils.hasProperty(changes, "flags.tott")) refreshCalendarViews(); });
  Hooks.on("canvasReady", () => refreshCalendarViews());
}

const refreshCalendarViews = foundry.utils.debounce(() => {
  renderClock();
  for (const app of foundry.applications.instances.values()) if (app.id === "tott-calendar" && app.rendered) app.render();
}, 100);

async function onUpdateWorldTime(worldTime, delta) {
  refreshCalendarViews();
  if (!game.users.activeGM?.isSelf || !delta) return;
  const t1 = worldTime, t0 = worldTime - delta;
  if (S("calendarDarkness")) syncDarkness(t1).catch(err => console.warn("ToTT | darkness sync", err));
  const skip = S("calendarSkip")?.time;
  if (Number.isFinite(skip)) {
    await game.settings.set("tott", "calendarSkip", {});
    if (Math.round(skip) === Math.round(worldTime)) return;
  }
  if (S("calendarAging")) await ageCharacters(t0, t1);
  await postReminders(t0, t1);
}

/** Add (or, when time goes back, remove) a year for every birthday the calendar passed. */
async function ageCharacters(t0, t1) {
  for (const actor of game.actors.filter(a => a.type === "character")) {
    const b = actor.system.details?.birth;
    if (!b?.month || !b?.day) continue;
    const years = M.yearlyCrossings(t0, t1, b.month, b.day);
    if (!years) continue;
    const before = Number(actor.system.details.age) || 0;
    const age = Math.max(0, before + years);
    await actor.update({ "system.details.age": age }, { tottCalendar: true });
    if (years > 0 && S("calendarBirthdayChat")) {
      const text = years === 1
        ? F("TOTT.Calendar.BirthdayMessage", { name: actor.name, age, date: calendar.format({ day: b.day, month: b.month }, { year: false }) })
        : F("TOTT.Calendar.AgedMessage", { name: actor.name, age, years });
      await ChatMessage.create({
        speaker: { alias: L("TOTT.Calendar.Title") },
        content: `<div class="tott-calendar-card"><img src="${actor.img}" alt=""><div><h3><i class="fa-solid fa-cake-candles"></i> ${L("TOTT.Calendar.Birthday")}</h3><p>${text}</p></div></div>`
      });
    }
  }
}

/** Chat reminders for notes whose date the calendar just reached. */
async function postReminders(t0, t1) {
  if (t1 <= t0 || t1 - t0 > M.SECONDS_PER_YEAR) return;
  const all = Object.values(S("calendarNotes") ?? {}).filter(n => n.remind);
  for (const n of all) {
    const offset = ((n.hour ?? 0) * 60 + (n.minute ?? 0)) * 60;
    let hit = false;
    if (n.repeat === "yearly") hit = M.yearlyCrossings(t0 - offset, t1 - offset, n.month, n.day) > 0;
    else if (n.repeat === "monthly") {
      const off = (n.day - 1) * M.SECONDS_PER_DAY + offset;
      hit = Math.floor((t1 - off) / M.SECONDS_PER_MONTH) - Math.floor((t0 - off) / M.SECONDS_PER_MONTH) > 0;
    } else {
      const at = calendar.time({ year: n.year, month: n.month, day: n.day }) + offset;
      hit = at > t0 && at <= t1;
    }
    if (!hit) continue;
    await ChatMessage.create({
      speaker: { alias: L("TOTT.Calendar.Title") },
      whisper: n.visibility === "gm" ? game.users.filter(u => u.isGM).map(u => u.id) : [],
      content: `<div class="tott-calendar-card"><i class="fa-solid fa-bell note-bell"></i><div><h3>${foundry.utils.escapeHTML?.(n.title) ?? n.title}</h3>${n.text ? `<p>${n.text}</p>` : ""}<p class="hint">${calendar.format(t1, { time: true })}</p></div></div>`
    });
  }
}

/** Scene darkness follows the time of day (the active scene, unless its darkness is locked). */
async function syncDarkness(time) {
  const scene = game.scenes.active;
  if (!scene || scene.environment?.darknessLock) return;
  const d = calendar.date(time);
  const level = M.darknessAt(d.hour, d.minute);
  const current = scene.environment?.darknessLevel ?? scene.darkness ?? 0;
  if (Math.abs(current - level) < 0.01) return;
  await scene.update({ "environment.darknessLevel": level }, { animateDarkness: 3000 });
}

/** Real-time clock: while running and the game is not paused, game time passes at the chosen ratio. */
let realtimeTimer = null;
function startRealtimeClock() {
  if (realtimeTimer) clearInterval(realtimeTimer);
  const STEP = 10;
  realtimeTimer = setInterval(() => {
    if (!game.users.activeGM?.isSelf) return;
    const rt = S("calendarRealtime") ?? {};
    if (!rt.running || game.paused || game.combat?.started) return;
    game.time.advance(Math.max(1, Math.round(STEP * (Number(rt.ratio) || 1))));
  }, STEP * 1000);
}

export async function toggleRealtime(running) {
  const rt = foundry.utils.deepClone(S("calendarRealtime") ?? { running: false, ratio: 1 });
  rt.running = running ?? !rt.running;
  await game.settings.set("tott", "calendarRealtime", rt);
}

/* -------------------------------------------- */
/*  On-screen clock                             */
/* -------------------------------------------- */

const TOD_ICONS = { night: "fa-moon", dawn: "fa-cloud-sun", morning: "fa-sun", midday: "fa-sun", afternoon: "fa-sun", dusk: "fa-cloud-moon", evening: "fa-moon" };

export function clockContext(time = game.time.worldTime) {
  const d = calendar.date(time);
  const tod = M.timeOfDay(d.hour);
  const weather = game.tott?.weather?.current?.() ?? null;
  return {
    date: calendar.format(d, { year: false }), year: F("TOTT.Calendar.YearN", { year: d.year }), time: M.formatTime(d),
    season: d.seasonName.toLowerCase(), seasonLabel: L(`TOTT.Calendar.Season.${d.seasonName}`),
    tod, todLabel: L(`TOTT.Calendar.TimeOfDay.${tod}`), todIcon: TOD_ICONS[tod],
    weather, isGM: game.user.isGM, running: !!S("calendarRealtime")?.running
  };
}

function renderClock() {
  let el = document.getElementById("tott-clock");
  let show = true;
  try { show = S("calendarClock"); } catch { /* not ready */ }
  if (!show) { el?.remove(); return; }
  if (!el) {
    el = document.createElement("aside");
    el.id = "tott-clock";
    el.className = "tott-clock tott";
    const host = document.getElementById("ui-top");
    if (host) host.prepend(el);
    else { el.classList.add("floating"); document.body.append(el); }
    el.addEventListener("click", onClockClick);
  }
  const c = clockContext();
  const gm = c.isGM ? `<div class="clock-controls">
      <button type="button" data-advance="-3600" data-tooltip="${L("TOTT.Calendar.Back1h")}"><i class="fa-solid fa-backward"></i></button>
      <button type="button" data-advance="-600" data-tooltip="${L("TOTT.Calendar.Back10m")}"><i class="fa-solid fa-backward-step"></i></button>
      <button type="button" data-action="realtime" class="${c.running ? "active" : ""}" data-tooltip="${L(c.running ? "TOTT.Calendar.StopClock" : "TOTT.Calendar.StartClock")}"><i class="fa-solid ${c.running ? "fa-pause" : "fa-play"}"></i></button>
      <button type="button" data-advance="600" data-tooltip="${L("TOTT.Calendar.Fwd10m")}"><i class="fa-solid fa-forward-step"></i></button>
      <button type="button" data-advance="3600" data-tooltip="${L("TOTT.Calendar.Fwd1h")}"><i class="fa-solid fa-forward"></i></button>
    </div>` : "";
  const weather = c.weather ? `<span class="clock-weather" data-tooltip="${foundry.utils.escapeHTML?.(c.weather.tooltip) ?? ""}"><i class="fa-solid ${c.weather.icon}"></i> ${c.weather.label}</span>` : "";
  el.className = `tott-clock tott season-${c.season}${el.classList.contains("floating") ? " floating" : ""}`;
  el.innerHTML = `<div class="clock-face" data-action="open" data-tooltip="${L("TOTT.Calendar.Open")}">
      <span class="clock-date">${c.date}</span><span class="clock-year">${c.year} · ${c.seasonLabel}</span>
      <span class="clock-time"><i class="fa-solid ${c.todIcon}"></i> ${c.time} <em>${c.todLabel}</em></span>${weather}
    </div>${gm}`;
}

function onClockClick(event) {
  const btn = event.target.closest("[data-advance], [data-action]");
  if (!btn) return;
  if (btn.dataset.advance) return calendar.advance(Number(btn.dataset.advance));
  if (btn.dataset.action === "realtime") return toggleRealtime();
  if (btn.dataset.action === "open") return calendar.open();
}
