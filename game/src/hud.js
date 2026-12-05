// Editorial HUD: sector banner + objective + contracts (top-left), 64px
// SURVEY DATA resource figure + Star Relic counter (top-right), hull/fuel/
// speed (bottom-left), the discovery log of what was found (bottom-right),
// sector minimap (top-centre), nav edge arrow, discovery cards, mission
// banners and hazard warnings. Kept to the frame edges so the arena fills
// the middle. drawRoverHUD is the surface counterpart.

import { MISSIONS, PLANET_KINDS, SURFACE, VIEW, WORLD } from './config.js';
import { missionProgress } from './missions.js';
import { contractProgress } from './contracts.js';
import { maxRoverBattery, maxRoverHull, nearLander } from './rover.js';
import { speedOf } from './ship.js';

const KIND_DOT = {
  giant: '#f7c873', ocean: '#6fd3f2', desert: '#f2c98a', ice: '#eaf7ff', volcanic: '#ff7a4d',
  jungle: '#7fe0a0', crystal: '#d9b8ff', derelict: '#c8cfd8', comet: '#aee6ff', anomaly: '#c86bff', terran: '#8fe3c0',
};

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(6,12,26,${alpha})`;
  ctx.strokeStyle = 'rgba(127,200,240,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, back = 'rgba(255,255,255,0.14)') {
  ctx.fillStyle = back;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) { ctx.beginPath(); ctx.roundRect(x, y, fw, h, h / 2); ctx.fill(); }
}

export function fmt(n) { return Math.floor(n).toLocaleString('en-US'); }

function discoveries(state) {
  return state.stats.scansDone + state.stats.samplesSecured
    + (state.relicRecovered ? 1 : 0) + state.stats.salvageTaken;
}

function drawMinimap(ctx, state) {
  const w = 216; const h = 152;
  const x = VIEW.width / 2 - w / 2;
  const y = 12;
  panel(ctx, x, y, w, h, 0.66);
  const sx = (wx) => x + 8 + (wx / WORLD.width) * (w - 16);
  const sy = (wy) => y + 22 + (wy / WORLD.height) * (h - 30);
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 11px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', x + 9, y + 15);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(200,230,250,0.75)';
  ctx.fillText('M — FULL MAP', x + w - 9, y + 15);

  for (const storm of state.world.storms) {
    ctx.fillStyle = 'rgba(170,100,255,0.3)';
    ctx.beginPath();
    ctx.arc(sx(storm.x), sy(storm.y), (storm.r / WORLD.width) * (w - 16), 0, Math.PI * 2);
    ctx.fill();
  }
  // Plotted course to the nav target.
  if (state.navTarget) {
    ctx.strokeStyle = 'rgba(255,217,77,0.65)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sx(state.ship.x), sy(state.ship.y));
    ctx.lineTo(sx(state.navTarget.x), sy(state.navTarget.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const planet of state.world.planets) {
    ctx.fillStyle = planet.surveyed ? '#54e08a' : KIND_DOT[planet.kind];
    ctx.beginPath();
    ctx.arc(sx(planet.x), sy(planet.y), planet.isGiant ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (planet.surveyed) {
      ctx.fillStyle = '#06280f';
      ctx.font = '800 7px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', sx(planet.x), sy(planet.y) + 2.5);
    }
    if (planet.hasRelic && planet.surveyed && !planet.relicTaken) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '800 9px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('◆', sx(planet.x) + 8, sy(planet.y) - 5);
    }
    if (state.navTarget === planet) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx(planet.x), sy(planet.y), 8.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Station star.
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', sx(state.world.station.x), sy(state.world.station.y) + 4);
  // Ship arrow.
  const ship = state.ship;
  ctx.save();
  ctx.translate(sx(ship.x), sy(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath();
  ctx.moveTo(6, 0); ctx.lineTo(-4, -3.6); ctx.lineTo(-4, 3.6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawNavArrow(ctx, state) {
  const target = state.navTarget;
  if (!target) return;
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const sx = VIEW.width / 2 + dx;
  const sy = VIEW.height / 2 + dy;
  if (sx > 30 && sx < VIEW.width - 30 && sy > 30 && sy < VIEW.height - 30) return; // on screen
  const angle = Math.atan2(dy, dx);
  const ex = Math.max(44, Math.min(VIEW.width - 44, sx));
  const ey = Math.max(44, Math.min(VIEW.height - 44, sy));
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-8, -9); ctx.lineTo(-3, 0); ctx.lineTo(-8, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe9a0';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${target.name} · ${Math.max(0, Math.round((dist - target.r) / 10))} km`, ex, ey + 28);
}

