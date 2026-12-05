// PLANETFALL: the MULE rover on a world's surface. Each landable world gets
// a deterministic surface — kind-themed terrain (lava rivers, crystal
// shards, dunes, ice cracks, canopy, shallows, meadows), 3-5 sample sites
// to secure with a held-E sampler, hazard zones that bite, and — on one
// world per sector — the STAR RELIC. Drive back to the lander and press E
// to lift off. Battery and rover hull persist between landings; the dock
// restores both.

import { PLANET_KINDS, SURFACE, VIEW } from './config.js';
import { createRandom } from './random.js';
import { drawShipShape } from './render.js';

// Per-kind surface palette + hazard flavour.
const SURFACE_STYLE = {
  volcanic: { ground: ['#2a1610', '#1c0f0c'], feat: '#ff7a3c', hazard: 'lava', hazardLabel: 'LAVA FLOW' },
  crystal:  { ground: ['#241338', '#170c26'], feat: '#c89aff', hazard: 'shards', hazardLabel: 'SHARD FIELD' },
  desert:   { ground: ['#3a2a16', '#2a1e10'], feat: '#e8b96a', hazard: 'quicksand', hazardLabel: 'SOFT SAND' },
  ice:      { ground: ['#16283e', '#0e1c2e'], feat: '#bfe4ff', hazard: 'cracks', hazardLabel: 'THIN ICE' },
  jungle:   { ground: ['#10280f', '#0a1c0c'], feat: '#5fe08a', hazard: 'spores', hazardLabel: 'SPORE DRIFT' },
  ocean:    { ground: ['#0d2c3e', '#081e2c'], feat: '#54d6f2', hazard: 'shallows', hazardLabel: 'DEEP SHALLOWS' },
  terran:   { ground: ['#1c2e1a', '#12200f'], feat: '#8fe3c0', hazard: 'marsh', hazardLabel: 'MARSH' },
};

function hazardAt(surface, x, y) {
  for (const hz of surface.hazards) {
    if (Math.hypot(x - hz.x, y - hz.y) < hz.r) return hz;
  }
  return null;
}

/** Build (or rebuild) the surface for a planet. Deterministic per planet. */
export function generateSurface(planet) {
  const kind = PLANET_KINDS[planet.kind];
  const rng = createRandom(planet.seed * 131 + 17);
  const W = SURFACE.width; const H = SURFACE.height;
  const lander = { x: 320, y: H / 2 };

  // Sample sites: spread out, never on the lander pad.
  const count = rng.int(kind.samples[0], kind.samples[1]);
  const names = [...kind.sampleNames];
  const sites = [];
  for (let i = 0; i < count; i += 1) {
    let x = 0; let y = 0; let ok = false;
    for (let tries = 0; tries < 60 && !ok; tries += 1) {
      x = rng.range(500, W - 240);
      y = rng.range(200, H - 200);
      ok = sites.every((s) => Math.hypot(s.x - x, s.y - y) > 420)
        && Math.hypot(lander.x - x, lander.y - y) > 480;
    }
    sites.push({
      id: i, x, y,
      name: names[i % names.length],
      taken: planet.sampledSites?.includes(i) ?? false,
      progress: 0,
      seed: rng.int(1, 99999),
    });
  }

  // Hazard pools (lava / shards / soft sand / thin ice / spores / shallows).
  const hazards = [];
  for (let i = 0; i < rng.int(3, 5); i += 1) {
    const x = rng.range(560, W - 260);
    const y = rng.range(220, H - 220);
    if (Math.hypot(lander.x - x, lander.y - y) < 420) continue;
    hazards.push({ x, y, r: rng.range(110, 190), seed: rng.int(1, 9999) });
  }

  // Decorative terrain features (deterministic scatter).
  const decor = Array.from({ length: 150 }, () => ({
    x: rng.range(40, W - 40), y: rng.range(40, H - 40),
    r: rng.range(8, 42), a: rng.range(0, Math.PI * 2), shade: rng.next(),
  }));
  // Lava rivers / ice cracks: winding polylines for volcanic + ice.
  const rivers = [];
  if (planet.kind === 'volcanic' || planet.kind === 'ice') {
    for (let i = 0; i < 3; i += 1) {
      const pts = [];
      let x = rng.range(200, 600); let y = rng.range(150, H - 150);
      for (let s = 0; s < 9; s += 1) {
        pts.push({ x, y });
        x += rng.range(180, 320); y += rng.range(-190, 190);
        y = Math.max(90, Math.min(H - 90, y));
      }
      rivers.push(pts);
    }
  }

  const relic = planet.hasRelic && !planet.relicTaken
    ? { x: rng.range(W * 0.62, W - 320), y: rng.range(260, H - 260), taken: false }
    : null;

  return { planet, lander, sites, hazards, decor, rivers, relic, style: SURFACE_STYLE[planet.kind] };
}

