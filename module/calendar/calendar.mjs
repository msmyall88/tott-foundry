/**
 * ToTT Calendar: the in-game date and time, built on Foundry's world time.
 *
 * - 18 months of 30 days (Early / Mid / Late of Spring, Summer, Monsoon, Autumn, Fall and Winter), 540 days a year.
 * - Characters age by one year each time the calendar passes their birthday (Character tab: birth month and day).
 * - Calendar notes (one-off, monthly or yearly) with a colour, a category and optional chat reminders.
 * - Three moons (Tarn, Heth, Larot) with their phases; the moonlight feeds token vision.
 * - Optional scene darkness that follows the time of day. Time only moves when the GM moves it
 *   (or a combat round passes: 6 seconds).
 * - A small clock between the hotbar and the player list; the full calendar window opens from it.
 */
import * as M from "./calendar-math.mjs";
import { expireEffects, registerEffectStartTime } from "./effect-expiry.mjs";

/** Note highlight colours. */
export const NOTE_COLORS = {
  green: "#3f9b4a", blue: "#3a73c4", purple: "#7d4fc2", pink: "#d4589c",
  red: "#c0392b", orange: "#e07b24", yellow: "#d9b42a", black: "#222222"
};
/** Note categories and their symbols. */
export const NOTE_CATEGORIES = {
  holiday: "fa-gift", majorEvent: "fa-star", minorEvent: "fa-circle-dot", war: "fa-shield-halved",
  dueDate: "fa-hourglass-end", festival: "fa-masks-theater", meeting: "fa-handshake", travel: "fa-route",
  religious: "fa-place-of-worship", celestial: "fa-moon", royal: "fa-crown", quest: "fa-scroll",
  market: "fa-store", death: "fa-skull", other: "fa-note-sticky"
};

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
  /** The three moons at a world time (default: now). */
  moons(time = game.time.worldTime, { size = 16 } = {}) {
    const cfg = moonSettings();
    return M.MOONS.map(moon => {
      const p = M.moonPhase(time, moon, cfg[moon.key]?.fullDay ?? 0);
      const phaseLabel = L(`TOTT.Calendar.Moon.Phase.${p.phase}`);
      const tip = F("TOTT.Calendar.Moon.Tip", { name: moon.name, phase: phaseLabel, pct: Math.round(p.illumination * 100), days: Math.round(p.daysToFull) });
      return { ...moon, ...p, phaseLabel, tip, svg: M.moonSVG(p.cycle, moon.color, size, tip) };
    });
  },
  /** Moons that are full / new on a calendar day. */
  moonEventsOn(year, month, day) {
    const cfg = moonSettings();
    const t = this.time({ year, month, day });
    const out = [];
    for (const moon of M.MOONS) {
      const fd = cfg[moon.key]?.fullDay ?? 0;
      if (M.fullMoonOnDay(t, moon, fd)) out.push({ ...moon, event: "full", cycle: 0.5 });
      else if (M.newMoonOnDay(t, moon, fd)) out.push({ ...moon, event: "new", cycle: 0 });
    }
    return out.map(m => ({ ...m, svg: M.moonSVG(m.cycle, m.color, 11), tip: F(`TOTT.Calendar.Moon.${m.event === "full" ? "FullOn" : "NewOn"}`, { name: m.name }) }));
  },
  /**
   * Night light from the moons for vision (the brightest moon counts): "full" (a full moon: dim light),
   * "half" (a half moon) or "dark".
   */
  moonLight(time = game.time.worldTime) {
    const order = { dark: 0, half: 1, full: 2 };
    let best = "dark";
    for (const m of this.moons(time)) if (order[m.light] > order[best]) best = m.light;
    return best;
  },
  /** Make a moon full on a calendar day (GM). */
  async setFullMoon(key, { year, month, day }) {
    if (!game.user.isGM) return;
    const cfg = foundry.utils.deepClone(moonSettings());
    cfg[key] = { fullDay: Math.floor(this.time({ year, month, day }) / M.SECONDS_PER_DAY) + 0.5 };
    await game.settings.set("tott", "calendarMoons", cfg);
  },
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

