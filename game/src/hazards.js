// Hazards: drifting asteroid fields (collision damage + bounce), moving
// radiation storms (hull drain + mission timer) and pirate drones that chase
// and fire bolts. Events are reported back to the main loop for audio/FX.

import { FLIGHT, WORLD } from './config.js';
import { damageShip, speedOf } from './ship.js';

export function stepAsteroids(state, dt, events) {
  const ship = state.ship;
  for (const rock of state.world.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < 40 || rock.x > WORLD.width - 40) rock.vx *= -1;
    if (rock.y < 40 || rock.y > WORLD.height - 40) rock.vy *= -1;
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const dist = Math.hypot(dx, dy);
    const min = rock.r + 22;
    if (dist > 0.01 && dist < min) {
      const impact = speedOf(ship);
      ship.x = rock.x + (dx / dist) * min;
      ship.y = rock.y + (dy / dist) * min;
      const vn = (ship.vx * dx + ship.vy * dy) / dist;
      if (vn < 0) {
        ship.vx -= 1.6 * vn * (dx / dist);
        ship.vy -= 1.6 * vn * (dy / dist);
      }
      if (impact > 90) {
        const dmg = Math.min(16, 4 + impact / 28);
        if (damageShip(state, dmg)) events.wrecked = true;
        events.asteroidHit = { x: ship.x, y: ship.y, dmg };
      } else {
        events.asteroidBump = true;
      }
    }
  }
}

export function stepStorms(state, dt, events) {
  const ship = state.ship;
  state.inStorm = false;
  for (const storm of state.world.storms) {
    storm.x += storm.vx * dt;
    storm.y += storm.vy * dt;
    storm.phase += dt * 0.7;
    if (storm.x < storm.r || storm.x > WORLD.width - storm.r) storm.vx *= -1;
    if (storm.y < storm.r || storm.y > WORLD.height - storm.r) storm.vy *= -1;
    if (Math.hypot(ship.x - storm.x, ship.y - storm.y) < storm.r) {
      state.inStorm = true;
      state.stormSeconds += dt;
      ship.hull = Math.max(0, ship.hull - FLIGHT.stormHullDrain * dt);
      ship.damageFlash = Math.max(ship.damageFlash, 0.35);
      state.stats.damageTaken += FLIGHT.stormHullDrain * dt;
      if (ship.hull <= 0) events.wrecked = true;
    }
  }
  if (state.inStorm && !state.wasInStorm) events.stormEnter = true;
  state.wasInStorm = state.inStorm;
}

export function stepPirates(state, dt, events) {
  const ship = state.ship;
  const bolts = state.world.bolts;
  for (const pirate of state.world.pirates) {
    pirate.orbitPhase += dt * 0.5;
    if (pirate.stun > 0) {
      pirate.stun -= dt;
      pirate.vx *= Math.pow(0.3, dt);
      pirate.vy *= Math.pow(0.3, dt);
      pirate.x += pirate.vx * dt;
      pirate.y += pirate.vy * dt;
      continue;
    }
    const dx = ship.x - pirate.x;
    const dy = ship.y - pirate.y;
    const dist = Math.hypot(dx, dy);
    pirate.alert = dist < 720 ? Math.min(1, pirate.alert + dt * 2) : Math.max(0, pirate.alert - dt);

    let tx; let ty; let speed;
    if (pirate.alert > 0.3 && dist < 980) {
      // Chase, but keep a firing standoff so the player can break away.
      const want = dist > 300 ? 1 : -0.4;
      tx = pirate.x + dx * want;
      ty = pirate.y + dy * want;
      speed = 265;
      pirate.angle = Math.atan2(dy, dx);
      pirate.fireTimer -= dt;
      if (dist < 430 && pirate.fireTimer <= 0) {
        pirate.fireTimer = 1.7;
        const lead = 0.35;
        const aimX = ship.x + ship.vx * lead;
        const aimY = ship.y + ship.vy * lead;
        const a = Math.atan2(aimY - pirate.y, aimX - pirate.x);
        bolts.push({ x: pirate.x, y: pirate.y, vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, life: 1.6 });
        events.pirateFired = true;
      }
    } else {
      // Patrol a lazy orbit around the home planet.
      tx = pirate.homeX + Math.cos(pirate.orbitPhase) * 300;
      ty = pirate.homeY + Math.sin(pirate.orbitPhase) * 300;
      speed = 110;
      pirate.angle = Math.atan2(ty - pirate.y, tx - pirate.x);
    }
    const ddx = tx - pirate.x;
    const ddy = ty - pirate.y;
    const dd = Math.hypot(ddx, ddy) || 1;
    pirate.vx += (ddx / dd) * speed * 2.2 * dt;
    pirate.vy += (ddy / dd) * speed * 2.2 * dt;
    const keep = Math.pow(0.35, dt);
    pirate.vx *= keep;
    pirate.vy *= keep;
    pirate.x += pirate.vx * dt;
    pirate.y += pirate.vy * dt;

    if (dist < 46) {
      if (damageShip(state, 7)) events.wrecked = true;
      events.pirateRam = true;
      pirate.vx = -pirate.vx * 0.6;
      pirate.vy = -pirate.vy * 0.6;
    }
  }

  for (let i = bolts.length - 1; i >= 0; i -= 1) {
    const bolt = bolts[i];
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;
    bolt.life -= dt;
    if (bolt.life <= 0) { bolts.splice(i, 1); continue; }
    if (Math.hypot(bolt.x - ship.x, bolt.y - ship.y) < 26) {
      bolts.splice(i, 1);
      if (damageShip(state, 6)) events.wrecked = true;
      events.boltHit = true;
    }
  }
}

export function stepSalvage(state, dt, events) {
  const ship = state.ship;
  for (const crate of state.world.salvage) {
    crate.bob += dt * 2;
    if (crate.taken) continue;
    if (Math.hypot(crate.x - ship.x, crate.y - ship.y) < 44) {
      crate.taken = true;
      events.salvage = crate;
    }
  }
}
