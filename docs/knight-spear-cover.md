# Knights cover nearby spears with the existing shield

A ready knight already ahead of a nearby spearman can angle its shield at a reachable shot headed for the spearman. The proposed interception is checked against the same shield geometry used for actual arrow impacts, and the shield uses its usual stamina and bolt chip. The knight does not change formation or move an ally. Personal defense and committed actions take precedence. A nearby charge or close enemy stops the escort guard, so spearmen can still fight normally. There are no damage, economy, mechanics or graphics changes.

In the controlled raised-ground fixture on both sides, the knight diverted all six reachable bolts from the spear. The six spearmen avoided their previous 42 damage each; the six knights took the ordinary 13 damage per shielded bolt. The reachable ordinary arrows were intercepted with zero health damage, while high, distant and cavalry cases did not trigger the rule. This test is about reachable shots, not immunity across a whole army.

Reproduce: `node bench/shield-spear-encounter.cjs BASE WORKER`. Full-match check: `RANGED_SEEDS=26103,17402,43505,34804 RANGED_SCENARIOS=cavalry node bench/courtyard-matches.cjs BASE WORKER 300`.

Rollback checkpoint: v0.3.81 (06f65770ef60397caf3ebf13c543a8dc4c7095fa).
