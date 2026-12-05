// Narrative survey events: every so often the sector interrupts with a
// choice — a storm front, a distress beacon, a comet shower. The card
// pauses the sim; the chosen effect applies immediately (hull/fuel/data/
// ore/credits), then the survey resumes. Drawn from a seeded stream so a
// given survey seed tells the same story.

import { EVENTS } from './config.js';

export function nextEventDelay(rng) {
  return rng.range(70, 125); // seconds of flight between events
}

export function pickEvent(rng, lastId) {
  const pool = EVENTS.filter((e) => e.id !== lastId);
  return rng.pick(pool.length ? pool : EVENTS);
}

/** Apply a choice's effects to state. Returns a one-line outcome summary. */
export function applyEventChoice(state, choice) {
  const a = choice.apply || {};
  const parts = [];
  if (a.hull) {
    state.ship.hull = Math.max(1, state.ship.hull + a.hull);
    if (a.hull < 0) state.stats.damageTaken += -a.hull;
    parts.push(`${a.hull > 0 ? '+' : ''}${a.hull} HULL`);
  }
  if (a.fuel) {
    state.ship.fuel = Math.max(0, Math.min(state.maxFuelNow, state.ship.fuel + a.fuel));
    parts.push(`${a.fuel > 0 ? '+' : ''}${a.fuel} FUEL`);
  }
  if (a.data) { state.data += a.data; parts.push(`+${a.data} DATA`); }
  if (a.ore) { state.ore += a.ore; state.stats.oreEarned += a.ore; parts.push(`+${a.ore} ORE`); }
  if (a.credits) { state.credits += a.credits; state.stats.creditsEarned += a.credits; parts.push(`+${a.credits} CREDITS`); }
  return parts.length ? parts.join(' · ') : 'LOGGED. FLY ON.';
}
