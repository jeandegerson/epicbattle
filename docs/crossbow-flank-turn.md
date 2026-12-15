# Crossbowmen turn before firing at a new flank target

A crossbowman who had started drawing could acquire a target on the other side but remain facing the old target. Releasing that draw sent the bolt in the old direction and started the usual reload even though the new target was behind the unit. A crossbowman now abandons a draw when its selected target is on the wrong side and requests a turn through the existing facing rules. A valid target that stays in front keeps its draw; the presence of a second target on the other side does not override it. Statistics, normal reload duration, facing debounce, regular archers, and special siege orders are untouched.

In twelve mirrored flank encounters (a target disappears or crosses behind mid-draw), the first bolt went toward the new threat and needed only one turn. The test Worker could fire toward the rear 77 ticks, or about 2.6 seconds, sooner than baseline because it no longer wasted the first shot and had to reload it. The six retained-target fixtures kept the original direction and shot timing. These are scripted openings, not a claim that a lone crossbowman always survives a flank.

Reproduce: `node bench/crossbow-flank-encounter.cjs BASE WORKER`. Full-match checks: `RANGED_SEEDS=17402,34804 RANGED_SCENARIOS=mixed,pivot,escorted node bench/courtyard-matches.cjs BASE WORKER 300`.

Rollback checkpoint: v0.3.82 (402423172288b2fbfa3195ae269a9eadf1e25320).
