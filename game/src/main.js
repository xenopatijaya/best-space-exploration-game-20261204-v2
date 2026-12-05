// VOID CARTOGRAPHER — boot, game state, the fixed-step simulation loop and
// screen wiring. You pilot a survey ship charting a star sector: fly with
// thrust and drift, hold E to scan worlds into the discovery log, land the
// MULE rover to sample their surfaces, recover the sector's Star Relic,
// work contracts, answer sector events, dodge asteroids, storms and pirate
// drones, dock home to repair and upgrade, and finish the six-mission
// chain with a Grand Survey of every world.
//
// ?seed=N fixes sector generation. ?shot=cover|menu|rover|results stages a
// real simulated scene for the dossier screenshots (see shots.js).

import { BEST_KEY, FLIGHT, FUEL_COST_PER_UNIT, PLANET_KINDS, REPAIR_COST_PER_HULL, ROVER_REPAIR_COST, SECTORS, SHIPS, STEP, UPGRADES, VIEW } from './config.js';
import { createRandom } from './random.js';
import { ACT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { generateSector } from './sector.js';
import { createShip, firePulse, maxFuel, maxHull, speedOf, stepShip } from './ship.js';
import { discoveryEntry, landTarget, relicEntry, sampleEntry, sampleYields, scanDuration, scanTarget, surveyYields } from './planets.js';
import { stepAsteroids, stepPirates, stepSalvage, stepStorms } from './hazards.js';
import { checkMissions, tryCompleteOnDock, victoryRank } from './missions.js';
import { checkContracts, drawContracts } from './contracts.js';
import { applyEventChoice, nextEventDelay, pickEvent } from './events.js';
import { createRover, generateSurface, maxRoverBattery, maxRoverHull, nearLander, stepRover } from './rover.js';
import { drawWorld } from './render.js';
import { drawSurface } from './rover.js';
import { drawHUD, drawRoverHUD } from './hud.js';
import { drawCodex, drawDock, drawEvent, drawMap, drawMenu, drawPause, drawResults, drawWreck } from './ui.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, JSON.stringify(value)); } catch { /* storage off */ }
}

function freshStats() {
  return {
    oreEarned: 0, creditsEarned: 0, damageTaken: 0, missionsDone: 0, scansDone: 0,
    salvageTaken: 0, samplesSecured: 0, worldsSampled: new Set(), sampledKinds: {},
    contractsDone: 0, eventsDone: 0, landings: 0,
  };
}

const state = {
  screen: 'menu',
  overlayReturn: 'play',
  time: 0,
  seed,
  sectorIndex: 0,
  shipIndex: 0,
  shipDef: SHIPS[0],
  world: null,
  ship: null,
  cam: { x: 1000, y: 1200 },
  data: 0, ore: 0, credits: 120,
  upgrades: { engine: 0, scanner: 0, plating: 0, tanks: 0, cargo: 0, rover: 0 },
  maxHullNow: SHIPS[0].hull, maxFuelNow: SHIPS[0].fuel,
  log: [],
  missionIndex: 0,
  stormSeconds: 0, stormSecondsTotal: 0, inStorm: false, wasInStorm: false,
  scan: { target: null, nearTarget: null, pingTimer: 0 },
  navTarget: null,
  landNear: null,
  particles: [],
  banner: null,
  discoveryCard: null,
  economy: { repairCost: 0, refuelCost: 0 },
  stats: freshStats(),
  ui: { shipIndex: 0, sectorIndex: 0 },
  best: readBest(),
  finalRank: null,
  wreckCause: '',
  lastDamage: '',
  shotInfo: null,
  // Rover / surface
  surface: null, rover: null, roverNearSite: null,
  roverBattery: null, roverHull: null, roverGrace: 0,
  relicRecovered: false,
  // Contracts + events
  contracts: [], contractRng: null,
  event: null, eventTimer: 55, eventRng: null, lastEventId: null,
};

// Menu backdrop: a live sector the camera drifts across behind the cards.
function buildBackdrop() {
  const rng = createRandom(seed + 4242);
  state.world = generateSector(0, rng);
  state.ship = createShip(SHIPS[0], state.world.station);
  state.ship.x = state.world.station.x + 260;
  state.ship.y = state.world.station.y - 40;
  state.cam = { x: 1050, y: 1250 };
}
buildBackdrop();