function drawDiscoveryCard(ctx, state) {
  const card = state.discoveryCard;
  if (!card || state.time >= card.until) return;
  const remain = card.until - state.time;
  ctx.globalAlpha = Math.min(1, remain / 0.5);
  const w = 470; const h = 86;
  const x = VIEW.width / 2 - w / 2;
  const y = 178;
  ctx.fillStyle = 'rgba(6,14,30,0.92)';
  ctx.strokeStyle = card.source === 'relic' ? '#ffd94d' : '#7fe7ff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = KIND_DOT[card.kind] || '#fff';
  ctx.beginPath(); ctx.arc(x + 34, y + 34, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = card.source === 'relic' ? '#ffd94d' : '#7fe7ff';
  ctx.font = '900 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(card.source === 'relic' ? '◆ RELIC RECOVERED' : card.source === 'sample' ? '▲ SAMPLE SECURED' : '✦ NEW DISCOVERY', x + 58, y + 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(card.name, x + 58, y + 54);
  ctx.fillStyle = 'rgba(200,230,250,0.85)';
  ctx.font = '700 12.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(card.label, x + 58, y + 73);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8f0c0';
  ctx.font = '900 30px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`+${card.data}`, x + w - 16, y + 40);
  ctx.font = '800 12px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('DATA', x + w - 16, y + 56);
  ctx.fillStyle = '#ff9a4d';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`+${card.ore} ORE · +${card.credits}¢`, x + w - 16, y + 74);
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, state) {
  if (!state.banner || state.time >= state.banner.until) return;
  const remain = state.banner.until - state.time;
  ctx.globalAlpha = Math.min(1, remain / 0.5);
  const y = state.discoveryCard && state.time < state.discoveryCard.until ? 276 : 224;
  const accent = state.banner.kind === 'relic' ? '#ffd94d'
    : state.banner.kind === 'contract' ? '#54e08a' : '#ffd94d';
  ctx.fillStyle = 'rgba(6,12,26,0.85)';
  ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - 280, y, 560, 58, 10); ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '900 20px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.banner.text, VIEW.width / 2, y + 26);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.banner.sub, VIEW.width / 2, y + 46);
  ctx.globalAlpha = 1;
}

