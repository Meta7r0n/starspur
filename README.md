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
- **Milestone 7 — Level-One Vertical Slice (Dustwake Basin).** The first
  real campaign level, `src/world/DustwakeBasin.js`, entered via a new
  archway in the hub (`onEnterDustwakeBasin`, separate from the badge/relic-
  gated Door One, since a brand-new player has to be able to reach *some*
  level before earning anything to unlock one). Built to the brief's
  checklist for a level, not just a bigger test range:
  - A data-driven level manifest, `src/data/LevelManifests.js`
    (`getLevelManifest('dustwake-basin')`) — id, name, region, objectives
    (each with a type/name/description/badgeId), relic metadata, and a music
    palette. World geometry is still hand-built per level (a deliberate
    middle ground — see the gap list), but objective/badge/relic *data* is
    no longer hardcoded inside the level class.
  - Three distinct Bounty Badge objectives matching the brief's
    exploration/combat/puzzle split, not three badges at the end of one
    linear path: climb a rotating wind turbine via a 4-ledge platforming
    sequence (exploration); clear a fenced ranch of 3 robots before its
    badge is even visible (`badge.active` flips true only once the last
    enemy is defeated — combat); bank a ricochet shot off a canyon wall to
    trip a hidden switch and open a vault (puzzle).
  - One hidden Starspur Relic, reached by grappling to a marked anchor
    beside a stone arch, landing on a rock outcrop, and walking to it — the
    real ability kit used for genuine traversal, not a teleport-in reward.
  - `src/world/Collectibles.js` — `BadgePickup` (auto-pickup on overlap,
    `reveal()` for hidden-until-objective-complete badges, calls
    `SaveManager.grantBadge`) and `RelicPickup` (`grantRelic`, particle
    burst) — the first world content to actually call the save-grant methods
    Milestone 6 built and tested only in isolation.
  - `src/world/LevelKit.js` — prop builders (`addWall`, `addCheckpointFlag`,
    `addGrapplePost`, `addSign`, `buildingFacade`, `addArchway`) factored out
    of `TestRange`/`Hub`'s parallel copies, so Dustwake Basin (and future
    levels) reuse one implementation instead of a third hand-rolled one.
  - `src/audio/Music.js` — a generative ambient score (detuned-oscillator
    pad plus randomly-scheduled plucks/percussion from a per-level
    scale/root-frequency palette), started on level entry and stopped on
    exit — the brief's "no sample files, everything synthesized" rule
    extended from SFX to music.
  - `Game.js` gained `_enterDustwakeBasin()`/`_activeLevel()` following the
    same teardown/build/checkpoint pattern `_enterTestRange()` established;
    the debug overlay and cheats were generalized to work against whichever
    level (test range or Dustwake Basin) is currently active instead of
    assuming the test range.
  - Verified end-to-end, not just piecewise: fully clearing all three
    objectives and the relic in one Playwright run and then walking up to
    Door One back in the hub shows it flip to `unlocked: true` and print
    "Door One grinds open" — the brief's "return-to-hub path that actually
    reflects progress" requirement, confirmed live rather than asserted
    from reading the config.
- **Visual & stability pass (post-Milestone 7).** Direct user feedback after
  playtesting: the camera controls were backwards, and the world read as
  flat, hard-to-parse shapes rather than distinct objects. Both addressed
  and verified, not just reworded:
  - **Camera pitch was inverted.** `OrbitCamera.update()` had the mouse-Y
    sign backwards — moving the mouse down tilted the view *up*. Confirmed
    with a synthetic pointer-lock event and a direct read of the resulting
    pitch/forward-vector (not "felt right"), then fixed the sign.
  - **Every surface not facing the sun was crushing to near-black.** All
    three worlds used one hemisphere light plus one directional sun and
    nothing else; anything angled away from that one sun had only a weak
    ambient term left, which read on screen as solid black rather than "in
    shadow" — confirmed by sampling actual rendered pixels (a hub pillar
    measured rgb(7,8,9), i.e. *actually* black, not just dark). Added a
    shared three-point rig, `LevelKit.addOutdoorLighting()` (hemisphere +
    shadow-casting sun + a soft non-shadow-casting fill from the opposite
    side), replacing three near-duplicate hand-rolled light setups with one;
    re-sampling the same pillar afterward measured rgb(24,27,28), ~3.4×
    brighter under the same sun. Also gave the flat-black "doorway
    silhouette" facades an actual frame instead of a void, and boosted the
    ricochet puzzle's reflective wall's emissive tint and lowered its
    metalness (a 0.7-metalness surface with no environment map in the scene
    reflects nothing and renders near-black regardless of direct light —
    the single most important interactive surface in the level was also the
    least visible thing in the room).
  - **A follow-up environment-map fix was built, measured, and reverted.**
    The physically "correct" answer to the reflective-wall problem is a
    real environment map so metallic surfaces have something to reflect;
    built one with `THREE.PMREMGenerator` and it fixed the wall visually —
    but it also made `test_movement.js` start failing (deceleration and
    ramp-climb assertions came up short of committed-baseline values, with
    *identical* numbers across repeated runs, which is what a real
    behavioral change under a fixed-timestep loop looks like, not flaky
    variance). Root-caused via a same-page A/B against a fresh page load
    rather than assumption: the env map's per-fragment IBL sampling cost
    enough frame time on this environment's software renderer that the
    fixed-timestep accumulator's step cap made simulated time fall behind
    real time. Reverted the env map entirely (the metalness/emissive fix
    above already solved the actual visible problem) and re-ran
    `test_movement.js` — every value matched the committed baseline exactly.
  - Full regression suite (11 Playwright test files) re-run clean after the
    final state: zero failures, zero console errors.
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