function announce(message) { statusEl.textContent = message; }

function spawnParticle(x, y, vx, vy, life, color, size, kind = 'dot') {
  if (state.particles.length > 650) return;
  state.particles.push({ x, y, vx, vy, life, maxLife: life, color, size, kind });
}

function burst(x, y, color, count, speed = 160) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = (0.3 + Math.random() * 0.7) * speed;
    spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.7, color, 2.6, 'burst');
  }
}

function computeEconomy() {
  const ship = state.ship;
  state.maxHullNow = maxHull(state);
  state.maxFuelNow = maxFuel(state);
  const repairRate = REPAIR_COST_PER_HULL * (1 - state.upgrades.plating * 0.12);
  state.economy.repairCost = Math.ceil(Math.max(0, state.maxHullNow - ship.hull) * repairRate);
  state.economy.refuelCost = Math.ceil(Math.max(0, state.maxFuelNow - ship.fuel) * FUEL_COST_PER_UNIT);
}

function setBanner(text, sub, seconds = 3.2, kind = 'info') {
  state.banner = { text, sub, until: state.time + seconds, kind };
}

function showDiscoveryCard(entry, yields, source) {
  state.discoveryCard = {
    name: entry.name, label: entry.label, kind: entry.kind,
    data: yields.data, ore: yields.ore, credits: yields.credits,
    source, until: state.time + 4.2,
  };
}

function nearestUnsurveyed() {
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.world.planets) {
    if (planet.surveyed) continue;
    const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y);
    if (d < bestDist) { best = planet; bestDist = d; }
  }
  return best;
}

function startSurvey(shipIndex, sectorIndex) {
  state.shipIndex = shipIndex;
  state.sectorIndex = sectorIndex;
  state.shipDef = SHIPS[shipIndex];
  const rng = createRandom(seed + sectorIndex * 100003 + shipIndex * 977);
  state.world = generateSector(sectorIndex, rng);
  state.ship = createShip(state.shipDef, state.world.station);
  state.data = 0;
  state.ore = 0;
  state.credits = 120;
  state.upgrades = { engine: 0, scanner: 0, plating: 0, tanks: 0, cargo: 0, rover: 0 };
  state.log = [];
  state.missionIndex = 0;
  state.stormSeconds = 0;
  state.stormSecondsTotal = 0;
  state.inStorm = false;
  state.wasInStorm = false;
  state.scan = { target: null, nearTarget: null, pingTimer: 0 };
  state.particles = [];
  state.stats = freshStats();
  state.time = 0;
  state.finalRank = null;
  state.wreckCause = '';
  state.cam = { x: state.ship.x, y: state.ship.y };
  state.navTarget = nearestUnsurveyed();
  state.surface = null;
  state.rover = null;
  state.roverBattery = null;
  state.roverHull = null;
  state.relicRecovered = false;
  state.discoveryCard = null;
  state.event = null;
  state.lastEventId = null;
  state.contractRng = createRandom(seed ^ (sectorIndex * 31337 + 101));
  state.contracts = drawContracts(state, state.contractRng);
  state.eventRng = createRandom(seed ^ 0x5eed);
  state.eventTimer = 50;
  computeEconomy();
  state.screen = 'play';
  setBanner(`${SECTORS[sectorIndex].name} — SURVEY BEGUN`, 'Hold E near a world to scan it. L lands the rover. Dock at ★ to repair.', 4.5);
  announce(`Survey begun in ${SECTORS[sectorIndex].name}. Chart three worlds.`);
  audio.unlock();
}

function runContracts() {
  const done = checkContracts(state, state.contractRng);
  for (const contract of done) {
    setBanner(`CONTRACT COMPLETE — ${contract.title}`, `+${contract.reward} CREDITS`, 3.4, 'contract');
    audio.mission();
    announce(`Contract complete: ${contract.title}. Plus ${contract.reward} credits.`);
  }
  return done.length > 0;
}