export function drawHUD(ctx, state) {
  const ship = state.ship;
  const time = state.time;

  // ---- Top-left: sector banner + objective + contracts ----
  panel(ctx, 12, 12, 384, 150);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`VOID CARTOGRAPHER · ${state.shipDef.name}`, 24, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.world.layout.name, 24, 63);
  const mission = MISSIONS[state.missionIndex];
  const progress = missionProgress(state);
  ctx.font = '800 14.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ffd98a';
  const surveyedCount = state.world.planets.filter((p) => p.surveyed).length;
  ctx.fillText(mission ? `OBJECTIVE — ${mission.title}` : 'OBJECTIVE — FREE SURVEY', 24, 86);
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${progress.text}   ·   WORLDS ${surveyedCount}/${state.world.planets.length}`, 24, 104);
  bar(ctx, 24, 110, 360, 5, progress.frac, '#ffd94d');
  // Contracts strip: the nearest contract + count.
  ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
  if (state.contracts.length) {
    const sorted = [...state.contracts].sort((a, b) => {
      const pa = contractProgress(state, a); const pb = contractProgress(state, b);
      return (pb.done / pb.need) - (pa.done / pa.need);
    });
    const top = sorted[0];
    const tp = contractProgress(state, top);
    ctx.fillStyle = '#54e08a';
    ctx.fillText(`CONTRACT — ${top.title}`, 24, 134);
    ctx.fillStyle = 'rgba(200,240,215,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText(`${tp.done}/${tp.need} · ¢${top.reward}`, 384, 134);
    ctx.textAlign = 'left';
    bar(ctx, 24, 140, 360, 4, tp.done / tp.need, '#54e08a');
  }

  // ---- Top-right: the resource figure, editorial 64px + relic counter ----
  panel(ctx, VIEW.width - 322, 12, 310, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('SURVEY DATA', VIEW.width - 26, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(fmt(state.data), VIEW.width - 26, 82);
  ctx.font = '800 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(`¢ ${fmt(state.credits)} CREDITS`, VIEW.width - 26, 104);
  ctx.fillStyle = '#ff9a4d';
  ctx.textAlign = 'left';
  ctx.fillText(`◆ ${fmt(state.ore)} ORE`, VIEW.width - 310, 104);
  ctx.textAlign = 'right';
  // Relic + discoveries line under the panel.
  panel(ctx, VIEW.width - 322, 126, 310, 34, 0.66);
  ctx.font = '800 13.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = state.relicRecovered ? '#ffd94d' : 'rgba(220,230,245,0.75)';
  ctx.fillText(state.relicRecovered ? '◆ STAR RELIC RECOVERED' : '◇ STAR RELIC HIDDEN', VIEW.width - 26, 148);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ee';
  ctx.fillText(`${discoveries(state)} FINDS`, VIEW.width - 310, 148);
  ctx.textAlign = 'right';

  drawMinimap(ctx, state);

  // ---- Bottom-left: hull / fuel / speed ----
  panel(ctx, 12, VIEW.height - 128, 330, 116);
  ctx.textAlign = 'left';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ff9a9a';
  ctx.fillText('HULL', 24, VIEW.height - 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${Math.ceil(ship.hull)} / ${state.maxHullNow}`, 76, VIEW.height - 100);
  bar(ctx, 24, VIEW.height - 92, 306, 10, ship.hull / state.maxHullNow, ship.hull / state.maxHullNow > 0.3 ? '#54e08a' : '#ff5d5d');
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#8ad6ff';
  ctx.fillText('FUEL', 24, VIEW.height - 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${Math.ceil(ship.fuel)} / ${state.maxFuelNow}`, 76, VIEW.height - 66);
  bar(ctx, 24, VIEW.height - 58, 306, 10, ship.fuel / state.maxFuelNow, ship.fuel / state.maxFuelNow > 0.22 ? '#54c8ff' : '#ff9a4d');
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#cfe8f7';
  const speed = speedOf(ship);
  ctx.fillText(`VELOCITY ${(speed / 10).toFixed(1)} km/s${ship.boosting ? ' · BOOST' : ''}`, 24, VIEW.height - 26);
  ctx.fillStyle = ship.pulseTimer > 0 ? 'rgba(200,220,240,0.5)' : '#7fe7ff';
  ctx.fillText(ship.pulseTimer > 0 ? `EMP ${ship.pulseTimer.toFixed(0)}s` : 'EMP READY [F]', 208, VIEW.height - 26);

  // ---- Bottom-right: discovery log — what was found ----
  const logW = 332;
  const logX = VIEW.width - logW - 12;
  const logY = VIEW.height - 178;
  panel(ctx, logX, logY, logW, 166);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('DISCOVERY LOG', logX + 12, logY + 22);
  ctx.fillStyle = 'rgba(200,230,250,0.7)';
  ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${state.log.length} FINDS THIS SURVEY`, logX + 150, logY + 22);
  const recent = state.log.slice(-4).reverse();
  if (recent.length === 0) {
    ctx.fillStyle = '#cfe8f7';
    ctx.font = '700 13.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('No finds yet. Fly to a world and', logX + 12, logY + 52);
    ctx.fillText('hold E to scan it.', logX + 12, logY + 72);
  } else {
    recent.forEach((entry, i) => {
      const y = logY + 48 + i * 30;
      ctx.fillStyle = KIND_DOT[entry.kind] || '#ffffff';
      ctx.beginPath(); ctx.arc(logX + 18, y - 4, 5.5, 0, Math.PI * 2); ctx.fill();
      if (entry.source === 'sample') {
        ctx.fillStyle = '#ffd94d';
        ctx.font = '800 9px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▲', logX + 18, y - 1);
        ctx.textAlign = 'left';
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 14.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(entry.name, logX + 30, y);
      ctx.fillStyle = 'rgba(200,230,250,0.8)';
      ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(entry.label, logX + 30, y + 13);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a8f0c0';
      ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(`+${entry.data} DATA`, logX + logW - 12, y);
      ctx.fillStyle = '#ff9a4d';
      ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(`+${entry.ore} ORE · +${entry.credits}¢`, logX + logW - 12, y + 13);
      ctx.textAlign = 'left';
    });
  }

  drawNavArrow(ctx, state);

  // ---- Context prompts ----
  const stationDist = Math.hypot(ship.x - state.world.station.x, ship.y - state.world.station.y);
  ctx.textAlign = 'center';
  const prompt = (text, color = '#bfe9ff', w = 460) => {
    ctx.fillStyle = 'rgba(6,12,26,0.85)';
    ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - w / 2, VIEW.height - 196, w, 34, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(127,200,240,0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = '800 16px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(text, VIEW.width / 2, VIEW.height - 174);
  };
  if (stationDist < 340) {
    prompt('PRESS E — DOCK AT HOME STATION');
  } else if (state.landNear && !state.scan.target) {
    const p = state.landNear;
    const total = p.surface ? p.surface.sites.length : PLANET_KINDS[p.kind].samples[1];
    const left = total - p.sampledSites.length;
    prompt(left > 0
      ? `L — PLANETFALL ON ${p.name} · ${left} SAMPLE SITES${p.hasRelic && !p.relicTaken ? ' · ◆ RELIC SIGNAL' : ''}`
      : `L — PLANETFALL ON ${p.name} · SURFACE FULLY SAMPLED`, '#ffd98a', 560);
  } else if (state.scan.nearTarget && !state.scan.target) {
    prompt(`HOLD E — SCAN ${state.scan.nearTarget.name}`);
  }

  // ---- Storm warning banner ----
  if (state.inStorm) {
    const pulse = 0.75 + Math.sin(time * 6) * 0.25;
    ctx.fillStyle = `rgba(120,30,160,${0.55 * pulse})`;
    ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - 250, 176, 500, 36, 8); ctx.fill();
    ctx.strokeStyle = '#e0aaff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('☢ RADIATION STORM — HULL DRAINING', VIEW.width / 2, 200);
  }

  drawDiscoveryCard(ctx, state);
  drawBanner(ctx, state);

  // ---- Damage vignette ----
  if (ship.damageFlash > 0) {
    const grad = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.75);
    grad.addColorStop(0, 'rgba(255,40,40,0)');
    grad.addColorStop(1, `rgba(255,40,40,${0.4 * ship.damageFlash})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // ---- Controls hint, quiet in the corner ----
  ctx.fillStyle = 'rgba(190,220,245,0.55)';
  ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD FLY · SHIFT BOOST · E SCAN/DOCK · L PLANETFALL · F EMP · Q NAV · M MAP · C CODEX · P PAUSE', VIEW.width / 2, VIEW.height - 8);
}

export function drawRoverHUD(ctx, state) {
  const rover = state.rover;
  const surface = state.surface;
  const planet = surface.planet;
  const secured = surface.sites.filter((s) => s.taken).length;

  // ---- Top-left: planetfall banner ----
  panel(ctx, 12, 12, 384, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`PLANETFALL · ${state.shipDef.name} ROVER`, 24, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${planet.name} SURFACE`, 24, 63);
  ctx.font = '800 14.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(`SAMPLES ${secured} / ${surface.sites.length}${surface.relic && !surface.relic.taken ? '   ·   ◆ STAR RELIC ON THIS SURFACE' : ''}`, 24, 86);
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${PLANET_KINDS[planet.kind].label} · ${PLANET_KINDS[planet.kind].temp} · HAZARD: ${surface.style.hazardLabel}`, 24, 104);
  bar(ctx, 24, 110, 360, 5, secured / surface.sites.length, '#ffd94d');

  // ---- Top-right: resource figure (same as orbit) ----
  panel(ctx, VIEW.width - 322, 12, 310, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('SURVEY DATA', VIEW.width - 26, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(fmt(state.data), VIEW.width - 26, 82);
  ctx.font = '800 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(`¢ ${fmt(state.credits)} CREDITS`, VIEW.width - 26, 104);
  ctx.fillStyle = '#ff9a4d';
  ctx.textAlign = 'left';
  ctx.fillText(`◆ ${fmt(state.ore)} ORE`, VIEW.width - 310, 104);
  ctx.textAlign = 'right';

  // ---- Surface minimap (top-centre) ----
  const mw = 216; const mh = 152;
  const mx = VIEW.width / 2 - mw / 2; const my = 12;
  panel(ctx, mx, my, mw, mh, 0.66);
  const sx = (wx) => mx + 8 + (wx / SURFACE.width) * (mw - 16);
  const sy = (wy) => my + 22 + (wy / SURFACE.height) * (mh - 30);
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 11px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SURFACE MAP', mx + 9, my + 15);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(200,230,250,0.75)';
  ctx.fillText('M — SECTOR MAP', mx + mw - 9, my + 15);
  for (const hz of surface.hazards) {
    ctx.fillStyle = 'rgba(255,110,60,0.35)';
    ctx.beginPath(); ctx.arc(sx(hz.x), sy(hz.y), (hz.r / SURFACE.width) * (mw - 16), 0, Math.PI * 2); ctx.fill();
  }
  for (const site of surface.sites) {
    ctx.fillStyle = site.taken ? '#54e08a' : '#7fe7ff';
    ctx.beginPath(); ctx.arc(sx(site.x), sy(site.y), 3.6, 0, Math.PI * 2); ctx.fill();
  }
  if (surface.relic && !surface.relic.taken) {
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◆', sx(surface.relic.x), sy(surface.relic.y) + 4);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 10px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▲', sx(surface.lander.x), sy(surface.lander.y) + 3);
  ctx.save();
  ctx.translate(sx(rover.x), sy(rover.y));
  ctx.rotate(rover.angle);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -3.6); ctx.lineTo(-4, 3.6); ctx.closePath(); ctx.fill();
  ctx.restore();

  // ---- Bottom-left: rover battery / hull ----
  panel(ctx, 12, VIEW.height - 128, 330, 116);
  ctx.textAlign = 'left';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('BATTERY', 24, VIEW.height - 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${Math.ceil(rover.battery)} / ${maxRoverBattery(state)}`, 96, VIEW.height - 100);
  bar(ctx, 24, VIEW.height - 92, 306, 10, rover.battery / maxRoverBattery(state), rover.battery / maxRoverBattery(state) > 0.25 ? '#ffd94d' : '#ff5d5d');
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ff9a9a';
  ctx.fillText('ROVER HULL', 24, VIEW.height - 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${Math.ceil(rover.hull)} / ${maxRoverHull()}`, 116, VIEW.height - 66);
  bar(ctx, 24, VIEW.height - 58, 306, 10, rover.hull / maxRoverHull(), rover.hull / maxRoverHull() > 0.3 ? '#54e08a' : '#ff5d5d');
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#cfe8f7';
  const distLander = Math.round(Math.hypot(surface.lander.x - rover.x, surface.lander.y - rover.y) / 10);
  ctx.fillText(`LANDER ${distLander} m · SAMPLES ${secured}/${surface.sites.length}`, 24, VIEW.height - 26);

  // ---- Bottom-right: discovery log ----
  const logW = 332;
  const logX = VIEW.width - logW - 12;
  const logY = VIEW.height - 178;
  panel(ctx, logX, logY, logW, 166);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('DISCOVERY LOG', logX + 12, logY + 22);
  ctx.fillStyle = 'rgba(200,230,250,0.7)';
  ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${state.log.length} FINDS THIS SURVEY`, logX + 150, logY + 22);
  const recent = state.log.slice(-4).reverse();
  if (recent.length === 0) {
    ctx.fillStyle = '#cfe8f7';
    ctx.font = '700 13.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('Drive to a glowing sample site', logX + 12, logY + 52);
    ctx.fillText('and hold E to secure it.', logX + 12, logY + 72);
  } else {
    recent.forEach((entry, i) => {
      const y = logY + 48 + i * 30;
      ctx.fillStyle = KIND_DOT[entry.kind] || '#ffffff';
      ctx.beginPath(); ctx.arc(logX + 18, y - 4, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 14.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(entry.name, logX + 30, y);
      ctx.fillStyle = 'rgba(200,230,250,0.8)';
      ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(entry.label, logX + 30, y + 13);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a8f0c0';
      ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(`+${entry.data} DATA`, logX + logW - 12, y);
      ctx.fillStyle = '#ff9a4d';
      ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(`+${entry.ore} ORE · +${entry.credits}¢`, logX + logW - 12, y + 13);
      ctx.textAlign = 'left';
    });
  }

  // ---- Prompts ----
  ctx.textAlign = 'center';
  const prompt = (text, color = '#bfe9ff', w = 520) => {
    ctx.fillStyle = 'rgba(6,12,26,0.85)';
    ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - w / 2, VIEW.height - 196, w, 34, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(127,200,240,0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = '800 16px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(text, VIEW.width / 2, VIEW.height - 174);
  };
  if (rover.battery <= 0) {
    prompt('BATTERY DEAD — WINCH TOW INCOMING…', '#ff9a9a');
  } else if (nearLander(state)) {
    prompt('HOLD E — LIFTOFF TO ORBIT', '#ffd98a');
  } else if (state.roverNearSite && !rover.sampling) {
    prompt(`HOLD E — SECURE ${state.roverNearSite.name}`);
  } else if (secured >= surface.sites.length && !(surface.relic && !surface.relic.taken)) {
    prompt('SURFACE FULLY SAMPLED — RETURN TO THE LANDER', '#a8f0c0', 560);
  }

  drawDiscoveryCard(ctx, state);
  drawBanner(ctx, state);

  ctx.fillStyle = 'rgba(190,220,245,0.55)';
  ctx.font = '700 11.5px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD DRIVE · E SAMPLE / LIFTOFF · M MAP · C CODEX · P PAUSE', VIEW.width / 2, VIEW.height - 8);
}
