// -----------------------------------------------------------------------------
// The hub against the fake HortusFox built from real answers (24/12/2026,
// 10:56 in Paris): counters, scene events, the scene actions and their
// failures, the connection status, a restart, the own timer.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_CONFIG,
  DAY,
  URL_1,
  URL_2,
  createAll,
  createClock,
  createWorld,
  locationId,
  workspaceId,
} from './helpers/world.js';
import { FakeHortusfox } from './helpers/fakeHortusfox.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const state = (w, ids, key) => w.fake.lastState(ids.feature(key));
const events = (w, key) => w.fake.sceneEvents.filter((event) => event.key === key);

test('the counters of the workspace and of each location', async (t) => {
  const w = await world(t);
  await createAll(w);
  const ws = workspaceId(w.gladys);
  assert.equal(state(w, ws, 'plants_to_water'), 2); // Monstera (10 days), Tomato (14 days)
  assert.equal(state(w, ws, 'tasks_due_today'), 2); // Repot, Prune (18:00, still today)
  assert.equal(state(w, ws, 'tasks_overdue'), 1); // Buy fertiliser (20/12)
  assert.equal(state(w, ws, 'open_tasks'), 5);
  const living = locationId(w.gladys, 1);
  assert.equal(state(w, living, 'plants_to_water'), 1);
  assert.equal(state(w, living, 'plants'), 2);
  assert.equal(state(w, living, 'days_since_watering'), 10);
  const garden = locationId(w.gladys, 2);
  // Basil was never watered: counted as a plant, never as "to water".
  assert.equal(state(w, garden, 'plants_to_water'), 1);
  assert.equal(state(w, garden, 'plants'), 2);
  assert.equal(state(w, garden, 'days_since_watering'), 14);
  assert.deepEqual(
    w.fake.discoveredDevices.map((device) => device.name),
    ['HortusFox', 'HortusFox Living room', 'HortusFox Garden'],
  );
  assert.ok(w.fake.discoveredDevices.every((device) => device.should_poll === false));
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('the watering interval comes from the configuration', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, watering_interval: '14' } });
  assert.equal(state(w, workspaceId(w.gladys), 'plants_to_water'), 1); // Tomato only
  await w.fake.configUpdated({ ...BASE_CONFIG, watering_interval: '2' });
  assert.equal(state(w, workspaceId(w.gladys), 'plants_to_water'), 3); // + Ficus (2 days)
});

test('the first reading fires nothing; then once per due date and per watering', async (t) => {
  const clock = createClock();
  const w = await world(t, { clock });
  assert.deepEqual(w.fake.sceneEvents, []);

  // 26/12: the recurring "Water the garden" is due.
  clock.advance(2 * DAY);
  await w.hub.poll();
  await w.hub.poll();
  const due = events(w, 'task_due');
  assert.equal(due.length, 1);
  assert.deepEqual(due[0].data, {
    task: 'Water the garden',
    task_id: 3,
    description: '',
    due_date: '2026-12-26',
    overdue: false,
  });

  // 29/12: the Ficus, watered on 22/12, reaches 7 days.
  clock.advance(3 * DAY);
  await w.hub.poll();
  await w.hub.poll();
  const thirsty = events(w, 'plant_needs_water');
  assert.equal(thirsty.length, 1);
  assert.deepEqual(thirsty[0].data, {
    location: locationId(w.gladys, 1).device,
    plant: 'Ficus lyrata',
    plant_id: 2,
    location_name: 'Living room',
    days_since_watering: 7,
    last_watered: '2026-12-22',
  });

  // Watered in HortusFox, then dry again: announced again.
  w.server.plant(2).last_watered = '2026-12-29 08:00:00';
  await w.hub.poll();
  clock.advance(7 * DAY);
  w.server.tasks = []; // keep the test on the plants
  await w.hub.poll();
  const again = events(w, 'plant_needs_water').filter((event) => event.data.plant_id === 2);
  assert.equal(again.length, 2);
  assert.equal(again[1].data.last_watered, '2026-12-29');
});

test('a task created already late fires, marked overdue', async (t) => {
  const w = await world(t);
  w.server.tasks.push({
    ...w.server.task(2),
    id: 9,
    title: 'Cut the hedge',
    due_date: '2026-12-01 00:00:00',
  });
  await w.hub.poll();
  const [event] = events(w, 'task_due');
  assert.equal(event.data.task, 'Cut the hedge');
  assert.equal(event.data.overdue, true);
});

test('a restart does not announce again what was announced', async (t) => {
  const clock = createClock(Date.UTC(2026, 11, 24, 9, 56) + 2 * DAY);
  const first = await createWorld({ clock });
  // The first start knows everything: then a new task is due and fires.
  first.server.task(4).due_date = '2026-12-26 00:00:00';
  await first.hub.poll();
  assert.equal(events(first, 'task_due').length, 1);
  await first.app.stop();

  const server = new FakeHortusfox();
  server.task(4).due_date = '2026-12-26 00:00:00';
  const second = await world(t, { clock, server, dataDir: first.dataDir });
  await second.hub.poll();
  assert.deepEqual(second.fake.sceneEvents, []);
});