7. **`RicochetSystem._reflect()`'s degenerate-normal fallback silently
   no-opped some bounces.** When a fast bolt ends up fully inside a
   reflective box in a single physics step (routine for a thick wall, or a
   steep/oblique entry angle), the clamp-to-surface vector used to derive
   the bounce normal degenerates to zero length. The fallback for that case
   was a hardcoded `(0, 1, 0)` normal — a no-op for any horizontally-
   traveling bolt (`v·n = 0`), so the bolt silently kept its original
   velocity, incremented `bounces`, and eventually hit `MAX_BOUNCES` and
   despawned with zero visible effect. Two different-looking symptoms both
   traced back to this one bug: a thin wall at a steep angle produced an
   apparent "pass-through," and a thickened wall (widened specifically to
   fix the first symptom, which only made it worse) produced bolts that
   vanished after silently bouncing three times in place. Caught by
   monkey-patching `ricochet.update` to log every bolt's exact
   position/velocity/bounce-count per physics step — coarser before/after
   snapshots weren't fine-grained enough to see what was happening *inside*
   the collision box. Fixed by computing the minimum-translation-vector
   axis (the same approach `CollisionWorld.resolveHorizontal` already uses
   for the analogous "center already inside the box" case) instead of the
   broken fallback; re-verified with the same diagnostic showing a single
   clean bounce with no y-drift.
8. **The vault's "block direct shots" wall also blocked the intended bank
   shot.** After fixing the reflection math above, the ricochet puzzle
   still failed end-to-end: a traced bolt bounced correctly off the canyon
   wall but then vanished a few steps later without reaching the switch.
   Reproducing the exact same trajectory in isolation (position logged
   every 80ms) showed the bolt disappearing right as its x crossed into the
   blocking wall's x-range (13–19) at a z inside the wall's z-band — the
   wall placed in front of the switch to stop a naive straight-line shot
   was wide enough to also clip the diagonal bank-shot path, which crosses
   that same z-band further west (x≈11–13) than a straight shot would.
   Fixed by narrowing the wall's west edge from x=13 to x=14, past the
   point where the diagonal has already bent north of the z-band; verified
   by re-running the *full* `test_dustwake.js` sequence (not just the
   isolated trace) and confirming `vaultGate.open` flips via the actual
   bank shot rather than the direct-fire fallback check.
9. **The relic's grapple anchor aimed correctly but the release flung the
   player past the ledge it was meant to land on.** The lariat's cone-aim
   check flattens the camera's forward vector to horizontal before
   comparing it against the (unflattened) direction to the target, so
   camera *pitch* turns out to be irrelevant to whether a grapple point is
   found at all — the initial suspicion that this was a third inverted-
   pitch bug (this session had already found two unrelated ones) was wrong,
   disproven by logging the live dot-product value, which cleared the aim
   threshold correctly regardless of pitch. The actual defect was
   downstream: `_releaseGrapple`'s fixed momentum-boosted exit velocity
   (pull speed × 1.15, mostly vertical for a near-overhead anchor) is tuned
   for long swings across open space, and launched the player clean over
   the narrow arch-top ledge it was aimed at, landing 13 units away on open
   ground. A grid sweep of alternate anchor positions (logged via
   Playwright, not guessed) showed the overshoot distance barely changed
   regardless of anchor placement — it's dominated by the fixed release
   speed, not anchor position — so retuning the anchor wasn't the fix.
   Traced the actual post-release trajectory's apex (~7.0, 7.7, 14.9
   in-world) and added a small rock outcrop collider there instead of
   fighting the momentum, then moved the relic onto it; verified the player
   now lands and stays grounded within pickup range, reachable via the real
   grapple-swing route rather than a teleport stand-in.

All nine were caught by writing targeted Playwright scripts that poll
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
- Dustwake Basin builds with exactly 4 checkpoints and 3 badge objects, and
  the level's generative music starts on entry.
- The exploration badge (turbine top) auto-collects on overlap and persists
  to `SaveManager`; the combat badge stays `active: false` until the ranch's
  3 enemies are all defeated, then reveals and is collectible; the puzzle
  badge is reachable only after the vault gate is actually open.
- The ricochet puzzle's real solution works end-to-end: firing from the
  marked spot at the traced bank angle bounces once off the canyon wall,
  reaches the switch, and opens `vaultGate` (`open: true`) - not just the
  direct-fire fallback used to isolate switch/gate wiring from puzzle-angle
  tuning.