function completeScan(planet) {
  planet.surveyed = true;
  planet.scanProgress = 0;
  const yields = surveyYields(state, planet);
  state.data += yields.data;
  state.ore += yields.ore;
  state.credits += yields.credits;
  state.stats.oreEarned += yields.ore;
  state.stats.creditsEarned += yields.credits;
  state.stats.scansDone += 1;
  if (yields.fuel > 0) state.ship.fuel = Math.min(state.maxFuelNow, state.ship.fuel + yields.fuel);
  const entry = discoveryEntry(state, planet, yields);
  state.log.push(entry);
  burst(planet.x, planet.y, '#7fe7ff', 26, 220);
  burst(state.ship.x, state.ship.y, '#ffd94d', 12, 140);
  showDiscoveryCard(entry, yields, 'scan');
  announce(`Discovered ${planet.name}. ${state.data} survey data.`);
  audio.discovery();
  if (state.navTarget === planet) state.navTarget = nearestUnsurveyed();
  const done = checkMissions(state);
  if (done) audio.mission();
  runContracts();
  computeEconomy();
}

function stepScan(dt) {
  const near = scanTarget(state);
  state.scan.nearTarget = near;
  const holding = input.scanHeld();
  if (near && holding) {
    state.scan.target = near;
    near.scanProgress += dt / scanDuration(state, near);
    state.scan.pingTimer -= dt;
    if (state.scan.pingTimer <= 0) {
      state.scan.pingTimer = 0.28;
      audio.scanPing(near.scanProgress);
    }
    // Data stream: particles flow from the planet's limb into the ship.
    for (let i = 0; i < 2; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const px = near.x + Math.cos(a) * near.r * 0.7;
      const py = near.y + Math.sin(a) * near.r * 0.7;
      const dx = state.ship.x - px;
      const dy = state.ship.y - py;
      const d = Math.hypot(dx, dy) || 1;
      spawnParticle(px, py, (dx / d) * 260, (dy / d) * 260, d / 260, '#7fe7ff', 2.2, 'data');
    }
    if (near.scanProgress >= 1) {
      state.scan.target = null;
      completeScan(near);
    }
  } else {
    state.scan.target = null;
    for (const planet of state.world.planets) {
      if (!planet.surveyed && planet.scanProgress > 0) {
        planet.scanProgress = Math.max(0, planet.scanProgress - dt * 0.12);
      }
    }
  }
}

// ---- Planetfall -----------------------------------------------------------

function landfall(planet) {
  if (!planet) return false;
  if ((state.roverHull ?? maxRoverHull()) <= 0) {
    setBanner('ROVER DISABLED', 'Service the rover at the home dock before another landing.', 3.4);
    audio.deny();
    return false;
  }
  if (!planet.surface) planet.surface = generateSurface(planet);
  state.surface = planet.surface;
  state.rover = createRover(state, state.surface);
  state.roverBattery = state.rover.battery;
  state.roverHull = state.rover.hull;
  state.roverGrace = 1.6;
  state.stats.landings += 1;
  state.cam = { x: state.rover.x, y: state.rover.y };
  state.screen = 'rover';
  const remaining = state.surface.sites.filter((s) => !s.taken).length;
  setBanner(`PLANETFALL — ${planet.name}`, `${remaining} sample sites · hold E beside one to secure it · E at the lander lifts off`, 4.2);
  announce(`Landed on ${planet.name}. ${remaining} sample sites.`);
  audio.landfall();
  return true;
}

function liftoff(reason = 'manual') {
  const planet = state.surface.planet;
  state.roverBattery = state.rover.battery;
  state.roverHull = state.rover.hull;
  // Park the ship just off the planet's limb, drifting slowly outward.
  const ship = state.ship;
  const dx = ship.x - planet.x; const dy = ship.y - planet.y;
  const d = Math.hypot(dx, dy) || 1;
  ship.x = planet.x + (dx / d) * (planet.r + 190);
  ship.y = planet.y + (dy / d) * (planet.r + 190);
  ship.vx = (dx / d) * 60; ship.vy = (dy / d) * 60;
  state.cam = { x: ship.x, y: ship.y };
  state.surface = null;
  state.rover = null;
  state.screen = 'play';
  if (reason === 'manual') {
    setBanner('LIFTOFF', `Back in orbit over ${planet.name}.`, 2.2);
    audio.liftoff();
  }
  announce(`Lifted off from ${planet.name}.`);
}

