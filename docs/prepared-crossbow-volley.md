# Covered crossbow shot (v0.3.76)

Conquest crossbowmen already behind an active prepared spear front can take an early shot at the approaching mount. It is not a movement order or a general crossbow reload change. The unit needs real cover, safe space, enough time to fire and a clear lane; ordinary AI takes over when those conditions fail. A bolt still uses its normal damage, reload and collision. Both sides share the same rule. Bow archers remain on their normal AI.

The broader prototype (archers and crossbowmen) turned a cavalry win and an unfinished cavalry game into losses on two upland maps. It is not included in this release. In the narrower build, ten matched cavalry games retained all previous outcomes; one woodland win finished at 148 seconds rather than 156. Twelve mixed-army, bow-only and spear/crossbow escort matchups retained outcomes and gate states.

On a flat-ground mirrored encounter, eight covered bolts landed four to five ticks earlier than baseline. In the six encounters where the rider reached the reference line in the test window, five new bolts arrived at or before contact versus zero in baseline. This is a local timing improvement, not evidence that crossbows generally help every army win. Five focused guards plus an authoritative tick test passed; the phone-sized Chromium smoke test recruited 3 spears and 1 crossbow through the ordinary CPU Conquest menu. No physical-device or live two-phone test. Full suite: 276 passed and the same seven known failures as v0.3.75.

Replay with:
- `node bench/prepared-volley-encounter.cjs BASE WORKER`
- `RANGED_SEEDS=26103,17402,43505,34804,56481 RANGED_SCENARIOS=cavalry node bench/prepared-volley-matches.cjs BASE WORKER 300`
- `RANGED_SEEDS=34804,17402 RANGED_SCENARIOS=mixed,bows,escorted node bench/prepared-volley-matches.cjs BASE WORKER 180`

Rollback checkpoint: v0.3.75 (3f23b8df47689779c5c8a8e694a962c682530244).
