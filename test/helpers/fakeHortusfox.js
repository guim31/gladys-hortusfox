// -----------------------------------------------------------------------------
// An in-memory HortusFox, answering the four routes the integration calls the
// way the real server does (src/hortusfox/client.js): `{ code }` envelope,
// HTTP 403 echoing the key, HTTP 200 `{ code: 500 }` on a failure, an HTML
// error page on an unknown task, a 302 on an unknown path, and the recurrence
// of a task wiped when /api/tasks/edit is called without it. Its starting
// data are real answers of HortusFox 6.4 in Docker (December 2026,
// test/fixtures/hortusfox/real-*.json): two active locations, four plants
// (one never watered), five open tasks — one overdue, two due on the day of
// the capture (24/12/2026), one recurring, one without date.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/hortusfox/${name}.json`, import.meta.url), 'utf8'));

export const API_KEY = 'testkey000000000000000000000000a';

const json = (status, value) => ({
  status,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(value),
});

const SCOPE_HOURS = { hours: 1, days: 24, weeks: 24 * 7, months: 24 * 7 * 4, years: 24 * 365 };

export class FakeHortusfox {
  constructor({ apiKey = API_KEY } = {}) {
    this.apiKey = apiKey;
    this.locations = structuredClone(fixture('real-locations').list);
    this.tasks = structuredClone(fixture('real-tasks').data);
    this.online = true;
    this.requests = [];
  }

  plant(id) {
    return this.locations.flatMap((location) => location.plant_list).find((p) => p.id === id);
  }

  task(id) {
    return this.tasks.find((task) => task.id === id);
  }

  /** Answer one request: `form` is the decoded body. */
  handle(path, form) {
    this.requests.push({ path, form });
    if (form.token !== this.apiKey) {
      return json(403, { code: 403, invalid_token: form.token ?? null });
    }
    switch (path) {
      case '/api/locations/list':
        return json(200, { code: 200, list: this.locations });
      case '/api/tasks/fetch': {
        const done = form.done === '1';
        return json(200, {
          code: 200,
          data: this.tasks.filter((task) => Boolean(task.done) === done),
        });
      }
      case '/api/plants/update': {
        if (form.attribute !== 'last_watered') {
          return json(200, { code: 500, msg: `Invalid attribute specified: ${form.attribute}` });
        }
        // An UPDATE on an unknown id changes nothing and answers 200.
        const plant = this.plant(Number(form.plant));
        if (plant) {
          plant.last_watered = form.value;
        }
        return json(200, { code: 200, attribute: form.attribute, value: form.value });
      }
      case '/api/tasks/edit': {
        const task = this.task(Number(form.task));
        if (!task) {
          return {
            status: 200,
            headers: { 'content-type': 'text/html' },
            body: '<!doctype html><title>Asatru PHP - Exception</title>',
          };
        }
        if (form.done !== undefined) {
          task.done = Number(form.done);
        }
        const time = form.recurring_time === undefined ? null : Number(form.recurring_time);
        task.recurring_scope = form.recurring_scope ?? 'hours';
        task.recurring_time =
          time === null ? null : time * (SCOPE_HOURS[task.recurring_scope] ?? 1);
        return json(200, { code: 200 });
      }
      default:
        return { status: 302, headers: { location: '/auth' }, body: '' };
    }
  }
}

/**
 * A fake network: the HTTP seam of the client (src/hortusfox/http.js), routing
 * each base URL to a fake server. An address without server refuses the
 * connection, as would a stopped HortusFox.
 */
export function createNetwork(servers) {
  return {
    async request(url, { form = {} } = {}) {
      const target = new URL(url);
      const entry = Object.entries(servers).find(([base]) => url.startsWith(`${base}/`));
      const server = entry?.[1];
      if (!server || !server.online) {
        const error = new Error(`connect ECONNREFUSED ${target.host}`);
        error.code = 'ECONNREFUSED';
        throw error;
      }
      const path = url.slice(entry[0].length);
      return server.handle(
        path,
        Object.fromEntries(Object.entries(form).map(([key, value]) => [key, String(value)])),
      );
    },
  };
}
