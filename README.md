# HortusFox for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com)
that brings the plants and garden tasks of a self-hosted
[HortusFox](https://github.com/danielbrendel/hortusfox-web) into Gladys:
plants to water, tasks due, a dashboard widget to water and tick from the
kitchen tablet, scene triggers and scene actions.

> **Feedback welcome.** Tested against a real HortusFox 6.4 with MariaDB in
> Docker (December 2026), not yet in everyday use. Please report what works
> and what does not on the
> [Gladys forum](https://community.gladysassistant.com) or in the
> [issues](https://github.com/guim31/gladys-hortusfox/issues).

## Features

- **Devices** (no polling by Gladys: the integration reads HortusFox every 1
  to 30 minutes, and at midnight):
  - **HortusFox**, the workspace: plants to water, tasks due today, overdue
    tasks, open tasks;
  - **HortusFox _location_**, one per active location: plants to water,
    plants, days since the oldest watering.
- **Widget** _Plants and tasks_: the thirstiest plants and the tasks due, with
  buttons to record a watering or tick a task. For the whole workspace or one
  location; the tasks and the buttons can be hidden.
- **Scene triggers**: _HortusFox plant to water_ (once per watering, filter
  by location or plant), _HortusFox task due_ (once per due date).
- **Scene actions**: _Mark a HortusFox plant watered_ (by name or number),
  _Mark a HortusFox location watered_ (every plant of a location, after the
  irrigation ran), _Mark a HortusFox task done_ (as the box in HortusFox, keeping the recurrence a bare API call would wipe).
- A plant is _to water_ when its last watering is older than a threshold set
  in the configuration (7 days by default): HortusFox has no watering
  frequency per plant.
- Texts in English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.1.0 or later.
- A self-hosted HortusFox reachable from Gladys, and an API key of its
  workspace (Admin → API).

## Installation

1. In Gladys: **Integrations** → **Install from GitHub**, and give the
   address of this repository: `https://github.com/guim31/gladys-hortusfox`
   (or install it from the store once listed).
2. Fill in the address of HortusFox and the API key, then **Test the
   connection**.
3. Add the devices from the **Discovery** tab.

The user documentation, in four languages, is in [`docs/`](docs/en.md).

## How it works

The integration calls the HortusFox REST API (`/api/locations/list` with the
plants of each location, `/api/tasks/fetch`, `/api/plants/update`,
`/api/tasks/edit`). The API key travels in a POST form body, never in a URL.
Counters are published only when they change (and every 12 hours), the scene
events once per watering or due date, remembered in
`/data/hortusfox-state.json` across restarts.

Pitfalls of the HortusFox API handled here: errors come back as HTTP 200 with
`{ "code": 500 }`, a wrong key as HTTP 403 echoing the key (never logged), an
unknown path as a redirect to the login page, and `/api/tasks/edit` wipes the
recurrence of a task when it is not sent back.

## Checked on a real HortusFox, and what was not

Checked in Docker against `ghcr.io/danielbrendel/hortusfox-web` 6.4 and
MariaDB 11, with locations, plants and tasks created at start-up: the client
from inside the locked-down integration image (read-only rootfs, no
capabilities, 256 MB), a wrong key, a stopped server, the waterings and the
completion of a recurring task, and the whole integration against the fake
Gladys of the SDK. The answers captured there are the test fixtures.

Not checked: a real Gladys instance, HortusFox behind a reverse proxy
with a path prefix or a self-signed certificate.

## Limitations

- One watering threshold for every plant; plants without a watering date are
  never _to water_.
- Tasks are not tied to locations by the HortusFox API: they are counted on
  the workspace only.
- Dates are read in the time zone of Gladys, which should be HortusFox's.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and an in-memory HortusFox
built from real answers (`test/fixtures/hortusfox`). See `CLAUDE.md` for the
project rules.

## Credits

- [HortusFox](https://github.com/danielbrendel/hortusfox-web) by Daniel
  Brendel (MIT): its API controller and models were the reference for the
  client. The logo on the cover is HortusFox's own, from its repository.
- Built from the official
  [JavaScript template](https://github.com/GladysAssistant/integration-template-js)
  and [SDK](https://github.com/GladysAssistant/integration-sdk-js) of Gladys
  Assistant.

## Disclaimer

Not affiliated with HortusFox or its author. HortusFox is a trademark of its
owner.

## License

Apache-2.0, see [LICENSE](LICENSE).
