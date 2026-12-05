// Ship flight model: thrust + inertia + damping, boost/brake, fuel burn,
// world bounds, planet/station soft collision, EMP pulse and the rescue tow
// that prevents a fuel-starved soft-lock.

import { FLIGHT, WORLD } from './config.js';

export function createShip(def, station) {
  return {
    x: station.x + 240, y: station.y, vx: 0, vy: 0,
    angle: 0, thrustLevel: 0, boosting: false,
    hull: def.hull, fuel: def.fuel,
    invuln: 0, pulseTimer: 0, pulseFx: 0, strandedTimer: 0,
    docked: false, damageFlash: 0,
  };
}

export function maxHull(state) { return state.shipDef.hull + state.upgrades.plating * 25; }
export function maxFuel(state) { return state.shipDef.fuel + state.upgrades.tanks * 25; }

export function speedOf(ship) { return Math.hypot(ship.vx, ship.vy); }

export function stepShip(state, input, dt, events) {
  const ship = state.ship;
  const def = state.shipDef;
  const engineMult = 1 + state.upgrades.engine * 0.12;
  const thrust = input.thrust();
  const wantBoost = input.boost() && ship.fuel > 0;
  const braking = input.brake();
  ship.boosting = wantBoost && (thrust.x !== 0 || thrust.y !== 0);

  if (ship.fuel > 0 && (thrust.x !== 0 || thrust.y !== 0)) {
    const accel = FLIGHT.thrustAccel * def.thrust * engineMult * (ship.boosting ? FLIGHT.boostMult : 1);
    ship.vx += thrust.x * accel * dt;
    ship.vy += thrust.y * accel * dt;
    const burn = (ship.boosting ? FLIGHT.fuelBoost : FLIGHT.fuelThrust) * (1 - state.upgrades.tanks * 0.1);
    ship.fuel = Math.max(0, ship.fuel - burn * dt);
    ship.thrustLevel = Math.min(1, ship.thrustLevel + dt * 6);
    events.thrusting = true;
  } else {
    ship.thrustLevel = Math.max(0, ship.thrustLevel - dt * 4);
  }

  // Drift: gentle damping in space, hard damping on the brake.
  const damp = braking ? FLIGHT.brakeDamping : FLIGHT.damping;
  const keep = Math.pow(damp, dt);
  ship.vx *= keep;
  ship.vy *= keep;

  const cap = FLIGHT.maxSpeed * def.maxSpeed * engineMult * (ship.boosting ? FLIGHT.boostMult : 1);
  const speed = speedOf(ship);
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Sector bounds: soft wall with a nudge back in.
  const margin = 60;
  if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.x > WORLD.width - margin) { ship.x = WORLD.width - margin; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y > WORLD.height - margin) { ship.y = WORLD.height - margin; ship.vy = -Math.abs(ship.vy) * 0.4; }

  // Planets and the station are solid: slide around them, no damage.
  for (const body of [...state.world.planets, state.world.station]) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const dist = Math.hypot(dx, dy);
    const min = body.r + 26;
    if (dist > 0.01 && dist < min) {
      ship.x = body.x + (dx / dist) * min;
      ship.y = body.y + (dy / dist) * min;
      const vn = (ship.vx * dx + ship.vy * dy) / dist;
      if (vn < 0) { ship.vx -= vn * (dx / dist); ship.vy -= vn * (dy / dist); }
    }
  }

  // Nose follows velocity when moving, else the last thrust direction.
  if (speed > 24) {
    const target = Math.atan2(ship.vy, ship.vx);
    let diff = target - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, FLIGHT.turnRate * dt);
  }

  ship.invuln = Math.max(0, ship.invuln - dt);
  ship.pulseTimer = Math.max(0, ship.pulseTimer - dt);
  ship.pulseFx = Math.max(0, ship.pulseFx - dt);
  ship.damageFlash = Math.max(0, ship.damageFlash - dt * 2.2);

  // Stranded with empty tanks: after 6s adrift the rescue tow docks the ship
  // for a 15% credit fee. Nobody soft-locks in the Void Marsh.
  if (ship.fuel <= 0 && speed < 30) {
    ship.strandedTimer += dt;
    if (ship.strandedTimer >= 6) {
      ship.strandedTimer = 0;
      events.rescueTow = true;
    }
  } else {
    ship.strandedTimer = 0;
  }
}

/** EMP pulse: stuns nearby pirates and clears their bolts. Returns true if fired. */
export function firePulse(state) {
  const ship = state.ship;
  if (ship.pulseTimer > 0 || ship.fuel < FLIGHT.pulseFuel) return false;
  ship.fuel -= FLIGHT.pulseFuel;
  ship.pulseTimer = FLIGHT.pulseCooldown;
  ship.pulseFx = 0.55;
  for (const pirate of state.world.pirates) {
    if (Math.hypot(pirate.x - ship.x, pirate.y - ship.y) <= FLIGHT.pulseRadius) {
      pirate.stun = 3;
      pirate.alert = 0;
    }
  }
  state.world.bolts = state.world.bolts.filter(
    (bolt) => Math.hypot(bolt.x - ship.x, bolt.y - ship.y) > FLIGHT.pulseRadius,
  );
  return true;
}

/** Apply hull damage with brief invulnerability. Returns true if the ship wrecked. */
export function damageShip(state, amount) {
  const ship = state.ship;
  if (ship.invuln > 0 || ship.hull <= 0) return ship.hull <= 0;
  ship.hull = Math.max(0, ship.hull - amount);
  ship.invuln = 0.45;
  ship.damageFlash = 1;
  state.stats.damageTaken += amount;
  return ship.hull <= 0;
}
