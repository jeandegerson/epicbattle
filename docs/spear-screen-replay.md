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
