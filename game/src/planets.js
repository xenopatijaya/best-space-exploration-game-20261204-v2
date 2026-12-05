// Planet survey logic: scan range/time maths, yields, planetfall eligibility
// and discovery log entries (orbital scans and rover samples alike).

import { FLIGHT, PLANET_KINDS } from './config.js';

export function scanRange(state) {
  return FLIGHT.scanRangeBase + state.upgrades.scanner * 40;
}

export function scanDuration(state, planet) {
  const kind = PLANET_KINDS[planet.kind];
  const speed = state.shipDef.scanSpeed * (1 + state.upgrades.scanner * 0.18);
  return (FLIGHT.scanTimeBase * kind.scan) / speed;
}

/** Nearest unscanned planet inside scanner range, or null. */
export function scanTarget(state) {
  const range = scanRange(state);
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.world.planets) {
    if (planet.surveyed) continue;
    const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y) - planet.r;
    if (d <= range && d < bestDist) { best = planet; bestDist = d; }
  }
  return best;
}

/** Nearest surveyed, landable planet in planetfall range at sane speed, or null. */
export function landTarget(state) {
  const ship = state.ship;
  if (Math.hypot(ship.vx, ship.vy) > FLIGHT.landMaxSpeed) return null;
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.world.planets) {
    if (!planet.surveyed || !PLANET_KINDS[planet.kind].landable) continue;
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.r;
    if (d <= FLIGHT.landRange && d < bestDist) { best = planet; bestDist = d; }
  }
  return best;
}

/** Yields for completing a survey, scaled by ship cargo and Cargo Bay tiers. */
export function surveyYields(state, planet) {
  const kind = PLANET_KINDS[planet.kind];
  const mult = state.shipDef.cargo * (1 + state.upgrades.cargo * 0.25);
  return {
    data: Math.round(kind.data * mult),
    ore: Math.round(kind.ore * mult),
    credits: Math.round(kind.credits * mult),
    fuel: planet.kind === 'comet' ? 25 : planet.kind === 'ice' ? 12 : 0,
  };
}

/** Yields for one secured rover sample on a world. */
export function sampleYields(state, planet) {
  const kind = PLANET_KINDS[planet.kind];
  const mult = state.shipDef.cargo * (1 + state.upgrades.cargo * 0.25);
  return {
    data: Math.round(kind.data * 0.32 * mult),
    ore: Math.round(kind.ore * 0.45 * mult),
    credits: Math.round(kind.credits * 0.3 * mult),
  };
}

const KIND_NOTES = {
  giant: 'Bands of amber storm, ringed in pale ice. The spot has watched us longer than we have watched it.',
  ocean: 'One unbroken sea under two moons. The shallows glow where the reef glass grows.',
  desert: 'Dunes the size of weather. Something ribbed and ancient sleeps under the salt.',
  ice: 'Blue ice to the horizon, cracking in slow thunder. The core samples sing faintly.',
  volcanic: 'Rivers of fire, and lichen that eats the heat. The ground breathes here.',
  jungle: 'Canopy three layers deep, spores like low stars. Everything here is listening.',
  crystal: 'Forests of glass that chime in the wind. The light arrives twice: once from the sun, once from below.',
  derelict: 'A ring station, long dead, one beacon still blinking out of habit.',
  comet: 'Dirty ice on a long ellipse. It will not be back in our lifetimes.',
  anomaly: 'Light bends around it and comes back wrong. The instruments disagree with each other.',
  terran: 'Green, wet, and welcoming. If any world here deserves a name on the guild atlas, it is this one.',
};

export function discoveryEntry(state, planet, yields) {
  const kind = PLANET_KINDS[planet.kind];
  return {
    name: planet.name,
    kind: planet.kind,
    label: kind.label,
    note: KIND_NOTES[planet.kind] || '',
    data: yields.data,
    ore: yields.ore,
    credits: yields.credits,
    temp: kind.temp,
    hab: kind.hab,
    time: state.time,
    source: 'scan',
  };
}

export function sampleEntry(state, planet, site, yields) {
  return {
    name: site.name,
    kind: planet.kind,
    label: `SAMPLE · ${planet.name}`,
    note: `Secured by the MULE rover on ${planet.name}. Sealed, labelled, and already arguing with the orbital readings.`,
    data: yields.data,
    ore: yields.ore,
    credits: yields.credits,
    temp: PLANET_KINDS[planet.kind].temp,
    hab: PLANET_KINDS[planet.kind].hab,
    time: state.time,
    source: 'sample',
  };
}

export function relicEntry(state, planet) {
  return {
    name: 'STAR RELIC',
    kind: planet.kind,
    label: `RELIC · ${planet.name} SURFACE`,
    note: 'A cartographer’s marker older than the guild — a chart of stars that no longer exist. Recovered intact.',
    data: 400,
    ore: 0,
    credits: 250,
    temp: PLANET_KINDS[planet.kind].temp,
    hab: PLANET_KINDS[planet.kind].hab,
    time: state.time,
    source: 'relic',
  };
}
