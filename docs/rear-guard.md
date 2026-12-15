# One rear guard, not the whole line

In Conquest, a nearby, fit knight can peel back to meet a foot attacker who is actively threatening a ranged ally. The order is shared by both teams, has a short expiry and cooldown, and keeps at least two fit infantry ahead. An idle enemy, a thin front, a close threat to the knight, or a nearby cavalry charge does not trigger the order. No knight is pulled from an ongoing strike. The task ends when the threat or ally no longer warrants it. Damage, collision, unit prices, siege rules, and mounted behavior are unchanged.

In six mirrored breach fixtures, one knight was assigned within five simulation ticks and turned by tick nine; neither frontline fighter received the rear order. In the longer pursuit fixtures, the knight engaged and the attacker took more damage than on v0.3.84. Archer health was unchanged in those tests, so this is evidence of a more purposeful response, not a claim that archers survive more often. Thin-line, idle-threat, and simultaneous cavalry fixtures did not call a reserve.

Reproduce: `node bench/rear-guard-encounter.cjs BASE WORKER`. In twenty-six long Conquest comparisons across cavalry, archer-only, mixed, pivot and escorted armies, the two builds kept match outcomes, gate states and capture progress.

Rollback checkpoint: v0.3.84 (1dc6576cdaffc427a8ae8fa89e021d8a15610adb).
