// Survey contracts: three run at a time beside the mission chain. Each
// tracks one measurable goal from the moment it is drawn; finishing pays
// credits and draws a replacement. Progress is always read from live state
// minus the baseline captured at draw time, so contracts never double-count.

import { CONTRACT_POOL, PLANET_KINDS } from './config.js';

const LANDABLE_KINDS = Object.keys(PLANET_KINDS).filter((k) => PLANET_KINDS[k].landable);

function metric(state, kind, planetKind) {
  switch (kind) {
    case 'sampleKind': return state.stats.sampledKinds[planetKind] || 0;
    case 'chartN': return state.world.planets.filter((p) => p.surveyed).length;
    case 'oreN': return Math.floor(state.stats.oreEarned);
    case 'salvageN': return state.stats.salvageTaken;
    case 'samplesN': return state.stats.samplesSecured;
    case 'stormN': return Math.floor(state.stormSecondsTotal);
    default: return 0;
  }
}

function drawOne(state, rng, takenIds) {
  const pool = CONTRACT_POOL.filter((t) => !takenIds.has(t.id));
  const template = pool.length ? rng.pick(pool) : rng.pick(CONTRACT_POOL);
  const contract = { id: template.id, kind: template.kind, reward: template.reward };
  switch (template.kind) {
    case 'sampleKind':
      contract.planetKind = rng.pick(LANDABLE_KINDS);
      contract.need = 2;
      break;
    case 'chartN': contract.need = rng.int(2, 3); break;
    case 'oreN': contract.need = rng.pick([80, 120, 160]); break;
    case 'salvageN': contract.need = rng.int(2, 3); break;
    case 'samplesN': contract.need = rng.int(3, 5); break;
    case 'stormN': contract.need = rng.pick([10, 15, 20]); break;
    default: contract.need = 1;
  }
  contract.base = metric(state, contract.kind, contract.planetKind);
  contract.title = template.title(contract);
  return contract;
}

export function drawContracts(state, rng) {
  const taken = new Set();
  const list = [];
  for (let i = 0; i < 3; i += 1) {
    const c = drawOne(state, rng, taken);
    taken.add(c.id);
    list.push(c);
  }
  return list;
}

export function contractProgress(state, contract) {
  const done = Math.max(0, metric(state, contract.kind, contract.planetKind) - contract.base);
  return { done: Math.min(done, contract.need), need: contract.need, met: done >= contract.need };
}

/** Pay out any finished contracts and draw replacements. Returns completed list. */
export function checkContracts(state, rng) {
  const completed = [];
  state.contracts = state.contracts.map((contract) => {
    if (!contractProgress(state, contract).met) return contract;
    state.credits += contract.reward;
    state.stats.creditsEarned += contract.reward;
    state.stats.contractsDone += 1;
    completed.push(contract);
    const taken = new Set(state.contracts.map((c) => c.id));
    return drawOne(state, rng, taken);
  });
  return completed;
}
