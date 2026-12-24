// -----------------------------------------------------------------------------
// Gladys devices: one for the workspace (the HortusFox instance), and one per
// active location of HortusFox (living room, balcony, greenhouse...).
//
// Why locations rather than plants: a collection easily holds 40 plants, and
// one device each would flood the Discovery tab; a location is where one
// waters (HortusFox itself has a "set all plants watered" button per
// location), and stays a handful. The plants are named in the widget and in
// the "plant to water" scene event, and are watered by name from a scene.
//
// Identity: the ids HortusFox gives (never a name): `workspace` / `main` (one
// workspace per configured instance) and `location` / `location-<id>`.
//
// Features (category/type couples of the core table, test/gladys-rules.test.js):
//   workspace: plants to water, tasks due today, overdue tasks, open tasks
//              (counter-sensor/integer);
//   location:  plants to water, plants, days since the oldest watering (all
//              counter-sensor/integer, the last one in days).
//
// The devices are published with should_poll: false: the integration reads
// HortusFox on its own timer (src/hub.js), every 1 to 30 minutes.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

export const WORKSPACE_TYPE = 'workspace';
export const LOCATION_TYPE = 'location';

// Suffixes of the feature external ids: permanent once published.
export const FEATURE_KEYS = Object.freeze({
  PLANTS_TO_WATER: 'plants_to_water',
  TASKS_DUE_TODAY: 'tasks_due_today',
  TASKS_OVERDUE: 'tasks_overdue',
  OPEN_TASKS: 'open_tasks',
  PLANTS: 'plants',
  DAYS_SINCE_WATERING: 'days_since_watering',
});

// Feature names, in the language chosen in the configuration (Gladys does not
// tell a device integration the user's language). Frozen at creation in Gladys.
export const NAMES = {
  en: {
    [FEATURE_KEYS.PLANTS_TO_WATER]: 'Plants to water',
    [FEATURE_KEYS.TASKS_DUE_TODAY]: 'Tasks due today',
    [FEATURE_KEYS.TASKS_OVERDUE]: 'Overdue tasks',
    [FEATURE_KEYS.OPEN_TASKS]: 'Open tasks',
    [FEATURE_KEYS.PLANTS]: 'Plants',
    [FEATURE_KEYS.DAYS_SINCE_WATERING]: 'Oldest watering (days)',
  },
  fr: {
    [FEATURE_KEYS.PLANTS_TO_WATER]: 'Plantes à arroser',
    [FEATURE_KEYS.TASKS_DUE_TODAY]: 'Tâches du jour',
    [FEATURE_KEYS.TASKS_OVERDUE]: 'Tâches en retard',
    [FEATURE_KEYS.OPEN_TASKS]: 'Tâches ouvertes',
    [FEATURE_KEYS.PLANTS]: 'Plantes',
    [FEATURE_KEYS.DAYS_SINCE_WATERING]: 'Plus vieil arrosage (jours)',
  },
  de: {
    [FEATURE_KEYS.PLANTS_TO_WATER]: 'Zu gießende Pflanzen',
    [FEATURE_KEYS.TASKS_DUE_TODAY]: 'Heute fällige Aufgaben',
    [FEATURE_KEYS.TASKS_OVERDUE]: 'Überfällige Aufgaben',
    [FEATURE_KEYS.OPEN_TASKS]: 'Offene Aufgaben',
    [FEATURE_KEYS.PLANTS]: 'Pflanzen',
    [FEATURE_KEYS.DAYS_SINCE_WATERING]: 'Älteste Bewässerung (Tage)',
  },
  es: {
    [FEATURE_KEYS.PLANTS_TO_WATER]: 'Plantas por regar',
    [FEATURE_KEYS.TASKS_DUE_TODAY]: 'Tareas para hoy',
    [FEATURE_KEYS.TASKS_OVERDUE]: 'Tareas atrasadas',
    [FEATURE_KEYS.OPEN_TASKS]: 'Tareas abiertas',
    [FEATURE_KEYS.PLANTS]: 'Plantas',
    [FEATURE_KEYS.DAYS_SINCE_WATERING]: 'Riego más antiguo (días)',
  },
};

