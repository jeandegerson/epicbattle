# Prepared spear reserves (v0.3.75)

This release is based directly on v0.3.74, not on the earlier ranged, handoff or retreat prototypes. When a moving cavalry threat approaches a group of at least three fit spearmen, the nearest two keep the existing frontline behavior, and additional spears make room for a second line before impact. The reserve covers a fixed local point for at most 56 ticks, braces only when the horse reaches its own engagement range, and leaves its formation when the threat clears. Both teams use the same rule. No health, damage, stamina, recruitment, economy or visual changes.

Alternatives tested but not deployed: moving both ranks, retaining orders through a longer pause, excluding steep footing, and requiring two riders. The front-rank overrides added cavalry losses in at least one mirrored match; the final version leaves the front untouched.

Battle gate: eight mirrored cavalry matches over river, woodland, grassland and uplands, at 300 seconds. Live: five CPU wins, three CPU losses. Candidate: six wins, one loss, one unfinished. Two live losses became wins. One win became unfinished after breaching the opposing gate at almost the same time as live. No new losses appeared in this sample. Four mixed and four bow matches at 180 seconds matched the live outcome and gate state. The fixed-purchase river replay showed one more spear alive at 21 s but one fewer at 30 s, and both versions had two at 36 s; the change helps some charges, not all.

Regression: 28 focused tests cleared, full run 270 passed with the same seven known failures. Emulated phone Conquest opened and recruited three spearmen and an archer without errors. Keep the verified v0.3.74 assets/commit as rollback.

Reproduce: `RANGED_SEEDS=26103,17402,43505,34804 RANGED_SCENARIOS=cavalry node bench/prepared-rank-matches.cjs BASE WORKER 300`. Replay exact purchases: `SPEAR_DETAIL=1 node bench/prepared-rank-replay.cjs BASE WORKER 34804 0 45`.
