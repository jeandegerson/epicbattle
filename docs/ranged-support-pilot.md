# Shared ranged-support pilot

Status: implemented on `ai/ranged-support`, **not deployed**. Baseline: live v0.3.74 (`bab19e0`).

One worker policy arbitrates between a protected shot, moving behind the screen, dodging/separating, and reinforcing a threatened tower. A tower preview doesn't change the roster until it wins. Decisions carry a short continuity bonus, but a new threat removes the unsafe action immediately. Once committed to a shot, the fighter checks that the target and line remain valid. The existing bow routine against dragons and siege/courtyard fallback remain in place. No combat statistics or economy changed.

Validation: 9 new tests pass. Full suite 272 passed, with the same 7 outstanding failures as the last live run. Mirrored controlled tests cover both ranged classes firing actual projectiles without leaving their screen, retreating from a charge, not firing through a closed gate, and weighing a legal shot against tower duty.

Final candidate vs. live, 16 paired held-out fixtures (woodland and river, both sides, mixed/bows/cavalry/pivot), 180 s horizon: live 5 CPU wins, 3 scripted wins, 8 unfinished; candidate 4 CPU wins, 2 scripted wins, 10 unfinished. One all-bow matchup went from a CPU win in 89 seconds to no gate breach at 180. This is not parity failure and not a reason to tune damage; it is a release blocker for this initiative until we understand the stalled advance. The first exploratory sweep before retaining the old anti-dragon routine also saw two more timeouts, despite better cavalry/pivot outcomes.

Reproduce: `RANGED_SEEDS=43505,34804 node bench/ranged-support.cjs BASE_WORKER CANDIDATE_WORKER 180`. Bench outputs intent sample counts, shots, first gate breach and garrison participation. Use a longer horizon on the reproducer and trace how often unsupported archers pick a stationary shot instead of moving with a push. Test a narrower fire-first rule for protected archers and rerun matched opening, late pivot and siege cases before promotion.

## Follow-up: only stop for a screened volley

The branch now keeps independent bow skirmishing on its existing behavior, requires cover between a fighter and its actual target to start a stationary volley, and has a trailing ranged fighter catch an advancing screen before starting a shot. A valid shot already in progress can finish unless danger makes it unsafe. Three new tests cover moving versus settled screens (both sides) and an unsupported ranged group. Full suite: 275 pass, same 7 existing failures. A phone-sized browser CPU smoke test opened Conquest and successfully recruited a spearman, knight, and crossbowman.

Four repeated all-bow fixtures (river and woodland, both directions) went 4/4 to the CPU, as on live. The key river reproducer (seed 34804, CPU blue) took 331 seconds and the scripted army won in the first pilot extended run. The revised build won in 99 seconds (live: 89) and breached in 87 (live: 78).

Other 180-second matched fixtures: mixed improved from four unfinished to two CPU wins and two unfinished; late composition shifts improved from three scripted wins and one unfinished to one CPU win, one scripted win, two unfinished. Cavalry regressed from one CPU win and three unfinished to one CPU win, two scripted wins, one unfinished. In the river seed on the red side, the live gate stayed intact through 180 seconds; revised gate was breached at 108 and lost at 119. At second 30, the live AI still had three spearmen on the field and the revised AI had none. That establishes where to look, not why they fell. A last-minute hold-fire exception for shielded shots at incoming cavalry and a fallback to legacy tactics near horses did not resolve both maps.

Keep this branch off production. Next trace the first spear/rider engagement at 15–30 seconds with recruitment fixed in a controlled replay. Measure whether ranged cover arrives and fires before the charge, and where the spear line breaks, before changing ranged cadence again. Repeat the four bow fixtures after any adjustment.
