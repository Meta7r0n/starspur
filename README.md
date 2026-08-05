# STARSPUR (working title)

A low-poly, high-resolution 3D platforming adventure built from scratch with
Three.js and vanilla JS ES modules — no bundler required. Every visual and
audio asset is generated in-engine (procedural geometry, canvas textures,
Web Audio synthesis); nothing is imported from another game or asset pack.

This is a **prototype-quality vertical build**, developed milestone by
milestone with an actual browser test pass (headless Chromium + manual
reasoning about the console/gameplay) after every change. See
[Project Status](#project-status) below for exactly what is and isn't done.

## Running it

No build step. Any static file server works:

```bash
python3 -m http.server 8080
# then open http://localhost:8080/index.html
```

Also works unmodified on GitHub Pages (all paths are relative, case-correct).

## Controls

| Action | Keyboard/Mouse | Gamepad |
|---|---|---|
| Move | WASD | Left stick |
| Camera | Mouse (click canvas to lock pointer) | Right stick |
| Jump | Space | A |
| Dodge / slide | Shift | B |
| Plasma lariat | J / Left mouse | RB / RT |
| Ricochet sidearm | K / Right mouse | X |
| Boot slam (air) | Ctrl | LB |
| Interact | E | Y |
| Recenter camera | Q | Stick click |
| Pause | Esc | Start |
| Respawn at checkpoint | R | — |
| Mute | M | — |
| Debug overlay | F1 | — |

Debug overlay (F1) cheats — all session-only, never written to the save
file, per spec: **T** teleport to last checkpoint, **I** toggle
invulnerability, **L** refill health/energy, **O** spawn a `TumbleUnit` near
the player (test range only), **P** defeat every enemy within 15 units
(test range only), **G** grant a test Bounty Badge, **U** force-unlock every
hub door.

## Project status

### Done and tested this session

- **Milestone 1 — Project Boot.** Full `/src` module structure, Three.js
  vendored locally at `vendor/three/` (pinned r160, no CDN dependency),
  renderer configured with correct color space / ACES tone mapping / DPR cap
  / shadow maps, resize handling, loading screen → start-gesture overlay
  (audio unlocks on click, per spec). No console errors.
- **Milestone 2 — Movement Test Range.** A dedicated proving-ground level
  (`src/world/TestRange.js`) with flat ground, a walkable ramp, an
  intentionally-too-steep ramp, stairs, floating ledges, two moving
  platforms (horizontal + vertical), a narrow camera-collision corridor, and
  a void pit. `PlayerController` implements run/walk analog speed,
  accel/decel, coyote time, buffered jump, variable jump height, double
  jump, air control, dodge/slide with i-frames, magnetic boot-slam ground
  pound with shockwave callback, steep-slope sliding with a clamped terminal
  speed, moving-platform carrying, and checkpoint-based respawn (manual `R`
  and falling into the void).
- **Milestone 3 — Camera and Collision.** `OrbitCamera` gives smooth
  mouse/gamepad-driven orbit, scroll-wheel zoom, a one-shot recenter (`Q`),
  and wall occlusion via AABB raycasting (fast pull-in, slow ease-out so it
  doesn't clip through geometry or fight the player).
- **Milestone 4 — Character and Ability Kit.** Original procedural low-poly
  drifter (`src/player/PlayerModel.js`): wide-brimmed helmet, short poncho,
  utility belt, magnetic boots with a glowing stripe, holstered sidearm,
  coiled lariat — built entirely from grouped primitives, no imported rig.
  `PlayerAnimator` drives idle bob, run cycle, jump/fall pose, dodge lean,
  grapple pose, and boot-slam wind-up/impact, all procedurally (sine/damp-
  based, no baked clips). Full ability kit wired in `src/combat/`:
  - `LariatSystem` — one context-sensitive action (aimed via camera forward,
    cone-checked): pulls the player to a marked grapple anchor if one's in
    range, otherwise activates a distant switch, otherwise lands a short melee
    hit — with a brief visual rope-line effect and matching SFX per outcome.
  - `RicochetSystem` — pooled energy-bolt projectiles that travel straight,
    damage the first `damageable`/`interactable` they touch, and bounce off
    any `staticCollider` box tagged `reflective` (true angle-of-incidence
    reflection off the flat AABB face, so aiming a diagonal shot at a
    reflective wall genuinely banks it sideways).
  - `PlayerController` gained a `GRAPPLING` state: a direct pull-to-anchor
    flight with a max duration/early-jump-cancel, releasing into an airborne
    boost in the direction of travel (swing-and-release, not a permanent
    lift).
  - `src/world/Interactables.js` — reusable `Gate` (slides open on trigger,
    collider tracks the mesh), `Switch` (lariat- or ricochet-activated
    lever), `PressurePlate` (boot-slam-only trigger), `Crate` (breaks on
    boot slam or enough damage), `PracticeDummy` (absorbs hits, flashes,
    respawns) — all built on new `CollisionWorld` registries
    (`damageables`, `interactables`, `bootSlamTargets`, `ricochetSurfaces`).
  - The test range now has a small combat testbed: a practice dummy, a
    reflective bank-shot wall, a switch-gated alcove containing a breakable
    crate and a pressure plate (either one opens the gate), and two lariat
    grapple posts (one easy, one spanning the void pit for real traversal).
- **Milestone 5 — Enemy Sandbox.** `src/entities/EnemyBase.js` is the shared
  skeleton every robot uses: data-driven `stats` objects, a small state
  machine (`patrol -> alert -> telegraph -> attack`, with `stunned`/
  `defeated` as interrupts), wall-aware line-of-sight (`CollisionWorld.
  hasLineOfSight`, reusing the same ray-vs-AABB math as camera occlusion —
  enemies genuinely cannot detect or attack through a wall), and grounded
  movement built on the same `resolveHorizontal`/`queryGround` primitives
  the player uses. Four original enemy classes, each with a distinct
  silhouette and a distinct twist on the base kit:
  - `TumbleUnit` — small rolling sphere, patrols a waypoint loop, extends
    hidden legs and flashes before a short lunge attack.
  - `SpurWalker` — two-legged sentry; telegraphs (pulsing chest light) then
    executes a short straight-line charge. Dodging (i-frames active) inside
    the charge stuns it instead of taking damage.
  - `ClaimJumper` — burrows and tunnels toward the player, leaving a dust
    trail; while buried it's registered as an `interactable`, not a
    `damageable`, so it can't be shot or meleed — only the lariat's pull
    (or getting close enough) forces it to emerge, after which it fights
    like a normal melee attacker on a timer before re-burrowing.
  - `LanternEye` — hovers over a fixed anchor, fires slow energy bolts when
    it has line of sight; a lariat hit (as opposed to ricochet/melee) skips
    normal hit-stun and instead yanks it to the ground for a much longer
    stun, per the "pull enemies down" ability description.
  - `EnemyManager` owns the active list, wires shared SFX/particle callbacks
    once per enemy, and defers removal one frame after defeat so death FX
    have already fired. The test range spawns one of each class in an open
    area; debug cheats `O` (spawn a `TumbleUnit` near the player) and `P`
    (defeat every living enemy within 15 units) are wired and, like the
    other debug cheats, never touch persisted save data.
- **Milestone 6 — Hub and Progression.** `src/world/Hub.js` builds Last
  Chance Station: a circular landing pad (spawn point), facade buildings for
  the saloon/repair shop/jailhouse/observatory (exteriors only — see gap
  list), two dialogue NPCs, a bounty board, a training-grounds archway into
  the test range, three progression-gated doors, a perimeter wall with a
  boot-slam/grapple-reachable secret ledge, and its own sky palette/fog.
  Doors read live badge/relic totals from `SaveManager` against the
  requirements in `GameConfig.hub.doors`, visually flip from red (locked) to
  green (unlocked), and persist the unlock the moment it happens. A new
  `CollisionWorld.proximityZones` registry (walk up, press E) is genuinely
  separate from the lariat's aimed `interactables` — doors, NPCs, the bounty
  board, and the archway all use it. `Game.js` gained real level-transition
  plumbing: `_enterHub()` / `_enterTestRange()` fully dispose the outgoing
  context (new `disposeObject3D()` util walks the scene graph disposing
  geometries/materials/textures, not just detaching meshes) before building
  the next one, so nothing leaks or double-registers into the shared
  `CollisionWorld` across a transition. The pause menu's "Return to Hub
  Station" button is wired for real. Two new debug cheats complete the
  spec's list: `G` grants a session-only test badge, `U` force-unlocks every
  door for testing — both route through the same `debugSessionOnly` guard
  the existing cheats use, so they never touch the real save.
- Supporting systems: `AudioEngine`/`SFX` (Web Audio synthesis for jump,
  land, footstep, dodge, boot slam, lariat, ricochet, damage, pickups,
  doors, checkpoints — no sample files), `ParticleSystem` (custom
  per-particle-size/alpha shader for dust/spark bursts), `SaveManager`
  (versioned `localStorage` save with migration chain and corrupt-JSON
  recovery), `QualitySettings` (desktop/mobile presets + dynamic
  resolution/quality stepping from a rolling frame-time average), full debug
  overlay (F1: FPS, frame time, draw calls/tris, player state/velocity/
  grounded/jump state, camera state, quality preset, hub door states, save
  contents) with session-only debug cheats that never touch the persisted
  save.

### Bugs found and fixed via actual testing (not just written, verified)

Testing was done by serving the game locally and driving it with a real
headless Chromium instance (Playwright), reading live engine state via
`window.__STARSPUR__`, not just by inspecting source:

1. **Double/triple-jump-from-one-tap bug.** `InputManager.justPressed()` was
   read fresh inside every fixed-timestep physics call. Under a frame-rate
   dip, multiple physics steps run per rendered frame (`GameEngine`'s
   accumulator loop), so a single key tap was being consumed as "just
   pressed" repeatedly, re-triggering jump/dodge/boot-slam several times per
   tap. Fixed by latching the edge-triggered flags once per rendered frame
   (`GameEngine.onPreStep`) and consuming them only on the first physics
   step of that frame.
2. **Void pit had solid ground underneath it.** The test range's main
   ground slab spanned the entire level depth, including the area under the
   "pit" hazard trigger, so the hazard's Y-range never actually overlapped
   a standing player — nothing ever fell in. Fixed by making the ground
   collider stop short of the pit edge so it's a real hole.
3. **Camera occlusion raycast filter was structurally dead code** (`if
   (!c.wall && c.type !== 'box') continue; if (c.type !== 'box') continue;`
   — the second line made the first one's `wall` check unreachable). Fixed
   to correctly require both `type === 'box'` and `wall === true`. Had no
   visible effect on the current level (every box collider happens to
   default `wall: true`) but would have silently broken occlusion for any
   future non-wall box (e.g. a walkable-only floor slab).
4. **Camera recenter could get stuck "in progress" forever.** The
   convergence check for the recenter animation re-derived a wrapped angle
   difference by hand and assumed JS's `%` operator normalizes to `[0, 2π)`
   like mathematical modulo — it doesn't; it keeps the sign of the left
   operand. For target/current pairs exactly a full turn apart the check
   could evaluate to `2π` instead of `~0`, permanently failing to clear the
   `_recentering` flag. Harmless in the one path that reaches it in normal
   play (the camera is already resting at the target, so it's a no-op), but
   real math bug in a piece of shared angle-wrap logic. Fixed by factoring a
   correct `angleDelta()` helper into `MathUtils.js` and using it both in
   `dampAngle` and the convergence check.
5. **`ClaimJumper` re-buried immediately after recovering from a hit-stun.**
   `EnemyBase`'s generic hit-stun countdown and `ClaimJumper`'s own
   "how long to stay surfaced" countdown both used the same `stateTimer`
   field. Taking non-lethal damage while surfaced would zero that field for
   the stun; the moment the stun ended and state flipped back to `alert`,
   `ClaimJumper`'s own logic read the now-drained timer as "surface time is
   up" and re-buried on the very next frame instead of continuing to fight
   for its intended duration. Fixed by giving it a separate `surfaceTimer`
   field, caught by a diagnostic script logging `state`/`burrowed` every
   frame around a lariat hit rather than assumed from the source.
6. **Three separate GPU-resource leaks on every hub↔level transition**,
   found while writing an automated leak check for the disposal system
   Milestone 6 introduced (a bounding-box heuristic first "failed" for the
   wrong reason - TestRange and Hub occupy overlapping world coordinates,
   so it was counting legitimate geometry as suspicious; switched to
   tracking `renderer.info.memory` and named-group lookups across repeated
   transitions instead, which is what actually caught these):
   - `Hub._build()`'s building facades (and `Interactables.js`'s `Gate`,
     `Switch`, `PressurePlate`, `Crate`, `PracticeDummy`) attached their
     meshes directly to `scene` instead of a level's own group, so
     `dispose()` (which only tears down that group) never removed them —
     confirmed via `scene.getObjectByName()` staying null after the fix and
     `renderer.info.memory.geometries` going from climbing every transition
     to bit-for-bit identical after 1 vs. 4 repeated round trips.
   - All four enemy classes' `dispose()` only called `scene.remove()`,
     never `geometry.dispose()`/`material.dispose()` — invisible (properly
     removed from the render tree) but still resident in GPU memory
     forever. Same `renderer.info.memory.geometries` growth pattern gave
     it away once the first leak was fixed and the count kept climbing
     anyway.
   - Every level's shadow-casting `DirectionalLight` leaked its shadow-map
     render-target texture: `disposeObject3D` only handled meshes/points/
     lines, and lights aren't any of those, so `light.shadow.map` was never
     freed. This one produced an exactly-reproducible `+2` textures per
     hub↔level cycle (one light per level, forever) across 10 straight
     cycles before the fix, and a flat `+0` across 10 cycles after it —
     about as clean an isolated confirmation as a fix gets.
   All three are now covered by `disposeObject3D` (extended to handle
   lights) plus explicit `dispose()` methods added to every `Interactables`
   class, verified by the same repeated-transition test rather than a
   single before/after snapshot (a leak that shows up on cycle 4 but not
   cycle 1 is still a leak).

All six were caught by writing targeted Playwright scripts that poll
`window.__STARSPUR__`'s live state (position/velocity/state/camera) while
driving real keyboard/mouse input against the running game — see the
"Bugs found and fixed" list above; nothing here is asserted without having
actually reproduced it once and re-verified the fix.

Note on the Milestone 4 test pass specifically: several early combat-test
"failures" turned out to be bugs in the *test scripts*, not the game — the
third-person camera's actual look direction is the negation of the
yaw/pitch offset vector used to position it (it looks back at its pivot),
and a couple of tests requested a boot slam after a wait long enough that
the player had already soft-landed first. Both were root-caused with a
small diagnostic script before touching any game code, confirmed by
isolating the exact same action with corrected timing/direction, and only
the test files were changed. Recorded here so the distinction between "test
was wrong" and "game was wrong" stays auditable rather than asserted.

### Verified via automated browser testing

- Run acceleration reaches target speed smoothly and decelerates fully to
  `0` (no idle sliding).
- Jump launches exactly once per tap, lands, and correctly resets jump
  count; double jump consumes the second charge and no more.
- Dodge state engages and clears correctly.
- Boot slam engages (fast downward velocity), impacts, and returns to
  grounded after a short recovery.
- Walkable ~22° ramp climbs smoothly (no jitter); a ~62° ramp is correctly
  rejected as unwalkable and the player slides/falls off it.
- Player position tracks a moving platform's delta almost exactly while
  standing on it.
- Falling into the void pit (or pressing `R`) respawns at the last
  checkpoint.
- Camera zoom (wheel), recenter (`Q`), and wall-occlusion pull-in all
  produce the expected numbers.
- Pause menu open/close, mute toggle, settings sliders writing to
  `localStorage`, debug overlay toggle, debug invulnerability cheat.
- Save persists across a full page reload; debug-granted state does
  **not** persist; "Reset Save" clears `localStorage` correctly.
- Window resize at several viewport sizes (1920×1080 down to 375×667)
  keeps the canvas and camera aspect correct with no console errors.
- Lariat melee connects on the practice dummy and reduces its health;
  ricochet bolt hits the dummy directly and separately confirmed bouncing
  (`bounces > 0`) off the tagged reflective wall; lariat activates the
  switch and the gate collider/mesh actually slides open; boot slam breaks
  the crate; boot slam on the pressure plate opens the gate; firing the
  lariat at an in-range, in-cone grapple point enters `GRAPPLING` state and
  visibly displaces the player toward/past the anchor before releasing.
- All 4 enemy classes spawn with distinct tags; `TumbleUnit` visibly
  patrols; `ClaimJumper` stays a non-damageable `interactable` while buried
  and reliably emerges from a lariat pull specifically (not just proximity);
  `TumbleUnit` reaches `telegraph` state and lands contact damage on the
  player; a re-aimed (tracking the enemy's live position each shot, the way
  a real player would) ricochet volley kills a `TumbleUnit` in the expected
  2 hits (12 dmg × 2 = 24 = its max health); debug `O`/`P` cheats spawn and
  mass-defeat enemies correctly; 44 simultaneous enemies (4 scripted + 40
  debug-spawned) produce zero console errors, draw calls/triangles scale
  linearly with count (no leak signature), and mass-defeat cleanup leaves 0
  alive with no dangling references.
- Zero console errors across every one of the above passes.

Note on enemy-test aiming: an initial ricochet-vs-enemy test fired repeatedly
from one fixed aim direction and reported the enemy "surviving" 8 shots that
should have been lethal in 2. Freezing the enemy's `update()` and firing once
confirmed the damage pipeline lands correctly and instantly - the original
failures were the enemy legitimately walking out of a stale aim line between
shots (it chases/patrols), which is expected shooter behavior, not a defect.
Rewriting the test to re-aim at the enemy's current position before each shot
(as a player naturally would) fixed it in 2-3 shots consistently.

- Hub built with exactly 3 doors and 2 NPCs; spawns in `mode: 'hub'` with no
  test range loaded.
- Standing at a locked door and pressing E shows the exact requirement text
  (`Locked. Needs 3 Bounty Badges and 1 Starspur Relics (you have 0/0)`);
  the HUD prompt element is genuinely visible in-range and hidden out of
  range.
- NPC interaction shows the correct name-prefixed dialogue line.
- Calling `SaveManager` directly (bypassing every debug cheat, simulating a
  real future in-world pickup) writes badges/door-unlocks to
  `localStorage` correctly - confirming the persistence plumbing itself
  works, independent of the debug-cheat guard.
- Debug `G` (grant badge) and `U` (force-unlock all doors) work and update
  the hub's door visuals live; critically, after using them, only the door
  that was unlocked *before* any debug cheat touched the session persisted
  to `localStorage` on reload - the debug-cheat unlocks stayed session-only,
  proving `debugSessionOnly` actually blocks persistence rather than just
  existing as an unused flag.
- Entering an unlocked door tears down the hub and builds the test range
  (`hasHub: false` immediately after); the pause menu's "Return to Hub
  Station" button tears the range back down and rebuilds the hub
  (`hasRange: false` immediately after) - a real two-way transition, not a
  visual toggle.
- Every other test suite (movement, camera, combat, enemies, enemy-count
  stress test, UI/save) re-run unmodified in behavior (only updated to
  explicitly enter the test range first, since the game now boots into the
  hub) and stayed 100% green - the hub/level-transition work introduced
  zero regressions.

### Not yet implemented (honest gap list)

This is a large, multi-week-scope brief. What exists above is a genuinely
solid, tested engine + movement + camera + character foundation. Not yet
built:

- The two more elaborate enemy classes from the brief, Coffin Frame
  (collapsible construction robot that attempts to rebuild itself) and
  Contract Clerk (holographic-barrier support unit) — the four simplest
  classes are done; these two are meaningfully more complex state machines
  and were left for when a real level needs them.
- All ten campaign levels, the three regional minibosses, and the VEX-9
  three-phase final battle. Door One is wired to a real destination (the
  test range, as an honest placeholder); Doors Two and Three have fully
  working requirement/unlock logic but `destination: null` — interacting
  with an unlocked one currently says so plainly ("This region is not built
  yet") rather than pretending to go anywhere.
- Collectibles (Bounty Badges / Starspur Relics) themselves — the save
  schema, HUD counters, and door-requirement checks are all live and tested
  against `SaveManager` directly, but nothing in the world grants them
  through normal play yet (only the `G` debug cheat does, deliberately
  session-only). No level currently places an actual pickup.
- Hub building interiors — the saloon/repair shop/jailhouse/observatory are
  exterior facades with a doorway silhouette, not enterable spaces. The hub
  is walkable/explorable at the exterior/plaza level the brief describes,
  but "explorable" doesn't yet extend indoors.
- Bounty board is a static prop showing progress on interact (E), not a
  continuously-updating in-world display.
- Procedural music (SFX synthesis exists and is wired in; no music loop
  yet).
- Mobile touch controls are implemented and bound but only verified by
  code review / viewport resize, not on a real touch device.
- Gamepad input is fully implemented against the standard Gamepad API
  mapping but not yet verified with physical hardware (no gamepad available
  in this environment).

### A note on pushing to GitHub

This session's git credentials (both the raw git proxy and the GitHub App
integration) got an explicit permission denial trying to push to this repo
("Permission to meta7r0n/starspur.git denied to Meta7r0n" / "403 Resource
not accessible by integration") — confirmed with direct proxy probes, not
assumed. All work is committed locally on `claude/starspur-3d-platformer-
o6j30x`; nothing is lost, but someone with repo admin access needs to check
collaborator/App write permissions before this branch can reach GitHub.

### Next task to resume on

Start **Milestone 7 (Level-One Vertical Slice — Dustwake Basin)**: this is
the first milestone that requires genuine campaign-level content rather than
another system. Per the brief, build one real level at near-final quality
before mass-producing the rest:

- A data-driven level manifest (the brief sketches the shape - id, name,
  region, spawnPoint, objectives, relic, enemyWaves, checkpoints, exits).
  Nothing currently reads such a manifest; `TestRange`/`Hub` are both
  hand-built classes. Introducing a real `LevelManager` that constructs a
  level *from data* (even if Dustwake Basin is the only entry) is the
  architectural piece this milestone should add, so levels 2-10 don't each
  need a bespoke hand-built class later.
- Three distinct Bounty Badge objectives (exploration, combat/rescue/
  machinery, secret/timed/puzzle - not three badges at the end of one
  linear path), one hidden Starspur Relic, multiple checkpoints, at least
  three enemy types from the four already built, one lariat challenge, one
  ricochet puzzle, a completion flow, and a return-to-hub path that actually
  reflects progress (Door One's badge/relic count should move).
- Reuse everything already proven: `CollisionWorld`, `PlayerController`,
  `LariatSystem`/`RicochetSystem`, `EnemyBase` + the four enemy classes,
  `Gate`/`Switch`/`PressurePlate`/`Crate`, `SaveManager.grantBadge`/
  `grantRelic` (already implemented and tested against directly - just
  nothing calls them from world content yet).
- Verify the same way every prior milestone was verified: automated
  Playwright runs against live engine state (position, save contents,
  objective flags), not visual inspection alone.

## Architecture

```
/index.html          entry HTML, import map (three -> vendor/three/three.module.js)
/styles.css           all UI chrome (loading, HUD, pause menu, debug overlay)
/vendor/three/        pinned Three.js r160 build (no CDN dependency)
/src/main.js          boots Game
/src/core/            GameEngine (renderer/scene/camera/fixed-step loop), InputManager,
                       QualitySettings, DebugOverlay, ParticleSystem, Game (composition root)
/src/player/           PlayerController (movement state machine incl. GRAPPLING),
                       OrbitCamera, PlayerModel (procedural rig), PlayerAnimator
/src/world/            CollisionWorld (box/ramp/platform collision + damageable/
                       interactable/proximityZone/bootSlamTarget registries),
                       TestRange, Hub (Last Chance Station), Interactables
                       (Gate/Switch/PressurePlate/Crate/PracticeDummy), Sky
/src/entities/         EnemyBase (shared AI state machine) + TumbleUnit,
                       SpurWalker, ClaimJumper, LanternEye, EnemyManager
/src/combat/           LariatSystem, RicochetSystem
/src/audio/            AudioEngine (Web Audio synth core), SFX
/src/data/             GameConfig (all story/naming strings), SaveManager
/src/ui/               UIManager (DOM wiring for loading/HUD/pause/debug)
/src/utils/            MathUtils, ProceduralTextures (canvas-generated), DisposeUtils
```

Levels are meant to be data-driven (see the `Level 1` example in the
original brief); `TestRange` and `Hub` are currently both hand-built classes
(each owns its own `_build()`, props, and `dispose()`) rather than
constructed from a manifest. `Game._enterHub()`/`_enterTestRange()` fully
tear down and rebuild the `CollisionWorld` + scene content on every
transition, so a manifest-driven `LevelManager` can slot in later without
changing that contract. See "Next task to resume on" above - this is the
concrete next step, planned for Milestone 7.

All names (`STARSPUR`, `Ada Quill`, `VEX-9`, `Praxis Frontier Automation`,
`Last Chance Station`, etc.) live in `src/data/GameConfig.js` and are not
commercially cleared — they're placeholders by design, per the brief.