function moonSettings() {
  try { return game.settings.get("tott", "calendarMoons") ?? {}; } catch { return {}; }
}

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
  reg("calendarMoons", { type: Object, default: {}, config: false, onChange: () => { rerender(); Hooks.callAll("tottMoonsChanged"); } });
  reg("effectExpiry", { name: "TOTT.Calendar.Setting.EffectExpiry", hint: "TOTT.Calendar.Setting.EffectExpiryHint", type: Boolean, default: true });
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
  registerEffectStartTime();
  Hooks.once("ready", () => {
    renderClock();
    window.addEventListener("resize", () => positionClock());
  });
  for (const hook of ["renderHotbar", "renderPlayers", "renderPlayerList", "collapseSidebar", "tottHotbarScaled"]) Hooks.on(hook, () => positionClock());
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
  if (S("effectExpiry")) await expireEffects(worldTime).catch(err => console.warn("ToTT | effect expiry", err));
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

/* -------------------------------------------- */
/*  On-screen clock                             */
/* -------------------------------------------- */

const TOD_ICONS = { night: "fa-moon", dawn: "fa-cloud-sun", morning: "fa-sun", midday: "fa-sun", afternoon: "fa-sun", dusk: "fa-cloud-moon", evening: "fa-moon" };

export function clockContext(time = game.time.worldTime) {
  const d = calendar.date(time);
  const tod = M.timeOfDay(d.hour);
  const weather = game.tott?.weather?.current?.() ?? null;
  return {
    date: calendar.format(d, { year: false }), year: F("TOTT.Calendar.YearN", { year: d.year }), time: M.formatTime(d, true),
    season: d.seasonName.toLowerCase(), seasonLabel: L(`TOTT.Calendar.Season.${d.seasonName}`),
    tod, todLabel: L(`TOTT.Calendar.TimeOfDay.${tod}`), todIcon: TOD_ICONS[tod],
    weather, isGM: game.user.isGM, moons: calendar.moons(time, { size: 14 })
  };
}

