// -----------------------------------------------------------------------------
// The `garden_today` widget: content within the core vocabulary and budget
// (validateWidgetContent), the location filter, the settings that hide the
// tasks and the buttons, and the buttons themselves.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { BASE_CONFIG, createWorld, locationId, workspaceId } from './helpers/world.js';

const KEY = 'garden_today';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

async function content(w, settings = {}, language = 'en') {
  const ack = await w.fake.widgetGet(KEY, { settings, language });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  const data = ack.data.content;
  assert.deepEqual(validateWidgetContent(data), [], JSON.stringify(data));
  assert.ok(data.components.length <= 8);
  return data;
}

const ofType = (data, type) => data.components.filter((c) => c.type === type);

test('the whole workspace: tiles, rows, four buttons', async (t) => {
  const w = await world(t);
  const data = await content(w);
  assert.deepEqual(
    ofType(data, 'value').map((c) => c.value),
    [2, 3],
  );
  const [status] = ofType(data, 'status');
  assert.deepEqual(
    status.items.map((item) => `${item.label} | ${item.value}`),
    [
      'Tomato | 14 d · Garden',
      'Monstera | 10 d · Living room',
      'Buy fertiliser | Overdue',
      'Repot the monstera | Today',
      'Prune the basil | Today',
    ],
  );
  assert.deepEqual(
    ofType(data, 'button').map((c) => `${c.action.key}:${c.label}`),
    ['water_1:Tomato', 'water_2:Monstera', 'done_1:Buy fertiliser', 'done_2:Repot the monstera'],
  );
  const fr = await content(w, {}, 'fr');
  assert.equal(ofType(fr, 'status')[0].items[0].value, '14 j · Garden');
});

test('the name given in Gladys to a location device is shown', async (t) => {
  const w = await world(t);
  await w.fake.deviceCreated({ ...w.fake.discoveredDevices[2], name: 'Potager' });
  const [status] = ofType(await content(w), 'status');
  assert.equal(status.items[0].value, '14 d · Potager');
});

test('one location: its plants only, without the tasks', async (t) => {
  const w = await world(t);
  const data = await content(w, { device: locationId(w.gladys, 1).device });
  assert.deepEqual(
    ofType(data, 'value').map((c) => c.value),
    [1],
  );
  assert.deepEqual(
    ofType(data, 'status')[0].items.map((item) => `${item.label} | ${item.value}`),
    ['Monstera | 10 d'],
  );
  assert.equal(ofType(data, 'button').length, 1);
  const gone = await content(w, { device: locationId(w.gladys, 3).device });
  assert.match(gone.components[0].text, /no longer active/);
});

test('the workspace device chosen: the whole workspace', async (t) => {
  const w = await world(t);
  const data = await content(w, { device: workspaceId(w.gladys).device });
  assert.equal(ofType(data, 'status')[0].items.length, 5);
});

test('the tasks and the buttons can be hidden', async (t) => {
  const w = await world(t);
  const data = await content(w, { show_tasks: false, show_buttons: false });
  assert.equal(ofType(data, 'value').length, 1);
  assert.equal(ofType(data, 'status')[0].items.length, 2);
  assert.equal(ofType(data, 'button').length, 0);
});

test('nothing to do, not configured, HortusFox down', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, watering_interval: '30' } });
  w.server.tasks = [];
  await w.hub.poll();
  const calm = await content(w);
  assert.match(ofType(calm, 'text')[0].text, /Nothing to water/);

  w.server.online = false;
  await w.hub.poll();
  const stale = await content(w);
  assert.equal(ofType(stale, 'text')[0].variant, 'caption');

  const empty = await world(t, { config: { url: '', api_key: '' } });
  assert.match((await content(empty)).components[0].text, /Enter the address/);
});

test('a water button records the watering, a stale one refuses', async (t) => {
  const w = await world(t);
  const [button] = ofType(await content(w), 'button');
  const ack = await w.fake.widgetAction(KEY, button.action.key, button.action.params);
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.equal(ack.data.message.fr, '« Tomato » marquée comme arrosée.');
  assert.equal(w.server.plant(3).last_watered, '2026-12-24 10:56:00');

  const stale = await w.fake.widgetAction(KEY, button.action.key, button.action.params);
  assert.equal(stale.success, false);
  assert.match(stale.error.fr, /Déjà fait/);
});

test('a done button completes the task, a stale one refuses', async (t) => {
  const w = await world(t);
  const done = ofType(await content(w), 'button').find((c) => c.action.key === 'done_1');
  const ack = await w.fake.widgetAction(KEY, 'done_1', done.action.params);
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.equal(ack.data.message.en, '"Buy fertiliser" marked done.');
  assert.equal(w.server.task(2).done, 1);
  const again = await w.fake.widgetAction(KEY, 'done_1', done.action.params);
  assert.equal(again.success, false);
  assert.match(again.error.en, /Already done/);
  const unknown = await w.fake.widgetAction(KEY, 'other', { id: 1 });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.fr, /Bouton inconnu/);
});