function completeSample(site) {
  const planet = state.surface.planet;
  planet.sampledSites.push(site.id);
  const yields = sampleYields(state, planet);
  state.data += yields.data;
  state.ore += yields.ore;
  state.credits += yields.credits;
  state.stats.oreEarned += yields.ore;
  state.stats.creditsEarned += yields.credits;
  state.stats.samplesSecured += 1;
  state.stats.worldsSampled.add(planet.name);
  state.stats.sampledKinds[planet.kind] = (state.stats.sampledKinds[planet.kind] || 0) + 1;
  const entry = sampleEntry(state, planet, site, yields);
  state.log.push(entry);
  showDiscoveryCard(entry, yields, 'sample');
  announce(`Sample secured: ${site.name} on ${planet.name}.`);
  audio.sample();
  const done = checkMissions(state);
  if (done) audio.mission();
  runContracts();
  computeEconomy();
}

function recoverRelic() {
  const planet = state.surface.planet;
  planet.relicTaken = true;
  state.relicRecovered = true;
  const entry = relicEntry(state, planet);
  state.data += entry.data;
  state.credits += entry.credits;
  state.stats.creditsEarned += entry.credits;
  state.log.push(entry);
  showDiscoveryCard(entry, entry, 'relic');
  setBanner('STAR RELIC RECOVERED', `+${entry.data} DATA · +${entry.credits} CREDITS — the guild will pay for this story`, 4.5, 'relic');
  announce(`Star Relic recovered on ${planet.name}.`);
  audio.relic();
  runContracts();
  computeEconomy();
}

function stepRoverScreen(dt) {
  state.time += dt;
  state.roverGrace = Math.max(0, state.roverGrace - dt);
  const events = {};
  stepRover(state, input, dt, events);

  if (events.driving && Math.random() < 0.3) {
    spawnParticle(state.rover.x, state.rover.y, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.4, 'rgba(220,200,170,0.8)', 2, 'dust');
  }
  if (events.sampling && Math.random() < 0.25) audio.sampleTick(events.sampling.progress);
  if (events.hazardHit && Math.random() < 0.2) audio.roverHit();
  if (events.sampled) completeSample(events.sampled);
  if (events.relic) recoverRelic();

  if (events.roverWrecked) {
    state.roverHull = 0;
    setBanner('ROVER WRECKED', 'Emergency winch recovered the rover. Service it at the home dock.', 4);
    audio.wreck();
    liftoff('wreck');
    return;
  }
  if (events.roverTow) {
    const fee = 20;
    state.credits = Math.max(0, state.credits - fee);
    state.rover.x = state.surface.lander.x + 90;
    state.rover.y = state.surface.lander.y + 30;
    state.rover.vx = 0; state.rover.vy = 0;
    state.rover.battery = maxRoverBattery(state) * 0.15;
    setBanner('ROVER TOWED', `Winched home for ¢ ${fee}. Battery at 15%.`, 3.4);
    audio.dock();
  }

  // Liftoff: hold E beside the lander (after the landing grace).
  if (state.roverGrace <= 0 && nearLander(state) && input.scanHeld() && !state.rover.sampling) {
    state._liftHold = (state._liftHold || 0) + dt;
    if (state._liftHold >= 0.5) { state._liftHold = 0; liftoff('manual'); return; }
  } else state._liftHold = 0;

  stepParticles(dt);
  computeEconomy();
}

// ---- Events ---------------------------------------------------------------

function triggerEvent() {
  state.event = pickEvent(state.eventRng, state.lastEventId);
  state.lastEventId = state.event.id;
  state.screen = 'event';
  audio.event();
  announce(`Sector event: ${state.event.title}.`);
}

function chooseEvent(index) {
  if (!state.event) return;
  const choice = state.event.choices[index];
  if (!choice) return;
  const outcome = applyEventChoice(state, choice);
  state.stats.eventsDone += 1;
  setBanner(state.event.title, `${choice.label} — ${outcome}`, 4);
  state.event = null;
  state.eventTimer = nextEventDelay(state.eventRng);
  state.screen = 'play';
  audio.mission();
  runContracts();
  computeEconomy();
  announce(`Event resolved: ${outcome}.`);
}