// Display bounds (the core never applies them on write).
const COUNTER_MAX = 10_000;
const DAYS_MAX = 3650;

const counter = (key) => ({
  key,
  definition: {
    category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
    read_only: true,
    has_feedback: false,
    keep_history: true,
    min: 0,
    max: COUNTER_MAX,
  },
});

// Order = display order in Gladys.
const WORKSPACE_FEATURES = [
  counter(FEATURE_KEYS.PLANTS_TO_WATER),
  counter(FEATURE_KEYS.TASKS_DUE_TODAY),
  counter(FEATURE_KEYS.TASKS_OVERDUE),
  counter(FEATURE_KEYS.OPEN_TASKS),
];

const LOCATION_FEATURES = [
  counter(FEATURE_KEYS.PLANTS_TO_WATER),
  counter(FEATURE_KEYS.PLANTS),
  {
    key: FEATURE_KEYS.DAYS_SINCE_WATERING,
    // A counter like its neighbours, not duration/integer: alone in its
    // category, the dashboard would show "Duration (integer)" instead of the name.
    definition: {
      category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
      type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
      unit: DEVICE_FEATURE_UNITS.DAYS,
      read_only: true,
      has_feedback: false,
      keep_history: true,
      min: 0,
      max: DAYS_MAX,
    },
  },
];

export const workspaceIds = (gladys) => gladys.externalIds(WORKSPACE_TYPE, 'main');

export const locationIds = (gladys, locationId) =>
  gladys.externalIds(LOCATION_TYPE, `location-${locationId}`);

function build(ids, name, features, language) {
  const names = NAMES[language] ?? NAMES.en;
  return {
    name,
    external_id: ids.device,
    should_poll: false,
    features: features.map(({ key, definition }) => ({
      ...definition,
      name: names[key],
      external_id: ids.feature(key),
    })),
  };
}

export const workspaceName = () => 'HortusFox';
export const locationName = (location) => `HortusFox ${location.name}`.slice(0, 60);

export const buildWorkspace = (gladys, language = 'en') =>
  build(workspaceIds(gladys), workspaceName(), WORKSPACE_FEATURES, language);

export const buildLocation = (gladys, location, language = 'en') =>
  build(locationIds(gladys, location.id), locationName(location), LOCATION_FEATURES, language);

const clamp = (value, max) => Math.min(max, Math.max(0, value));

/** States of the workspace device for a summary (src/hortusfox/model.js `summarize`). */
export function workspaceStates(ids, summary) {
  return [
    [FEATURE_KEYS.PLANTS_TO_WATER, summary.toWater],
    [FEATURE_KEYS.TASKS_DUE_TODAY, summary.dueToday],
    [FEATURE_KEYS.TASKS_OVERDUE, summary.overdue],
    [FEATURE_KEYS.OPEN_TASKS, summary.open],
  ].map(([key, value]) => ({
    device_feature_external_id: ids.feature(key),
    state: clamp(value, COUNTER_MAX),
  }));
}

/**
 * States of a location device (`summarizeLocation`). The oldest watering is
 * left out while no plant of the location has a watering date: 0 would read
 * "watered today".
 */
export function locationStates(ids, summary) {
  const states = [
    {
      device_feature_external_id: ids.feature(FEATURE_KEYS.PLANTS_TO_WATER),
      state: clamp(summary.toWater, COUNTER_MAX),
    },
    {
      device_feature_external_id: ids.feature(FEATURE_KEYS.PLANTS),
      state: clamp(summary.plants, COUNTER_MAX),
    },
  ];
  if (summary.maxDays !== null) {
    states.push({
      device_feature_external_id: ids.feature(FEATURE_KEYS.DAYS_SINCE_WATERING),
      state: clamp(summary.maxDays, DAYS_MAX),
    });
  }
  return states;
}
