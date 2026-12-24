// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `garden_today`.
//
// The use case: the kitchen tablet shows which plants are thirsty and which
// garden tasks are due, and a tap records a watering or a task done without
// opening HortusFox. For the whole workspace, or for one location (a location
// device chosen in the widget settings).
//
// Budget (8 components, 6 tiles, 1 status, 4 buttons, 2 texts): two tiles
// (plants to water, tasks due), one status list (the thirstiest plants, then
// the tasks, overdue first), and up to four buttons. The tasks and the buttons
// can be hidden in the settings. The figures are values, not bound to device
// features, so the widget works before any device is added to Gladys.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { locationIds, locationName, workspaceIds } from './devices.js';
import { WIDGET_KEY } from './hub.js';
import { ActionFailure, doneMessage, pick } from './texts.js';

// Action keys of the buttons: permanent once published (unique, the core
// drops a button whose key is taken).
export const WATER_ACTIONS = ['water_1', 'water_2', 'water_3', 'water_4'];
export const DONE_ACTIONS = ['done_1', 'done_2', 'done_3', 'done_4'];
const MAX_BUTTONS = 4;
const MAX_ROWS = 10;

export const TEXT = {
  configure: {
    en: 'Enter the address of your HortusFox and an API key in the configuration of the integration.',
    fr: "Saisissez l'adresse de votre HortusFox et une clé d'API dans la configuration de l'intégration.",
    de: 'Gib die Adresse deines HortusFox und einen API-Schlüssel in der Konfiguration der Integration ein.',
    es: 'Introduzca la dirección de su HortusFox y una clave de API en la configuración de la integración.',
  },
  unknown: {
    en: 'This location is no longer active in HortusFox: choose another device in the widget settings.',
    fr: "Ce lieu n'est plus actif dans HortusFox : choisissez un autre appareil dans les réglages du widget.",
    de: 'Dieser Standort ist in HortusFox nicht mehr aktiv: Wähle ein anderes Gerät in den Widget-Einstellungen.',
    es: 'Esta ubicación ya no está activa en HortusFox: elija otro dispositivo en la configuración del widget.',
  },
  noAnswer: {
    en: 'HortusFox does not answer: see the Configuration screen of the integration.',
    fr: "HortusFox ne répond pas : voir l'écran Configuration de l'intégration.",
    de: 'HortusFox antwortet nicht: Sieh dir die Konfiguration der Integration an.',
    es: 'HortusFox no responde: consulte la pantalla de configuración de la integración.',
  },
  stale: {
    en: 'HortusFox does not answer: last known state.',
    fr: 'HortusFox ne répond pas : dernier état connu.',
    de: 'HortusFox antwortet nicht: letzter bekannter Stand.',
    es: 'HortusFox no responde: último estado conocido.',
  },
  nothing: {
    en: 'Nothing to water or to do today.',
    fr: "Rien à arroser ni à faire aujourd'hui.",
    de: 'Heute gibt es nichts zu gießen und nichts zu tun.',
    es: 'Hoy no hay nada que regar ni que hacer.',
  },
  nothingToWater: {
    en: 'No plant to water.',
    fr: 'Aucune plante à arroser.',
    de: 'Keine Pflanze zu gießen.',
    es: 'Ninguna planta por regar.',
  },
  unknownButton: {
    en: 'Unknown button: reload the dashboard.',
    fr: 'Bouton inconnu : rechargez le tableau de bord.',
    de: 'Unbekannte Taste: Lade das Dashboard neu.',
    es: 'Botón desconocido: vuelva a cargar el panel.',
  },
  toWater: { en: 'To water', fr: 'À arroser', de: 'Zu gießen', es: 'Por regar' },
  tasks: { en: 'Tasks due', fr: 'Tâches dues', de: 'Fällige Aufgaben', es: 'Tareas pendientes' },
  overdue: { en: 'Overdue', fr: 'En retard', de: 'Überfällig', es: 'Atrasada' },
  today: { en: 'Today', fr: "Aujourd'hui", de: 'Heute', es: 'Hoy' },
  days: { en: 'd', fr: 'j', de: 'T.', es: 'd' },
};

const t = (text, language) => pick(text, language);
const fit = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

function message(text, language) {
  return {
    ttl_seconds: 300,
    components: [{ type: 'text', variant: 'body', text: t(text, language) }],
  };
}

const bool = (value, fallback) =>
  value === undefined || value === null || value === ''
    ? fallback
    : value === true || value === 'true';

