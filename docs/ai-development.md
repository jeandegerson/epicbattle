# The Armed Man: AI development

**Development branch:** `ai-development`. **Production:** `gh-pages` on GitHub Pages only.
**Historical first baseline:** [v0.3.37, ed4e4ac](https://github.com/jeandegerson/thearmedman/commit/ed4e4ac1b8b0ea4f19b5a5a143db1e756f280fe5). The public HTML, loader and Worker matched this commit byte for byte on 2026-12-14. No behavior change or production deploy in this baseline patch.

## Reproduce

```sh
node --test test/ai-baseline.test.js
node --test
node bench/ai-baseline.cjs pages-battle-worker.js 2 3900 '^(bows|cavalry|shieldLine|mixed|giant|dragon|wizard|pivot)$' > /tmp/ai-candidate.jsonl
node bench/ai-baseline.cjs pages-battle-worker.js 2 9300 '^(pivot70|screenedCrossbows)$' >> /tmp/ai-candidate.jsonl
node bench/ai-report.cjs bench/baselines/utility-v0.3.54.jsonl /tmp/ai-candidate.jsonl
```

The historical matrix uses eight scripted recruitment strategies on both sides with seeds 8701 and 17402 (32 matches). The current matrix adds a strategy switch at 70 seconds and a screened crossbow army (40 matches total). The original eight run up to 130 seconds, the two new cases up to 310 seconds, at 30 ticks/second. It runs the **current Pages Worker**, not the older standalone server. Recruits start with ordinary gold and use actual costs, income, army caps, uniqueness, collision, towers, morale and damage. It samples every third tick and retains per-side, per-unit diagnostics: prolonged inactivity near combat, movement commands with little displacement, near-identical physical positions, retreat, rapid turns, and candidate ranged opportunities. Candidate counters are *not* proof of a bug: check the replay context and note that effective art layering is distinct from raw positions. For example, the archer window counts retreating samples with a reachable-looking enemy tied up near a friendly tower, and a separate sample count records whether the archer committed to a shot. These are not counts of distinct shots. Inspect role histograms, not simply CPU win rate.

Timing outside the VM is reported separately and excluded from pinned deterministic rows. It measures desktop/headless engine work, not rendering, mobile FPS or networking. Run cases serially to compare CPU cost without parallel load variance. For isolating a potential issue, pass an optional case regex, e.g. `'^cavalry$'`, and keep settings identical when comparing.
For the seed-8701 mixed match run serially, mean Worker step time was 1.004 ms and 0.789 ms on the two sides (local VM only; maxima 17.46 and 21.125 ms). Re-measure in the same environment before interpreting small differences.

## v0.3.37 historical baseline

- **5 CPU wins, 6 scripted wins, 21 timeouts** at 130 seconds. All nine types appeared (banner knights included); zero cap, gold-balance or non-finite-state violations.
- CPU lost 3 of 4 against pure cavalry and 3 of 4 against an opening bow line that switched to cavalry and spears, with the remaining match in each set timing out. No conclusions about long-match win rates.
- Longest sampled CPU inactivity flag: a banner knight near combat for 465 ticks (15.5 s). Scripted troops registered 806 near-identical position samples; investigate visible consequences before changing formation spacing.
- Retreating archers had 1,514 candidate firing-window samples across both sides and attempted or were already firing on 1,376. Review the remaining windows in controlled reproductions before assuming they were all missed shots.
- Original test suite: **198 pass / 6 fail**. Three client walking-preview tests, the broken-shield torso drawing test, and two mounted friendly-crossing travel assertions already fail at the verified live commit. Reproduce those on the paired baseline and fix or retire only with evidence; don't treat a regression as known merely because the overall count is unchanged.

## Current baseline: v0.3.54

**Known-good served rollback checkpoint at this check:** [e8f5a5a](https://github.com/jeandegerson/thearmedman/commit/e8f5a5ad671a1a4e57d1729d3c1bd3633652640e). Recheck it before future releases; do not revert to v0.3.37 by default. Public bytes matched HTML `d47ad3fe20bcd000670b5c60da2595c82c1ac559`, loader `d0cd58696d30ca596642acca59fa056c769fd7be` and Worker `10ab60715bc7ed6c8a266bc37b9ed3190a08ac7c`. This is a byte check, not a phone performance test. Branch sync preserves all current gameplay, visuals and networking; no new production release here.

- Across 40 fixtures: 3 CPU wins, 11 scripted wins, 26 timeouts, all ten unit types exercised and zero cap/economy/finite-state violations. The late pivot won all four matches against the CPU; the screened crossbow composition won three of four.
- At 130 seconds, all four pure cavalry matches timed out; one CPU gate was breached. The old 30-second pivot gave two CPU losses and two timeouts. Don't diagnose a generic failure versus cavalry from the v0.3.37 results alone.
- The stronger reproducer is the **70-second switch from bows/knights to spearmen, cavalry and axemen**, after the first income increase. Run `AI_TRACE=1 node bench/ai-baseline.cjs pages-battle-worker.js 2 9300 '^pivot70$'` for per-second treasury, order, living spear positions and incoming cavalry. Seed 8701, CPU side 1: 29 gold and no spears at 70 s, first enemy lancer deployed at 71.0 s, first defending spear recruited at 80.5 s, second at 98.5 s. At 90 and 95 s no spear remained alive although the first horse was well into the CPU side. Loss at 123.2 s. Compare readiness and arrival of a *supported* screen, not just perceived threats or recruit count. Include fresh held-out seeds before a release decision.
- Equal-gold reports now treat castle victory as decisive even with both armies alive, and assign mirrored objectives to the proper composition. Six archer/dragon fixtures at 200 gold now report six archer wins: three castle captures and three eliminations. That test starts with open gates and no garrisons, so don't infer a full-match balance change.
- Test suite on unmodified v0.3.54: 216 passed, 9 failed. With diagnostic-only changes: 223 passed, the same 9 failed (previous six plus ink/audio, mounted-shield visual, and HUD terrain assertions). Confirm these individually before releasing related changes.

## Next work

1. Add controlled perception scenarios for threatened archers: an exposed tower attacker, sudden mounted threat, losing line of sight, a target dying mid-windup. The initial utility layer scores normal, retreat and opportunity intents; only the opportunity currently directly changes movement/combat. Make validity and switching reasons observable before expanding the policy.
2. Diagnose the late pivot and the two mounted test failures. Use the trace to distinguish spending, slow arrival, and missing coordinated cover. Do not compensate with bonus gold or stats.
3. Build on this with stable personal traits and experience, groups with roles, safe retreat/rally/rejoin and commander adaptation. Use the banner and crowded front as formation regressions. Do not bundle multiple behavior changes without independent evidence.

## Release gate and rollback

Keep work on `ai-development` first; each change should have a targeted regression/reproducer plus matching baseline/candidate runs on both sides. Cover all roles, compare outcomes *and* bad-behavior counts, check full regression results and the user-facing Conquest entry on a phone-size viewport. Don't release while a genuine unresolved regression relevant to the change persists. Before promoting, inspect current `gh-pages` and integrate concurrent changes without overwriting them. Record the last actually served SHA and exact public HTML, loader and Worker hashes for rollback. Publish a fast-forward change to GitHub Pages only once validation passes, then check the public bytes before telling the user it's live. If a later regression requires a rollback, revert just the affected release rather than force-pushing history or wiping unrelated work. Keep diagnostic code out of active per-frame paths.

## 2026-12-15: buying spears sooner did not assemble a line

Verified served v0.3.57 at [8907eee](https://github.com/jeandegerson/thearmedman/commit/8907eee5922ef80e932a9ef08259d673bb88f669), the latest checked rollback checkpoint: HTML `1bb53471e9bdb1a44b84b7bee33a3c3e5b14cafa`, loader `04abe86bc0873e3d3c49acde42be9aeab2d34a75`, Worker `10ab60715bc7ed6c8a266bc37b9ed3190a08ac7c`. The production Worker is identical to v0.3.54.

Tested two recruitment-only responses to an approaching horse: a general spear priority and a narrower override while cavalry is masked by a bow-heavy army. Both lost all four original 70-second pivot fixtures; baseline and the general variant also lost all four held-out (seeds 26103/34804, mirrored). The general version made the ordinary mixed-army set worse (four losses versus one); the narrow change did not improve the target set. Neither is enabled in the Worker. Experimental patches and paired outcomes are under `bench/experiments/`; the wide patch is for Worker-only simulation. Don't promote them.

In seed 8701 on side 1 the first spear arrived at the same time in all variants: the AI had already spent most of its gold by the time the new horse was moving into range. The experiments bought the second spear at 90.2 s instead of 98.5 s, but the first still met the horse without nearby healthy covering units while the opposing bows stayed active. The next experiment should coordinate a spear with existing troops and garrison cover rather than buy more unsupported recruits. No changes to economy, strength, visuals, or production.

The bench now counts crossbow bolts separately (both bow classes share the same AI role) and records positions of available covering troops in trace mode. The previous pinned outcome records remain historical; regenerate candidate diagnostics before comparing arrow/bolt counts. The nine pre-existing test failures reproduced on unmodified v0.3.57.

## 2026-12-16: refresh the baseline and check a home-spear override

Rebased the **measurement**, not the old development Worker, onto the
actual production rules. The production Worker from v0.3.103 is unchanged
in v0.3.104 (a texture-only release) and matched the served JavaScript.
The new reproducible results are in `bench/baselines/utility-v0.3.103.jsonl`.

- 40 deterministic games, both mirrored sides and all ten unit types:
  **1 CPU win, 12 scripted wins, 27 timeouts**; zero cap, economy or
  non-finite-state violations. Pure cavalry no longer took a win in this
  matrix (one CPU win, three timeouts), but both mixed-army pivots and the
  screened crossbows defeated the CPU in all four of their respective games.
- Experiment: when a mounted enemy is moving toward a castle within 1,050
  world units and the CPU has no healthy spear close to home, buy a spear
  before a crossbow or the ordinary selection, if it is affordable.
  Replayed all 40 games; deterministic diagnostics, deployments and
  outcomes were identical to the baseline. The override adds nothing at
  this trigger and was not activated in production. The Worker-only
  experiment is in `bench/experiments/home-spear-v0.3.103.patch`.
- All seven AI benchmark tests passed. A better next target is to create
  support from troops already alive when the opponent switches composition,
  and to inspect the screened crossbow approach separately rather than
  adding another purchase priority.

To reproduce, run the matrix commands above with the production Worker
from `0516aba4c400ade5a04dada549c85f3b32d197ea`, then with the experiment
applied to that Worker. Compare the results against the new baseline file.
