# The Armed Man: AI development

**Development branch:** `ai-development`. **Production:** `gh-pages` on GitHub Pages only.  
**First reproducible baseline and known-good live rollback:** [v0.3.37, ed4e4ac](https://github.com/jeandegerson/thearmedman/commit/ed4e4ac1b8b0ea4f19b5a5a143db1e756f280fe5). The public HTML, loader and Worker matched this commit byte for byte on 2026-12-14. No behavior change or production deploy in this baseline patch.

## Reproduce

```sh
node --test test/ai-baseline.test.js
node --test
node bench/ai-baseline.cjs pages-battle-worker.js 2 3900 > /tmp/ai-candidate.jsonl
node bench/ai-report.cjs bench/baselines/utility-v0.3.37.jsonl /tmp/ai-candidate.jsonl
```

The baseline uses eight scripted recruitment strategies with both map sides and seeds 8701 and 17402 (32 matches), simulating up to 130 seconds at 30 ticks/second. It runs the **current Pages Worker**, not the older standalone server. Recruits start with ordinary gold and use actual costs, income, army caps, uniqueness, collision, towers, morale and damage. It samples every third tick and retains per-side, per-unit diagnostics: prolonged inactivity near combat, movement commands with little displacement, near-identical physical positions, retreat, rapid turns, and candidate ranged opportunities. Candidate counters are *not* proof of a bug: check the replay context and note that effective art layering is distinct from raw positions. For example, the archer window counts retreating samples with a reachable-looking enemy tied up near a friendly tower, and a separate sample count records whether the archer committed to a shot. These are not counts of distinct shots. Inspect role histograms, not simply CPU win rate.

Timing outside the VM is reported separately and excluded from pinned deterministic rows. It measures desktop/headless engine work, not rendering, mobile FPS or networking. Run cases serially to compare CPU cost without parallel load variance. For isolating a potential issue, pass an optional case regex, e.g. `'^cavalry$'`, and keep settings identical when comparing.
For the seed-8701 mixed match run serially, mean Worker step time was 1.004 ms and 0.789 ms on the two sides (local VM only; maxima 17.46 and 21.125 ms). Re-measure in the same environment before interpreting small differences.

## v0.3.37 baseline

- **5 CPU wins, 6 scripted wins, 21 timeouts** at 130 seconds. All nine types appeared (banner knights included); zero cap, gold-balance or non-finite-state violations.
- CPU lost 3 of 4 against pure cavalry and 3 of 4 against an opening bow line that switched to cavalry and spears, with the remaining match in each set timing out. No conclusions about long-match win rates.
- Longest sampled CPU inactivity flag: a banner knight near combat for 465 ticks (15.5 s). Scripted troops registered 806 near-identical position samples; investigate visible consequences before changing formation spacing.
- Retreating archers had 1,514 candidate firing-window samples across both sides and attempted or were already firing on 1,376. Review the remaining windows in controlled reproductions before assuming they were all missed shots.
- Original test suite: **198 pass / 6 fail**. Three client walking-preview tests, the broken-shield torso drawing test, and two mounted friendly-crossing travel assertions already fail at the verified live commit. Reproduce those on the paired baseline and fix or retire only with evidence; don't treat a regression as known merely because the overall count is unchanged.

## Next work

1. Add controlled perception scenarios for threatened archers: an exposed tower attacker, sudden mounted threat, losing line of sight, a target dying mid-windup. The initial utility layer scores normal, retreat and opportunity intents; only the opportunity currently directly changes movement/combat. Make validity and switching reasons observable before expanding the policy.
2. Diagnose the cavalry and mid-game pivot losses and the two mounted test failures. Measure whether the AI fails to anticipate, to brace, to position its support, or to finish fights. Do not compensate with bonus gold or stats.
3. Build on this with stable personal traits and experience, groups with roles, safe retreat/rally/rejoin and commander adaptation. Use the banner and crowded front as formation regressions. Do not bundle multiple behavior changes without independent evidence.

## Release gate and rollback

Keep work on `ai-development` first; each change should have a targeted regression/reproducer plus matching baseline/candidate runs on both sides. Cover all roles, compare outcomes *and* bad-behavior counts, check full regression results and the user-facing Conquest entry on a phone-size viewport. Don't release while a genuine unresolved regression relevant to the change persists. Before promoting, inspect current `gh-pages` and integrate concurrent changes without overwriting them. Record the last actually served SHA and exact public HTML, loader and Worker hashes for rollback. Publish a fast-forward change to GitHub Pages only once validation passes, then check the public bytes before telling the user it's live. If a later regression requires a rollback, revert just the affected release rather than force-pushing history or wiping unrelated work. Keep diagnostic code out of active per-frame paths.