export function maxRoverBattery(state) {
  return Math.round(state.shipDef.roverBattery * (1 + state.upgrades.rover * 0.3));
}
export function maxRoverHull() { return 60; }

export function createRover(state, surface) {
  return {
    x: surface.lander.x + 90, y: surface.lander.y + 30,
    vx: 0, vy: 0, angle: 0,
    battery: state.roverBattery ?? maxRoverBattery(state),
    hull: state.roverHull ?? maxRoverHull(),
    sampling: null, sampleFx: 0, damageFlash: 0, dustTimer: 0,
  };
}

/** Nearest unsecured sample site in sampler range, or null. */
export function sampleTarget(state) {
  const { surface, rover } = state;
  let best = null; let bestDist = Infinity;
  for (const site of surface.sites) {
    if (site.taken) continue;
    const d = Math.hypot(site.x - rover.x, site.y - rover.y);
    if (d <= SURFACE.sampleRange && d < bestDist) { best = site; bestDist = d; }
  }
  return best;
}

export function nearLander(state) {
  const { surface, rover } = state;
  return Math.hypot(surface.lander.x - rover.x, surface.lander.y - rover.y) <= SURFACE.liftoffRange;
}

/**
 * One fixed step of rover driving + sampling. Events out: sampled (site),
 * relic (bool), hazardHit, stranded (battery empty far from lander → tow).
 */
export function stepRover(state, input, dt, events) {
  const rover = state.rover;
  const surface = state.surface;
  const drive = input.thrust();
  const driving = (drive.x !== 0 || drive.y !== 0) && rover.battery > 0;
  const hz = hazardAt(surface, rover.x, rover.y);
  const slow = hz && (surface.planet.kind === 'ocean' || surface.planet.kind === 'terran' || surface.planet.kind === 'desert');

  if (driving) {
    const accel = SURFACE.roverAccel * state.shipDef.roverSpeed * (slow ? SURFACE.hazardSlow : 1);
    rover.vx += drive.x * accel * dt;
    rover.vy += drive.y * accel * dt;
    rover.battery = Math.max(0, rover.battery - SURFACE.batteryDrive * dt);
    events.driving = true;
  } else {
    rover.battery = Math.max(0, rover.battery - SURFACE.batteryIdle * dt);
  }

  const keep = Math.pow(SURFACE.roverDamping, dt);
  rover.vx *= keep; rover.vy *= keep;
  const cap = SURFACE.roverMaxSpeed * state.shipDef.roverSpeed * (slow ? SURFACE.hazardSlow : 1);
  const speed = Math.hypot(rover.vx, rover.vy);
  if (speed > cap) { rover.vx = (rover.vx / speed) * cap; rover.vy = (rover.vy / speed) * cap; }

  rover.x += rover.vx * dt;
  rover.y += rover.vy * dt;
  const m = 46;
  rover.x = Math.max(m, Math.min(SURFACE.width - m, rover.x));
  rover.y = Math.max(m, Math.min(SURFACE.height - m, rover.y));
  if (speed > 18) {
    const target = Math.atan2(rover.vy, rover.vx);
    let diff = target - rover.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    rover.angle += diff * Math.min(1, 7 * dt);
  }

  // Hazards bite (lava/shards/cracks/spores) or bog the wheels (shallows).
  if (hz && !slow) {
    rover.hull = Math.max(0, rover.hull - SURFACE.hazardHullDrain * dt);
    rover.damageFlash = 1;
    events.hazardHit = true;
    if (rover.hull <= 0) events.roverWrecked = true;
  }
  rover.damageFlash = Math.max(0, rover.damageFlash - dt * 2.2);
  rover.sampleFx = Math.max(0, rover.sampleFx - dt);

  // Sampling: hold E/Space/mouse beside a site.
  const near = sampleTarget(state);
  state.roverNearSite = near;
  if (near && input.scanHeld() && rover.battery > 0) {
    rover.sampling = near;
    const speedMult = state.shipDef.sampleSpeed * (1 + state.upgrades.rover * 0.25);
    near.progress += (dt / SURFACE.sampleTime) * speedMult;
    rover.battery = Math.max(0, rover.battery - 0.8 * dt);
    events.sampling = near;
    if (near.progress >= 1) {
      near.taken = true;
      near.progress = 0;
      rover.sampling = null;
      rover.sampleFx = 0.6;
      events.sampled = near;
    }
  } else {
    rover.sampling = null;
    for (const site of surface.sites) {
      if (!site.taken && site.progress > 0) site.progress = Math.max(0, site.progress - dt * 0.15);
    }
  }

  // Relic: drive over it to recover.
  if (surface.relic && !surface.relic.taken
    && Math.hypot(surface.relic.x - rover.x, surface.relic.y - rover.y) < 64) {
    surface.relic.taken = true;
    events.relic = true;
  }

  // Dead battery away from the lander: the ship winches the rover home.
  if (rover.battery <= 0 && !nearLander(state)) {
    rover.strandedTimer = (rover.strandedTimer || 0) + dt;
    if (rover.strandedTimer >= 4) { rover.strandedTimer = 0; events.roverTow = true; }
  } else rover.strandedTimer = 0;

  // Camera follows the rover.
  state.cam.x += (rover.x - state.cam.x) * Math.min(1, dt * 5);
  state.cam.y += (rover.y - state.cam.y) * Math.min(1, dt * 5);
  state.cam.x = Math.max(VIEW.width / 2, Math.min(SURFACE.width - VIEW.width / 2, state.cam.x));
  state.cam.y = Math.max(VIEW.height / 2, Math.min(SURFACE.height - VIEW.height / 2, state.cam.y));
}