// ---- Flight ---------------------------------------------------------------

function dockNow() {
  audio.dock();
  if (tryCompleteOnDock(state)) {
    state.finalRank = victoryRank(state);
    state.screen = 'results';
    audio.victory();
    const record = { rank: state.finalRank, data: state.data, sector: state.world.layout.name };
    if (!state.best || state.data > state.best.data) { state.best = record; saveBest(record); }
    announce(`Grand Survey complete. Rank ${state.finalRank}.`);
    return;
  }
  state.screen = 'dock';
  computeEconomy();
  announce(`Docked at ${state.world.station.name}.`);
}

function wreck(cause) {
  state.wreckCause = cause;
  state.screen = 'wreck';
  burst(state.ship.x, state.ship.y, '#ff7a4d', 40, 260);
  audio.wreck();
  announce('Ship wrecked.');
}

function stepPlay(dt) {
  state.time += dt;
  const events = {};
  stepShip(state, input, dt, events);

  if (events.thrusting) {
    const ship = state.ship;
    const back = ship.angle + Math.PI;
    spawnParticle(
      ship.x + Math.cos(back) * 34, ship.y + Math.sin(back) * 34,
      Math.cos(back) * 70 + (Math.random() - 0.5) * 30,
      Math.sin(back) * 70 + (Math.random() - 0.5) * 30,
      0.45, ship.boosting ? '#8ad6ff' : '#ffb454', 2.6, 'thrust',
    );
  }
  audio.engine(state.ship.thrustLevel, state.ship.boosting);

  if (events.rescueTow) {
    const fee = Math.floor(state.credits * 0.15);
    state.credits -= fee;
    state.ship.x = state.world.station.x + 260;
    state.ship.y = state.world.station.y;
    state.ship.vx = 0; state.ship.vy = 0;
    state.ship.fuel = state.maxFuelNow * 0.35;
    setBanner('RESCUE TOW', `Towed home for ¢ ${fee}. Tanks at 35%.`, 3.6);
    audio.dock();
  }

  stepScan(dt);
  state.landNear = landTarget(state);

  const hazardEvents = {};
  stepAsteroids(state, dt, hazardEvents);
  stepStorms(state, dt, hazardEvents);
  stepPirates(state, dt, hazardEvents);
  stepSalvage(state, dt, hazardEvents);

  if (hazardEvents.asteroidHit) {
    state.lastDamage = 'asteroid';
    burst(hazardEvents.asteroidHit.x, hazardEvents.asteroidHit.y, '#ffb454', 10, 160);
    audio.hit();
  }
  if (hazardEvents.boltHit || hazardEvents.pirateRam) { state.lastDamage = 'pirate'; audio.hit(); }
  if (hazardEvents.pirateFired) audio.bolt();
  if (hazardEvents.stormEnter) { state.lastDamage = 'storm'; audio.alarm(); }
  if (state.inStorm) { state.lastDamage = 'storm'; state.stormSecondsTotal += dt; }
  if (hazardEvents.salvage) {
    const crate = hazardEvents.salvage;
    state.stats.salvageTaken += 1;
    if (crate.kind === 'credits') { state.credits += crate.amount; state.stats.creditsEarned += crate.amount; }
    if (crate.kind === 'ore') { state.ore += crate.amount; state.stats.oreEarned += crate.amount; }
    if (crate.kind === 'fuel') state.ship.fuel = Math.min(state.maxFuelNow, state.ship.fuel + crate.amount);
    burst(crate.x, crate.y, '#ffd94d', 8, 120);
    setBanner('SALVAGE RECOVERED', crate.kind === 'fuel' ? `+${crate.amount} FUEL` : `+${crate.amount} ${crate.kind.toUpperCase()}`, 1.8);
    audio.salvage();
    const done = checkMissions(state);
    if (done) audio.mission();
    runContracts();
  }
  const missionDone = checkMissions(state);
  if (missionDone) audio.mission();
  if (state.inStorm) runContracts();

  if (hazardEvents.wrecked || state.ship.hull <= 0) {
    const causes = {
      asteroid: 'Hull breached on an asteroid. The chart ends in the rock field.',
      pirate: 'Pirate drones finished the job. Fly faster next time — or pulse them.',
      storm: 'The radiation storm ate the hull. Weather it in shorter passes.',
    };
    wreck(causes[state.lastDamage] || causes.asteroid);
    return;
  }

  // Docking: E or Space held near home at sane speed.
  const stationDist = Math.hypot(state.ship.x - state.world.station.x, state.ship.y - state.world.station.y);
  const dockKey = input.held('KeyE') || input.held('Space');
  if (stationDist < 320 && dockKey && speedOf(state.ship) < 300 && !state.scan.target) {
    dockNow();
    return;
  }

  // Sector events interrupt the survey now and then.
  state.eventTimer -= dt;
  if (state.eventTimer <= 0 && state.time > 40) {
    triggerEvent();
    return;
  }

  // Camera: smooth follow with velocity look-ahead.
  const targetX = state.ship.x + state.ship.vx * 0.32;
  const targetY = state.ship.y + state.ship.vy * 0.32;
  state.cam.x += (targetX - state.cam.x) * Math.min(1, dt * 4.5);
  state.cam.y += (targetY - state.cam.y) * Math.min(1, dt * 4.5);

  stepParticles(dt);
  computeEconomy();
}

function stepParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

function cycleNav() {
  const targets = [...state.world.planets.filter((p) => !p.surveyed), state.world.station];
  if (targets.length === 0) return;
  const idx = targets.indexOf(state.navTarget);
  state.navTarget = targets[(idx + 1) % targets.length];
  audio.ui();
}

function buyUpgrade(id) {
  const up = UPGRADES.find((u) => u.id === id);
  const tier = state.upgrades[id];
  if (!up || tier >= 3) return;
  const cost = up.costs[tier];
  if (state.credits < cost) { audio.deny(); return; }
  state.credits -= cost;
  state.upgrades[id] += 1;
  computeEconomy();
  if (id === 'plating') state.ship.hull = Math.min(state.maxHullNow, state.ship.hull + 25);
  if (id === 'tanks') state.ship.fuel = Math.min(state.maxFuelNow, state.ship.fuel + 25);
  if (id === 'rover' && state.roverBattery !== null) {
    state.roverBattery = Math.min(maxRoverBattery(state), state.roverBattery + 30);
  }
  audio.buy();
  announce(`${up.name} upgraded to tier ${state.upgrades[id]}.`);
}

function handleRegion(id) {
  if (!id) return;
  if (id.startsWith('ship:')) { state.ui.shipIndex = Number(id.slice(5)); audio.ui(); return; }
  if (id.startsWith('sector:')) { state.ui.sectorIndex = Number(id.slice(7)); audio.ui(); return; }
  if (id.startsWith('upgrade:')) { buyUpgrade(id.slice(8)); return; }
  if (id.startsWith('choice:')) { chooseEvent(Number(id.slice(7))); return; }
  if (id.startsWith('nav:')) {
    const planet = state.world.planets[Number(id.slice(4))];
    if (planet) { state.navTarget = planet; audio.ui(); }
    return;
  }
  switch (id) {
    case 'launch': startSurvey(state.ui.shipIndex, state.ui.sectorIndex); break;
    case 'repair':
      if (state.credits >= state.economy.repairCost && state.ship.hull < state.maxHullNow) {
        state.credits -= state.economy.repairCost;
        state.ship.hull = state.maxHullNow;
        audio.buy(); computeEconomy();
      } else audio.deny();
      break;
    case 'refuel':
      if (state.credits >= state.economy.refuelCost && state.ship.fuel < state.maxFuelNow) {
        state.credits -= state.economy.refuelCost;
        state.ship.fuel = state.maxFuelNow;
        audio.buy(); computeEconomy();
      } else audio.deny();
      break;
    case 'rover-service':
      if (state.credits >= ROVER_REPAIR_COST
        && ((state.roverHull ?? maxRoverHull()) < maxRoverHull() || (state.roverBattery ?? maxRoverBattery(state)) < maxRoverBattery(state))) {
        state.credits -= ROVER_REPAIR_COST;
        state.roverHull = maxRoverHull();
        state.roverBattery = maxRoverBattery(state);
        audio.buy(); computeEconomy();
        announce('Rover serviced: hull and battery restored.');
      } else audio.deny();
      break;
    case 'undock': state.screen = 'play'; audio.ui(); break;
    case 'close-map': state.screen = state.overlayReturn; audio.ui(); break;
    case 'close-codex': state.screen = state.overlayReturn; audio.ui(); break;
    case 'resume': state.screen = state.overlayReturn; audio.ui(); break;
    case 'restart': startSurvey(state.shipIndex, state.sectorIndex); break;
    case 'new-survey': startSurvey(state.shipIndex, state.sectorIndex); break;
    case 'keep-flying': state.screen = 'play'; setBanner('FREE SURVEY', 'The chart is yours. Fly on, cartographer.', 3); break;
    case 'quit-menu':
      state.screen = 'menu';
      buildBackdrop();
      break;
    default: break;
  }
}

