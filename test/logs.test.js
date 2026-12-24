// -----------------------------------------------------------------------------
// What the integration writes at the default level (info): the lifecycle
// only. A normal reading writes nothing, a failure that repeats is logged
// once, and its end once. Never the API key, not even the one HortusFox
// echoes when it refuses it.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_KEY, URL_1, createClock, createWorld } from './helpers/world.js';

function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  const lines = [];
  const record =
    (stream) =>
    (...args) =>
      lines.push({
        stream,
        text: args.map((arg) => (arg instanceof Error ? arg.stack : String(arg))).join(' '),
      });
  t.mock.method(console, 'log', record('out'));
  t.mock.method(console, 'error', record('err'));
  t.mock.method(console, 'warn', record('err'));
  return {
    lines,
    clear: () => lines.splice(0),
    texts: () => lines.map((line) => line.text),
  };
}

async function world(t, options = {}) {
  const w = await createWorld({ clock: createClock(), ...options });
  t.after(() => w.app.stop());
  return w;
}

test('a normal reading cycle writes nothing at info', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  assert.ok(
    logs.texts().some((text) => text.includes('Connected to HortusFox')),
    'the start is logged',
  );
  logs.clear();
  for (let i = 0; i < 5; i += 1) {
    w.clock.advance(5 * 60_000);
    w.server.task(4).title = `Clean the leaves ${i}`;
    await w.hub.poll();
  }
  assert.deepEqual(logs.texts(), []);
});

test('an outage is logged once, and once when HortusFox is back', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  logs.clear();
  w.server.online = false;
  for (let i = 0; i < 6; i += 1) {
    w.clock.advance(60_000);
    await w.hub.poll();
  }
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  logs.clear();
  w.server.online = true;
  await w.hub.poll();
  await w.hub.poll();
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  assert.match(logs.lines[0].text, /answers again after 5 min/);
});

test('a command from Gladys writes one line; never the key, even at debug', async (t) => {
  const logs = captureLogs(t, 'debug');
  const w = await world(t);
  logs.clear();
  await w.fake.sceneAction('water_plant', { plant: 'Monstera' });
  assert.equal(logs.texts().filter((text) => /from Gladys/.test(text)).length, 1);
  assert.match(logs.texts().join('\n'), /Plant #1 marked watered from Gladys/);
  w.server.online = false;
  await w.hub.poll();
  assert.ok(!logs.texts().join('\n').includes(API_KEY), 'never the key');

  const refused = await world(t, {
    config: { url: URL_1, api_key: 'secret-wrong-key-0123456789abcdef' },
  });
  await refused.hub.poll();
  await refused.fake.action('test_connection', {});
  assert.ok(
    !logs.texts().join('\n').includes('secret-wrong-key'),
    'never a refused key, which HortusFox echoes in its answer',
  );
});

test('after a corrected key, the next outage is logged again', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t, { config: { url: URL_1, api_key: 'wrong-key-0123456789' } });
  await w.fake.configUpdated({ url: URL_1, api_key: API_KEY });
  logs.clear();
  w.server.online = false;
  await w.hub.poll();
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  assert.match(logs.lines[0].text, /ECONNREFUSED/);
});

test('a command refused by HortusFox is logged, without the key', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  logs.clear();
  w.server.handle = () => ({
    status: 200,
    headers: {},
    body: JSON.stringify({ code: 500, msg: `Invalid token: ${API_KEY}` }),
  });
  const ack = await w.fake.sceneAction('water_plant', { plant: '#1' });
  assert.equal(ack.success, false);
  const text = logs.texts().join('\n');
  assert.match(text, /Command refused by HortusFox: code 500 Invalid token: \*\*\*/);
  assert.ok(!text.includes(API_KEY));
});