function drawGround(ctx, surface, cam) {
  const { style } = surface;
  const grad = ctx.createLinearGradient(0, 0, 0, SURFACE.height);
  grad.addColorStop(0, style.ground[0]);
  grad.addColorStop(1, style.ground[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(cam.x - VIEW.width / 2 - 20, cam.y - VIEW.height / 2 - 20, VIEW.width + 40, VIEW.height + 40);

  const kind = surface.planet.kind;
  // Rivers (lava / ice cracks) glow under everything.
  for (const pts of surface.rivers) {
    ctx.strokeStyle = kind === 'volcanic' ? 'rgba(255,110,40,0.85)' : 'rgba(140,210,255,0.6)';
    ctx.lineWidth = kind === 'volcanic' ? 13 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    if (kind === 'volcanic') {
      ctx.strokeStyle = 'rgba(255,190,90,0.9)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }

  // Hazard pools.
  for (const hz of surface.hazards) {
    const rng = createRandom(hz.seed);
    const g = ctx.createRadialGradient(hz.x, hz.y, hz.r * 0.15, hz.x, hz.y, hz.r);
    if (kind === 'volcanic') { g.addColorStop(0, 'rgba(255,140,50,0.95)'); g.addColorStop(0.7, 'rgba(220,70,20,0.8)'); g.addColorStop(1, 'rgba(120,30,10,0)'); }
    else if (kind === 'ocean') { g.addColorStop(0, 'rgba(20,110,170,0.85)'); g.addColorStop(1, 'rgba(20,110,170,0)'); }
    else if (kind === 'ice') { g.addColorStop(0, 'rgba(190,230,255,0.5)'); g.addColorStop(1, 'rgba(190,230,255,0)'); }
    else { g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
    if (kind === 'crystal') {
      ctx.fillStyle = 'rgba(220,180,255,0.85)';
      for (let i = 0; i < 9; i += 1) {
        const x = hz.x + rng.range(-hz.r * 0.7, hz.r * 0.7);
        const y = hz.y + rng.range(-hz.r * 0.7, hz.r * 0.7);
        const s = rng.range(8, 20);
        ctx.beginPath();
        ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 0.4); ctx.lineTo(x - s * 0.5, y);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '800 12px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${style.hazardLabel}`, hz.x, hz.y - hz.r - 8);
  }

  // Decorative terrain features by kind.
  for (const d of surface.decor) {
    if (Math.abs(d.x - cam.x) > VIEW.width / 2 + 80 || Math.abs(d.y - cam.y) > VIEW.height / 2 + 80) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.a);
    if (kind === 'crystal') {
      ctx.fillStyle = d.shade > 0.5 ? 'rgba(230,205,255,0.8)' : 'rgba(140,90,220,0.7)';
      ctx.beginPath();
      ctx.moveTo(0, -d.r); ctx.lineTo(d.r * 0.45, 0); ctx.lineTo(0, d.r * 0.5); ctx.lineTo(-d.r * 0.45, 0);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'jungle' || kind === 'terran') {
      ctx.fillStyle = d.shade > 0.5 ? 'rgba(40,140,70,0.75)' : 'rgba(90,190,100,0.6)';
      ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,70,30,0.8)';
      ctx.beginPath(); ctx.arc(0, 0, d.r * 0.35, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'ocean') {
      ctx.strokeStyle = 'rgba(140,225,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, d.r, 0.3, Math.PI * 1.2); ctx.stroke();
    } else if (kind === 'desert') {
      ctx.strokeStyle = 'rgba(240,200,130,0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, d.r, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
    } else if (kind === 'volcanic') {
      // Ember patches and cracked basalt.
      ctx.fillStyle = 'rgba(20,10,8,0.55)';
      ctx.beginPath(); ctx.arc(0, 0, d.r * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = d.shade > 0.45 ? 'rgba(255,130,50,0.85)' : 'rgba(255,80,30,0.6)';
      ctx.beginPath(); ctx.arc(d.r * 0.2, -d.r * 0.15, Math.max(2.5, d.r * 0.16), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,110,40,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-d.r * 0.6, d.r * 0.3);
      ctx.lineTo(-d.r * 0.1, d.r * 0.05);
      ctx.lineTo(d.r * 0.5, d.r * 0.35);
      ctx.stroke();
    } else if (kind === 'ice') {
      ctx.strokeStyle = 'rgba(170,220,255,0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-d.r, 0);
      ctx.lineTo(-d.r * 0.3, d.r * 0.25);
      ctx.lineTo(d.r * 0.4, -d.r * 0.15);
      ctx.lineTo(d.r, d.r * 0.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(230,245,255,0.5)';
      ctx.beginPath(); ctx.arc(0, 0, Math.max(2, d.r * 0.12), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.arc(0, 0, d.r * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Surface boundary.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 12]);
  ctx.strokeRect(20, 20, SURFACE.width - 40, SURFACE.height - 40);
  ctx.setLineDash([]);
}

function drawSite(ctx, site, time, isTarget) {
  ctx.save();
  ctx.translate(site.x, site.y);
  const pulse = 0.7 + Math.sin(time * 3 + site.seed) * 0.3;
  if (!site.taken) {
    ctx.strokeStyle = `rgba(127,231,255,${0.75 * pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 34 + Math.sin(time * 3 + site.seed) * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(127,231,255,0.3)';
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
  }
  // The sample itself: a glowing crystal cluster / bloom.
  const rng = createRandom(site.seed);
  for (let i = 0; i < 4; i += 1) {
    const x = rng.range(-14, 14); const y = rng.range(-10, 10);
    const s = rng.range(9, 18);
    ctx.fillStyle = site.taken ? 'rgba(120,130,140,0.6)' : (i % 2 ? '#aef3ff' : '#ffd94d');
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 0.45); ctx.lineTo(x - s * 0.5, y);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = site.taken ? 'rgba(180,230,190,0.9)' : '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 4;
  ctx.fillText(site.taken ? `✓ ${site.name}` : site.name, site.x, site.y - 48);
  ctx.shadowBlur = 0;
  if (site.progress > 0 && !site.taken) {
    ctx.strokeStyle = 'rgba(10,20,36,0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(site.x, site.y, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(site.x, site.y, 44, -Math.PI / 2, -Math.PI / 2 + site.progress * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a0';
    ctx.font = '900 16px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(`SAMPLING ${Math.floor(site.progress * 100)}%`, site.x, site.y - 66);
  }
  if (isTarget && !site.taken) {
    ctx.fillStyle = '#bfe9ff';
    ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('HOLD E — SECURE SAMPLE', site.x, site.y + 62);
  }
}

function drawRelic(ctx, relic, time) {
  ctx.save();
  ctx.translate(relic.x, relic.y);
  const pulse = 0.75 + Math.sin(time * 2.6) * 0.25;
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 90);
  g.addColorStop(0, `rgba(255,217,77,${0.5 * pulse})`);
  g.addColorStop(1, 'rgba(255,217,77,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 90, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(time * 0.6);
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 30 : 13;
    const x = Math.cos(a) * r; const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffe9a0';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 4;
  ctx.fillText('◆ STAR RELIC — DRIVE TO RECOVER', relic.x, relic.y - 52);
  ctx.shadowBlur = 0;
}

export function drawRoverShape(ctx, state, time) {
  const rover = state.rover;
  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.scale(1.3, 1.3);
  // Headlight cone.
  ctx.save();
  ctx.rotate(rover.angle);
  const cone = ctx.createRadialGradient(0, 0, 10, 0, 0, 190);
  cone.addColorStop(0, 'rgba(255,240,190,0.20)');
  cone.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.arc(0, 0, 190, -0.42, 0.42);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.rotate(rover.angle);
  ctx.scale(1.5, 1.5);
  // Six wheels.
  ctx.fillStyle = '#2c3542';
  for (const [wx, wy] of [[-14, -13], [0, -14], [14, -13], [-14, 13], [0, 14], [14, 13]]) {
    ctx.beginPath(); ctx.arc(wx, wy, 5.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8fa3ba';
    ctx.beginPath(); ctx.arc(wx, wy, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c3542';
  }
  // Chassis.
  const grad = ctx.createLinearGradient(0, -12, 0, 12);
  grad.addColorStop(0, '#f4f8fc');
  grad.addColorStop(0.5, '#d7e2ee');
  grad.addColorStop(1, '#9fb2c8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-20, -11, 42, 22, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,70,0.6)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = state.shipDef.accent;
  ctx.fillRect(-20, -3.5, 42, 7);
  // Sample arm + mast camera (the rover's "eye").
  ctx.strokeStyle = '#dfe9f5';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(16, 6); ctx.lineTo(26, 12); ctx.lineTo(30, 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-6, -18); ctx.stroke();
  ctx.fillStyle = '#22314a';
  ctx.beginPath(); ctx.roundRect(-12, -24, 13, 8, 2); ctx.fill();
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath(); ctx.arc(-3.5, -20, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath(); ctx.arc(-2.6, -20.8, 1, 0, Math.PI * 2); ctx.fill();
  // Sample canisters fill as sites are secured.
  const secured = state.surface.sites.filter((s) => s.taken).length;
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i < secured ? '#ffd94d' : 'rgba(40,55,75,0.7)';
    ctx.beginPath(); ctx.arc(-14 + i * 6.4, -6.5, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawSurface(ctx, state) {
  const { surface, cam } = state;
  const time = state.time;
  ctx.save();
  ctx.translate(VIEW.width / 2 - cam.x, VIEW.height / 2 - cam.y);
  drawGround(ctx, surface, cam);

  // The lander: the survey ship parked on its pad.
  const L = surface.lander;
  ctx.fillStyle = 'rgba(10,16,30,0.55)';
  ctx.beginPath(); ctx.ellipse(L.x, L.y + 26, 120, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(127,231,255,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.ellipse(L.x, L.y + 26, 120, 34, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(L.x, L.y);
  drawShipShape(ctx, state.shipDef, -0.35, 2.1, 0, false, time, false);
  ctx.restore();
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.shipDef.name} — LANDER`, L.x, L.y - 66);

  for (const site of surface.sites) drawSite(ctx, site, time, state.roverNearSite === site);
  if (surface.relic && !surface.relic.taken) drawRelic(ctx, surface.relic, time);

  // Dust puffs behind a moving rover.
  const rover = state.rover;
  const speed = Math.hypot(rover.vx, rover.vy);
  if (speed > 60) {
    ctx.fillStyle = 'rgba(220,200,170,0.35)';
    for (let i = 0; i < 4; i += 1) {
      const back = rover.angle + Math.PI;
      const d = 26 + i * 14 + Math.sin(time * 9 + i * 2) * 3;
      ctx.beginPath();
      ctx.arc(rover.x + Math.cos(back) * d, rover.y + Math.sin(back) * d + Math.sin(i * 2.4) * 5, 5 + i * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawRoverShape(ctx, state, time);

  // Sample-secured flash ring.
  if (rover.sampleFx > 0) {
    const frac = 1 - rover.sampleFx / 0.6;
    ctx.strokeStyle = `rgba(255,217,77,${0.9 * (1 - frac)})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(rover.x, rover.y, 30 + frac * 90, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // Damage vignette on the surface too.
  if (rover.damageFlash > 0) {
    const grad = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.75);
    grad.addColorStop(0, 'rgba(255,40,40,0)');
    grad.addColorStop(1, `rgba(255,40,40,${0.38 * rover.damageFlash})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
