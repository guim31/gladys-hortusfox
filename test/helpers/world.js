// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake HortusFox on a fake
// network, a temporary /data, a manual clock and the Paris time zone, with
// the integration wired on top through registerHandlers. No timer runs unless
// `timers: true` (with node:test mock timers): the tests read HortusFox with
// `world.hub.poll()`.
// -----------------------------------------------------------------------------

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { Store } from '../../src/store.js';
import { API_KEY, FakeHortusfox, createNetwork } from './fakeHortusfox.js';

// The integration logs its lifecycle; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';

export const URL_1 = 'http://192.0.2.30:8080';
export const URL_2 = 'http://192.0.2.31:8080';
export const TIME_ZONE = 'Europe/Paris';
// The fixtures were captured on 24/12/2026 in the morning (Paris time); the
// tests start the same day at 10:56 in Paris.
export const START = Date.UTC(2026, 11, 24, 9, 56, 0);
export const DAY = 24 * 60 * 60_000;

export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

export const BASE_CONFIG = { url: URL_1, api_key: API_KEY, language: 'en' };

export async function createWorld({
  clock = createClock(),
  server,
  config = BASE_CONFIG,
  devices = [],
  connect = true,
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-hortusfox-')),
  timings = {},
  timers = false,
  otherServers = {},
} = {}) {
  const hortusfox = server ?? new FakeHortusfox();
  const network = createNetwork({ [URL_1]: hortusfox, ...otherServers });
  const gladys = createFakeGladys({ config, devices });
  const app = registerHandlers(gladys, {
    store: new Store(dataDir),
    request: network.request,
    timers,
    timings,
    now: clock.now,
    timeZone: TIME_ZONE,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  return { gladys, fake: gladys.fake, server: hortusfox, app, hub: app.hub, clock, dataDir };
}

export const workspaceId = (gladys) => gladys.externalIds('workspace', 'main');
export const locationId = (gladys, id) => gladys.externalIds('location', `location-${id}`);

/** Add every discovered device in Gladys, as the user would. */
export async function createAll(world) {
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(device);
  }
}

export { API_KEY, FakeHortusfox };
