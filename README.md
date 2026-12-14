# Dungeon Hunter

A browser-based 2D top-down stealth game built for an AI subject project. You
sneak through four connected dungeons, collect three randomly placed keys and
escape through the south door while a monster patrols, listens, searches and
remembers how you played in previous rounds.

Built with TypeScript, Phaser 3 and Vite. All graphics and sound effects are
generated at runtime, so the project has no external art or audio files.

## Quick start

Requires Node.js 20 or newer (tested with Node 24).

```bash
npm install
npm run dev
```

Open the URL printed by Vite (by default `http://localhost:5173`).

Production build and preview:

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Move |
| Shift | Run (fast, but makes noise) |
| E | Hide in / leave a hiding spot, interact, escape through the open exit |
| Space | Throw a stone to create a distraction |
| Esc | Pause menu |
| Tab | Toggle the AI debug view |
| 1 / 2 / 3 / 4, Enter, R | Menu shortcuts: dungeon, start, reset memory |
| F | Menu shortcut: cycle difficulty |

## Objective

- Find all three keys in the current dungeon.
- Reach the south exit and press E to escape.
- Escape all four dungeons to complete the campaign.
- The monster catches you on contact. Hiding spots make you invisible to its
  vision, but it can physically flush you out if it inspects the spot.
- Running and throwing stones create noise. Noise draws the monster toward the
  source instead of toward you.

## Dungeons, keys and minimap

The campaign contains four hand-authored dungeons:

| # | Dungeon | Character |
| --- | --- | --- |
| 1 | The Cells | The original nine-room starting layout |
| 2 | The Cistern | A tight ring of overflow chambers around a pump room |
| 3 | The Crypt | Long aisles with burial chambers on either side |
| 4 | The Lair | The largest layout, with a broad central hall and wings |

Every new round fills the selected dungeon with a fresh layout of keys. The map
builder chooses three different rooms, keeps keys away from the player start,
monster spawn, exit and hiding spots, and enforces spacing between keys. A retry
or a new level therefore never reuses the previous key positions.

The minimap in the top-right always shows the layout, hiding spots and exit.
Keys appear after you get close and have line of sight, then stay marked. The
monster only appears as a red blip when it is nearby or actively hunting.

Escaping advances to the next dungeon. The title screen also lets you start any
dungeon directly; each one keeps its own monster memory.

## The monster AI

The AI is split into a pure, render-independent layer in `src/ai` and a thin
Phaser integration layer in `src/game`. The AI layer never imports Phaser and is
covered by unit tests.

### Perception

- **Vision** uses a forward cone, a range limit and a supercover DDA raycast.
  Diagonal corner peeking is rejected; a hidden player is never visible.
- **Hearing** uses each noise event's audible radius and strength. Loudness
  falls off linearly with distance and only noises above the difficulty's
  threshold are heard.
- The agent receives a player snapshot, but `senseVision` only exposes
  `seenPosition` when the player is genuinely visible. Raw player coordinates
  are not used for decisions while the player is hidden.

### Pathfinding

The monster uses its own A* implementation on the tile grid:

- 8-directional movement with an octile heuristic.
- Diagonal movement through wall corners is forbidden.
- A binary heap for the open set.
- Line-of-sight path smoothing so movement looks natural.

### Behaviour state machine

The monster cycles through five states:

- **PATROL** — follows waypoints, pausing to look around. After a long quiet
  patrol it may set up an ambush.
- **INVESTIGATE** — walks to the last heard noise, scans the area, then decides
  whether to search or return to patrol.
- **CHASE** — follows the last seen player position while visible, then loses
  track after a short grace period.
- **SEARCH** — picks likely locations from memory and learned habits, checks a
  limited number of spots, then gives up or switches to an ambush.
- **AMBUSH** — waits near a remaining key or a favourite hiding spot for a
  limited time.

Vision has priority over hearing. Transitions and their reasons are visible in
the debug view.

### Memory and learning

The monster keeps a probability heat map of where the player might be:

