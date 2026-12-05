// Screens: title menu (ship + sector select showing scope), station dock /
// upgrade bay + contracts board, full sector map with route planner, sector
// event cards, discovery codex, pause, Grand Survey victory and wreck.
// Each draw function records clickable regions into `regions` for main.js.

import { FLIGHT, MISSIONS, PLANET_KINDS, ROVER_REPAIR_COST, SECTORS, SHIPS, UPGRADES, VIEW, WORLD } from './config.js';
import { fmt } from './hud.js';
import { contractProgress } from './contracts.js';
import { maxRoverBattery, maxRoverHull } from './rover.js';
import { drawShipShape, drawStationShape } from './render.js';
// drawStationShape(ctx, time, scale) — station at the origin, for the dock.

const KIND_DOT = {
  giant: '#f7c873', ocean: '#6fd3f2', desert: '#f2c98a', ice: '#eaf7ff', volcanic: '#ff7a4d',
  jungle: '#7fe0a0', crystal: '#d9b8ff', derelict: '#c8cfd8', comet: '#aee6ff', anomaly: '#c86bff', terran: '#8fe3c0',
};

function panel(ctx, x, y, w, h, alpha = 0.88) {
  ctx.fillStyle = `rgba(6,12,26,${alpha})`;
  ctx.strokeStyle = 'rgba(127,200,240,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function button(ctx, regions, x, y, w, h, label, id, opts = {}) {
  ctx.fillStyle = opts.disabled ? 'rgba(60,70,90,0.5)' : (opts.color || 'rgba(20,60,110,0.9)');
  ctx.strokeStyle = opts.disabled ? 'rgba(140,150,170,0.4)' : (opts.border || '#7fe7ff');
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = opts.disabled ? 'rgba(190,200,215,0.55)' : '#ffffff';
  ctx.font = `900 ${opts.fontSize || 17}px "Arial Narrow", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  if (!opts.disabled) regions.push({ x, y, w, h, id });
}

function pips(ctx, x, y, value, max, color) {
  for (let i = 0; i < max; i += 1) {
    ctx.fillStyle = i < value ? color : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(x + i * 16, y, 12, 8, 2);
    ctx.fill();
  }
}

function drawShipCard(ctx, state, regions, ship, index, x, y, w, h) {
  const selected = state.ui.shipIndex === index;
  panel(ctx, x, y, w, h, selected ? 0.95 : 0.8);
  if (selected) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  }
  regions.push({ x, y, w, h, id: `ship:${index}` });
  ctx.save();
  ctx.translate(x + w / 2, y + 50);
  drawShipShape(ctx, ship, -0.3, 2.3, 0.7, false, state.time, false);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(ship.name, x + w / 2, y + 104);
  ctx.fillStyle = ship.accent;
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(ship.role, x + w / 2, y + 124);
  const bars = [
    ['SPEED', ship.bars.SPEED, '#7fe7ff'], ['HULL', ship.bars.HULL, '#54e08a'],
    ['SCAN', ship.bars.SCAN, '#ffd94d'], ['ROVER', ship.bars.ROVER, '#d9b8ff'],
  ];
  bars.forEach(([label, value, color], i) => {
    const by = y + 138 + i * 20;
    ctx.fillStyle = '#cfe8f7';
    ctx.font = '800 12px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 18, by + 8);
    pips(ctx, x + 82, by, value, 5, color);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(200,230,250,0.85)';
  ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`HULL ${ship.hull} · FUEL ${ship.fuel} · ROVER ${ship.roverBattery}`, x + w / 2, y + h - 14);
}

function drawSectorCard(ctx, state, regions, sector, index, x, y, w, h) {
  const selected = state.ui.sectorIndex === index;
  panel(ctx, x, y, w, h, selected ? 0.95 : 0.8);
  if (selected) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  }
  regions.push({ x, y, w, h, id: `sector:${index}` });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(sector.name, x + 16, y + 30);
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${sector.planets.length} WORLDS · ${sector.storms} STORM${sector.storms > 1 ? 'S' : ''} · ${sector.pirates} PIRATE DRONES`, x + 16, y + 50);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('◆ A STAR RELIC IS HIDDEN HERE', x + 16, y + 66);
  // Mini constellation of the sector's worlds.
  sector.planets.forEach((p) => {
    const mx = x + 16 + (p.x / WORLD.width) * (w - 32);
    const my = y + 74 + (p.y / WORLD.height) * 20;
    ctx.fillStyle = KIND_DOT[p.kind];
    ctx.beginPath(); ctx.arc(mx, my, p.kind === 'giant' ? 4.6 : 3.2, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(sector.tag, x + 16, y + h - 12);
}

export function drawMenu(ctx, state, regions) {
  ctx.fillStyle = 'rgba(3,6,16,0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('★  A SURVEY OF WORLDS  ★', VIEW.width / 2, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px "Arial Narrow", Arial, sans-serif';
  ctx.shadowColor = 'rgba(127,231,255,0.7)';
  ctx.shadowBlur = 22;
  ctx.fillText('VOID CARTOGRAPHER', VIEW.width / 2, 102);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '700 18px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('Fly. Scan. Land. Sample. Recover the Star Relic. Complete the Grand Survey.', VIEW.width / 2, 130);
  ctx.font = '800 14.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('6 MISSIONS · 33 WORLDS · ROVER PLANETFALL · 3 STAR RELICS · CONTRACTS · 90+ DISCOVERIES', VIEW.width / 2, 154);

  if (state.best) {
    ctx.fillStyle = '#a8f0c0';
    ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(`BEST SURVEY — ${fmt(state.best.data)} DATA · ${state.best.rank} (${state.best.sector})`, VIEW.width / 2, 176);
  }

  const cardW = 268; const cardH = 252;
  const startX = VIEW.width / 2 - (cardW * 3 + 28 * 2) / 2;
  SHIPS.forEach((ship, i) => {
    drawShipCard(ctx, state, regions, ship, i, startX + i * (cardW + 28), 186, cardW, cardH);
  });

  const secW = 268; const secH = 118;
  SECTORS.forEach((sector, i) => {
    drawSectorCard(ctx, state, regions, sector, i, startX + i * (secW + 28), 450, secW, secH);
  });

  button(ctx, regions, VIEW.width / 2 - 150, 578, 300, 46, '▶  LAUNCH SURVEY', 'launch', { color: 'rgba(30,110,60,0.95)', border: '#54e08a', fontSize: 21 });

  panel(ctx, 28, 632, 392, 80, 0.82);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('HOW TO SURVEY', 44, 654);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 13.5px "Arial Narrow", Arial, sans-serif';
  const rows = [
    'WASD fly (thrust + drift) · SHIFT boost · E scan / dock',
    'L land the rover · E sample / liftoff · F EMP pulse',
    'Q nav · M map + route planner · C codex · P pause',
  ];
  rows.forEach((row, i) => ctx.fillText(row, 44, 674 + i * 15));

  panel(ctx, VIEW.width - 420, 632, 392, 80, 0.82);
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('THE GRAND SURVEY — 6 MISSIONS', VIEW.width - 404, 654);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 12.5px "Arial Narrow", Arial, sans-serif';
  MISSIONS.forEach((mission, i) => {
    const col = Math.floor(i / 3);
    const row = i % 3;
    ctx.fillText(`${i + 1}. ${mission.title}`, VIEW.width - 404 + col * 198, 674 + row * 15);
  });
}

export function drawDock(ctx, state, regions) {
  ctx.fillStyle = 'rgba(3,6,16,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 150, 56, VIEW.width - 300, VIEW.height - 112, 0.94);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff';
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('HOME STATION · UPGRADE BAY', 186, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.world.station.name, 186, 134);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 26px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`¢ ${fmt(state.credits)}`, VIEW.width - 186, 110);
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${fmt(state.data)} DATA · ${fmt(state.ore)} ORE`, VIEW.width - 186, 134);
  ctx.textAlign = 'left';

  ctx.save();
  ctx.translate(300, 205);
  drawStationShape(ctx, state.time, 1.1);
  ctx.restore();
  ctx.save();
  ctx.translate(300, 318);
  drawShipShape(ctx, state.shipDef, 0.15, 2.4, 0, false, state.time, false);
  ctx.restore();

  const ship = state.ship;
  ctx.font = '800 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = '#ff9a9a';
  ctx.fillText(`HULL ${Math.ceil(ship.hull)} / ${state.maxHullNow}`, 200, 398);
  ctx.fillStyle = '#8ad6ff';
  ctx.fillText(`FUEL ${Math.ceil(ship.fuel)} / ${state.maxFuelNow}`, 200, 422);
  const roverHull = state.roverHull ?? maxRoverHull();
  const roverBattery = state.roverBattery ?? maxRoverBattery(state);
  ctx.fillStyle = '#d9b8ff';
  ctx.fillText(`ROVER ${Math.ceil(roverHull)} HULL · ${Math.ceil(roverBattery)} BATTERY`, 200, 446);

  button(ctx, regions, 200, 462, 190, 42, `REPAIR ¢${state.economy.repairCost}`, 'repair', {
    disabled: ship.hull >= state.maxHullNow || state.credits < state.economy.repairCost, fontSize: 15,
  });
  button(ctx, regions, 200, 512, 190, 42, `REFUEL ¢${state.economy.refuelCost}`, 'refuel', {
    disabled: ship.fuel >= state.maxFuelNow || state.credits < state.economy.refuelCost, fontSize: 15,
  });
  button(ctx, regions, 200, 562, 190, 42, `ROVER SVC ¢${ROVER_REPAIR_COST}`, 'rover-service', {
    disabled: (roverHull >= maxRoverHull() && roverBattery >= maxRoverBattery(state)) || state.credits < ROVER_REPAIR_COST, fontSize: 15,
  });

  // Upgrade rows (six tracks).
  ctx.textAlign = 'left'; // button() leaves textAlign centred
  const ux = 430;
  UPGRADES.forEach((up, i) => {
    ctx.textAlign = 'left'; // each row's button re-centres textAlign
    const y = 152 + i * 58;
    const tier = state.upgrades[up.id];
    ctx.fillStyle = 'rgba(16,34,64,0.85)';
    ctx.strokeStyle = 'rgba(127,200,240,0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(ux, y, 660, 54, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(up.name, ux + 14, y + 24);
    pips(ctx, ux + 14, y + 33, tier, 3, '#ffd94d');
    ctx.fillStyle = 'rgba(200,230,250,0.85)';
    ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(tier >= 3 ? 'MAX TIER' : up.desc, ux + 90, y + 44);
    if (tier < 3) {
      const cost = up.costs[tier];
      button(ctx, regions, ux + 528, y + 8, 118, 38, `¢ ${cost}`, `upgrade:${up.id}`, {
        disabled: state.credits < cost, fontSize: 16,
      });
    } else {
      ctx.fillStyle = '#54e08a';
      ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('MAX', ux + 646, y + 32);
      ctx.textAlign = 'left';
    }
  });

  // Contracts board.
  ctx.textAlign = 'left';
  const cy = 152 + UPGRADES.length * 58 + 4;
  ctx.fillStyle = '#54e08a';
  ctx.font = '900 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('GUILD CONTRACTS', ux, cy + 14);
  state.contracts.forEach((contract, i) => {
    const y = cy + 22 + i * 30;
    const p = contractProgress(state, contract);
    ctx.fillStyle = 'rgba(200,240,215,0.9)';
    ctx.font = '700 13.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(contract.title, ux, y + 12);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(ux + 380, y, 170, 8, 4); ctx.fill();
    ctx.fillStyle = '#54e08a';
    const fw = Math.min(1, p.done / p.need) * 170;
    if (fw > 2) { ctx.beginPath(); ctx.roundRect(ux + 380, y, fw, 8, 4); ctx.fill(); }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 13.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(`${p.done}/${p.need} · ¢${contract.reward}`, ux + 660, y + 12);
    ctx.textAlign = 'left';
  });

  button(ctx, regions, VIEW.width / 2 - 130, VIEW.height - 102, 260, 42, 'UNDOCK — BACK TO SURVEY', 'undock', {
    color: 'rgba(30,110,60,0.95)', border: '#54e08a', fontSize: 17,
  });
}

export function drawMap(ctx, state, regions) {
  ctx.fillStyle = 'rgba(3,6,16,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 90, 60, VIEW.width - 180, VIEW.height - 120, 0.94);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff';
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('SECTOR CHART · ROUTE PLANNER', 126, 102);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.world.layout.name, 126, 138);

  const surveyed = state.world.planets.filter((p) => p.surveyed).length;
  const total = state.world.planets.length;
  const pct = Math.round((surveyed / total) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8f0c0';
  ctx.font = '900 40px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${pct}%`, VIEW.width - 126, 136);
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`CHARTED · ${surveyed}/${total} WORLDS`, VIEW.width - 126, 156);
  ctx.textAlign = 'left';

  const mx = 150; const my = 168;
  const mw = VIEW.width - 480; const mh = 430;
  const sx = (wx) => mx + (wx / WORLD.width) * mw;
  const sy = (wy) => my + (wy / WORLD.height) * mh;
  ctx.fillStyle = 'rgba(10,24,52,0.9)';
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(127,200,240,0.25)';
  ctx.stroke();
  // Grid.
  ctx.strokeStyle = 'rgba(127,200,240,0.1)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) {
    ctx.beginPath(); ctx.moveTo(mx + (mw / 6) * i, my); ctx.lineTo(mx + (mw / 6) * i, my + mh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx, my + (mh / 6) * i); ctx.lineTo(mx + mw, my + (mh / 6) * i); ctx.stroke();
  }
  for (const storm of state.world.storms) {
    ctx.fillStyle = 'rgba(170,100,255,0.28)';
    ctx.beginPath(); ctx.arc(sx(storm.x), sy(storm.y), (storm.r / WORLD.width) * mw, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0aaff';
    ctx.font = '800 11px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STORM', sx(storm.x), sy(storm.y) + 3);
  }
  // Plotted course with waypoints.
  const target = state.navTarget;
  if (target) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(sx(state.ship.x), sy(state.ship.y));
    ctx.lineTo(sx(target.x), sy(target.y));
    ctx.stroke();
    ctx.setLineDash([]);
    const midX = (sx(state.ship.x) + sx(target.x)) / 2;
    const midY = (sy(state.ship.y) + sy(target.y)) / 2;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(midX, midY, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const planet of state.world.planets) {
    const px = sx(planet.x); const py = sy(planet.y);
    const pr = Math.max(6, planet.r * 0.22);
    ctx.fillStyle = planet.surveyed ? '#54e08a' : KIND_DOT[planet.kind];
    ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (target === planet) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(px, py, pr + 6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = planet.surveyed ? '#a8f0c0' : '#ffffff';
    ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name, px, py - pr - 6);
    ctx.font = '700 10.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillStyle = 'rgba(200,230,250,0.85)';
    let sub = PLANET_KINDS[planet.kind].label;
    if (planet.surveyed && PLANET_KINDS[planet.kind].landable) {
      const totalSites = planet.surface ? planet.surface.sites.length : PLANET_KINDS[planet.kind].samples[1];
      sub = `▲ SAMPLES ${planet.sampledSites.length}/${totalSites}`;
    }
    ctx.fillText(sub, px, py + pr + 14);
    if (planet.hasRelic && planet.surveyed && !planet.relicTaken) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '800 11px "Arial Narrow", Arial, sans-serif';
      ctx.fillText('◆ RELIC SIGNAL', px, py + pr + 27);
    }
    regions.push({ x: px - 26, y: py - 26, w: 52, h: 52, id: `nav:${planet.id}` });
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', sx(state.world.station.x), sy(state.world.station.y) + 5);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('HOME', sx(state.world.station.x), sy(state.world.station.y) + 22);
  ctx.save();
  ctx.translate(sx(state.ship.x), sy(state.ship.y));
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -5.5); ctx.lineTo(-6, 5.5); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Route planner panel.
  const rx = mx + mw + 22;
  const rw = VIEW.width - rx - 126;
  panel(ctx, rx, my, rw, mh, 0.85);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 16px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('ROUTE PLANNER', rx + 16, my + 30);
  if (target) {
    const dist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
    const km = Math.round(dist / 10);
    const cruise = FLIGHT.maxSpeed * state.shipDef.maxSpeed * (1 + state.upgrades.engine * 0.12);
    const eta = Math.round(dist / (cruise * 0.72));
    const fuelEst = Math.ceil(dist * 0.014 * (1 - state.upgrades.tanks * 0.06));
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(`→ ${target.name}`, rx + 16, my + 62);
    ctx.font = '700 14px "Arial Narrow", Arial, sans-serif';
    ctx.fillStyle = '#cfe8f7';
    const rows = [
      ['COURSE', `${km} km`],
      ['EST. TIME', `${eta} s at cruise`],
      ['EST. FUEL', `~${fuelEst} units`],
      ['FUEL NOW', `${Math.ceil(state.ship.fuel)} / ${state.maxFuelNow}`],
      ['STATUS', target.surveyed ? 'CHARTED' : 'UNCHARTED'],
    ];
    rows.forEach(([label, value], i) => {
      const y = my + 92 + i * 30;
      ctx.fillStyle = '#9fd8ee';
      ctx.font = '800 12.5px "Arial Narrow", Arial, sans-serif';
      ctx.fillText(label, rx + 16, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px "Arial Narrow", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(value, rx + rw - 16, y);
      ctx.textAlign = 'left';
    });
    const enough = state.ship.fuel >= fuelEst;
    ctx.fillStyle = enough ? '#a8f0c0' : '#ff9a9a';
    ctx.font = '800 13.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(enough ? '✓ FUEL SUFFICIENT' : '⚠ REFUEL AT ★ FIRST', rx + 16, my + 256);
    ctx.fillStyle = 'rgba(200,230,250,0.8)';
    ctx.font = '700 12.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('Click any world to plot a', rx + 16, my + 286);
    ctx.fillText('course to it. Q cycles targets.', rx + 16, my + 304);
  }

  ctx.fillStyle = 'rgba(200,230,250,0.8)';
  ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Green = charted · ▲ = rover samples · ◆ = Star Relic signal · purple = radiation storm', 150, my + mh + 30);
  button(ctx, regions, VIEW.width / 2 - 110, VIEW.height - 128, 220, 44, 'CLOSE MAP', 'close-map', { fontSize: 16 });
}

