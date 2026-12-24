// -----------------------------------------------------------------------------
// Normalization of the configuration and of the address typed by the user.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseServerUrl } from '../src/config.js';

test('the address: bare host, copied URL, reverse proxy prefix', () => {
  assert.equal(parseServerUrl('192.0.2.30:8080'), 'http://192.0.2.30:8080');
  assert.equal(parseServerUrl(' https://plants.example.org/ '), 'https://plants.example.org');
  assert.equal(
    parseServerUrl('https://plants.example.org/plants/location/1'),
    'https://plants.example.org',
  );
  assert.equal(parseServerUrl('http://192.0.2.30/hortus/tasks'), 'http://192.0.2.30/hortus');
  assert.equal(parseServerUrl('http://192.0.2.30/api/tasks/fetch?token=x'), 'http://192.0.2.30');
  assert.equal(parseServerUrl('ftp://192.0.2.30'), null);
  assert.equal(parseServerUrl('http://user:pass@192.0.2.30'), null);
  assert.equal(parseServerUrl(''), null);
});

test('defaults and fallbacks', () => {
  assert.deepEqual(normalizeConfig({}), {
    url: null,
    urlTyped: false,
    apiKey: '',
    wateringDays: 7,
    allowSelfSigned: false,
    pollIntervalMs: 300_000,
    language: 'fr',
  });
  const config = normalizeConfig({
    url: '192.0.2.30',
    api_key: ' abc ',
    watering_interval: '3',
    allow_self_signed: 'true',
    poll_interval: '60',
    language: 'de',
  });
  assert.equal(config.apiKey, 'abc');
  assert.equal(config.wateringDays, 3);
  assert.equal(config.allowSelfSigned, true);
  assert.equal(config.pollIntervalMs, 60_000);
  assert.equal(normalizeConfig({ watering_interval: '6', poll_interval: '5' }).wateringDays, 7);
});
