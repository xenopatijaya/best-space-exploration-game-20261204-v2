// World rendering: parallax nebula + starfield, large textured planets, the
// home station, asteroids, storms, pirate drones, salvage, bolts, particles,
// the survey ship and the scan signature effect. Everything is drawn in world
// space through the camera; HUD lives in hud.js, screens in ui.js.

import { PLANET_KINDS, VIEW } from './config.js';
import { createRandom } from './random.js';

const KIND_STYLE = {
  giant:    { base: ['#f7c873', '#d98a4b', '#8a4f2d'], glow: 'rgba(247,200,115,0.20)' },
  ocean:    { base: ['#6fd3f2', '#2b7fd4', '#173a7d'], glow: 'rgba(111,211,242,0.22)' },
  desert:   { base: ['#f2c98a', '#d99a55', '#8a5a2b'], glow: 'rgba(242,201,138,0.16)' },
  ice:      { base: ['#eaf7ff', '#a9d4ee', '#5d86b8'], glow: 'rgba(190,230,255,0.22)' },
  volcanic: { base: ['#5a3a34', '#3a2422', '#1c1214'], glow: 'rgba(255,110,60,0.20)' },
  jungle:   { base: ['#7fe0a0', '#2f9e5f', '#14532f'], glow: 'rgba(127,224,160,0.18)' },
  crystal:  { base: ['#d9b8ff', '#8a5fe0', '#3d2470'], glow: 'rgba(200,150,255,0.24)' },
  derelict: { base: ['#c8cfd8', '#7d8794', '#3c434e'], glow: 'rgba(180,200,220,0.14)' },
  comet:    { base: ['#eaf7ff', '#a9d4ee', '#5d86b8'], glow: 'rgba(190,230,255,0.26)' },
  anomaly:  { base: ['#2a1052', '#160a30', '#05030f'], glow: 'rgba(170,90,255,0.30)' },
  terran:   { base: ['#8fe3c0', '#3a9e7d', '#1c5c8a'], glow: 'rgba(143,227,192,0.20)' },
};

let nebulaCache = { key: null, canvas: null };

function buildNebula(tint, seed) {
  const key = `${tint.join('|')}-${seed}`;
  if (nebulaCache.key === key) return nebulaCache.canvas;
  const rng = createRandom(seed * 7919 + 13);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#050914';
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 46; i += 1) {
    const x = rng.range(0, 1024);
    const y = rng.range(0, 1024);
    const r = rng.range(90, 340);
    const color = tint[i % tint.length];
    // Draw each blob at all nine wrap offsets so the tile seams invisibly.
    for (const ox of [-1024, 0, 1024]) {
      for (const oy of [-1024, 0, 1024]) {
        const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grad.addColorStop(0, `${color}55`);
        grad.addColorStop(0.55, `${color}22`);
        grad.addColorStop(1, `${color}00`);
        g.fillStyle = grad;
        g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill();
      }
    }
  }
  nebulaCache = { key, canvas: c };
  return c;
}

function planetFeatures(planet) {
  if (planet._feat) return planet._feat;
  const rng = createRandom(planet.seed);
  const blobs = Array.from({ length: 26 }, () => ({
    x: rng.range(-0.85, 0.85), y: rng.range(-0.85, 0.85),
    r: rng.range(0.1, 0.34), shade: rng.next(),
  }));
  const craters = Array.from({ length: 14 }, () => ({
    x: rng.range(-0.8, 0.8), y: rng.range(-0.8, 0.8), r: rng.range(0.05, 0.16),
  }));
  const bands = Array.from({ length: 7 }, (_, i) => ({
    y: -0.75 + i * 0.25 + rng.range(-0.05, 0.05), h: rng.range(0.1, 0.22), shade: rng.next(),
  }));
  const cracks = Array.from({ length: 9 }, () => ({
    x: rng.range(-0.7, 0.7), y: rng.range(-0.7, 0.7), a: rng.range(0, Math.PI), len: rng.range(0.2, 0.55),
  }));
  planet._feat = { blobs, craters, bands, cracks, spot: { x: rng.range(-0.4, 0.4), y: rng.range(-0.3, 0.3) } };
  return planet._feat;
}