- The hidden relic is reachable via its real intended route: firing the
  lariat at the arch-side grapple point from the documented spot engages
  `GRAPPLING`, and the player lands on the rock outcrop and auto-collects
  the relic without any teleport assist.
- Fully clearing all 3 badges + the relic in one run and returning to the
  hub flips Door One to `unlocked: true` with the "Door One grinds open"
  message - live proof the level's progress reaches the hub, not an
  assumption from reading `GameConfig`.
- Returning to the hub via the level's own archway tears down
  `DustwakeBasin` and rebuilds `Hub` (`hasDB: false` immediately after), the
  same verified two-way transition pattern Milestone 6 established.
- Progress (badges + relic) survives a full page reload.
- A dedicated repeated-transition leak check (hub ↔ Dustwake Basin, 4 round
  trips) shows the hub-side scene graph, draw calls, geometry count, and
  texture count are bit-for-bit identical to the pre-level baseline every
  single time - the new level's much larger prop count (turbine, ranch
  fence, vault, arch, settlement, wagon) introduces no additional leaks
  beyond what Milestone 6's disposal fixes already cover.
- Zero console errors across every Dustwake Basin test pass.

### Not yet implemented (honest gap list)

This is a large, multi-week-scope brief. What exists above is a genuinely
solid, tested engine + movement + camera + character foundation. Not yet
built:

- The two more elaborate enemy classes from the brief, Coffin Frame
  (collapsible construction robot that attempts to rebuild itself) and
  Contract Clerk (holographic-barrier support unit) — the four simplest
  classes are done; these two are meaningfully more complex state machines
  and were left for when a real level needs them.
- Nine more campaign levels, the three regional minibosses, and the VEX-9
  three-phase final battle. Dustwake Basin (Milestone 7) is the one real,
  finished level. Door One still points at the movement/combat test range
  as its `destination` (an honest placeholder, unchanged from Milestone 6 —
  Dustwake Basin has its own always-open hub archway rather than being
  gated behind Door One, since a new player needs to be able to reach a
  level before earning anything). Doors Two and Three have fully working
  requirement/unlock logic but `destination: null` — interacting with an
  unlocked one currently says so plainly ("This region is not built yet")
  rather than pretending to go anywhere.
- A data-driven `LevelManager` that constructs a level's *world geometry*
  from data. Milestone 7 added a real manifest (`LevelManifests.js`) for
  objective/badge/relic/music metadata, and `LevelKit.js` factored the
  shared prop-building calls out of hand-built level classes — but the
  geometry itself is still assembled by a bespoke class per level
  (`DustwakeBasin.js`, following `TestRange.js`/`Hub.js`'s pattern), not
  read from a level-shape data file. Nine more levels means this is worth
  revisiting, but building one full level first (rather than guessing at a
  data schema no real level had exercised yet) was the deliberate
  Milestone 7 call.
- Hub building interiors — the saloon/repair shop/jailhouse/observatory are
  exterior facades with a doorway silhouette, not enterable spaces. The hub
  is walkable/explorable at the exterior/plaza level the brief describes,
  but "explorable" doesn't yet extend indoors.
- Bounty board is a static prop showing progress on interact (E), not a
  continuously-updating in-world display.
- Only one level (Dustwake Basin) has a music palette; `MusicSystem` reads
  it from the level manifest, so wiring up the other nine is just adding
  data, not new code.
- Mobile touch controls are implemented and bound but only verified by
  code review / viewport resize, not on a real touch device.
- Gamepad input is fully implemented against the standard Gamepad API
  mapping but not yet verified with physical hardware (no gamepad available
  in this environment).

### Next task to resume on

Start **Milestone 8**: the brief's remaining scope is 9 more campaign
levels, 3 regional minibosses, and the VEX-9 final battle. Dustwake Basin
(Milestone 7) is the proof-of-concept for the level-building pattern; the
next milestone should either produce campaign level 2 following that same
pattern, or (worth deciding deliberately, not by default) invest in the
data-driven `LevelManager` noted in the gap list above before levels 2-10
compound the cost of not having one. Concretely:

- Reuse the now-proven Milestone 7 pattern: a `LevelManifests.js` entry for
  objective/badge/relic/music data, a hand-built level class using
  `LevelKit.js`'s shared prop builders, `BadgePickup`/`RelicPickup` for
  collectibles, and a hub archway or gated door for entry.
- Give the new level at least one enemy type not yet used in a real level
  (`SpurWalker`, `ClaimJumper`, or `LanternEye` — Dustwake Basin's ranch
  only used the base patrol/attack loop) and consider whether this is the
  moment to build one of the two more elaborate enemy classes from the
  brief (Coffin Frame, Contract Clerk) that were deliberately deferred
  until a real level needed them.
- Decide whether Door One should keep pointing at the test range or start
  pointing at a second real campaign level once one exists — currently an
  honest placeholder, per the gap list above.
- Verify the same way every prior milestone was verified: automated
  Playwright runs against live engine state (position, save contents,
  objective flags, and — as Milestone 7's diagnostics kept demonstrating —
  don't trust a single before/after snapshot or a first attempt at level
  geometry; trace the actual trajectory/position data before concluding
  something is broken or fixed), not visual inspection alone.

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
