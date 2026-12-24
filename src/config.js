// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
//
// One HortusFox workspace (its address and an API key), read on a timer of
// the container.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Refresh intervals offered in the configuration, in seconds.
export const POLL_INTERVALS = ['60', '300', '600', '1800'];

// Days without watering after which a plant is "to water" (HortusFox has no
// watering frequency of its own: one threshold for the whole workspace).
export const WATERING_INTERVALS = ['1', '2', '3', '4', '5', '7', '10', '14', '21', '30'];

export const DEFAULT_CONFIG = {
  url: '',
  api_key: '',
  watering_interval: '7',
  allow_self_signed: false,
  poll_interval: '300',
  language: 'fr',
};

// Screens of the HortusFox web app: an address copied from the browser keeps
// what comes before them (a path prefix behind a reverse proxy).
const APP_PATHS =
  /\/(api|plants|tasks|inventory|calendar|chat|profile|admin|auth|search|history|stats|logout|user)(\/.*)?$/;

/**
 * Parse the address typed by the user into a base URL: a bare host or IP
 * (`192.0.2.10:8080`), or the URL copied from the browser
 * (`https://plants.example.org/plants/location/1`). HTTP by default.
 * @param {unknown} raw
 * @returns {string|null} `http(s)://host[:port][/prefix]`, null when unusable
 */
export function parseServerUrl(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const text = raw.trim();
  if (!text) {
    return null;
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
    return null;
  }
  // Credentials in the address would end up in the logs.
  if (url.username || url.password) {
    return null;
  }
  const path = url.pathname.replace(APP_PATHS, '').replace(/\/+$/, '');
  return `${url.origin}${path}`;
}

/** Host part shown to the user (no scheme). */
export const hostOf = (url) => url.replace(/^https?:\/\//, '');

const bool = (value) => value === true || value === 'true';

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const typed = typeof source.url === 'string' ? source.url.trim() : '';
  const poll = String(source.poll_interval ?? '');
  const watering = String(source.watering_interval ?? '');
  return {
    url: parseServerUrl(typed),
    urlTyped: typed !== '',
    // Keys are kept as typed, minus the blanks a copy and paste adds around them.
    apiKey: typeof source.api_key === 'string' ? source.api_key.trim() : '',
    wateringDays: Number(
      WATERING_INTERVALS.includes(watering) ? watering : DEFAULT_CONFIG.watering_interval,
    ),
    allowSelfSigned: bool(source.allow_self_signed),
    pollIntervalMs:
      Number(POLL_INTERVALS.includes(poll) ? poll : DEFAULT_CONFIG.poll_interval) * 1000,
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
