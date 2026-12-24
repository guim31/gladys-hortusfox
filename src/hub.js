// -----------------------------------------------------------------------------
// The HortusFox hub: reads the workspace on a timer of the container,
// publishes the counters of the workspace and of each location when they
// change, fires the scene events (a plant to water, a task due), and waters
// plants or marks tasks done for the widget and the scene actions.
//
// Gladys never polls these devices (should_poll: false): the interval goes up
// to 30 minutes, beyond the fixed list of the core scheduler, and the scene
// events must fire even when no device was added. The timer also wakes up at
// local midnight, when "today", "overdue" and the days without water move on.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { hostOf } from './config.js';
import {
  buildLocation,
  buildWorkspace,
  locationIds,
  locationStates,
  workspaceStates,
  workspaceIds,
} from './devices.js';
import { HortusfoxClient, HortusfoxError, ERROR_KINDS } from './hortusfox/client.js';
import {
  findByNameOrId,
  localDate,
  localDateTime,
  parseLocations,
  parseTasks,
  resolveTimeZone,
  summarize,
  summarizeLocation,
  untilMidnight,
} from './hortusfox/model.js';
import {
  ACTION_TEXT,
  ActionFailure,
  CONNECTION_TEXT,
  ERROR_TEXT,
  INIT_FAILED,
  REPORT_TEXT,
  allLanguages,
  pick,
} from './texts.js';

const logger = createLogger({ name: 'hortusfox-hub' });

export const WIDGET_KEY = 'garden_today';

// Scene trigger keys (manifest `scene_triggers`): permanent once published.
export const TRIGGERS = Object.freeze({
  PLANT_TO_WATER: 'plant_needs_water',
  TASK_DUE: 'task_due',
});

export const HUB_TIMINGS = {
  // A failed read is tried again this soon, whatever the interval.
  retryMs: 30_000,
  // Read this long after midnight, so the day has turned for HortusFox too.
  wakeSlackMs: 5_000,
  // Never read more often than this.
  minDelayMs: 10_000,
  // Re-send unchanged values this often: Gladys shows "no recent value" after 48 h.
  heartbeatMs: 12 * 60 * 60_000,
};

const MAX_REMEMBERED = 2000;
// The reading after a command is awaited at most this long: the scene action
// and the widget button answer within their 20 s.
const REFRESH_WAIT_MS = 2_000;