async function get(hub, { settings = {}, language = 'en' }) {
  if (!hub.client) {
    return message(TEXT.configure, language);
  }
  if (hub.error && hub.readAt === 0) {
    return message(TEXT.noAnswer, language);
  }
  // The workspace device stands for the whole workspace.
  const chosen = settings.device || null;
  const device = chosen === workspaceIds(hub.gladys).device ? null : chosen;
  const location = device ? hub.locationOf(device) : null;
  if (device && !location) {
    return message(TEXT.unknown, language);
  }
  const showTasks = bool(settings.show_tasks, true) && !location;
  const showButtons = bool(settings.show_buttons, true) && !hub.error;
  const summary = hub.summary();
  const thirsty = location
    ? summary.thirsty.filter((entry) => entry.location.id === location.id)
    : summary.thirsty;
  const tasks = showTasks ? summary.due : [];

  const components = [];
  if (hub.error) {
    components.push({ type: 'text', variant: 'caption', text: t(TEXT.stale, language) });
  }
  components.push({
    type: 'value',
    value: thirsty.length,
    label: t(TEXT.toWater, language),
    icon: 'droplet',
    color: thirsty.length > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
  });
  if (showTasks) {
    components.push({
      type: 'value',
      value: tasks.length,
      label: t(TEXT.tasks, language),
      icon: 'check-square',
      color: summary.overdue > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (thirsty.length === 0 && tasks.length === 0) {
    components.push({
      type: 'text',
      variant: 'body',
      text: t(showTasks ? TEXT.nothing : TEXT.nothingToWater, language),
    });
    return { ttl_seconds: 300, components };
  }

  // Where a plant is: the name given in Gladys to its location device.
  const where = (entry) =>
    location
      ? null
      : hub.deviceName(
          locationIds(hub.gladys, entry.location.id).device,
          locationName(entry.location),
        );
  const today = hub.today;
  const plantRows = thirsty.map((entry) => {
    const place = where(entry);
    const age = `${entry.days} ${t(TEXT.days, language)}`;
    return {
      label: fit(entry.plant.name, 40),
      icon: 'droplet',
      value: fit(place ? `${age} · ${place.replace(/^HortusFox /, '')}` : age, 40),
      color: WIDGET_COLORS.WARNING,
    };
  });
  const taskRows = tasks.map((task) => {
    const late = task.due < today;
    return {
      label: fit(task.title, 40),
      icon: late ? 'alert-circle' : 'calendar',
      value: t(late ? TEXT.overdue : TEXT.today, language),
      color: late ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL,
    };
  });
  // Both kinds keep a place in the ten rows when there are both.
  const taskShare = Math.min(taskRows.length, Math.max(MAX_ROWS - plantRows.length, MAX_ROWS / 2));
  const rows = [...plantRows.slice(0, MAX_ROWS - taskShare), ...taskRows.slice(0, taskShare)];
  components.push({ type: 'status', items: rows });

  if (showButtons) {
    // The thirstiest plants and the oldest tasks share the four buttons. What
    // the user saw travels with the button: a tap on a stale widget must not
    // water twice or complete another occurrence.
    const taskButtons = Math.min(
      tasks.length,
      Math.max(MAX_BUTTONS - thirsty.length, MAX_BUTTONS / 2),
    );
    thirsty.slice(0, MAX_BUTTONS - taskButtons).forEach((entry, index) => {
      components.push({
        type: 'button',
        label: fit(entry.plant.name, 24),
        icon: 'droplet',
        style: 'secondary',
        action: {
          key: WATER_ACTIONS[index],
          params: { id: entry.plant.id, watered: entry.plant.lastWatered },
        },
      });
    });
    tasks.slice(0, taskButtons).forEach((task, index) => {
      components.push({
        type: 'button',
        label: fit(task.title, 24),
        icon: 'check',
        style: 'secondary',
        action: { key: DONE_ACTIONS[index], params: { id: task.id, due: task.due } },
      });
    });
  }
  return { ttl_seconds: 300, components };
}

async function action(hub, { actionKey, params = {} }) {
  if (!Number.isInteger(params.id)) {
    throw new ActionFailure(TEXT.unknownButton);
  }
  if (WATER_ACTIONS.includes(actionKey)) {
    const { plant } = await hub.waterPlant(params.id, {
      expected: typeof params.watered === 'string' ? params.watered : undefined,
    });
    return doneMessage('watered', plant.name);
  }
  if (DONE_ACTIONS.includes(actionKey)) {
    const { task } = await hub.completeTask(params.id, {
      expectedDue: typeof params.due === 'string' ? params.due : null,
    });
    return doneMessage('taskDone', task.title);
  }
  throw new ActionFailure(TEXT.unknownButton);
}

export const WIDGETS = {
  [WIDGET_KEY]: { get, action },
};