let regions = [];

function handleActions() {
  const actions = input.takeActions();
  const click = input.takeClick();

  if (input.held('KeyV') && !state._vHeld) { audio.setMuted(!audio.muted); }
  state._vHeld = input.held('KeyV');

  if (click) {
    const hit = [...regions].reverse().find((r) => click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h);
    if (hit) { audio.unlock(); handleRegion(hit.id); return; }
    if (state.screen === 'play') {
      // Click a world in view to set the nav target.
      const wx = state.cam.x + (click.x - VIEW.width / 2);
      const wy = state.cam.y + (click.y - VIEW.height / 2);
      const planet = state.world.planets.find((p) => Math.hypot(p.x - wx, p.y - wy) < p.r + 34);
      if (planet) { state.navTarget = planet; audio.ui(); }
    }
  }

  for (const action of actions) {
    switch (state.screen) {
      case 'menu':
        if (action & ACT.LEFT) state.ui.shipIndex = (state.ui.shipIndex + SHIPS.length - 1) % SHIPS.length;
        if (action & ACT.RIGHT) state.ui.shipIndex = (state.ui.shipIndex + 1) % SHIPS.length;
        if (action & ACT.UP) state.ui.sectorIndex = (state.ui.sectorIndex + SECTORS.length - 1) % SECTORS.length;
        if (action & ACT.DOWN) state.ui.sectorIndex = (state.ui.sectorIndex + 1) % SECTORS.length;
        if (action & ACT.CONFIRM) startSurvey(state.ui.shipIndex, state.ui.sectorIndex);
        break;
      case 'play':
        if (action & ACT.PAUSE) { state.overlayReturn = 'play'; state.screen = 'pause'; }
        else if (action & ACT.MAP) { state.overlayReturn = 'play'; state.screen = 'map'; }
        else if (action & ACT.CODEX) { state.overlayReturn = 'play'; state.screen = 'codex'; }
        if (action & ACT.NAV) cycleNav();
        if (action & ACT.PULSE) { if (firePulse(state)) audio.pulse(); }
        if (action & ACT.LAND) { if (state.landNear) landfall(state.landNear); }
        break;
      case 'rover':
        if (action & ACT.PAUSE) { state.overlayReturn = 'rover'; state.screen = 'pause'; }
        else if (action & ACT.MAP) { state.overlayReturn = 'rover'; state.screen = 'map'; }
        else if (action & ACT.CODEX) { state.overlayReturn = 'rover'; state.screen = 'codex'; }
        break;
      case 'event':
        if (action & ACT.CHOICE1) chooseEvent(0);
        else if (action & ACT.CHOICE2) chooseEvent(1);
        else if (action & ACT.CHOICE3) chooseEvent(2);
        break;
      case 'map':
        if (action & (ACT.MAP | ACT.PAUSE)) state.screen = state.overlayReturn;
        break;
      case 'codex':
        if (action & (ACT.CODEX | ACT.PAUSE)) state.screen = state.overlayReturn;
        break;
      case 'pause':
        if (action & (ACT.PAUSE | ACT.CONFIRM)) state.screen = state.overlayReturn;
        if (action & ACT.RESTART) startSurvey(state.shipIndex, state.sectorIndex);
        break;
      case 'dock':
        if (action & (ACT.UNDOCK | ACT.PAUSE)) state.screen = 'play';
        break;
      case 'results':
      case 'wreck':
        if (action & ACT.RESTART) startSurvey(state.shipIndex, state.sectorIndex);
        if (action & ACT.PAUSE) { state.screen = 'menu'; buildBackdrop(); }
        break;
      default: break;
    }
  }
}