- Seeing the player raises confidence at that tile.
- Heard noises add probability at the noise source.
- Probability diffuses into walkable neighbours and slowly decays.
- Searched tiles are suppressed for a short time.

Across rounds, a `HabitTracker` records the hiding spots the player used and a
coarse route heat map. Those habits influence patrol weighting, search target
selection and ambush placement. Each dungeon stores its own snapshot in
`localStorage` under `dungeon-hunter:monster-memory:v2`, so routes learned in one
layout do not point the monster at walls in another. Older v1 saves are migrated
to the first dungeon automatically.

Memory can be cleared from the title screen or the pause menu. The pause menu
clears only the current dungeon; the title screen clears every dungeon. The title
screen shows how many previous rounds the monster remembers in the selected
dungeon.

### Fairness rules

- The monster cannot see a hidden player even at point-blank range.
- It only flushes a hiding spot when it physically walks close enough and has
  line of sight to the spot.
- Camping a remaining key uses information the game openly gives the monster
  (the keys still on the map), not the player's position.
- Catching and flushing require physical proximity plus line of sight.

## Difficulty

| Setting | Vision | Half cone | Hearing threshold | Speed | Search effort | Ambush |
| --- | --- | --- | --- | --- | --- | --- |
| Easy | 4.5 tiles | 32.5 deg | 0.50 | 150 px/s | 3 targets / 12 s | 14 s |
| Normal | 6 tiles | 40 deg | 0.35 | 170 px/s | 4 targets / 18 s | 20 s |
| Hard | 7.5 tiles | 50 deg | 0.22 | 185 px/s | 5 targets / 24 s | 26 s |

The player runs at 200 px/s and walks at 112 px/s, so running outruns the
monster but is loud.

## Debug view

Press Tab during a round to see:

- Current state, reason for the last transition, target and current path.
- Probability peak, last seen and last heard information.
- Search attempts, round count and favourite hiding spot.
- World overlays for the probability heat map, A* path, vision cone, noise
  circles and searched tiles.

## Project structure

```text
src/
  ai/                 Pure AI layer (no Phaser)
    MonsterAgent.ts   Perception -> memory -> state machine -> movement
    astar.ts          A* with binary heap and path smoothing
    los.ts            DDA line of sight and vision cone checks
    senses.ts         Vision and hearing
    memory.ts         Probability heat map and search target selection
    habits.ts         Cross-round habit tracking
    stateMachine.ts   Pure state transition rules
    grid.ts, rng.ts, types.ts
  game/
    scenes/           Menu and game scenes
    entities/         Player controller
    maps/             Four hand-authored dungeons, catalogue and map builder
    systems/          Lighting, noise, per-dungeon persistence, audio, debug view
    ui/               HUD, minimap and buttons
    textures.ts       Runtime-generated humanoid, monster and environment art
  config.ts           Layout, tuning, depths and gameplay constants
tests/                Vitest unit tests
```

## Tests

```bash
npm test
```

The suite covers:

- A*: paths, wall avoidance, no corner cutting, smoothing, unreachable goals.
- Line of sight: walls, diagonal corners, cone angles, vision gating, hearing.
- State machine: every major transition and priority rule.
- Memory: diffusion, decay, search suppression, search target selection, habits.
- Monster agent: vision to chase, hidden players, losing sight, noise
  investigation, patrol to ambush, forced discovery and memory reset.
- Maps: all four dungeons, hiding spots, spawn distance, reachability, no
  isolated walkable islands, and three reachable keys in separate rooms.
- Random keys: seed determinism, fresh layouts for different rounds, spacing,
  and exclusion of starts, exits, spawns and hiding spots.

Type checking is part of the production build:

```bash
npm run typecheck
```

## Assets and licenses

- [Phaser 3](https://phaser.io/) is used under the MIT license. The full notice
  is included in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- All game graphics are drawn at runtime with Phaser Graphics and canvas
  gradients, including the humanoid player, horned monster and their walk
  frames.
- All sound effects and the heartbeat are synthesized with the Web Audio API.
- Vite, TypeScript and Vitest are development dependencies under their
  respective licenses.
