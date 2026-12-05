// Sector generation: turns a SECTORS layout into a live world — planets with
// survey state, asteroid fields, radiation storms, pirate drones, salvage
// crates and the home station. Deterministic for a given seed.

import { SECTORS, WORLD } from './config.js';

function makeAsteroid(rng, cx, cy, spread) {
  const r = rng.range(16, 44);
  const verts = [];
  const n = rng.int(7, 10);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    verts.push({ a, d: r * rng.range(0.68, 1.05) });
  }
  return {
    x: cx + rng.range(-spread, spread), y: cy + rng.range(-spread, spread),
    vx: rng.range(-9, 9), vy: rng.range(-9, 9),
    r, verts, rot: rng.range(0, Math.PI * 2), spin: rng.range(-0.25, 0.25),
    craters: Array.from({ length: rng.int(2, 4) }, () => ({
      dx: rng.range(-0.5, 0.5), dy: rng.range(-0.5, 0.5), r: rng.range(0.12, 0.3),
    })),
    shade: rng.range(0.85, 1.15),
  };
}

export function generateSector(sectorIndex, rng) {
  const layout = SECTORS[sectorIndex];
  const planets = layout.planets.map((p, i) => ({
    id: i,
    name: p.name, kind: p.kind,
    x: p.x + rng.range(-30, 30), y: p.y + rng.range(-30, 30), r: p.r,
    surveyed: false, scanProgress: 0,
    seed: rng.int(1, 999999),
    spin: rng.range(0.004, 0.012) * (rng.chance(0.5) ? 1 : -1),
    isGiant: p.kind === 'giant',
    hasRelic: p.name === layout.relicWorld,
    relicTaken: false,
    sampledSites: [],       // site ids secured by the rover (persist across landings)
    surface: null,          // generated lazily on first planetfall
  }));

  // Asteroid fields sit on lanes between worlds, never on top of a planet.
  const asteroids = [];
  for (let f = 0; f < layout.asteroidFields; f += 1) {
    let cx = 0; let cy = 0; let ok = false;
    for (let tries = 0; tries < 40 && !ok; tries += 1) {
      cx = rng.range(700, WORLD.width - 400);
      cy = rng.range(300, WORLD.height - 300);
      ok = planets.every((p) => Math.hypot(p.x - cx, p.y - cy) > p.r + 320)
        && Math.hypot(layout.station.x - cx, layout.station.y - cy) > 420;
    }
    const count = rng.int(7, 12);
    for (let i = 0; i < count; i += 1) asteroids.push(makeAsteroid(rng, cx, cy, 190));
  }

  const storms = [];
  for (let i = 0; i < layout.storms; i += 1) {
    storms.push({
      x: rng.range(1200, WORLD.width - 500), y: rng.range(400, WORLD.height - 400),
      r: rng.range(290, 410),
      vx: rng.range(-7, 7), vy: rng.range(-7, 7),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  const pirates = [];
  for (let i = 0; i < layout.pirates; i += 1) {
    const anchor = planets[rng.int(0, planets.length - 1)];
    pirates.push({
      x: anchor.x + rng.range(-420, 420), y: anchor.y + rng.range(-420, 420),
      vx: 0, vy: 0, angle: rng.range(0, Math.PI * 2),
      homeX: anchor.x, homeY: anchor.y,
      fireTimer: rng.range(0.6, 1.6), stun: 0, orbitPhase: rng.range(0, Math.PI * 2),
      alert: 0,
    });
  }

  const salvage = [];
  for (let i = 0; i < layout.salvage; i += 1) {
    const near = rng.chance(0.6) ? planets[rng.int(0, planets.length - 1)] : null;
    salvage.push({
      x: near ? near.x + rng.range(-360, 360) : rng.range(700, WORLD.width - 300),
      y: near ? near.y + rng.range(-360, 360) : rng.range(250, WORLD.height - 250),
      kind: rng.pick(['credits', 'ore', 'fuel', 'credits', 'ore']),
      amount: rng.int(18, 46),
      taken: false, bob: rng.range(0, Math.PI * 2),
    });
  }

  // Star layers: fixed star catalogues tiled by the renderer with parallax.
  const stars = [0, 1, 2].map((layer) => Array.from({ length: 170 - layer * 30 }, () => ({
    x: rng.next(), y: rng.next(),
    r: 0.6 + layer * 0.55 + rng.next() * 0.9,
    tw: rng.range(0, Math.PI * 2),
    warm: rng.chance(0.18),
  })));

  return {
    layout,
    planets,
    asteroids,
    storms,
    pirates,
    salvage,
    bolts: [],
    station: { ...layout.station, r: 120, rot: 0 },
    stars,
  };
}
