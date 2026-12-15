# Fixed-recruit cavalry replays

Status: investigation and experimental second-rank warning only. Production remains v0.3.74 (`bab19e0`). The ranged pilot at `ff241fb` is the parent; this experiment is separate.

Repro:
```sh
git show bab19e0:pages-battle-worker.js > /tmp/live-worker.js
git show ff241fb:pages-battle-worker.js > /tmp/ranged-worker.js
SPEAR_DETAIL=1 node bench/cavalry-fixed-replay.cjs /tmp/live-worker.js /tmp/ranged-worker.js 34804 0 40
SPEAR_DETAIL=1 node bench/cavalry-fixed-replay.cjs /tmp/live-worker.js pages-battle-worker.js 34804 0 40
```

The harness records the baseline's purchases and replays them for both builds, while running the normal commander observation/think cadence. It checks actual successful purchases by team, unit type, and tick. It pins the damage and critical roll streams and records positions, orders, stamina, grounding, brace state, incoming riders, horse health, and damage frames. Behaviors still affect game state and random call ordering after divergence; these are matched tactical replays, not identical trajectories.

In the river red-side replay, both builds braced their first rank for the first pass. The fine trace corrected the coarse one: the first two spearmen **were braced at impact on the second pass too**. In the ranged pilot at tick 557, they lost 36 and 33 HP while braced, were knocked off their feet, and were finished at tick 560. On live, the corresponding impact at tick 560 cost 28 and 26 HP; they survived that follow-up. Ranged allies had already released five projectiles versus four on live immediately before the respective pass. Thus an absent first volley or absent initial brace does not explain this reproducer. The timing and re-formation after impact remain the priority; the trace does not isolate the cause of the different impact strength.

Experiment: a second spear rank reads an incoming rider reaching the front rank's local warning range. A soldier may drop an early wind-up but does not erase an active strike; stamina and bracing damage are unchanged. Six targeted tests cover warning, disengaging horse, stamina/grounding, and attack commitment on both sides. Full suite 281 passed with the same seven outstanding live assertions.

Four free-running cavalry cases at 180 seconds: live had one CPU win, three unfinished; the previous ranged pilot had one CPU win, one unfinished and two CPU losses; adding the rear-rank cue yielded one CPU win, two unfinished and one loss. River red improved from a loss at 119s to unfinished, but its own gate was breached at 131s; river blue lost at 96s. Isolated rear-rank cue, earlier linked-front cue, and priority targeting of the incoming horse also failed to clear both river sides. Do not publish any of these variants yet. Test a temporary handoff to the grounded rear rank when the front is knocked out of position; let hurt spears rally behind their line rather than pursue. Preserve single-unit combat, costs, damage and fair mirrored rules.

## Rear-rank handoff follow-up

Implemented on this experiment branch only. One fit, grounded reserve takes the gap after a nearby spear is knocked down. It braces in place if the rider is already close, and can finish a brief commitment without switching every tick. It does not spend automatic stamina, change damage, interrupt a committed attack, or force an exhausted reserve into the gap. No tower, economy, renderer, or Arena changes.

The real Worker tick and both mirrored role fixtures passed (42 focused tests, 290 full-suite passes and the same 7 existing failures). With purchases fixed in the red river reproduction, sampled handoffs include a covering step at tick 555 and a brace at tick 558. At 21 s the handoff kept three spearmen alive versus two for the preceding candidate; by 36 s it had none, versus one for the preceding candidate and two on live. This is a short-lived relief, not a stable formation.

Free-running release check (three-minute horizon):

| Map fixtures, both seats | Live: wins/losses/unfinished | Handoff: wins/losses/unfinished |
| --- | --- | --- |
| River + woodland (2 seeds) | 1 / 0 / 3 | 2 / 2 / 0 |
| Grassland + uplands (2 held-out seeds) | 1 / 2 / 1 | 0 / 3 / 1 |

The two river games are still losses on the combined candidate. Bracing without stepping did not fix them. Adding the handoff by itself to the live Worker removed one river loss but created another; we are not using the isolated experiment as an automatic release shortcut.

Next: test a shared regroup order for the spears and their ranged cover after a hard impact, with enough space for the wounded rank to fall behind. Reuse this fixed-recruit replay; measure surviving spears and continued coverage at 21, 30, and 36 s, then rerun all four cavalry maps and the bow-stall gate. Keep live v0.3.74 in place until a stronger result.

## Shared fallback: improves the first recovery, not the battle

The saved fallback assigns a nearby, bounded regroup to hurt spears and their ranged screen, keeps one grounded spear covering the line, and lets ranged troops already behind that sentry keep shooting. A fixed anchor, short expiry, and cooldown prevent a perpetual retreat. It replaces the previous one-reserve experiment in the tick dispatcher instead of stacking both. It changes no costs, combat statistics, or movement physics.

48 focused tests passed, and the full run had 296 passes, with the same seven known failures as live. In the fixed-purchase red river replay, at 21 s the new group retained four spears and one enemy horse remained, versus three spears and two horses on live. At 30 s it had just one spear vs three live, even though its ranged support had fired 25 projectiles vs 19. More supporting shots and a short-lived fallback are therefore not sufficient to keep the line intact.

The integrated fallback lost two of the four river/woodland encounters; live lost neither by 180 s. Shorter fallback and a stricter trigger did not pass either. An isolated live-plus-fallback variant initially looked safer because it lost none of those by 180 s, but at a 360-second horizon the red river game was still unfinished where live won in 210 s, and the red woodland game flipped from a CPU victory at 196 s to a loss at 312 s. Held-out grassland and upland matches also remained mixed. Keep the feature off production.

Next experiment should test the group before the hit, not another retreat override: assign a shared holding point, a first spear rank, a second rank far enough back to avoid the same disruption, and specific bow support. Validate both first impact and recovery with fixed purchases before adjudicating by free-run victories. Retain this fallback experiment for comparison and leave v0.3.74 live.