test('water_plant sets the last watering to now, local time', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sceneAction('water_plant', { plant: 'monstera' });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(ack.data.outputs, {
    plant: 'Monstera',
    plant_id: 1,
    location_name: 'Living room',
  });
  assert.equal(w.server.plant(1).last_watered, '2026-12-24 10:56:00');
  assert.equal(state(w, locationId(w.gladys, 1), 'plants_to_water'), 0);
  assert.equal(state(w, locationId(w.gladys, 1), 'days_since_watering'), 2);
  // By number too.
  assert.equal((await w.fake.sceneAction('water_plant', { plant: '#3' })).success, true);
  assert.equal(w.server.plant(3).last_watered, '2026-12-24 10:56:00');
  // Never an event as the consequence of an action.
  assert.deepEqual(w.fake.sceneEvents, []);
});

test('water_plant fails in red, in four languages', async (t) => {
  const w = await world(t);
  for (const [fields, fr] of [
    [{ plant: 'Rose' }, /Aucune plante/],
    [{ plant: '' }, /Indiquez le nom/],
  ]) {
    const ack = await w.fake.sceneAction('water_plant', fields);
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, fr);
    assert.ok(ack.error.en && ack.error.de && ack.error.es);
  }
  w.server.locations[1].plant_list.push({ id: 7, name: 'Monstera', last_watered: null });
  const ambiguous = await w.fake.sceneAction('water_plant', { plant: 'Monstera' });
  assert.equal(ambiguous.success, false);
  assert.match(ambiguous.error.fr, /numéro/);
  w.server.online = false;
  const down = await w.fake.sceneAction('water_plant', { plant: '#1' });
  assert.equal(down.success, false);
  assert.match(down.error.fr, /HortusFox : HortusFox ne répond pas/);
});

test('water_location waters every plant of the location', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sceneAction('water_location', {
    location: locationId(w.gladys, 2).device,
  });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(ack.data.outputs, { location_name: 'Garden', plants: 2 });
  assert.equal(w.server.plant(3).last_watered, '2026-12-24 10:56:00');
  assert.equal(w.server.plant(4).last_watered, '2026-12-24 10:56:00');
  assert.equal(w.server.plant(1).last_watered, '2026-12-14 09:30:00');

  const gone = await w.fake.sceneAction('water_location', {
    location: locationId(w.gladys, 3).device,
  });
  assert.equal(gone.success, false);
  assert.match(gone.error.fr, /n'est plus actif/);
  const none = await w.fake.sceneAction('water_location', { location: '' });
  assert.equal(none.success, false);
  assert.match(none.error.fr, /Choisissez/);
});

test('complete_task marks the task done and keeps its recurrence', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sceneAction('complete_task', { task: 'water the garden' });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(ack.data.outputs, { task: 'Water the garden', task_id: 3 });
  const task = w.server.task(3);
  assert.equal(task.done, 1);
  // Without recurring_time and recurring_scope, HortusFox would wipe them.
  assert.equal(task.recurring_time, 72);
  assert.equal(task.recurring_scope, 'days');
  assert.equal(state(w, workspaceId(w.gladys), 'open_tasks'), 4);

  assert.equal((await w.fake.sceneAction('complete_task', { task: '#2' })).success, true);
  assert.equal(w.server.task(2).recurring_time, null);
  assert.equal(state(w, workspaceId(w.gladys), 'tasks_overdue'), 0);

  const missing = await w.fake.sceneAction('complete_task', { task: '#2' });
  assert.equal(missing.success, false);
  assert.match(missing.error.fr, /Aucune tâche ouverte/);
});

test('a wrong key: status, transports and the test action say so', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, api_key: 'nope' } });
  const status = w.fake.connectionStatus;
  assert.equal(status.connected, false);
  // An object in four languages, never a string (Gladys 5.2+ answers 400).
  assert.match(status.message.fr, /clé d'API refusée/);
  assert.deepEqual(w.fake.discoveredDevices, []);
  const ack = await w.fake.action('test_connection', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /HortusFox : clé d'API refusée/);
});