function draw() {
  regions = [];
  if (state.screen === 'rover') {
    drawSurface(ctx, state);
    drawRoverHUD(ctx, state);
    return;
  }
  drawWorld(ctx, state);
  if (state.screen === 'menu') {
    drawMenu(ctx, state, regions);
  } else if (state.screen === 'play') {
    drawHUD(ctx, state);
  } else if (state.screen === 'dock') {
    drawDock(ctx, state, regions);
  } else if (state.screen === 'map') {
    if (state.overlayReturn === 'rover') { drawSurface(ctx, state); drawRoverHUD(ctx, state); } else drawHUD(ctx, state);
    drawMap(ctx, state, regions);
  } else if (state.screen === 'codex') {
    if (state.overlayReturn === 'rover') { drawSurface(ctx, state); drawRoverHUD(ctx, state); } else drawHUD(ctx, state);
    drawCodex(ctx, state, regions);
  } else if (state.screen === 'event') {
    drawHUD(ctx, state);
    drawEvent(ctx, state, regions);
  } else if (state.screen === 'pause') {
    if (state.overlayReturn === 'rover') { drawSurface(ctx, state); drawRoverHUD(ctx, state); } else drawHUD(ctx, state);
    drawPause(ctx, state, regions);
  } else if (state.screen === 'results') {
    drawResults(ctx, state, regions);
  } else if (state.screen === 'wreck') {
    drawWreck(ctx, state, regions);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!state._last) state._last = now;
  let elapsed = Math.min((now - state._last) / 1000, 0.25);
  state._last = now;
  handleActions();
  if (state.screen === 'menu') {
    state.time += elapsed;
    // Slow drift across the backdrop sector.
    state.cam.x = 1050 + Math.sin(state.time * 0.05) * 160;
    state.cam.y = 1250 + Math.cos(state.time * 0.04) * 90;
    state.ship.angle = Math.sin(state.time * 0.2) * 0.2;
  } else if (state.screen === 'play') {
    while (elapsed >= STEP && state.screen === 'play') {
      stepPlay(STEP);
      elapsed -= STEP;
    }
  } else if (state.screen === 'rover') {
    while (elapsed >= STEP && state.screen === 'rover') {
      stepRoverScreen(STEP);
      elapsed -= STEP;
    }
  } else {
    state.time += elapsed * 0.15; // gentle idle motion behind overlays
    stepParticles(elapsed);
  }
  draw();
}

// Test + screenshot hooks: the real state and the real entry points.
window.__game = {
  get state() { return state; },
  get screen() { return state.screen; },
  startSurvey,
  dockNow,
  completeScan,
  buyUpgrade,
  landfall,
  liftoff,
  completeSample,
  triggerEvent,
  chooseEvent,
  debug: {
    teleport(x, y) { state.ship.x = x; state.ship.y = y; state.ship.vx = 0; state.ship.vy = 0; state.cam.x = x; state.cam.y = y; },
    setResources(patch) { Object.assign(state, patch); computeEconomy(); },
    hurt(amount) { state.ship.hull = Math.max(0, state.ship.hull - amount); },
    roverTeleport(x, y) { if (state.rover) { state.rover.x = x; state.rover.y = y; state.rover.vx = 0; state.rover.vy = 0; state.cam.x = x; state.cam.y = y; } },
    regions: () => regions,
  },
};

if (shotName) {
  stageShot(shotName, {
    state, startSurvey, completeScan, dockNow, computeEconomy, spawnParticle, burst,
    checkMissions, landfall, liftoff, completeSample, recoverRelic,
  });
  let painted = 0;
  const paint = () => {
    draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  announce('Void Cartographer. Choose a ship and sector, then launch.');
  requestAnimationFrame(frame);
}
