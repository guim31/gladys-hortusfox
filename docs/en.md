# HortusFox

Bring your [HortusFox](https://www.hortusfox.com) plants and garden tasks into
Gladys: which plants are thirsty, which tasks are due, in each location of
your home and garden. A tap on the dashboard records a watering, a scene marks
the garden watered when the irrigation valve closes, and another one reminds
you of the tasks of the day.

> **Feedback welcome.** This integration was tested against a real HortusFox
> (Docker image `ghcr.io/danielbrendel/hortusfox-web`, version 6.4, December
> 2026), not yet in everyday use. If something does not work as described,
> please say so on the [Gladys forum](https://community.gladysassistant.com)
> or in the [issues](https://github.com/guim31/gladys-hortusfox/issues).

## What you need

- Gladys Assistant 5.1.0 or later.
- A **self-hosted HortusFox**, reachable from Gladys.
- An **API key** of the workspace. In HortusFox, as an administrator:
  **Admin** → **API** tab → add a key, and copy it (32 characters). If
  HortusFox asks for it, enable the API there too.

## Set up

1. In Gladys, **Integrations** → install **HortusFox**.
2. In the **Configuration** screen, fill in:
   - **Address**: the address of HortusFox, for example
     `http://192.168.1.20:8080`, or `https://plants.example.org` behind a
     reverse proxy (a path prefix such as `/hortusfox` is kept);
   - **API key**: the key created in HortusFox.
3. Options:
   - **Water after**: a plant is _to water_ once its last watering is this
     many days old, 1 to 30 days (7 by default). HortusFox has no watering
     frequency per plant: the threshold is the same for every plant;
   - **Accept self-signed certificates**: for an `https://` address with a
     self-signed certificate, on your own server only;
   - **Refresh interval**: 1 to 30 minutes (5 by default). Midnight is always
     followed on time, whatever the interval;
   - **Language of the feature names**: the names given to the features when
     a device is added (French by default).
4. Save, then **Test the connection**: it reads HortusFox and gives the number
   of plants, locations and open tasks.
5. In the **Discovery** tab, add the devices you want.

## Devices

**HortusFox** (the workspace) has four features:

| Feature           | What it says                                                     |
| ----------------- | ---------------------------------------------------------------- |
| `Plants to water` | plants of the active locations whose last watering is old enough |
| `Tasks due today` | open tasks whose due date is today                               |
| `Overdue tasks`   | open tasks whose due date has passed                             |
| `Open tasks`      | every task not done, with or without due date                    |

**HortusFox _location_**, one per active location of HortusFox (living room,
balcony, greenhouse...), has three:

| Feature                  | What it says                                                    |
| ------------------------ | --------------------------------------------------------------- |
| `Plants to water`        | plants of the location whose last watering is old enough        |
| `Plants`                 | plants of the location (archived plants are left out)           |
| `Oldest watering (days)` | days since the watering of the thirstiest plant of the location |

A plant **without a watering date** in HortusFox is counted as a plant, never
as _to water_: water it once (or set the date) to follow it. Days and "today"
are calendar days in the time zone of Gladys. Tasks are not tied to a location
in the HortusFox API: they are counted on the workspace only.

## Dashboard

The **Plants and tasks** widget shows two tiles (plants to water, tasks due),
the list of the thirstiest plants with their days without water and their
location, then the overdue tasks and those of the day, and up to four
buttons: a tap on a plant records a watering now, a tap on a task marks it
done. Choose a location device in the widget settings to see only its plants;
the tasks and the buttons can be hidden there too.

The counters can also go on the dashboard as any device feature.

## Scenes

### Triggers

- **HortusFox plant to water**: a plant reached the watering interval since
  its last watering, once per watering (watered again, it is announced again
  when it dries). Filters: the location (a location device; the HortusFox workspace device matches no plant), the plant name.
  Information passed on to the actions: the plant, its number, its location,
  the days since its watering, the date of that watering.
- **HortusFox task due**: an open task reached its due date, or was created
  already due, once per due date. Filter: the task title. Information: the
  task, its number, its description, its due date, whether it is overdue.

What is already to water or due when the integration first starts is known,
not news: nothing fires for it. A restart does not announce anything twice.

### Actions

- **Mark a HortusFox plant watered**: sets the last watering of a plant to
  now. Give the plant **name** as written in HortusFox (case and accents
  ignored) or its **number** (`#12`, the number in the address of the plant
  page). The field accepts scene variables. Results: the plant, its number,
  its location.
- **Mark a HortusFox location watered**: sets the last watering of every
  plant of a location device to now. Results: the location, the number of
  plants watered.
- **Mark a HortusFox task done**: ticks an open task, as its box in HortusFox
  does. As there, a ticked recurring task is no longer rescheduled by HortusFox (its recurrence is kept: untick it in HortusFox to bring it back). Give the task **title** or its
  **number**. Results: the task, its number.

### Scene ideas

- When the garden irrigation valve closes, run **Mark a HortusFox location
  watered** on the garden.
- **HortusFox plant to water**: send a message with the plant and its
  location.
- At 8 am, if `Tasks due today` is above 0, announce it on the speaker.
- An NFC tag on the watering can runs **Mark a HortusFox plant watered** with
  `Monstera`.

## Troubleshooting

- **"HortusFox does not answer"**: check the address and the port from the
  Gladys machine (the address opens HortusFox in a browser).
- **"API key refused"**: the key was removed, deactivated or mistyped. Check
  it in HortusFox (Admin, API).
- **"No HortusFox API at this address"**: the address answers, but not with
  the HortusFox API: check the port.
- **"The address redirects"**: enter the `https://` address, or fix the path
  prefix behind a reverse proxy (HortusFox sends unknown paths to its login
  page).
- **A plant is missing**: plants of an inactive location and archived plants
  (history) are left out by HortusFox.
- Logs: `LOG_LEVEL=debug` on the container shows every reading.

## Limits

- HortusFox is read every 1 to 30 minutes (and at midnight): a change made in
  HortusFox shows up in Gladys within that delay.
- The integration reads plants, locations and tasks, records waterings and
  ticks tasks: it creates and deletes nothing.
- The watering threshold is the same for every plant: HortusFox has no
  watering frequency per plant.
- HortusFox writes dates without time zone: the integration reads them in the
  time zone of Gladys, which should be the one of HortusFox (`APP_TIMEZONE`).
- Each reading makes two requests; watering a location makes one per plant.
- Gladys keeps no HortusFox data beyond `/data/hortusfox-state.json` (the
  plants and tasks already announced to scenes).
- Not affiliated with HortusFox.