function drawPlanetBody(ctx, planet, time) {
  const style = KIND_STYLE[planet.kind];
  const feat = planetFeatures(planet);
  const r = planet.r;

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.45);
  glow.addColorStop(0, style.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2); ctx.fill();

  if (planet.kind === 'giant') drawRing(ctx, r, true);
  if (planet.kind === 'comet') drawCometTail(ctx, planet, time);
  if (planet.kind === 'derelict') { drawDerelict(ctx, planet, time); return; }
  if (planet.kind === 'anomaly') { drawAnomaly(ctx, planet, time); return; }

  // Base disc with a lit upper-left limb.
  const base = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
  base.addColorStop(0, style.base[0]);
  base.addColorStop(0.55, style.base[1]);
  base.addColorStop(1, style.base[2]);
  ctx.fillStyle = base;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();

  if (planet.kind === 'giant') {
    for (const band of feat.bands) {
      ctx.fillStyle = band.shade > 0.5 ? 'rgba(255,236,200,0.35)' : 'rgba(140,70,30,0.30)';
      ctx.fillRect(-r, band.y * r, r * 2, band.h * r);
    }
    // The great storm spot.
    ctx.fillStyle = 'rgba(255,120,70,0.75)';
    ctx.beginPath();
    ctx.ellipse(feat.spot.x * r, feat.spot.y * r, r * 0.2, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,180,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (planet.kind === 'ocean' || planet.kind === 'terran' || planet.kind === 'jungle') {
    for (const blob of feat.blobs) {
      ctx.fillStyle = planet.kind === 'jungle'
        ? (blob.shade > 0.5 ? 'rgba(20,90,40,0.55)' : 'rgba(90,200,110,0.4)')
        : (blob.shade > 0.45 ? 'rgba(60,160,90,0.75)' : 'rgba(200,170,100,0.55)');
      ctx.beginPath();
      ctx.ellipse(blob.x * r, blob.y * r, blob.r * r, blob.r * r * 0.7, blob.shade * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cloud swirls.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (const blob of feat.blobs.slice(0, 7)) {
      ctx.beginPath();
      ctx.ellipse(blob.x * r * 0.8, blob.y * r * 0.8, blob.r * r * 1.1, blob.r * r * 0.32, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.kind === 'desert' || planet.kind === 'ice' || planet.kind === 'comet') {
    for (const blob of feat.blobs) {
      ctx.fillStyle = planet.kind === 'desert' ? 'rgba(160,100,40,0.3)' : 'rgba(120,170,220,0.28)';
      ctx.beginPath(); ctx.arc(blob.x * r, blob.y * r, blob.r * r, 0, Math.PI * 2); ctx.fill();
    }
    for (const crater of feat.craters) {
      ctx.fillStyle = 'rgba(60,40,20,0.35)';
      ctx.beginPath(); ctx.arc(crater.x * r, crater.y * r, crater.r * r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (planet.kind !== 'desert') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.92, r * 0.55, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, r * 0.94, r * 0.45, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.kind === 'volcanic') {
    ctx.strokeStyle = 'rgba(255,120,40,0.9)';
    ctx.lineWidth = 2.5;
    for (const crack of feat.cracks) {
      ctx.beginPath();
      ctx.moveTo(crack.x * r, crack.y * r);
      ctx.lineTo((crack.x + Math.cos(crack.a) * crack.len) * r, (crack.y + Math.sin(crack.a) * crack.len) * r);
      ctx.stroke();
    }
    for (const blob of feat.blobs.slice(0, 10)) {
      ctx.fillStyle = 'rgba(255,80,30,0.35)';
      ctx.beginPath(); ctx.arc(blob.x * r, blob.y * r, blob.r * r * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (planet.kind === 'crystal') {
    for (const blob of feat.blobs.slice(0, 16)) {
      ctx.fillStyle = blob.shade > 0.5 ? 'rgba(240,220,255,0.5)' : 'rgba(90,40,160,0.45)';
      const x = blob.x * r; const y = blob.y * r; const s = blob.r * r;
      ctx.beginPath();
      ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.7, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.7, y);
      ctx.closePath(); ctx.fill();
    }
  }

  // Terminator: night falls on the lower-right limb.
  const term = ctx.createRadialGradient(r * 0.55, r * 0.6, r * 0.2, r * 0.55, r * 0.6, r * 1.5);
  term.addColorStop(0, 'rgba(2,4,14,0.82)');
  term.addColorStop(0.55, 'rgba(2,4,14,0.45)');
  term.addColorStop(1, 'rgba(2,4,14,0)');
  ctx.fillStyle = term;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Rim light.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, r - 1, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();

  if (planet.kind === 'giant') drawRing(ctx, r, false);
}

function drawRing(ctx, r, back) {
  ctx.save();
  ctx.rotate(-0.32);
  const widths = [1.35, 1.55, 1.78, 2.0];
  const colors = ['rgba(255,230,190,0.75)', 'rgba(230,190,130,0.55)', 'rgba(255,240,210,0.4)', 'rgba(200,160,110,0.3)'];
  widths.forEach((w, i) => {
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * w, r * w * 0.32, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
    ctx.stroke();
  });
  ctx.restore();
}

function drawCometTail(ctx, planet, time) {
  const rng = createRandom(planet.seed + 5);
  const ang = rng.range(0, Math.PI * 2);
  ctx.save();
  ctx.rotate(ang);
  const grad = ctx.createLinearGradient(0, 0, planet.r * 4.2, 0);
  grad.addColorStop(0, 'rgba(190,230,255,0.55)');
  grad.addColorStop(1, 'rgba(190,230,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -planet.r * 0.5);
  ctx.lineTo(planet.r * 4.2, 0);
  ctx.lineTo(0, planet.r * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawDerelict(ctx, planet, time) {
  const r = planet.r;
  ctx.save();
  ctx.rotate(time * 0.03 + planet.seed % 3);
  ctx.strokeStyle = '#aeb9c6';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0.3, Math.PI * 1.45); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.95, Math.PI * 1.6, Math.PI * 2.05); ctx.stroke();
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 4; i += 1) {
    const a = i * (Math.PI / 2) + 0.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  ctx.fillStyle = '#d5dde8';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a6572';
  ctx.beginPath(); ctx.arc(-r * 0.08, -r * 0.08, r * 0.16, 0, Math.PI * 2); ctx.fill();
  // One stubborn blinking beacon on the wreck.
  if (Math.sin(time * 2.4) > 0.2) {
    ctx.fillStyle = '#ff5d5d';
    ctx.beginPath(); ctx.arc(r * 0.95, 0, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Debris shards.
  const rng = createRandom(planet.seed + 9);
  ctx.fillStyle = 'rgba(190,200,215,0.8)';
  for (let i = 0; i < 8; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const d = r * rng.range(1.25, 1.9);
    ctx.save();
    ctx.translate(Math.cos(a) * d, Math.sin(a) * d);
    ctx.rotate(a + time * 0.1);
    ctx.fillRect(-5, -2, 10, 4);
    ctx.restore();
  }
}

function drawAnomaly(ctx, planet, time) {
  const r = planet.r;
  ctx.fillStyle = '#05030f';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeStyle = `rgba(190,110,255,${0.75 - i * 0.15})`;
    ctx.lineWidth = 4 - i * 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.62 + i * 0.16), time * (0.7 + i * 0.25) + i, time * (0.7 + i * 0.25) + i + Math.PI * 1.25);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.57, 0, Math.PI * 2); ctx.stroke();
}

/** The survey ship, drawn nose-right around the origin. Used in world + menu cards. */
export function drawShipShape(ctx, def, angle, scale, thrustLevel, boosting, time, scanning) {
  ctx.save();
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Engine flame: length follows thrust, flickers with time.
  if (thrustLevel > 0.05) {
    const flicker = 0.85 + Math.sin(time * 34) * 0.15;
    const flameLen = (boosting ? 66 : 46) * thrustLevel * flicker;
    const grad = ctx.createLinearGradient(-24, 0, -24 - flameLen, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.25, boosting ? 'rgba(120,220,255,0.9)' : 'rgba(255,190,90,0.9)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-24, -6);
    ctx.lineTo(-24 - flameLen, 0);
    ctx.lineTo(-24, 6);
    ctx.closePath(); ctx.fill();
  }

  const wide = def.id === 'hauler' ? 1.35 : def.id === 'dart' ? 0.78 : 1;
  const long = def.id === 'dart' ? 1.22 : 1;

  // Wings.
  ctx.fillStyle = def.accent;
  ctx.beginPath();
  ctx.moveTo(-6, -8 * wide);
  ctx.lineTo(-26, -26 * wide);
  ctx.lineTo(-30, -14 * wide);
  ctx.lineTo(-16, -4 * wide);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, 8 * wide);
  ctx.lineTo(-26, 26 * wide);
  ctx.lineTo(-30, 14 * wide);
  ctx.lineTo(-16, 4 * wide);
  ctx.closePath(); ctx.fill();

  // Cargo pods on the hauler.
  if (def.id === 'hauler') {
    ctx.fillStyle = '#9fd8b4';
    ctx.fillRect(-22, -20, 20, 9);
    ctx.fillRect(-22, 11, 20, 9);
    ctx.strokeStyle = 'rgba(20,60,35,0.5)';
    ctx.strokeRect(-22, -20, 20, 9);
    ctx.strokeRect(-22, 11, 20, 9);
  }

  // Hull.
  const hullGrad = ctx.createLinearGradient(0, -12 * wide, 0, 12 * wide);
  hullGrad.addColorStop(0, def.hullColor);
  hullGrad.addColorStop(0.5, '#ffffff');
  hullGrad.addColorStop(1, '#b9c4d4');
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(36 * long, 0);
  ctx.lineTo(14, -11 * wide);
  ctx.lineTo(-20, -9 * wide);
  ctx.lineTo(-26, 0);
  ctx.lineTo(-20, 9 * wide);
  ctx.lineTo(14, 11 * wide);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,70,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Panel lines + accent stripe.
  ctx.strokeStyle = 'rgba(30,45,70,0.3)';
  ctx.beginPath(); ctx.moveTo(8, -10 * wide); ctx.lineTo(8, 10 * wide); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12, -9 * wide); ctx.lineTo(-12, 9 * wide); ctx.stroke();
  ctx.fillStyle = def.accent;
  ctx.fillRect(-2, -3, 22, 6);

  // Canopy with a bright eye-like glint — the ship has a face at thumbnail size.
  ctx.fillStyle = def.canopy;
  ctx.beginPath();
  ctx.ellipse(17, 0, 10, 6.5 * wide, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(20, -2, 2.4, 0, Math.PI * 2); ctx.fill();

  // Scanner dish + glow while scanning.
  ctx.strokeStyle = '#dfe9f5';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-6, -8 * wide); ctx.lineTo(-12, -16 * wide); ctx.stroke();
  ctx.fillStyle = scanning ? '#7fe7ff' : '#9fb4cc';
  ctx.beginPath(); ctx.arc(-13, -17 * wide, 3.4, 0, Math.PI * 2); ctx.fill();
  if (scanning) {
    ctx.strokeStyle = 'rgba(127,231,255,0.7)';
    ctx.beginPath(); ctx.arc(-13, -17 * wide, 7 + Math.sin(time * 9) * 2, 0, Math.PI * 2); ctx.stroke();
  }

  // Blinking nav lights.
  const blink = Math.sin(time * 3.4) > 0;
  ctx.fillStyle = blink ? '#ff5d5d' : '#7a2a2a';
  ctx.beginPath(); ctx.arc(-27, -22 * wide, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#54ff9a' : '#1d5c38';
  ctx.beginPath(); ctx.arc(-27, 22 * wide, 2.6, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

/** The home station at the origin (no halo/label), for the dock screen. */
export function drawStationShape(ctx, time, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.rotate(time * 0.05);
  const r = 60;
  ctx.strokeStyle = '#c9d6e6';
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#5f7189';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r - 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    ctx.fillStyle = Math.sin(time * 2 + i * 1.7) > -0.3 ? '#ffd98a' : '#8a7a4a';
    ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#93a7bf';
  ctx.lineWidth = 5;
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke();
  }
  ctx.fillStyle = '#e6eef8';
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(-3, -3, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawStation(ctx, station, time, shipNear) {
  ctx.save();
  ctx.translate(station.x, station.y);
  const r = station.r;
  // Docking halo.
  const halo = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.8);
  halo.addColorStop(0, shipNear ? 'rgba(127,231,255,0.20)' : 'rgba(127,231,255,0.07)');
  halo.addColorStop(1, 'rgba(127,231,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2); ctx.fill();
  if (shipNear) {
    ctx.strokeStyle = 'rgba(127,231,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.35, time * 0.4, time * 0.4 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.rotate(time * 0.05);
  // Outer ring with window lights.
  ctx.strokeStyle = '#c9d6e6';
  ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#5f7189';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r - 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    ctx.fillStyle = Math.sin(time * 2 + i * 1.7) > -0.3 ? '#ffd98a' : '#8a7a4a';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Spokes + hub.
  ctx.strokeStyle = '#93a7bf';
  ctx.lineWidth = 5;
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = '#e6eef8';
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(-4, -4, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#bfe9ff';
  ctx.font = '700 15px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`★ ${station.name} — HOME`, station.x, station.y - r - 34);
}

function drawAsteroid(ctx, rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.rot);
  const grad = ctx.createRadialGradient(-rock.r * 0.3, -rock.r * 0.3, rock.r * 0.1, 0, 0, rock.r * 1.1);
  grad.addColorStop(0, '#b8a58e');
  grad.addColorStop(0.6, '#7d6f5c');
  grad.addColorStop(1, '#453b30');
  ctx.fillStyle = grad;
  ctx.beginPath();
  rock.verts.forEach((v, i) => {
    const x = Math.cos(v.a) * v.d;
    const y = Math.sin(v.a) * v.d;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(40,30,20,0.45)';
  for (const c of rock.craters) {
    ctx.beginPath();
    ctx.arc(c.dx * rock.r, c.dy * rock.r, c.r * rock.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPirate(ctx, pirate, time) {
  ctx.save();
  ctx.translate(pirate.x, pirate.y);
  ctx.rotate(pirate.angle);
  if (pirate.stun > 0) ctx.globalAlpha = 0.75;
  // Angular red drone with a single glaring eye.
  ctx.fillStyle = '#c73a4a';
  ctx.beginPath();
  ctx.moveTo(22, 0); ctx.lineTo(2, -13); ctx.lineTo(-16, -9); ctx.lineTo(-12, 0); ctx.lineTo(-16, 9); ctx.lineTo(2, 13);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,5,10,0.6)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#5c1420';
  ctx.fillRect(-16, -14, 8, 6);
  ctx.fillRect(-16, 8, 8, 6);
  ctx.fillStyle = pirate.stun > 0 ? '#8a8a8a' : '#ffe14d';
  ctx.beginPath(); ctx.arc(9, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(11, 0, 2.2, 0, Math.PI * 2); ctx.fill();
  if (pirate.alert > 0.3 && pirate.stun <= 0) {
    ctx.fillStyle = `rgba(255,80,80,${0.5 + Math.sin(time * 8) * 0.3})`;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (pirate.stun > 0) {
    ctx.strokeStyle = 'rgba(127,231,255,0.8)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(0, 0, 16 + i * 5, time * 6 + i * 2, time * 6 + i * 2 + 1.6);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (pirate.alert > 0.3 && pirate.stun <= 0) {
    ctx.fillStyle = '#ff7a7a';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ PIRATE', pirate.x, pirate.y - 30);
  }
}

function drawStorm(ctx, storm, time) {
  ctx.save();
  ctx.translate(storm.x, storm.y);
  const grad = ctx.createRadialGradient(0, 0, storm.r * 0.1, 0, 0, storm.r);
  grad.addColorStop(0, 'rgba(150,80,255,0.20)');
  grad.addColorStop(0.75, 'rgba(120,60,230,0.13)');
  grad.addColorStop(1, 'rgba(120,60,230,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, storm.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(200,150,255,0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 10]);
  ctx.beginPath(); ctx.arc(0, 0, storm.r * 0.97, storm.phase, storm.phase + Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Swirl arcs + lightning motes.
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = `rgba(220,180,255,${0.35 - i * 0.08})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, storm.r * (0.35 + i * 0.2), storm.phase * (1 + i * 0.3) + i * 2, storm.phase * (1 + i * 0.3) + i * 2 + 2.2);
    ctx.stroke();
  }
  const rng = createRandom(Math.floor(storm.x) + Math.floor(time * 6));
  ctx.fillStyle = 'rgba(255,240,180,0.9)';
  for (let i = 0; i < 5; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(0, storm.r * 0.8);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(230,200,255,0.95)';
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('☢ RADIATION STORM', 0, -storm.r - 10);
  ctx.restore();
}

function drawSalvage(ctx, crate, time) {
  const bobY = Math.sin(crate.bob) * 4;
  ctx.save();
  ctx.translate(crate.x, crate.y + bobY);
  const colors = { credits: '#ffd94d', ore: '#ff9a4d', fuel: '#54d6ff' };
  const labels = { credits: '¢', ore: '◆', fuel: 'F' };
  ctx.fillStyle = 'rgba(10,16,30,0.85)';
  ctx.strokeStyle = colors[crate.kind];
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(-13, -13, 26, 26);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = colors[crate.kind];
  ctx.font = '800 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labels[crate.kind], 0, 1);
  ctx.restore();
}

function drawScanEffect(ctx, state) {
  const ship = state.ship;
  const target = state.scan.target;
  if (!target) return;
  const progress = target.scanProgress;
  const time = state.time;
  // Expanding rings travelling from ship to planet.
  for (let i = 0; i < 3; i += 1) {
    const phase = (time * 0.9 + i / 3) % 1;
    const x = ship.x + (target.x - ship.x) * phase;
    const y = ship.y + (target.y - ship.y) * phase;
    const r = 14 + phase * (target.r * 0.9);
    ctx.strokeStyle = `rgba(127,231,255,${0.75 * (1 - phase) + 0.15})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  // Beam line.
  ctx.strokeStyle = 'rgba(127,231,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Progress arc around the ship + percentage.
  ctx.strokeStyle = 'rgba(20,40,60,0.8)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(ship.x, ship.y, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#7fe7ff';
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, 52, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d9f7ff';
  ctx.font = '800 19px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${Math.floor(progress * 100)}%`, ship.x, ship.y - 66);
  ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#9fd8ee';
  ctx.fillText(target.name, ship.x, ship.y + 76);
}

function drawPlanetLabel(ctx, state, planet) {
  const ship = state.ship;
  const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
  const km = Math.max(0, Math.round((dist - planet.r) / 10));
  const y = planet.y - planet.r - 16;
  ctx.textAlign = 'center';
  ctx.font = '800 17px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = planet.surveyed ? '#a8f0c0' : '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 5;
  ctx.fillText(planet.name, planet.x, y);
  ctx.font = '700 12.5px "Arial Narrow", Arial, sans-serif';
  if (planet.surveyed) {
    const kind = PLANET_KINDS[planet.kind];
    ctx.fillStyle = '#a8f0c0';
    ctx.fillText(`✓ SURVEYED · ${kind.label}`, planet.x, y + 16);
    ctx.fillStyle = 'rgba(200,240,215,0.85)';
    ctx.fillText(`${kind.temp} · HABITABILITY ${kind.hab}`, planet.x, y + 31);
    if (kind.landable) {
      const total = planet.surface ? planet.surface.sites.length : kind.samples[1];
      const done = planet.sampledSites.length;
      ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillStyle = done >= total ? '#a8f0c0' : '#ffd98a';
      ctx.fillText(done >= total ? `▲ SAMPLES ${done}/${total} SECURED` : `▲ LANDABLE — L · SAMPLES ${done}/${total}`, planet.x, y + 46);
      if (planet.hasRelic && !planet.relicTaken) {
        ctx.fillStyle = '#ffd94d';
        ctx.fillText('◆ RELIC SIGNAL ON SURFACE', planet.x, y - 18);
      }
    }
  } else {
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(`◆ UNSURVEYED · ${km} km`, planet.x, y + 16);
  }
  ctx.shadowBlur = 0;
  // Nav target brackets.
  if (state.navTarget === planet) {
    const s = planet.r + 18;
    const c = 18;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(planet.x + sx * s, planet.y + sy * s - sy * c);
      ctx.lineTo(planet.x + sx * s, planet.y + sy * s);
      ctx.lineTo(planet.x + sx * s - sx * c, planet.y + sy * s);
      ctx.stroke();
    }
  }
}

export function drawWorld(ctx, state) {
  const cam = state.cam;
  const time = state.time;
  const world = state.world;

  // Nebula (parallax 0.12, tiled).
  const nebula = buildNebula(world.layout.tint, state.sectorIndex + 1);
  const tile = 1024;
  const ox = -((cam.x * 0.12) % tile);
  const oy = -((cam.y * 0.12) % tile);
  for (let x = ox - tile; x < VIEW.width + tile; x += tile) {
    for (let y = oy - tile; y < VIEW.height + tile; y += tile) {
      ctx.drawImage(nebula, x, y);
    }
  }

  // A soft diagonal galaxy band in screen space (parallax 0.12) so no corner
  // of the frame is empty and no tile seam can show.
  ctx.save();
  ctx.translate(VIEW.width / 2 - (cam.x * 0.12) % 900, VIEW.height / 2 - (cam.y * 0.12) % 900);
  ctx.rotate(-0.5);
  const band = ctx.createLinearGradient(0, -190, 0, 190);
  band.addColorStop(0, 'rgba(200,220,255,0)');
  band.addColorStop(0.5, 'rgba(200,220,255,0.09)');
  band.addColorStop(1, 'rgba(200,220,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(-1600, -190, 3200, 380);
  ctx.restore();

  // Star layers.
  const parallaxes = [0.25, 0.5, 0.82];
  world.stars.forEach((layer, li) => {
    const p = parallaxes[li];
    ctx.fillStyle = li === 2 ? '#ffffff' : 'rgba(200,220,255,0.8)';
    for (const star of layer) {
      const sx = ((star.x * 1600 - cam.x * p) % 1600 + 1600) % 1600 - 160;
      const sy = ((star.y * 1000 - cam.y * p) % 1000 + 1000) % 1000 - 140;
      const tw = 0.65 + Math.sin(time * 2 + star.tw) * 0.35;
      ctx.globalAlpha = tw;
      ctx.fillStyle = star.warm ? '#ffd9a0' : (li === 2 ? '#ffffff' : 'rgba(200,220,255,0.85)');
      ctx.beginPath(); ctx.arc(sx, sy, star.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });

  ctx.save();
  ctx.translate(VIEW.width / 2 - cam.x, VIEW.height / 2 - cam.y);

  const viewL = cam.x - VIEW.width / 2 - 320;
  const viewR = cam.x + VIEW.width / 2 + 320;
  const viewT = cam.y - VIEW.height / 2 - 320;
  const viewB = cam.y + VIEW.height / 2 + 320;
  const onScreen = (x, y, m = 0) => x > viewL - m && x < viewR + m && y > viewT - m && y < viewB + m;

  for (const storm of world.storms) if (onScreen(storm.x, storm.y, storm.r)) drawStorm(ctx, storm, time);

  for (const planet of world.planets) {
    if (!onScreen(planet.x, planet.y, planet.r * 2.2)) continue;
    ctx.save();
    ctx.translate(planet.x, planet.y);
    drawPlanetBody(ctx, planet, time);
    ctx.restore();
    drawPlanetLabel(ctx, state, planet);
  }

  if (onScreen(world.station.x, world.station.y, 300)) {
    const near = Math.hypot(state.ship.x - world.station.x, state.ship.y - world.station.y) < 340;
    drawStation(ctx, world.station, time, near);
  }

  for (const rock of world.asteroids) if (onScreen(rock.x, rock.y, 80)) drawAsteroid(ctx, rock);
  for (const crate of world.salvage) if (!crate.taken && onScreen(crate.x, crate.y, 60)) drawSalvage(ctx, crate, time);

  // Bolts.
  for (const bolt of world.bolts) {
    ctx.strokeStyle = '#ff5dd2';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(bolt.x - bolt.vx * 0.03, bolt.y - bolt.vy * 0.03);
    ctx.lineTo(bolt.x, bolt.y);
    ctx.stroke();
    ctx.fillStyle = '#ffd7f4';
    ctx.beginPath(); ctx.arc(bolt.x, bolt.y, 2.6, 0, Math.PI * 2); ctx.fill();
  }

  for (const pirate of world.pirates) if (onScreen(pirate.x, pirate.y, 90)) drawPirate(ctx, pirate, time);

  drawScanEffect(ctx, state);

  // Particles.
  for (const p of state.particles) {
    const frac = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = frac;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'burst' ? frac : 1), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // EMP pulse ring.
  if (state.ship.pulseFx > 0) {
    const frac = 1 - state.ship.pulseFx / 0.55;
    ctx.strokeStyle = `rgba(127,231,255,${0.85 * (1 - frac)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(state.ship.x, state.ship.y, 40 + frac * 300, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Speed streaks behind a fast ship: motion readable in a still frame.
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 220) {
    ctx.strokeStyle = 'rgba(200,230,255,0.35)';
    ctx.lineWidth = 2;
    const back = Math.atan2(ship.vy, ship.vx);
    for (let i = -2; i <= 2; i += 1) {
      const off = i * 13;
      const px = ship.x + Math.cos(back + Math.PI / 2) * off;
      const py = ship.y + Math.sin(back + Math.PI / 2) * off;
      const len = (speed - 200) * 0.22 * (1 - Math.abs(i) * 0.16);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - Math.cos(back) * len, py - Math.sin(back) * len);
      ctx.stroke();
    }
  }

  // The ship itself (blink while invulnerable after a hit).
  const blinkOff = ship.invuln > 0.12 && Math.floor(time * 14) % 2 === 0;
  if (!blinkOff) {
    ctx.save();
    ctx.translate(ship.x, ship.y);
    drawShipShape(ctx, state.shipDef, ship.angle, 1.55, ship.thrustLevel, ship.boosting, time, Boolean(state.scan.target));
    ctx.restore();
  }

  ctx.restore();
}
