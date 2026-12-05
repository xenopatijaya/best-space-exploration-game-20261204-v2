// Screenshot staging behind ?shot=cover|menu|rover|results. Each scene is a
// real simulated state of the game (real surveys completed through the real
// scan-completion path, real planetfalls and samples, real hazards placed,
// real HUD) frozen at a chosen moment — never a composited mock-up.

export function stageShot(name, api) {
  const { state, startSurvey, completeScan, dockNow, computeEconomy, spawnParticle, landfall, liftoff, completeSample, recoverRelic } = api;
  const byName = (n) => state.world.planets.find((p) => p.name === n);

  if (name === 'menu') {
    state.screen = 'menu';
    state.ui.shipIndex = 0;
    state.ui.sectorIndex = 0;
    state.time = 18.4;
    state.cam = { x: 1050, y: 1250 };
    state.shotInfo = { shot: 'menu' };
    return;
  }

  if (name === 'rover') {
    // Planetfall on PYRE (Ember Reach): one sample secured, a second
    // mid-sampling, lava rivers and the lander in frame.
    startSurvey(0, 1);
    completeScan(byName('ASHFALL'));
    completeScan(byName('MIRAGE'));
    const pyre = byName('PYRE');
    completeScan(pyre);
    landfall(pyre);
    const surface = state.surface;
    const distToLander = (s) => Math.hypot(s.x - surface.lander.x, s.y - surface.lander.y);
    const sorted = [...surface.sites].sort((a, b) => distToLander(a) - distToLander(b));
    const target = sorted[0];
    const secured = sorted[sorted.length - 1];
    secured.taken = true;
    completeSample(secured);
    target.progress = 0.55;
    state.rover.x = target.x - 84;
    state.rover.y = target.y + 46;
    state.rover.vx = 0; state.rover.vy = 0;
    state.rover.angle = Math.atan2(target.y - state.rover.y, target.x - state.rover.x);
    state.rover.sampling = target;
    state.roverNearSite = target;
    state.rover.battery = 62;
    state.rover.hull = 60;
    state.time = 388;
    if (state.discoveryCard) state.discoveryCard.until = state.time + 3.5;
    state.banner = null;
    // Camera centred on the sampling site (slightly lander-side) so the
    // rover action sits centre-frame, clear of every HUD panel.
    state.cam = {
      x: Math.max(640, Math.min(2600 - 640, target.x - 120)),
      y: Math.max(360, Math.min(1800 - 360, target.y - 30)),
    };
    for (let i = 0; i < 8; i += 1) {
      spawnParticle(state.rover.x - 20 - i * 7, state.rover.y + 14 + Math.sin(i * 1.4) * 5, -40, 18, 0.5, 'rgba(220,200,170,0.8)', 2, 'dust');
    }
    computeEconomy();
    state.shotInfo = { shot: 'rover', samples: state.stats.samplesSecured, data: state.data };
    return;
  }

  if (name === 'results') {
    startSurvey(0, 0);
    for (const planet of [...state.world.planets]) completeScan(planet);
    // Sample three worlds and recover the Star Relic on LUMEN.
    for (const n of ['AURELIA', 'BRAMBLE', 'LUMEN']) {
      const planet = byName(n);
      landfall(planet);
      const site = state.surface.sites[0];
      site.taken = true;
      completeSample(site);
      if (n === 'LUMEN') recoverRelic();
      liftoff();
    }
    state.stormSeconds = 16;
    // checkMissions advances one mission per call (the live loop calls it
    // every step); run it through giant + storm to reach the Grand Survey.
    api.checkMissions(state);
    api.checkMissions(state);
    api.checkMissions(state);
    state.time = 512;
    state.ship.hull = state.maxHullNow;
    state.ship.x = state.world.station.x + 200;
    state.ship.y = state.world.station.y;
    state.cam = { x: state.world.station.x + 120, y: state.world.station.y };
    state.banner = null;
    state.discoveryCard = null;
    dockNow(); // Grand Survey completes on docking with a full chart
    state.shotInfo = { shot: 'results', rank: state.finalRank, data: state.data, samples: state.stats.samplesSecured, relic: state.relicRecovered };
    return;
  }

  // Cover: mid-scan of the ringed giant THESSALY, pirate closing in — with a
  // recovered Star Relic and a rover sample already in the log.
  startSurvey(0, 0);
  completeScan(byName('AURELIA'));
  completeScan(byName('BRAMBLE'));
  completeScan(byName('CINDER'));
  const lumen = byName('LUMEN');
  completeScan(lumen);
  landfall(lumen);
  recoverRelic();
  const lumenSite = state.surface.sites[0];
  lumenSite.taken = true;
  completeSample(lumenSite);
  liftoff();
  completeScan(byName('HALCYON'));

  const giant = byName('THESSALY');
  const ship = state.ship;
  ship.x = giant.x - 520;
  ship.y = giant.y + 120;
  ship.vx = 240;
  ship.vy = -110;
  ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.thrustLevel = 1;
  ship.boosting = false;
  ship.hull = 86;
  ship.fuel = 64;
  state.credits = 486;
  state.time = 42.5;
  state.banner = null;
  if (state.discoveryCard) state.discoveryCard.until = state.time + 3.5;
  state.navTarget = giant;

  giant.scanProgress = 0.62;
  state.scan.target = giant;
  state.scan.nearTarget = giant;

  // Pirate closing in over the giant's shoulder, one bolt in flight.
  const pirate = state.world.pirates[0];
  pirate.x = giant.x + 250;
  pirate.y = giant.y - 160;
  pirate.angle = Math.atan2(ship.y - pirate.y, ship.x - pirate.x);
  pirate.alert = 1;
  state.world.bolts = [{
    x: pirate.x - 160, y: pirate.y + 80, vx: -330, vy: 210, life: 1.2,
  }];

  // Asteroid cluster filling the mid-left of the frame.
  const spots = [[-180, -120], [-240, -40], [-140, -190], [-260, -160]];
  spots.forEach(([dx, dy], i) => {
    const rock = state.world.asteroids[i];
    if (rock) { rock.x = ship.x + dx; rock.y = ship.y + dy; }
  });

  // Keep the storm out of the cover frame; it stars on the map instead.
  for (const storm of state.world.storms) { storm.x = 900; storm.y = 2700; }

  // Data stream + thrust particles, frozen mid-flight.
  for (let i = 0; i < 14; i += 1) {
    const t = i / 14;
    const px = giant.x - 60 + (ship.x - giant.x + 60) * t + Math.sin(i * 2.1) * 16;
    const py = giant.y + 40 + (ship.y - giant.y - 40) * t + Math.cos(i * 1.7) * 16;
    spawnParticle(px, py, -160, 60, 0.8, '#7fe7ff', 2.4, 'data');
  }
  for (let i = 0; i < 10; i += 1) {
    spawnParticle(
      ship.x - 30 - i * 9, ship.y + 8 + Math.sin(i * 1.3) * 5,
      -70, 26, 0.6, '#ffb454', 2.4, 'thrust',
    );
  }

  state.cam = { x: giant.x - 260, y: giant.y - 40 };
  state.screen = 'play';
  computeEconomy();
  state.shotInfo = { shot: 'cover', data: state.data, log: state.log.length, scan: giant.scanProgress, relic: state.relicRecovered };
}
