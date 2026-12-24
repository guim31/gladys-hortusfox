// -----------------------------------------------------------------------------
// What the integration makes of the HortusFox answers: locations and their
// plants, open tasks, local calendar days, the counters, and the lookup of a
// plant, a location or a task by name or number.
//
// HortusFox stores dates without time zone (`2026-12-14 09:30:00`, MariaDB
// DATETIME/TIMESTAMP in the time zone of its server, APP_TIMEZONE). They are
// read as dates in the time zone of Gladys (TZ, set by the supervisor): both
// are the time zone of the house. Its own "overdue" is calendar based
// (`DATE(due_date) < CURRENT_DATE`), and so are the counters here.
// -----------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/;

const toId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const toText = (value) => (typeof value === 'string' ? value.trim() : '');

/** `YYYY-MM-DD HH:MM:SS` from a HortusFox date, null when empty or unreadable. */
export function parseLocalDateTime(value) {
  const match = typeof value === 'string' ? value.match(DATE) : null;
  if (!match) {
    return null;
  }
  const [, year, month, day, hour = '00', minute = '00', second = '00'] = match;
  if (year === '0000') {
    return null;
  }
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

/** The calendar date part, `YYYY-MM-DD`. */
export const datePart = (dateTime) => dateTime.slice(0, 10);

/**
 * @param {unknown} list `list` of /api/locations/list
 * @returns {Array<{ id: number, name: string, plants: Array<{ id: number, name: string, lastWatered: string|null }> }>}
 */
export function parseLocations(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((location) => ({
      id: toId(location?.id),
      name: toText(location?.name),
      plants: (Array.isArray(location?.plant_list) ? location.plant_list : [])
        .map((plant) => ({
          id: toId(plant?.id),
          name: toText(plant?.name),
          lastWatered: parseLocalDateTime(plant?.last_watered),
        }))
        .filter((plant) => plant.id !== null),
    }))
    .filter((location) => location.id !== null)
    .map((location) => ({
      ...location,
      name: location.name || `#${location.id}`,
      plants: location.plants.map((plant) => ({ ...plant, name: plant.name || `#${plant.id}` })),
    }));
}

/**
 * @param {unknown} data `data` of /api/tasks/fetch
 * @returns {Array<{ id: number, title: string, description: string, due: string|null,
 *   recurringHours: number|null, recurringScope: string }>} `due` = `YYYY-MM-DD`
 */
export function parseTasks(data) {
  if (!Array.isArray(data)) {
    return [];
  }
  return data
    .filter((task) => task && !Number(task.done))
    .map((task) => {
      const due = parseLocalDateTime(task.due_date);
      const hours = Number(task.recurring_time);
      return {
        id: toId(task.id),
        title: toText(task.title),
        description: toText(task.description),
        due: due ? datePart(due) : null,
        recurringHours:
          task.recurring_time === null ||
          task.recurring_time === undefined ||
          !Number.isFinite(hours)
            ? null
            : hours,
        recurringScope: toText(task.recurring_scope) || 'hours',
      };
    })
    .filter((task) => task.id !== null)
    .map((task) => ({ ...task, title: task.title || `#${task.id}` }));
}

// --- Local days -------------------------------------------------------------------

const formatters = new Map();

function zonedParts(ms, timeZone) {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, format);
  }
  return Object.fromEntries(
    format.formatToParts(new Date(ms)).map(({ type, value }) => [type, Number(value)]),
  );
}

const pad = (value) => String(value).padStart(2, '0');

/** A time zone Intl knows, else the one of the process. */
export function resolveTimeZone(timeZone) {
  try {
    if (timeZone) {
      new Intl.DateTimeFormat('en-US', { timeZone });
      return timeZone;
    }
  } catch {
    // fall through
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Local date and time of `ms`, `YYYY-MM-DD HH:MM:SS`, as HortusFox writes it. */
export function localDateTime(ms, timeZone) {
  const p = zonedParts(ms, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

/** Local calendar date of `ms`, `YYYY-MM-DD`. */
export const localDate = (ms, timeZone) => datePart(localDateTime(ms, timeZone));

/** Whole calendar days from `from` to `to` (both `YYYY-MM-DD`). */
export function daysBetween(from, to) {
  const utc = (date) =>
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

/** Milliseconds from `ms` to the next local midnight (DST-safe within an hour). */
export function untilMidnight(ms, timeZone) {
  const p = zonedParts(ms, timeZone);
  const elapsed = ((p.hour * 60 + p.minute) * 60 + p.second) * 1000 + (ms % 1000);
  return Math.max(1000, DAY_MS - elapsed);
}

// --- Counters ---------------------------------------------------------------------

/**
 * Days since the last watering of a plant, null when HortusFox has no date
 * (never watered, or not tracked): such a plant is never "to water".
 */
export function plantState(plant, { today, wateringDays }) {
  if (plant.lastWatered === null) {
    return { days: null, thirsty: false };
  }
  const days = Math.max(0, daysBetween(datePart(plant.lastWatered), today));
  return { days, thirsty: days >= wateringDays };
}

/**
 * The counters of a location.
 * @returns {{ plants: number, toWater: number, maxDays: number|null, thirsty: Array }}
 */
export function summarizeLocation(location, options) {
  const thirsty = [];
  let maxDays = null;
  for (const plant of location.plants) {
    const { days, thirsty: isThirsty } = plantState(plant, options);
    if (days !== null) {
      maxDays = Math.max(maxDays ?? 0, days);
    }
    if (isThirsty) {
      thirsty.push({ plant, location, days });
    }
  }
  return { plants: location.plants.length, toWater: thirsty.length, maxDays, thirsty };
}

/**
 * The counters of the workspace: plants to water (the thirstiest first), tasks
 * due today and overdue (the oldest first), open tasks.
 */
export function summarize(locations, tasks, options) {
  const { today } = options;
  const thirsty = locations
    .flatMap((location) => summarizeLocation(location, options).thirsty)
    .sort((a, b) => b.days - a.days || a.plant.name.localeCompare(b.plant.name));
  const due = tasks
    .filter((task) => task.due !== null && task.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
  return {
    toWater: thirsty.length,
    thirsty,
    dueToday: due.filter((task) => task.due === today).length,
    overdue: due.filter((task) => task.due < today).length,
    due,
    open: tasks.length,
  };
}

// --- Lookup -----------------------------------------------------------------------

const fold = (value) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * One item by its number (`12`, `#12`) or its name (case, accents and blanks
 * ignored).
 * @template T
 * @param {T[]} items
 * @param {unknown} query
 * @param {(item: T) => string} nameOf
 * @returns {{ item: T|null, reason?: 'empty'|'notFound'|'ambiguous' }}
 */
export function findByNameOrId(items, query, nameOf) {
  const text = typeof query === 'number' ? String(query) : String(query ?? '').trim();
  if (!text) {
    return { item: null, reason: 'empty' };
  }
  const number = text.match(/^#?(\d+)$/);
  if (number) {
    const item = items.find((entry) => entry.id === Number(number[1]));
    if (item) {
      return { item };
    }
  }
  const wanted = fold(text);
  const matches = items.filter((entry) => fold(nameOf(entry)) === wanted);
  if (matches.length === 1) {
    return { item: matches[0] };
  }
  return { item: null, reason: matches.length > 1 ? 'ambiguous' : 'notFound' };
}