export function drawEvent(ctx, state, regions) {
  const event = state.event;
  if (!event) return;
  ctx.fillStyle = 'rgba(3,6,16,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 760; const h = 392;
  const x = VIEW.width / 2 - w / 2;
  const y = VIEW.height / 2 - h / 2;
  panel(ctx, x, y, w, h, 0.96);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('✦ SECTOR EVENT ✦', VIEW.width / 2, y + 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(event.title, VIEW.width / 2, y + 78);
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '700 16.5px "Arial Narrow", Arial, sans-serif';
  const words = event.text.split(' ');
  let line = '';
  let ly = y + 108;
  for (const word of words) {
    if ((line + word).length > 62) { ctx.fillText(line.trim(), VIEW.width / 2, ly); ly += 22; line = ''; }
    line += `${word} `;
  }
  if (line.trim()) ctx.fillText(line.trim(), VIEW.width / 2, ly);

  event.choices.forEach((choice, i) => {
    const by = y + 168 + i * 70;
    ctx.fillStyle = 'rgba(16,34,64,0.9)';
    ctx.strokeStyle = 'rgba(127,200,240,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(x + 36, by, w - 72, 58, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 17px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, x + 58, by + 36);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(choice.label, x + 88, by + 26);
    ctx.fillStyle = 'rgba(200,230,250,0.85)';
    ctx.font = '700 13.5px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(choice.effect, x + 88, by + 46);
    ctx.textAlign = 'center';
    regions.push({ x: x + 36, y: by, w: w - 72, h: 58, id: `choice:${i}` });
  });
  ctx.fillStyle = 'rgba(200,230,250,0.7)';
  ctx.font = '700 12.5px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('PRESS 1 / 2 / 3 OR CLICK A CHOICE', VIEW.width / 2, y + h - 18);
}

export function drawCodex(ctx, state, regions) {
  ctx.fillStyle = 'rgba(3,6,16,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 110, 56, VIEW.width - 220, VIEW.height - 112, 0.95);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff';
  ctx.font = '800 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('SURVEY CODEX', 146, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.world.layout.name, 146, 132);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 20px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${state.log.length} DISCOVERIES`, VIEW.width - 146, 108);
  ctx.fillStyle = '#9fd8ee';
  ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${fmt(state.data)} DATA · ${fmt(state.ore)} ORE · ¢ ${fmt(state.credits)}`, VIEW.width - 146, 130);
  ctx.textAlign = 'left';

  // Two columns of log entries.
  const colW = (VIEW.width - 292 - 24) / 2;
  state.log.forEach((entry, i) => {
    const col = Math.floor(i / 10);
    const row = i % 10;
    if (col > 1) return;
    const x = 146 + col * (colW + 24);
    const y = 164 + row * 52;
    ctx.fillStyle = KIND_DOT[entry.kind] || '#ffffff';
    ctx.beginPath(); ctx.arc(x + 10, y + 6, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(entry.name, x + 24, y + 10);
    ctx.fillStyle = 'rgba(200,230,250,0.8)';
    ctx.font = '700 12px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(entry.label, x + 24, y + 27);
    ctx.fillStyle = 'rgba(220,235,250,0.72)';
    ctx.font = 'italic 700 12px "Arial Narrow", Arial, sans-serif';
    const note = entry.note.length > 58 ? `${entry.note.slice(0, 57)}…` : entry.note;
    ctx.fillText(note, x + 24, y + 43);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a8f0c0';
    ctx.font = '800 13px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(`+${entry.data}`, x + colW, y + 10);
    ctx.textAlign = 'left';
  });
  if (state.log.length === 0) {
    ctx.fillStyle = '#cfe8f7';
    ctx.font = '700 16px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('Nothing charted yet. Scan a world, or land the rover and sample one.', 146, 190);
  }
  button(ctx, regions, VIEW.width / 2 - 110, VIEW.height - 128, 220, 44, 'CLOSE CODEX', 'close-codex', { fontSize: 16 });
}

export function drawPause(ctx, state, regions) {
  ctx.fillStyle = 'rgba(3,6,16,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 250, 190, 500, 400, 0.95);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 252);
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '700 15px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('CONTROLS', VIEW.width / 2, 288);
  const rows = [
    'WASD / Arrows — thrust and steer (drift keeps you honest)',
    'SHIFT — boost (burns extra fuel)',
    'E — hold to scan · dock at ★ · rover: sample / liftoff',
    'L — planetfall (land the rover on a surveyed world)',
    'F — EMP pulse (clears pirates and asteroids nearby)',
    'Q — cycle nav target · M — map · C — codex · V — mute',
  ];
  rows.forEach((row, i) => ctx.fillText(row, VIEW.width / 2, 314 + i * 21));
  button(ctx, regions, VIEW.width / 2 - 120, 452, 240, 44, 'RESUME', 'resume', { color: 'rgba(30,110,60,0.95)', border: '#54e08a' });
  button(ctx, regions, VIEW.width / 2 - 120, 506, 240, 44, 'RESTART SURVEY', 'restart', { fontSize: 15 });
  button(ctx, regions, VIEW.width / 2 - 120, 560, 240, 44, 'QUIT TO MENU', 'quit-menu', { fontSize: 15 });
}

export function drawResults(ctx, state, regions) {
  ctx.fillStyle = 'rgba(3,6,16,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 360, 90, 720, 620, 0.95);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 16px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('✦ THE GRAND SURVEY IS COMPLETE ✦', VIEW.width / 2, 140);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.world.layout.name, VIEW.width / 2, 192);
  ctx.fillStyle = '#a8f0c0';
  ctx.font = '900 30px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`RANK — ${state.finalRank}`, VIEW.width / 2, 234);

  const stats = [
    ['SURVEY DATA', fmt(state.data)],
    ['WORLDS CHARTED', `${state.world.planets.length} / ${state.world.planets.length}`],
    ['DISCOVERIES LOGGED', String(state.log.length)],
    ['SAMPLES SECURED', String(state.stats.samplesSecured)],
    ['STAR RELIC', state.relicRecovered ? '◆ RECOVERED' : '◇ LEFT BEHIND'],
    ['CONTRACTS DONE', String(state.stats.contractsDone)],
    ['CREDITS EARNED', `¢ ${fmt(state.stats.creditsEarned)}`],
    ['HULL REMAINING', `${Math.ceil(state.ship.hull)} / ${state.maxHullNow}`],
  ];
  stats.forEach(([label, value], i) => {
    const y = 282 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd8ee';
    ctx.font = '800 15px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(label, VIEW.width / 2 - 280, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(value, VIEW.width / 2 + 280, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '700 14px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('Every world charted. The guild will bind this atlas in gold.', VIEW.width / 2, 566);
  button(ctx, regions, VIEW.width / 2 - 280, 596, 260, 48, 'FLY ON — FREE SURVEY', 'keep-flying', { color: 'rgba(30,110,60,0.95)', border: '#54e08a', fontSize: 16 });
  button(ctx, regions, VIEW.width / 2 + 20, 596, 260, 48, 'NEW SURVEY', 'new-survey', { fontSize: 16 });
  button(ctx, regions, VIEW.width / 2 - 130, 656, 260, 44, 'BACK TO MENU', 'quit-menu', { fontSize: 15 });
}

export function drawWreck(ctx, state, regions) {
  ctx.fillStyle = 'rgba(16,3,3,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 320, 200, 640, 380, 0.95);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff7a4d';
  ctx.font = '900 48px "Arial Narrow", Arial, sans-serif';
  ctx.fillText('SHIP WRECKED', VIEW.width / 2, 272);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 16px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(state.wreckCause, VIEW.width / 2, 306);
  const surveyed = state.world.planets.filter((p) => p.surveyed).length;
  ctx.fillStyle = '#cfe8f7';
  ctx.font = '800 17px "Arial Narrow", Arial, sans-serif';
  ctx.fillText(`${fmt(state.data)} SURVEY DATA · ${surveyed}/${state.world.planets.length} WORLDS CHARTED · ${state.log.length} DISCOVERIES`, VIEW.width / 2, 348);
  ctx.fillText(`MISSION ${state.missionIndex + 1} OF ${MISSIONS.length} REACHED`, VIEW.width / 2, 376);
  button(ctx, regions, VIEW.width / 2 - 140, 412, 280, 50, 'NEW SURVEY', 'restart', { color: 'rgba(30,110,60,0.95)', border: '#54e08a', fontSize: 18 });
  button(ctx, regions, VIEW.width / 2 - 140, 474, 280, 44, 'BACK TO MENU', 'quit-menu', { fontSize: 15 });
}