/** Notes for the clock's popup: today's, then the next ones within 30 days (as this user may see them). */
export function upcomingNotes(days = 30, limit = 8) {
  const now = calendar.date();
  const start = M.startOfDay(game.time.worldTime);
  const out = [];
  for (let i = 0; i <= days && out.length < limit; i++) {
    const d = calendar.date(start + i * M.SECONDS_PER_DAY);
    for (const n of calendar.notesOn(d.year, d.month, d.day)) {
      out.push({
        ...n, when: i === 0 ? L("TOTT.Calendar.Today") : i === 1 ? L("TOTT.Calendar.Tomorrow") : calendar.format(d, { year: d.year !== now.year }),
        icon: NOTE_CATEGORIES[n.category] ?? NOTE_CATEGORIES.other, color: NOTE_COLORS[n.color] ?? null,
        categoryLabel: L(`TOTT.Calendar.Category.${n.category ?? "other"}`)
      });
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function renderClock() {
  let el = document.getElementById("tott-clock");
  let show = true;
  try { show = S("calendarClock"); } catch { /* not ready */ }
  if (!show) { el?.remove(); return; }
  if (!el) {
    el = document.createElement("aside");
    el.id = "tott-clock";
    el.className = "tott-clock tott";
    (document.getElementById("interface") ?? document.body).append(el);
    el.addEventListener("click", onClockClick);
  }
  const c = clockContext();
  const gm = c.isGM ? `<div class="clock-controls">
      <button type="button" data-advance="-3600" data-tooltip="${L("TOTT.Calendar.Back1h")}"><i class="fa-solid fa-backward"></i></button>
      <button type="button" data-advance="-600" data-tooltip="${L("TOTT.Calendar.Back10m")}"><i class="fa-solid fa-backward-step"></i></button>
      <button type="button" data-advance="-6" data-tooltip="${L("TOTT.Calendar.BackRound")}">−6s</button>
      <button type="button" data-advance="6" data-tooltip="${L("TOTT.Calendar.FwdRound")}">+6s</button>
      <button type="button" data-advance="600" data-tooltip="${L("TOTT.Calendar.Fwd10m")}"><i class="fa-solid fa-forward-step"></i></button>
      <button type="button" data-advance="3600" data-tooltip="${L("TOTT.Calendar.Fwd1h")}"><i class="fa-solid fa-forward"></i></button>
    </div>` : "";
  const esc = (v) => foundry.utils.escapeHTML?.(String(v ?? "")) ?? String(v ?? "");
  const weather = c.weather ? `<span class="clock-weather" data-tooltip="${esc(c.weather.tooltip)}"><i class="fa-solid ${c.weather.icon}"></i> ${c.weather.label}</span>` : "";
  const moons = `<span class="clock-moons">${c.moons.map(m => `<span class="clock-moon" data-tooltip="${esc(m.tip)}">${m.svg}</span>`).join("")}</span>`;
  const notes = upcomingNotes();
  const popup = `<div class="clock-popup">
      <h4><i class="fa-solid fa-calendar-days"></i> ${L("TOTT.Calendar.Upcoming")}</h4>
      ${notes.length ? `<ul>${notes.map(n => `<li style="${n.color ? `--note:${n.color}` : ""}" class="${n.color ? "colored" : ""}">
          <i class="fa-solid ${n.icon}" data-tooltip="${esc(n.categoryLabel)}"></i>
          <span class="pop-title">${esc(n.title)}</span><span class="pop-when">${esc(n.when)}${(n.hour || n.minute) ? ` ${M.formatTime({ hour: n.hour ?? 0, minute: n.minute ?? 0 })}` : ""}</span>
          ${n.text ? `<span class="pop-text">${esc(n.text).slice(0, 160)}</span>` : ""}</li>`).join("")}</ul>` : `<p class="pop-empty">${L("TOTT.Calendar.NoUpcoming")}</p>`}
      <p class="pop-moons">${c.moons.map(m => `<span>${m.svg} ${m.name}: ${esc(m.phaseLabel)}</span>`).join("")}</p>
    </div>`;
  el.className = `tott-clock tott season-${c.season}${notes.length ? " has-notes" : ""}`;
  el.innerHTML = `<div class="clock-face" data-action="open" data-tooltip="${L("TOTT.Calendar.Open")}">
      <span class="clock-date">${c.date}${notes.length ? ` <i class="fa-solid fa-note-sticky clock-note-flag"></i>` : ""}</span><span class="clock-year">${c.year} · ${c.seasonLabel}</span>
      <span class="clock-time"><i class="fa-solid ${c.todIcon}"></i> ${c.time} <em>${c.todLabel}</em></span>
      <span class="clock-row">${moons}${weather}</span>
    </div>${gm}${popup}`;
  positionClock();
}

/**
 * Place the clock between the player list and the hotbar, bottoms aligned. When the gap is too narrow,
 * it sits just above the player list.
 */
export function positionClock() {
  const el = document.getElementById("tott-clock");
  if (!el) return;
  const players = document.getElementById("players");
  const hotbar = document.getElementById("hotbar");
  const pr = players?.getBoundingClientRect();
  const hr = hotbar?.getBoundingClientRect();
  const w = el.offsetWidth || 220;
  const h = el.offsetHeight || 80;
  const vw = window.innerWidth, vh = window.innerHeight;
  const gap = 8;
  const leftEdge = pr && pr.width ? pr.right + gap : gap;
  const rightEdge = hr && hr.width ? hr.left - gap : vw / 2;
  const bottom = Math.max(...[pr, hr].filter(r => r && r.height).map(r => r.bottom), 0) || vh - gap;
  let left, top;
  if (rightEdge - leftEdge >= w) {
    left = leftEdge + (rightEdge - leftEdge - w) / 2;
    top = bottom - h;
  } else {
    left = pr && pr.width ? pr.left : gap;
    top = (pr && pr.height ? pr.top : vh) - h - gap;
  }
  el.style.left = `${Math.max(0, Math.round(left))}px`;
  el.style.top = `${Math.max(0, Math.round(top))}px`;
}

function onClockClick(event) {
  const btn = event.target.closest("[data-advance], [data-action]");
  if (!btn) return;
  if (btn.dataset.advance) return calendar.advance(Number(btn.dataset.advance));
  if (btn.dataset.action === "open") return calendar.open();
}
