// -----------------------------------------------------------------------------
// The one function that talks to the network: an HTTP(S) POST with a form
// body, on node:http / node:https. Not on fetch: fetch cannot accept the
// self-signed certificate of one server only (a HortusFox behind a home
// reverse proxy may serve one), node:https can, per request.
//
// The client takes this function as a parameter: the tests replace it with an
// in-memory HortusFox (test/helpers/fakeHortusfox.js).
// (Adapted from guim31/gladys-donetick.)
// -----------------------------------------------------------------------------

import http from 'node:http';
import https from 'node:https';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

/**
 * @param {string} url absolute URL
 * @param {object} [options]
 * @param {Record<string, string|number>} [options.form] body, sent as
 *   application/x-www-form-urlencoded
 * @param {boolean} [options.insecure] accept a certificate that does not verify (HTTPS only)
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ status: number, headers: Record<string, string>, body: string }>}
 */
export function httpRequest(url, { form = {}, insecure = false, timeoutMs = 10_000 } = {}) {
  const target = new URL(url);
  const isHttps = target.protocol === 'https:';
  const payload = Buffer.from(
    new URLSearchParams(
      Object.entries(form).map(([key, value]) => [key, String(value)]),
    ).toString(),
  );

  return new Promise((resolve, reject) => {
    const request = (isHttps ? https : http).request(
      target,
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/x-www-form-urlencoded',
          'content-length': payload.length,
        },
        timeout: timeoutMs,
        ...(isHttps ? { rejectUnauthorized: !insecure } : {}),
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            request.destroy(new Error('Response too large'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
        response.on('error', reject);
      },
    );
    request.on('timeout', () => {
      const error = new Error(`Timed out after ${timeoutMs} ms`);
      error.code = 'ETIMEDOUT';
      request.destroy(error);
    });
    request.on('error', reject);
    request.end(payload);
  });
}
