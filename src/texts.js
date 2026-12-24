// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, errors, the "Test the connection" report, scene action
// and widget button results. Four languages, the four of the Gladys
// interface; German says "du", Spanish "usted". test/i18n.test.js checks
// every table.
// -----------------------------------------------------------------------------

import { ERROR_KINDS } from './hortusfox/client.js';

export const LANGUAGE_FALLBACK = 'en';
const LANGUAGES = ['en', 'fr', 'de', 'es'];

export const pick = (text, language) => text[language] ?? text[LANGUAGE_FALLBACK];

/** A multi-language object from a function of the language. */
export const allLanguages = (render) =>
  Object.fromEntries(LANGUAGES.map((language) => [language, render(language)]));

/**
 * A failure shown in red by Gladys, in the user's language: the message is
 * the multi-language object (what the handler returns is shown in green).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.name = 'ActionFailure';
    this.message = text;
  }
}

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

export const CONNECTION_TEXT = {
  noUrl: {
    en: 'Enter the address of your HortusFox in the configuration.',
    fr: "Saisissez l'adresse de votre HortusFox dans la configuration.",
    de: 'Gib die Adresse deines HortusFox in der Konfiguration ein.',
    es: 'Introduzca la dirección de su HortusFox en la configuración.',
  },
  invalidUrl: {
    en: 'Address not understood, e.g. http://192.168.1.20:8080',
    fr: 'Adresse incomprise, ex. http://192.168.1.20:8080',
    de: 'Adresse nicht verstanden, z. B. http://192.168.1.20:8080',
    es: 'Dirección no válida, p. ej. http://192.168.1.20:8080',
  },
  noKey: {
    en: 'Enter a HortusFox API key in the configuration (Admin, API).',
    fr: "Saisissez une clé d'API HortusFox dans la configuration (Admin, API).",
    de: 'Gib in der Konfiguration einen HortusFox-API-Schlüssel ein (Admin, API).',
    es: 'Introduzca una clave de API de HortusFox en la configuración (Admin, API).',
  },
};

// One short explanation per error kind (src/hortusfox/client.js).
export const ERROR_TEXT = {
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'HortusFox does not answer',
    fr: 'HortusFox ne répond pas',
    de: 'HortusFox antwortet nicht',
    es: 'HortusFox no responde',
  },
  [ERROR_KINDS.TLS]: {
    en: 'certificate refused: tick "Accept self-signed certificates"',
    fr: 'certificat refusé : cochez « Accepter les certificats auto-signés »',
    de: 'Zertifikat abgelehnt: Aktiviere „Selbstsignierte Zertifikate akzeptieren“',
    es: 'certificado rechazado: marque «Aceptar certificados autofirmados»',
  },
  [ERROR_KINDS.AUTH]: {
    en: 'API key refused: check it in HortusFox (Admin, API)',
    fr: "clé d'API refusée : vérifiez-la dans HortusFox (Admin, API)",
    de: 'API-Schlüssel abgelehnt: Prüfe ihn in HortusFox (Admin, API)',
    es: 'clave de API rechazada: compruébela en HortusFox (Admin, API)',
  },
  [ERROR_KINDS.NOT_HORTUSFOX]: {
    en: 'no HortusFox API at this address',
    fr: 'aucune API HortusFox à cette adresse',
    de: 'keine HortusFox-API unter dieser Adresse',
    es: 'no hay ninguna API de HortusFox en esta dirección',
  },
  [ERROR_KINDS.REDIRECT]: {
    en: 'the address redirects: check https:// and the path',
    fr: "l'adresse redirige : vérifiez le https:// et le chemin",
    de: 'die Adresse leitet um: Prüfe https:// und den Pfad',
    es: 'la dirección redirige: compruebe https:// y la ruta',
  },
  [ERROR_KINDS.RATE_LIMIT]: {
    en: 'too many requests, retrying later',
    fr: 'trop de requêtes, nouvel essai plus tard',
    de: 'zu viele Anfragen, neuer Versuch später',
    es: 'demasiadas solicitudes, se reintentará más tarde',
  },
  [ERROR_KINDS.HTTP]: {
    en: 'unexpected answer, see the logs',
    fr: 'réponse inattendue, voir les logs',
    de: 'unerwartete Antwort, sieh in den Protokollen nach',
    es: 'respuesta inesperada, consulte los registros',
  },
};

// The "Test the connection" report.
export const REPORT_TEXT = {
  en: {
    ok: (plants, locations, tasks) =>
      `HortusFox OK: ${plants} plant(s) in ${locations} location(s), ${tasks} open task(s).`,
    failed: (reason) => `HortusFox: ${reason}.`,
  },
  fr: {
    ok: (plants, locations, tasks) =>
      `HortusFox OK : ${plants} plante(s) dans ${locations} lieu(x), ${tasks} tâche(s) ouverte(s).`,
    failed: (reason) => `HortusFox : ${reason}.`,
  },
  de: {
    ok: (plants, locations, tasks) =>
      `HortusFox OK: ${plants} Pflanze(n) an ${locations} Standort(en), ${tasks} offene Aufgabe(n).`,
    failed: (reason) => `HortusFox: ${reason}.`,
  },
  es: {
    ok: (plants, locations, tasks) =>
      `HortusFox OK: ${plants} planta(s) en ${locations} ubicación(es), ${tasks} tarea(s) abierta(s).`,
    failed: (reason) => `HortusFox: ${reason}.`,
  },
};

// Failures of the scene actions and of the widget buttons.
export const ACTION_TEXT = {
  notConfigured: {
    en: 'HortusFox is not configured.',
    fr: "HortusFox n'est pas configuré.",
    de: 'HortusFox ist nicht konfiguriert.',
    es: 'HortusFox no está configurado.',
  },
  emptyPlant: {
    en: 'Give the name or the number of the plant.',
    fr: 'Indiquez le nom ou le numéro de la plante.',
    de: 'Gib den Namen oder die Nummer der Pflanze an.',
    es: 'Indique el nombre o el número de la planta.',
  },
  plantNotFound: {
    en: 'No plant has this name or number in the active locations of HortusFox.',
    fr: 'Aucune plante ne porte ce nom ou ce numéro dans les lieux actifs de HortusFox.',
    de: 'Keine Pflanze an den aktiven Standorten von HortusFox hat diesen Namen oder diese Nummer.',
    es: 'Ninguna planta de las ubicaciones activas de HortusFox tiene este nombre o número.',
  },
  plantAmbiguous: {
    en: 'Several plants have this name: give its number (#12) instead.',
    fr: 'Plusieurs plantes portent ce nom : indiquez plutôt son numéro (#12).',
    de: 'Mehrere Pflanzen haben diesen Namen: Gib stattdessen ihre Nummer an (#12).',
    es: 'Varias plantas tienen este nombre: indique su número (#12).',
  },
  emptyLocation: {
    en: 'Choose a HortusFox location device.',
    fr: 'Choisissez un appareil de lieu HortusFox.',
    de: 'Wähle ein HortusFox-Standortgerät.',
    es: 'Elija un dispositivo de ubicación de HortusFox.',
  },
  notALocation: {
    en: 'The HortusFox workspace device is not a location: choose a location device.',
    fr: "L'appareil de l'espace HortusFox n'est pas un lieu : choisissez un appareil de lieu.",
    de: 'Das Gerät des HortusFox-Arbeitsbereichs ist kein Standort: Wähle ein Standortgerät.',
    es: 'El dispositivo del espacio de HortusFox no es una ubicación: elija un dispositivo de ubicación.',
  },
  locationNotFound: {
    en: 'This location is no longer active in HortusFox.',
    fr: "Ce lieu n'est plus actif dans HortusFox.",
    de: 'Dieser Standort ist in HortusFox nicht mehr aktiv.',
    es: 'Esta ubicación ya no está activa en HortusFox.',
  },
  noPlants: {
    en: 'This location has no plant to water.',
    fr: "Ce lieu n'a aucune plante à arroser.",
    de: 'Dieser Standort hat keine Pflanze zum Gießen.',
    es: 'Esta ubicación no tiene ninguna planta que regar.',
  },
  emptyTask: {
    en: 'Give the title or the number of the task.',
    fr: 'Indiquez le titre ou le numéro de la tâche.',
    de: 'Gib den Titel oder die Nummer der Aufgabe an.',
    es: 'Indique el título o el número de la tarea.',
  },
  taskNotFound: {
    en: 'No open task has this title or number in HortusFox.',
    fr: 'Aucune tâche ouverte ne porte ce titre ou ce numéro dans HortusFox.',
    de: 'Keine offene Aufgabe in HortusFox hat diesen Titel oder diese Nummer.',
    es: 'Ninguna tarea abierta de HortusFox tiene este título o número.',
  },
  taskAmbiguous: {
    en: 'Several open tasks have this title: give its number (#12) instead.',
    fr: 'Plusieurs tâches ouvertes portent ce titre : indiquez plutôt son numéro (#12).',
    de: 'Mehrere offene Aufgaben haben diesen Titel: Gib stattdessen ihre Nummer an (#12).',
    es: 'Varias tareas abiertas tienen este título: indique su número (#12).',
  },
  alreadyDone: {
    en: 'Already done meanwhile: the list is refreshed.',
    fr: 'Déjà fait entre-temps : la liste est mise à jour.',
    de: 'Inzwischen schon erledigt: Die Liste wird aktualisiert.',
    es: 'Ya hecho entretanto: la lista se actualiza.',
  },
};

// Results after a watering or a task done (≤ 200 characters).
export const DONE_TEXT = {
  en: {
    watered: (name) => `"${name}" marked watered.`,
    locationWatered: (name, count) => `${count} plant(s) of "${name}" marked watered.`,
    taskDone: (name) => `"${name}" marked done.`,
  },
  fr: {
    watered: (name) => `« ${name} » marquée comme arrosée.`,
    locationWatered: (name, count) =>
      `${count} plante(s) de « ${name} » marquée(s) comme arrosée(s).`,
    taskDone: (name) => `« ${name} » marquée comme faite.`,
  },
  de: {
    watered: (name) => `„${name}“ als gegossen markiert.`,
    locationWatered: (name, count) => `${count} Pflanze(n) von „${name}“ als gegossen markiert.`,
    taskDone: (name) => `„${name}“ als erledigt markiert.`,
  },
  es: {
    watered: (name) => `«${name}» marcada como regada.`,
    locationWatered: (name, count) => `${count} planta(s) de «${name}» marcada(s) como regada(s).`,
    taskDone: (name) => `«${name}» marcada como hecha.`,
  },
};

/** A message of DONE_TEXT in the four languages, cut to the 200 characters of a toast. */
export const doneMessage = (key, ...args) =>
  allLanguages((language) => DONE_TEXT[language][key](...args).slice(0, 200));