export class HortusfoxHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake Gladys)
   * @param {object} options.store persistence (src/store.js)
   * @param {Function} [options.request] HTTP seam (src/hortusfox/http.js)
   * @param {boolean} [options.timers] periodic timer (off in tests)
   * @param {object} [options.timings] HUB_TIMINGS overrides
   * @param {() => number} [options.now]
   * @param {string} [options.timeZone] defaults to TZ, set by the Gladys supervisor
   */
  constructor({ gladys, store, request, timers = true, timings, now, timeZone }) {
    this.gladys = gladys;
    this.store = store;
    this.request = request;
    this.timersEnabled = timers;
    this.timings = { ...HUB_TIMINGS, ...timings };
    this.now = now ?? (() => Date.now());
    this.timeZone = resolveTimeZone(timeZone ?? process.env.TZ);
    this.config = null;
    this.client = null;
    this.saved = { scope: null, wateringDays: null, thirsty: [], due: [] };
    this.connection = null;
    this.devicesSignature = null;
    this.widgetSignature = null;
    this.transports = new Map();
    this.timer = null;
    this.polling = null;
    this.stopped = false;
    /** Problems already logged, by key: repeats go to debug. */
    this.warned = new Set();
    this.reset();
  }

  reset() {
    this.locations = [];
    this.tasks = [];
    this.error = null;
    this.downSince = null;
    this.readAt = 0;
    this.connectedLogged = false;
    // A new server: its first failure is news again.
    this.warned.delete('read');
  }

  // --- Logs ------------------------------------------------------------------
  // Info keeps the lifecycle only (connected, lost, back, user commands). A
  // problem that repeats is logged once, then at debug until it clears.

  problem(key, message, level = 'warn') {
    if (this.warned.has(key)) {
      logger.debug(message);
      return;
    }
    this.warned.add(key);
    logger[level](message);
  }

  resolved(key, message) {
    if (this.warned.delete(key) && message) {
      logger.info(message);
    }
  }

  get language() {
    return this.config?.language ?? 'en';
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    const saved = await this.store.load();
    this.saved = {
      scope: typeof saved.scope === 'string' ? saved.scope : null,
      wateringDays: Number.isInteger(saved.wateringDays) ? saved.wateringDays : null,
      thirsty: Array.isArray(saved.thirsty) ? saved.thirsty : [],
      due: Array.isArray(saved.due) ? saved.due : [],
    };
    await this.reconfigure(config);
  }

  /** Gladys reconnected (it restarted): send everything again. */
  async resync(config) {
    this.gladys.forgetPublishedStates?.();
    this.connection = null;
    this.devicesSignature = null;
    this.transports.clear();
    await this.reconfigure(config);
  }

  /**
   * Apply a configuration, then read. Applied inside the reading chain: a
   * reading of the previous server never runs on the state of the new one.
   */
  reconfigure(config) {
    return this.poll(() => this.applyConfig(config));
  }

  applyConfig(config) {
    const previous = this.config;
    this.config = config;
    const same =
      previous &&
      previous.url === config.url &&
      previous.apiKey === config.apiKey &&
      previous.allowSelfSigned === config.allowSelfSigned;
    if (!same) {
      this.reset();
      this.transports.clear();
      this.client =
        config.url && config.apiKey
          ? new HortusfoxClient({
              url: config.url,
              apiKey: config.apiKey,
              insecure: config.allowSelfSigned,
              request: this.request,
            })
          : null;
    }
    // A new language or watering interval: the devices and states go again.
    this.devicesSignature = null;
    this.widgetSignature = null;
    this.gladys.forgetPublishedStates?.();
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.polling?.catch(() => {});
    await this.store.flush();
  }

  schedule(delay) {
    clearTimeout(this.timer);
    if (!this.timersEnabled || this.stopped || !this.client) {
      return;
    }
    this.timer = setTimeout(() => {
      this.poll().catch((err) => this.problem('poll', `Reading failed: ${err.message}`, 'error'));
    }, delay);
  }

  /** The interval, shortened to the next local midnight. */
  nextDelay() {
    if (!this.config) {
      return this.timings.retryMs;
    }
    if (this.error) {
      return Math.min(this.config.pollIntervalMs, this.timings.retryMs);
    }
    const midnight = untilMidnight(this.now(), this.timeZone) + this.timings.wakeSlackMs;
    return Math.max(this.timings.minDelayMs, Math.min(this.config.pollIntervalMs, midnight));
  }

  // --- Reading ---------------------------------------------------------------

  /**
   * One reading at a time: a call during a reading waits for it, then reads.
   * @param {Function} [prepare] run first, inside the chain (a new configuration)
   */
  poll(prepare) {
    const run = async () => {
      try {
        prepare?.();
        await this.read();
      } finally {
        this.schedule(this.nextDelay());
      }
    };
    this.polling = (this.polling ?? Promise.resolve()).catch(() => {}).then(run);
    return this.polling;
  }

  async read() {
    if (!this.config) {
      // The configuration could not be read at start-up.
      return;
    }
    if (!this.client) {
      await this.publishConnectionStatus();
      return;
    }
    const now = this.now();
    const { client } = this;
    try {
      const [locations, tasks] = await Promise.all([client.locations(), client.tasks()]);
      if (client !== this.client) {
        // The configuration changed during the reading: the new one is read.
        return;
      }
      this.locations = parseLocations(locations);
      this.tasks = parseTasks(tasks);
      this.readAt = now;
      this.recovered(now);
      logger.debug(
        `Read HortusFox: ${this.plantCount()} plant(s), ${this.locations.length} location(s), ${this.tasks.length} open task(s)`,
      );
    } catch (err) {
      if (client !== this.client) {
        return;
      }
      this.failed(err, now);
    }
    if (this.readAt !== 0) {
      await this.publishDevices();
      if (!this.error) {
        await this.publishStates();
        await this.fireEvents();
      }
    }
    await this.publishTransports();
    await this.publishConnectionStatus();
    this.refreshWidget();
  }

  recovered(now) {
    const host = hostOf(this.config.url);
    if (this.downSince !== null) {
      const minutes = Math.round((now - this.downSince) / 60_000);
      this.resolved('read', `HortusFox at ${host} answers again after ${minutes} min`);
    }
    if (!this.connectedLogged) {
      this.connectedLogged = true;
      logger.info(
        `Connected to HortusFox at ${host}: ${this.plantCount()} plant(s) in ${this.locations.length} location(s), ${this.tasks.length} open task(s)`,
      );
    }
    this.error = null;
    this.downSince = null;
  }

  failed(err, now) {
    const kind = err instanceof HortusfoxError ? err.kind : ERROR_KINDS.HTTP;
    if (this.error && this.error.kind !== kind) {
      // Another problem (down, then key refused): worth a line of its own.
      this.warned.delete('read');
    }
    this.error = { kind, message: err.message };
    this.downSince ??= now;
    this.problem('read', `HortusFox at ${hostOf(this.config.url)}: ${err.message}`, 'error');
  }

  plantCount() {
    return this.locations.reduce((sum, location) => sum + location.plants.length, 0);
  }

  get today() {
    return localDate(this.now(), this.timeZone);
  }

  summaryOptions() {
    return { today: this.today, wateringDays: this.config.wateringDays };
  }

  summary() {
    return summarize(this.locations, this.tasks, this.summaryOptions());
  }

  /** The location of a location device external id, null when none. */
  locationOf(externalId) {
    return (
      this.locations.find(
        (location) => locationIds(this.gladys, location.id).device === externalId,
      ) ?? null
    );
  }

  /** The name given in Gladys to a device, else the one built from HortusFox. */
  deviceName(externalId, fallback) {
    return (
      this.gladys.devices?.find((device) => device.external_id === externalId)?.name || fallback
    );
  }

  // --- Publishing to Gladys --------------------------------------------------

  devices() {
    return [
      buildWorkspace(this.gladys, this.language),
      ...this.locations.map((location) => buildLocation(this.gladys, location, this.language)),
    ];
  }

  async publishDevices() {
    const devices = this.devices();
    const signature = JSON.stringify(devices);
    if (signature === this.devicesSignature) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.devicesSignature = signature;
      this.resolved('devices');
    } catch (err) {
      this.problem('devices', `Discovered devices refused: ${err.message}`);
    }
  }

  /** "Search" in the Discovery tab. */
  async rediscover() {
    this.devicesSignature = null;
    await this.poll();
  }

  /** The user added a device: the states sent before were dropped by Gladys. */
  async onDeviceCreated(device) {
    this.gladys.forgetPublishedStates?.(device?.external_id);
    if (!this.error && this.readAt !== 0) {
      await this.publishStates();
    }
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  /** A device renamed or deleted in Gladys: the widget shows its name. */
  onDeviceChanged() {
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  states() {
    const options = this.summaryOptions();
    const states = workspaceStates(workspaceIds(this.gladys), this.summary());
    for (const location of this.locations) {
      states.push(
        ...locationStates(
          locationIds(this.gladys, location.id),
          summarizeLocation(location, options),
        ),
      );
    }
    return states;
  }

  async publishStates() {
    try {
      // Only the changes, and every value again after `heartbeatMs`.
      await this.gladys.publishChangedStates(this.states(), {
        heartbeat: this.timings.heartbeatMs,
      });
      this.resolved('states');
    } catch (err) {
      this.problem('states', `States refused: ${err.message}`);
    }
  }

  async publishTransports() {
    if (this.readAt === 0) {
      return;
    }
    const transport = this.error ? DEVICE_TRANSPORTS.UNREACHABLE : DEVICE_TRANSPORTS.LOCAL;
    const entries = this.devices()
      .map((device) => ({ external_id: device.external_id, transport }))
      .filter((entry) => this.transports.get(entry.external_id) !== entry.transport);
    if (entries.length === 0) {
      return;
    }
    try {
      await this.gladys.publishTransports(entries);
      for (const entry of entries) {
        this.transports.set(entry.external_id, entry.transport);
      }
      this.resolved('transports');
    } catch (err) {
      this.problem('transports', `Transports refused: ${err.message}`);
    }
  }

  connectionStatus() {
    if (!this.config) {
      // The configuration could not be read at start-up.
      return { connected: false, message: INIT_FAILED };
    }
    if (!this.config.url) {
      return {
        connected: false,
        message: this.config.urlTyped ? CONNECTION_TEXT.invalidUrl : CONNECTION_TEXT.noUrl,
      };
    }
    if (!this.config.apiKey) {
      return { connected: false, message: CONNECTION_TEXT.noKey };
    }
    if (this.error) {
      return { connected: false, message: ERROR_TEXT[this.error.kind] };
    }
    return { connected: true };
  }

  async publishConnectionStatus() {
    const status = this.connectionStatus();
    const key = JSON.stringify(status);
    if (key === this.connection) {
      return;
    }
    try {
      await this.gladys.setConnectionStatus(status.connected, status.message);
      this.connection = key;
      this.resolved('connection-status');
    } catch (err) {
      this.problem('connection-status', `Connection status refused: ${err.message}`);
    }
  }

  refreshWidget() {
    const signature = JSON.stringify([
      this.error?.kind ?? null,
      this.locations,
      this.tasks,
      this.config.wateringDays,
      this.today,
    ]);
    if (signature !== this.widgetSignature) {
      this.widgetSignature = signature;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  // --- Scene events ----------------------------------------------------------

  async fireEvents() {
    const scope = this.config.url;
    const { wateringDays } = this.config;
    const summary = this.summary();
    // Once per watering: a plant watered again is announced again when it dries.
    const plantKey = ({ plant }) => `${plant.id}@${plant.lastWatered}`;
    const taskKey = (task) => `${task.id}@${task.due}`;
    const thirstyKeys = summary.thirsty.map(plantKey);
    const dueKeys = summary.due.map(taskKey);

    if (this.saved.scope !== scope) {
      // First reading of this workspace: what is already to water or due is
      // known, not news. Nothing fires.
      this.remember({ scope, wateringDays, thirsty: thirstyKeys, due: dueKeys });
      return;
    }
    // A new watering threshold is a setting, not news: the plants it makes
    // thirsty at once are taken as known, not announced in a burst.
    const announcedThirsty = new Set(
      this.saved.wateringDays === wateringDays ? this.saved.thirsty : thirstyKeys,
    );
    const announcedDue = new Set(this.saved.due);

    // A key is remembered once its event is accepted: an event refused by
    // Gladys (restarting, 429) is sent again at the next reading.
    const failed = new Set();
    for (const entry of summary.thirsty) {
      const key = plantKey(entry);
      if (announcedThirsty.has(key)) {
        continue;
      }
      const { plant, location, days } = entry;
      const sent = await this.fire(TRIGGERS.PLANT_TO_WATER, {
        location: locationIds(this.gladys, location.id).device,
        plant: plant.name,
        plant_id: plant.id,
        location_name: location.name,
        days_since_watering: days,
        last_watered: plant.lastWatered.slice(0, 10),
      });
      if (!sent) {
        failed.add(key);
      }
    }
    const today = this.today;
    for (const task of summary.due) {
      const key = taskKey(task);
      if (announcedDue.has(key)) {
        continue;
      }
      const sent = await this.fire(TRIGGERS.TASK_DUE, {
        task: task.title,
        task_id: task.id,
        description: task.description.slice(0, 1000),
        due_date: task.due,
        overdue: task.due < today,
      });
      if (!sent) {
        failed.add(key);
      }
    }
    this.remember({
      scope,
      wateringDays,
      thirsty: thirstyKeys.filter((key) => !failed.has(key)).slice(-MAX_REMEMBERED),
      due: dueKeys.filter((key) => !failed.has(key)).slice(-MAX_REMEMBERED),
    });
  }

  remember(next) {
    if (JSON.stringify(next) !== JSON.stringify(this.saved)) {
      this.saved = next;
      this.store.save(this.saved);
    }
  }

  /** @returns {Promise<boolean>} whether Gladys accepted the event */
  async fire(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
      this.resolved('scene-event');
      return true;
    } catch (err) {
      this.problem('scene-event', `Scene event ${key} refused: ${err.message}`);
      return false;
    }
  }
  // --- Commands --------------------------------------------------------------

  requireClient() {
    if (!this.client) {
      throw new ActionFailure(ACTION_TEXT.notConfigured);
    }
    return this.client;
  }

  /** A HortusFox error as an ActionFailure: the kind and the status, not the server's text. */
  failure(err) {
    if (err instanceof ActionFailure || !(err instanceof HortusfoxError)) {
      return err;
    }
    // The detail stays here (already scrubbed of the key): the user sees the kind.
    logger.warn(`Command refused by HortusFox: ${err.message}`);
    const status = err.status && err.status !== 200 ? ` (HTTP ${err.status})` : '';
    return new ActionFailure(
      allLanguages((language) =>
        `HortusFox${language === 'fr' ? ' : ' : ': '}${pick(ERROR_TEXT[err.kind], language)}${status}`.slice(
          0,
          200,
        ),
      ),
    );
  }

  /** Fresh locations: the plant may have been added a minute ago. */
  async freshLocations(client) {
    return parseLocations(await client.locations());
  }

  /** Read again after a command, without holding the answer if HortusFox is slow. */
  async refreshAfterCommand() {
    const refresh = this.poll().catch(() => {});
    let timer;
    await Promise.race([
      refresh,
      new Promise((resolve) => {
        timer = setTimeout(resolve, REFRESH_WAIT_MS);
      }),
    ]);
    clearTimeout(timer);
  }

  /**
   * Water one plant now, by name or number.
   * @param {unknown} query
   * @param {object} [options]
   * @param {string|null} [options.expected] the last watering the user saw
   *   (widget button): a different one means it was watered meanwhile.
   */
  async waterPlant(query, { expected } = {}) {
    const client = this.requireClient();
    try {
      const locations = await this.freshLocations(client);
      const plants = locations.flatMap((location) =>
        location.plants.map((plant) => ({ ...plant, location })),
      );
      const found = findByNameOrId(plants, query, (plant) => plant.name);
      if (!found.item) {
        const reason = { empty: 'emptyPlant', ambiguous: 'plantAmbiguous' }[found.reason];
        throw new ActionFailure(ACTION_TEXT[reason ?? 'plantNotFound']);
      }
      const plant = found.item;
      if (expected !== undefined && plant.lastWatered !== expected) {
        this.poll().catch(() => {});
        throw new ActionFailure(ACTION_TEXT.alreadyDone);
      }
      await client.setWatered(plant.id, localDateTime(this.now(), this.timeZone));
      logger.info(`Plant #${plant.id} marked watered from Gladys`);
      await this.refreshAfterCommand();
      return { plant, location: plant.location };
    } catch (err) {
      throw this.failure(err);
    }
  }

  /** Water every plant of a location (its Gladys device external id). */
  async waterLocation(deviceExternalId) {
    const client = this.requireClient();
    if (!deviceExternalId) {
      throw new ActionFailure(ACTION_TEXT.emptyLocation);
    }
    if (deviceExternalId === workspaceIds(this.gladys).device) {
      throw new ActionFailure(ACTION_TEXT.notALocation);
    }
    let watered = 0;
    try {
      const locations = await this.freshLocations(client);
      const location = locations.find(
        (entry) => locationIds(this.gladys, entry.id).device === deviceExternalId,
      );
      if (!location) {
        throw new ActionFailure(ACTION_TEXT.locationNotFound);
      }
      if (location.plants.length === 0) {
        throw new ActionFailure(ACTION_TEXT.noPlants);
      }
      const value = localDateTime(this.now(), this.timeZone);
      // One request per plant: the API has no "whole location" route.
      for (const plant of location.plants) {
        await client.setWatered(plant.id, value);
        watered += 1;
      }
      logger.info(
        `Location #${location.id} marked watered from Gladys (${location.plants.length} plant(s))`,
      );
      await this.refreshAfterCommand();
      return { location, count: location.plants.length };
    } catch (err) {
      if (watered > 0) {
        // Stopped half way: the plants already watered show at once.
        logger.warn(`Location watering stopped after ${watered} plant(s)`);
        this.poll().catch(() => {});
      }
      throw this.failure(err);
    }
  }

  /**
   * Mark an open task done, by title or number.
   * @param {unknown} query
   * @param {object} [options]
   * @param {string|null} [options.expectedDue] the due date the user saw (widget button)
   */
  async completeTask(query, { expectedDue } = {}) {
    const client = this.requireClient();
    try {
      const tasks = parseTasks(await client.tasks());
      const found = findByNameOrId(tasks, query, (task) => task.title);
      if (!found.item) {
        if (expectedDue !== undefined) {
          // The button of a task done meanwhile in HortusFox.
          this.poll().catch(() => {});
          throw new ActionFailure(ACTION_TEXT.alreadyDone);
        }
        const reason = { empty: 'emptyTask', ambiguous: 'taskAmbiguous' }[found.reason];
        throw new ActionFailure(ACTION_TEXT[reason ?? 'taskNotFound']);
      }
      const task = found.item;
      if (expectedDue !== undefined && task.due !== expectedDue) {
        this.poll().catch(() => {});
        throw new ActionFailure(ACTION_TEXT.alreadyDone);
      }
      await client.completeTask(task);
      logger.info(`Task #${task.id} marked done from Gladys`);
      await this.refreshAfterCommand();
      return { task };
    } catch (err) {
      throw this.failure(err);
    }
  }

  /** The "Test the connection" action: read now, report. */
  async testConnection() {
    await this.poll();
    const status = this.connectionStatus();
    if (!status.connected) {
      throw new ActionFailure(
        allLanguages((language) => REPORT_TEXT[language].failed(pick(status.message, language))),
      );
    }
    return allLanguages((language) =>
      REPORT_TEXT[language].ok(this.plantCount(), this.locations.length, this.tasks.length),
    );
  }
}
