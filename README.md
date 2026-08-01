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

Debug overlay (F1) cheats: **T** teleport to last checkpoint, **I** toggle
invulnerability, **L** refill health/energy (session-only — never written to
the save file, per spec).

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
- **Milestone 4 (foundation) — Character.** Original procedural low-poly
  drifter (`src/player/PlayerModel.js`): wide-brimmed helmet, short poncho,
  utility belt, magnetic boots with a glowing stripe, holstered sidearm,
  coiled lariat — built entirely from grouped primitives, no imported rig.
  `PlayerAnimator` drives idle bob, run cycle, jump/fall pose, dodge lean,
  and boot-slam wind-up/impact, all procedurally (sine/damp-based, no baked
  clips).
- Supporting systems: `AudioEngine`/`SFX` (Web Audio synthesis for jump,
  land, footstep, dodge, boot slam, lariat, ricochet, damage, pickups,
  doors, checkpoints — no sample files), `ParticleSystem` (custom
  per-particle-size/alpha shader for dust/spark bursts), `SaveManager`
  (versioned `localStorage` save with migration chain and corrupt-JSON
  recovery), `QualitySettings` (desktop/mobile presets + dynamic
  resolution/quality stepping from a rolling frame-time average), full debug
  overlay (F1: FPS, frame time, draw calls/tris, player state/velocity/
  grounded/jump state, camera state, quality preset) with session-only debug
  cheats that never touch the persisted save.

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

All four were caught by writing targeted Playwright scripts that poll
`window.__STARSPUR__`'s live state (position/velocity/state/camera) while
driving real keyboard/mouse input against the running game — see the
"Bugs found and fixed" list above; nothing here is asserted without having
actually reproduced it once and re-verified the fix.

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
- Zero console errors across every one of the above passes.

### Not yet implemented (honest gap list)

This is a large, multi-week-scope brief. What exists above is a genuinely
solid, tested engine + movement + camera + character foundation. Not yet
built:

- Combat: lariat targeting/pull/grapple-swing, ricochet sidearm projectile +
  bounce-off-marked-surfaces, hit reactions, stun states.
- Enemy sandbox (Tumble Unit, Spur Walker, Claim Jumper, Lantern Eye,
  Coffin Frame, Contract Clerk) and their AI/telegraph/defeat/rebuild logic.
- Last Chance Station hub, the three locked doors, NPC dialogue, level
  launch/return flow.
- All ten campaign levels, the three regional minibosses, and the VEX-9
  three-phase final battle.
- Collectibles (Bounty Badges / Starspur Relics) and objective tracking —
  the save schema and HUD counters exist and are wired, but nothing in the
  world grants them yet.
- Procedural music (SFX synthesis exists and is wired in; no music loop
  yet).
- Mobile touch controls are implemented and bound but only verified by
  code review / viewport resize, not on a real touch device.
- Gamepad input is fully implemented against the standard Gamepad API
  mapping but not yet verified with physical hardware (no gamepad available
  in this environment).

### Next task to resume on

Start **Milestone 5 (Enemy Sandbox)** after finishing the combat half of
Milestone 4 (lariat/ricochet/grapple against real targets) — build a small
enemy test arena reusing `TestRange`'s pattern, implement `EnemyBase` plus
the four simplest enemy classes, and verify patrol/detect/telegraph/damage/
defeat behavior the same way this session verified movement: automated
Playwright runs polling live engine state, not just visual inspection.

## Architecture

```
/index.html          entry HTML, import map (three -> vendor/three/three.module.js)
/styles.css           all UI chrome (loading, HUD, pause menu, debug overlay)
/vendor/three/        pinned Three.js r160 build (no CDN dependency)
/src/main.js          boots Game
/src/core/            GameEngine (renderer/scene/camera/fixed-step loop), InputManager,
                       QualitySettings, DebugOverlay, ParticleSystem, Game (composition root)
/src/player/           PlayerController (movement state machine), OrbitCamera,
                       PlayerModel (procedural rig), PlayerAnimator
/src/world/            CollisionWorld (box/ramp/platform collision), TestRange, Sky
/src/audio/            AudioEngine (Web Audio synth core), SFX
/src/data/             GameConfig (all story/naming strings), SaveManager
/src/ui/               UIManager (DOM wiring for loading/HUD/pause/debug)
/src/utils/            MathUtils, ProceduralTextures (canvas-generated)
```

Levels are meant to be data-driven (see `Level 1` example in the original
brief); `TestRange` is currently hand-built as a proving ground and should
be the template for the manifest-driven `LevelManager` once campaign
production starts.

All names (`STARSPUR`, `Ada Quill`, `VEX-9`, `Praxis Frontier Automation`,
`Last Chance Station`, etc.) live in `src/data/GameConfig.js` and are not
commercially cleared — they're placeholders by design, per the brief.
