# Shared ranged-support pilot

Status: implemented on `ai/ranged-support`, **not deployed**. Baseline: live v0.3.74 (`bab19e0`).

One worker policy arbitrates between a protected shot, moving behind the screen, dodging/separating, and reinforcing a threatened tower. A tower preview doesn't change the roster until it wins. Decisions carry a short continuity bonus, but a new threat removes the unsafe action immediately. Once committed to a shot, the fighter checks that the target and line remain valid. The existing bow routine against dragons and siege/courtyard fallback remain in place. No combat statistics or economy changed.

Validation: 9 new tests pass. Full suite 272 passed, with the same 7 outstanding failures as the last live run. Mirrored controlled tests cover both ranged classes firing actual projectiles without leaving their screen, retreating from a charge, not firing through a closed gate, and weighing a legal shot against tower duty.

Final candidate vs. live, 16 paired held-out fixtures (woodland and river, both sides, mixed/bows/cavalry/pivot), 180 s horizon: live 5 CPU wins, 3 scripted wins, 8 unfinished; candidate 4 CPU wins, 2 scripted wins, 10 unfinished. One all-bow matchup went from a CPU win in 89 seconds to no gate breach at 180. This is not parity failure and not a reason to tune damage; it is a release blocker for this initiative until we understand the stalled advance. The first exploratory sweep before retaining the old anti-dragon routine also saw two more timeouts, despite better cavalry/pivot outcomes.

Reproduce: `RANGED_SEEDS=43505,34804 node bench/ranged-support.cjs BASE_WORKER CANDIDATE_WORKER 180`. Bench outputs intent sample counts, shots, first gate breach and garrison participation. Use a longer horizon on the reproducer and trace how often unsupported archers pick a stationary shot instead of moving with a push. Test a narrower fire-first rule for protected archers and rerun matched opening, late pivot and siege cases before promotion.
