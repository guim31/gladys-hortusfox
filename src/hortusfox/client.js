// -----------------------------------------------------------------------------
// HortusFox REST API client: the four calls the integration needs. Checked
// against the HortusFox source (app/controller/api.php, app/models) and a real
// HortusFox 6.4 with MariaDB in Docker, December 2026.
//
// Every route answers any method; the API key travels in the `token` field.
// The client POSTs it in a form body rather than in the query string, so it
// never lands in a proxy or web server access log, nor in a logged URL.
//
//   /api/locations/list  only_active, include_plants, include_info → { code, list }
//   /api/tasks/fetch     done=0, limit                             → { code, data }
//   /api/plants/update   plant, attribute=last_watered, value      → { code }
//   /api/tasks/edit      task, done=1 (+ recurring_time/scope)     → { code }
//
// What the server does, and what the client makes of it:
//   - a missing or wrong key: HTTP 403 `{ code: 403, invalid_token: <the key> }`
//     (the body echoes the key: never logged);
//   - a failure: HTTP 200 `{ code: 500, msg }`;
//   - a PHP error (an unknown task id on /api/tasks/edit): HTTP 200 with an
//     HTML error page;
//   - an unknown path (a wrong prefix): HTTP 302 to the login page.
// -----------------------------------------------------------------------------

import { httpRequest } from './http.js';

export const ERROR_KINDS = Object.freeze({
  UNREACHABLE: 'unreachable', // no answer: down, wrong address, firewall
  TLS: 'tls', // the certificate does not verify (self-signed without the option)
  AUTH: 'auth', // missing, wrong or deactivated API key
  NOT_HORTUSFOX: 'not_hortusfox', // something answers, but not the HortusFox API
  REDIRECT: 'redirect', // HTTP redirected to HTTPS, a login page, a wrong path
  RATE_LIMIT: 'rate_limit', // 429 from a reverse proxy
  HTTP: 'http', // any other unexpected answer
});

export class HortusfoxError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'HortusfoxError';
    this.kind = kind;
    this.status = status;
  }
}

const TLS_CODES = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_HAS_EXPIRED',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

// https:// on a plain HTTP port: something answers, not in TLS.
const NOT_TLS_CODES = new Set(['EPROTO', 'ERR_SSL_WRONG_VERSION_NUMBER']);

function networkError(err) {
  if (TLS_CODES.has(err.code)) {
    return new HortusfoxError(ERROR_KINDS.TLS, `Certificate refused (${err.code})`);
  }
  if (NOT_TLS_CODES.has(err.code)) {
    return new HortusfoxError(ERROR_KINDS.NOT_HORTUSFOX, `No TLS answer (${err.code})`);
  }
  return new HortusfoxError(ERROR_KINDS.UNREACHABLE, err.code ? `${err.code}` : err.message);
}

const REQUEST_TIMEOUT_MS = 8_000;

// Hours per recurrence unit, as HortusFox stores them (TasksModel::$scope_quantities).
const SCOPE_HOURS = { hours: 1, days: 24, weeks: 24 * 7, months: 24 * 7 * 4, years: 24 * 365 };

export class HortusfoxClient {
  /**
   * @param {object} options
   * @param {string} options.url base URL, without trailing slash
   * @param {string} options.apiKey API key (Admin → API)
   * @param {boolean} [options.insecure] accept a self-signed certificate
   * @param {Function} [options.request] HTTP seam (src/hortusfox/http.js)
   */
  constructor({ url, apiKey, insecure = false, request = httpRequest }) {
    this.url = url;
    this.apiKey = apiKey;
    this.insecure = insecure;
    this.request = request;
  }

  /** A server message, without the key should it appear in it. */
  scrub(text) {
    const value = String(text ?? '').slice(0, 200);
    return this.apiKey ? value.split(this.apiKey).join('***') : value;
  }

  async call(path, fields = {}) {
    let response;
    try {
      response = await this.request(`${this.url}${path}`, {
        form: { token: this.apiKey, ...fields },
        insecure: this.insecure,
        // A scene action answers within 20 s: a read, a write and the refresh fit.
        timeoutMs: REQUEST_TIMEOUT_MS,
      });
    } catch (err) {
      throw networkError(err);
    }
    const { status, body } = response;
    if (status === 401 || status === 403) {
      throw new HortusfoxError(ERROR_KINDS.AUTH, `HTTP ${status}`, status);
    }
    if (status === 429) {
      throw new HortusfoxError(ERROR_KINDS.RATE_LIMIT, 'HTTP 429', status);
    }
    if (status === 502 || status === 503 || status === 504) {
      // A reverse proxy whose HortusFox is down.
      throw new HortusfoxError(ERROR_KINDS.UNREACHABLE, `HTTP ${status}`, status);
    }
    if (status >= 300 && status < 400) {
      throw new HortusfoxError(ERROR_KINDS.REDIRECT, `HTTP ${status}`, status);
    }
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new HortusfoxError(
        status === 200 || status === 404 ? ERROR_KINDS.NOT_HORTUSFOX : ERROR_KINDS.HTTP,
        `HTTP ${status}, not JSON`,
        status,
      );
    }
    if (status < 200 || status >= 300) {
      throw new HortusfoxError(ERROR_KINDS.HTTP, `HTTP ${status}`, status);
    }
    if (!parsed || typeof parsed !== 'object' || !('code' in parsed)) {
      throw new HortusfoxError(ERROR_KINDS.NOT_HORTUSFOX, `HTTP ${status}, no "code"`, status);
    }
    if (parsed.code === 403) {
      throw new HortusfoxError(ERROR_KINDS.AUTH, 'code 403', status);
    }
    if (parsed.code !== 200) {
      throw new HortusfoxError(
        ERROR_KINDS.HTTP,
        `code ${parsed.code} ${this.scrub(parsed.msg)}`.trim(),
        status,
      );
    }
    return parsed;
  }

  /** The active locations, each with its plants (archived plants left out by HortusFox). */
  async locations() {
    const { list } = await this.call('/api/locations/list', {
      only_active: 1,
      include_plants: 1,
      include_info: 'id,name,last_watered',
    });
    return Array.isArray(list) ? list : [];
  }

  /** The open tasks (not done). */
  async tasks() {
    const { data } = await this.call('/api/tasks/fetch', { done: 0, limit: 1000 });
    return Array.isArray(data) ? data : [];
  }

  /**
   * Set the last watering of a plant.
   * @param {number} plantId
   * @param {string} value local date and time, `YYYY-MM-DD HH:MM:SS`
   */
  async setWatered(plantId, value) {
    await this.call('/api/plants/update', {
      plant: plantId,
      attribute: 'last_watered',
      value,
    });
  }

  /**
   * Mark a task done, as the "done" box of HortusFox does.
   *
   * /api/tasks/edit writes the recurrence on every call, with NULL when the
   * field is absent: the recurrence of the task is sent back as it is stored
   * (hours divided by the unit), or a recurring task would stop recurring.
   * @param {{ id: number, recurringHours: number|null, recurringScope: string }} task
   */
  async completeTask(task) {
    const fields = { task: task.id, done: 1, recurring_scope: task.recurringScope };
    if (task.recurringHours !== null) {
      const unit = SCOPE_HOURS[task.recurringScope];
      fields.recurring_time = unit ? task.recurringHours / unit : task.recurringHours;
    }
    await this.call('/api/tasks/edit', fields);
  }
}