test('no address, a bad address, no key', async (t) => {
  for (const [config, fr] of [
    [{ url: '', api_key: 'x' }, /Saisissez l'adresse/],
    [{ url: 'ftp://x', api_key: 'x' }, /Adresse incomprise/],
    [{ url: URL_1, api_key: ' ' }, /clé d'API HortusFox/],
  ]) {
    const w = await world(t, { config });
    assert.match(w.fake.connectionStatus.message.fr, fr);
  }
});

test('HortusFox down: unreachable devices, then back', async (t) => {
  const w = await world(t);
  w.server.online = false;
  await w.hub.poll();
  assert.match(w.fake.connectionStatus.message.en, /does not answer/);
  assert.ok(w.fake.transports.slice(-3).every((entry) => entry.transport === 'unreachable'));
  w.server.online = true;
  await w.hub.poll();
  assert.equal(w.fake.connectionStatus.connected, true);
  assert.ok(w.fake.transports.slice(-3).every((entry) => entry.transport === 'local'));
});

test('a wrong path answers a redirect, another site no JSON', async (t) => {
  const server = new FakeHortusfox();
  server.handle = () => ({ status: 302, headers: {}, body: '' });
  const w = await world(t, { server });
  assert.match(w.fake.connectionStatus.message.en, /redirects/);
  server.handle = () => ({ status: 200, headers: {}, body: '<html></html>' });
  await w.hub.poll();
  assert.match(w.fake.connectionStatus.message.en, /no HortusFox API/);
  server.handle = () => ({ status: 200, headers: {}, body: '{"code":500,"msg":"boom"}' });
  await w.hub.poll();
  assert.match(w.fake.connectionStatus.message.en, /unexpected answer/);
});

test('the test action reports what it finds', async (t) => {
  const w = await world(t);
  const ack = await w.fake.action('test_connection', {});
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.equal(ack.data.message.en, 'HortusFox OK: 4 plant(s) in 2 location(s), 5 open task(s).');
});

test('a device added in Gladys gets its states again', async (t) => {
  const w = await world(t);
  const before = w.fake.states.length;
  const refreshes = w.fake.widgetRefreshes.length;
  await w.fake.deviceCreated(w.fake.discoveredDevices[1]);
  assert.ok(w.fake.states.length > before, 'states sent again');
  assert.ok(w.fake.widgetRefreshes.length > refreshes, 'widget refreshed');
});

test('the own timer reads HortusFox without onPoll, and wakes at midnight', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clock = createClock(Date.UTC(2026, 11, 24, 22, 58)); // 23:58 in Paris
  const w = await world(t, { clock, timers: true });
  const reads = () => w.server.requests.filter((r) => r.path === '/api/tasks/fetch').length;
  assert.equal(reads(), 1);
  // Midnight + 5 s comes before the 5 minute interval.
  assert.equal(w.hub.nextDelay(), 2 * 60_000 + 5_000);
  clock.advance(2 * 60_000 + 5_000);
  t.mock.timers.tick(2 * 60_000 + 5_000);
  await w.hub.polling;
  assert.equal(reads(), 2);
  assert.equal(w.hub.today, '2026-12-25');
  assert.equal(w.hub.nextDelay(), 5 * 60_000);
});

test('a new server during a reading: its first reading fires nothing', async (t) => {
  const other = new FakeHortusfox();
  // The second server has other plants and tasks, all already due or thirsty.
  for (const task of other.tasks) {
    task.id += 100;
    task.due_date = '2026-12-01 00:00:00';
  }
  const w = await world(t, { otherServers: { [URL_2]: other } });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const original = w.gladys.publishChangedStates.bind(w.gladys);
  t.mock.method(w.gladys, 'publishChangedStates', async (...args) => {
    await gate;
    return original(...args);
  });
  const reading = w.hub.poll();
  const changed = w.fake.configUpdated({ ...BASE_CONFIG, url: URL_2 });
  release();
  await reading;
  await changed;
  await w.hub.poll();
  assert.deepEqual(w.fake.sceneEvents, []);
  assert.equal(state(w, workspaceId(w.gladys), 'open_tasks'), 5);
});

test('a new watering threshold does not announce a burst of plants', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, watering_interval: '30' } });
  await w.fake.configUpdated({ ...BASE_CONFIG, watering_interval: '1' });
  await w.fake.configUpdated({ ...BASE_CONFIG, watering_interval: '30' });
  await w.fake.configUpdated({ ...BASE_CONFIG, watering_interval: '1' });
  assert.deepEqual(events(w, 'plant_needs_water'), []);
  assert.equal(state(w, workspaceId(w.gladys), 'plants_to_water'), 3);
});

test('an event Gladys refused is sent again at the next reading', async (t) => {
  const clock = createClock();
  const w = await world(t, { clock });
  clock.advance(2 * DAY);
  const original = w.gladys.publishSceneEvent.bind(w.gladys);
  const mock = t.mock.method(w.gladys, 'publishSceneEvent', async () => {
    throw new Error('HTTP 429');
  });
  await w.hub.poll();
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(original);
  await w.hub.poll();
  await w.hub.poll();
  assert.equal(events(w, 'task_due').length, 1);
});

test('the workspace device is not a location for water_location', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sceneAction('water_location', {
    location: workspaceId(w.gladys).device,
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /n'est pas un lieu/);
});

test('a reverse proxy without HortusFox behind: does not answer', async (t) => {
  const server = new FakeHortusfox();
  server.handle = () => ({ status: 503, headers: {}, body: 'Service Unavailable' });
  const w = await world(t, { server });
  assert.match(w.fake.connectionStatus.message.en, /does not answer/);
});

test('no configuration from Gladys: the test action fails cleanly', async (t) => {
  // What the hub is left with when getConfig fails at start-up.
  const w = await world(t, { connect: false });
  assert.equal(w.hub.config, null);
  await assert.rejects(w.hub.testConnection(), (err) => {
    assert.match(err.message.fr, /initialisation a échoué/);
    return true;
  });
});
