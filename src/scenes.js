// -----------------------------------------------------------------------------
// Scene action handlers (manifest `scene_actions`, Gladys 5.1+).
//
// - `water_plant`: set the last watering of a plant to now, by its name or
//   number (a button by the plant, a voice command, a scene variable).
// - `water_location`: the same for every plant of a location device — the
//   irrigation valve of the garden just closed, the balcony is watered.
// - `complete_task`: mark an open HortusFox task done, by its title or number.
//
// Failures throw an ActionFailure (shown in red, in the user's language).
// None of them fires a scene event: no loop through the integration.
// -----------------------------------------------------------------------------

export const SCENE_ACTIONS = {
  async water_plant(hub, { fields = {} }) {
    const { plant, location } = await hub.waterPlant(fields.plant);
    return { plant: plant.name, plant_id: plant.id, location_name: location.name };
  },

  async water_location(hub, { fields = {} }) {
    const { location, count } = await hub.waterLocation(fields.location);
    return { location_name: location.name, plants: count };
  },

  async complete_task(hub, { fields = {} }) {
    const { task } = await hub.completeTask(fields.task);
    return { task: task.title, task_id: task.id };
  },
};
