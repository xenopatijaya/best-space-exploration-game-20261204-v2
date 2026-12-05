# VOID CARTOGRAPHER — Scan Worlds, Land the Rover, Recover the Star Relic

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/xenopatijaya/best-space-exploration-game-20261204-v2/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/xenopatijaya/best-space-exploration-game-20261204-v2/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Entry for [make.fun — "Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200) (`best-space-exploration-game-20261204-1200`, $175, top 50 paid).

**VOID CARTOGRAPHER** is a complete space exploration game that runs offline in a desktop browser from its own files — no build step, no network, no external assets. You pilot a survey ship across a star sector bigger than the screen: thrust-and-drift flight through three-layer parallax starfields, eleven kinds of large textured worlds to find, and two signature verbs — **SCAN** from orbit, then **PLANETFALL**: land the MULE rover and drive the surface yourself. Hold E beside a world and watch the scan rings travel ship-to-planet while data streams home; the find lands in your discovery log with a big NEW DISCOVERY card, its temperature, habitability and yield. Then press L, drop through the atmosphere, and sample the surface site by site — lava rivers, crystal shards, dunes, ice cracks — hunting the sector's hidden **Star Relic**. Between worlds: asteroid fields that bite, radiation storms that drain your hull, pirate drones that chase and shoot, guild contracts to work, and sector events that demand a choice. Dock at the home station to repair, refuel, service the rover and buy six upgrade tracks, work a six-mission chain, and finish with the Grand Survey — every world charted, home again, ranked S/A/B/C.

## The survey

- **Three ships that fly — and drive — differently.** KESTREL (balanced surveyor), DART (fast, fragile, quick scanner, sprinting rover) and HAULER (slow, armoured, +50% yields, tireless rover), each with its own silhouette, stat bars and blinking nav lights.
- **Three sectors, 33 worlds.** *Kepler Verge* (10 worlds, gentle), *The Ember Reach* (11, hazard belt) and *Void Marsh* (12, deep survey with a gravity anomaly). Ringed gas giants with storm spots, ocean and terran worlds with continents and clouds, cratered deserts, ice worlds with polar caps, volcanic worlds with glowing cracks, crystal worlds, derelict stations with stubborn beacons, comets with tails — every world named, labelled with distance, survey state and rover sample count.
- **Scanning is the first verb.** Fly inside scanner range and hold E (or Space, or mouse): expanding rings, a progress arc with percentage, data particles streaming from the planet's limb into your ship. Completion bursts, pops a NEW DISCOVERY card, logs the find, and pays Survey Data, Ore and Credits (comets and ice worlds top up your fuel too).
- **Planetfall is the second.** Surveyed landable worlds take the rover down (L). Each surface is generated from the world's own seed: kind-themed terrain, 3–5 named sample sites (REEF GLASS, MAGMA PEARL, ECHO QUARTZ…), hazard zones that drain rover hull or bog the wheels, and — on one world per sector — the **Star Relic**, worth 400 data and 250 credits. Hold E beside a site to secure it; watch the battery (dead battery = a paid winch tow); hold E at the lander to lift off. Samples and the relic feed the discovery log, the codex (C) and the victory rank.
- **Contracts and events.** Three guild contracts run beside the mission chain (sample crystal worlds, log storm seconds, recover salvage…) — finish one, get paid, draw another. Every so often the sector interrupts with an event card — a solar storm front, a distress beacon, a comet shower — three choices, real trade-offs.
- **Survival economics.** Thrust and boost burn fuel; asteroids, pirate bolts and storms chew hull. Salvage crates drift near worlds. Run dry and drift for six seconds and a rescue tow drags you home for 15% of your credits — nobody soft-locks.
- **Dock, repair, upgrade.** The home station's bay sells repairs and fuel by the point, rover service (hull + battery), plus six three-tier tracks: Engine, Scanner, Plating, Fuel Tanks, Cargo Bay and Rover Rig. The contracts board is on the same screen.
- **Hazards with teeth.** Asteroid fields bounce and damage by impact speed; storms drift across lanes draining hull under a warning banner; pirate drones patrol home worlds, chase inside 720 units, fire led bolts, and can be stunned with an EMP pulse (F) that also clears their fire.
- **Six missions, one finale.** Chart 3 worlds → recover 120 ore → planetfall (sample 3 worlds by rover) → survey the far giant → weather a storm for 15 seconds → Grand Survey: chart every world and dock home. Victory ranks S/A/B/C on completeness, hull preserved, data hauled, samples secured, the relic and time; a wreck shows exactly what was found before the end.
- **Navigation that reads.** A live sector minimap with the plotted course dashed in, a full map (M) with a route planner — course distance, ETA, estimated fuel, charted percentage, sample badges and relic signals — click any world to plot to it, Q to cycle targets, bracket markers and an edge arrow with distance. A discovery codex (C) keeps every find with its field note.

## Controls

| Input | Action |
| --- | --- |
| W A S D / arrows | Fly (thrust + drift) · drive the rover |
| SHIFT / N | Boost |
| B / CTRL | Brake |
| E / SPACE (hold) | Scan a world · dock at home · sample a site · liftoff at the lander |
| L | Planetfall — land the rover on a surveyed world |
| Mouse hold | Scan |
| F | EMP pulse (stuns pirates) |
| Q | Cycle nav target |
| Click a world | Set nav target / plot route |
| M / TAB | Sector map + route planner |
| C | Discovery codex |
| 1 / 2 / 3 | Answer a sector event |
| U | Undock |
| P / ESC | Pause |
| R | Restart after victory/wreck |
| V | Mute |
| ← → / ↑ ↓ | Menu: choose ship / sector |
| ENTER / click | Launch, confirm |

## Screens and HUD

The menu shows its scope in the first frame: three ship cards with live previews and stat bars (including the ROVER bar), three sector cards with mini-maps and their hidden-relic promise, and a how-to-survey rail over a drifting live sector. In flight the HUD keeps to the edges so space fills the middle: sector banner, objective tracker and nearest contract top-left; the SURVEY DATA resource figure in 52px editorial type top-right with credits, ore, the Star Relic counter and discovery count; sector minimap top-centre; hull/fuel bars with numbers and velocity bottom-left; and the **discovery log** bottom-right — your last four finds with yields, always on screen. New finds pop a big discovery card mid-screen. On the surface the HUD swaps to battery/rover-hull bars, a surface minimap with sites, hazards, lander and relic, and sample prompts. Speed reads in a still: engine flames, thrust particles, velocity streaks. The dock bay with contracts board, route-planner map, codex, event cards, pause, Grand Survey results and wreck screens are all real game states. Sound is fully synthesised WebAudio — engine hum, rising scan pings, discovery chimes, sampler ticks, relic arpeggios, alarms, dock clunks, victory jingle — with a mute toggle.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand-in check:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/`, hand-written canvas 2D, no library. One job per file: `config` (ships, sectors, planets, upgrades, missions, contracts, events), `random` (seeded RNG), `input`, `audio` (synthesised WebAudio), `sector` (world generation), `ship` (flight model, EMP, rescue tow), `planets` (scan maths, yields, log entries), `rover` (surface generation, rover driving/sampling, surface rendering), `hazards` (asteroids, storms, pirates, salvage), `missions` (the six-mission chain and victory rank), `contracts` (guild contract board), `events` (sector event cards), `render` (nebula, planets, station, ship, scan effect), `hud` (editorial HUD, minimaps, discovery log, rover HUD), `ui` (menu, dock bay, route-planner map, event card, codex, pause, results, wreck), `shots` (screenshot staging), `main` (state, loop, wiring).
- `screenshots/` — four real 1280×720 renders of the game (mid-scan cover at the ringed giant with a pirate closing in and a recovered relic in the log, ship/sector menu, rover planetfall on a volcanic world, Grand Survey results).
- `main.ts` — copies `game/` and `screenshots/` to the output and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged).
- `serve.ts` — local static server for `game/`.

Original idea, art, sounds and names. MIT licensed — see `LICENSE`.
