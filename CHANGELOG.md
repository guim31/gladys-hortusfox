# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Added

- First version of the HortusFox integration (Gladys 5.1.0 or later), for a
  self-hosted HortusFox reached through its REST API with an API key.
- A **HortusFox** device for the workspace: plants to water, tasks due today,
  overdue tasks, open tasks.
- A **HortusFox _location_** device per active location: plants to water,
  plants, days since the oldest watering.
- A **Plants and tasks** dashboard widget: the thirstiest plants and the tasks
  due, with buttons to record a watering or tick a task, for the whole
  workspace or one location.
- Scene triggers **HortusFox plant to water** and **HortusFox task due**.
- Scene actions **Mark a HortusFox plant watered**, **Mark a HortusFox
  location watered** and **Mark a HortusFox task done**.
- A watering threshold in days, a refresh interval, and feature names in
  English, French, German or Spanish; documentation in the four languages.

[Unreleased]: https://github.com/guim31/gladys-hortusfox/commits/main
