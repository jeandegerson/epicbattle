# The Armed Man: Conquest balance, v0.2.57

## What the matches showed

The lancer was too safe against its intended counter, not universally overpowered. In the previous build, two lancers cost 160 gold and divided the decisive results evenly with six spearmen costing 150. They could inflict substantial bonus damage even on a shield because a single formula rewarded speed regardless of direction or contact. Unscreened archers, on the other hand, are a matchup where a fast mounted unit should have a useful role.

These are **wins–losses–unfinished** for the side named first. Two sides with surviving units at 26 seconds count as unfinished, regardless of remaining health.

| Matchup | Old gold | v0.2.57 gold | v0.2.56 | v0.2.57 |
|---|---:|---:|---:|---:|
| Two lancers vs. six spearmen | 160–150 | 180–180 | 3–3–6 | **1–11–0** |
| Three knights, two spearmen, two archers vs. two lancers and an archer | 195–180 | 200–205 | 3–2–7 | **10–0–2** |
| A lancer vs. an unscreened archer | 80–20 | 90–25 | 9–2–1 | **7–3–2** |
| Three knights vs. four archers | 105–80 | 90–100 | 0–7–5 | **0–3–9** |
| A dragon vs. two archers | 230–40 | 200–50 | 8–4–0 | **8–4–0** |
| A dragon vs. four archers | 230–80 | 200–100 | 0–10–2 | **0–12–0** |

Short bouts omit the dragon's ability to threaten gates and groups. It finished its eight wins against two archers with an average of **173 HP** left, up from **103 HP**, while focused volleys remained effective. Three spearmen still beat three knights 11–1 in an even-gold, unsupported infantry matchup. Knights are a shield screen rather than the best choice for pure melee damage; mixed formations and objectives matter more than a universal duel ranking.

## Changes

| Unit | Old → new | Intended role |
|---|---:|---|
| Knight | 35 → **30** | Affordable shield screen. Conquest knights advance faster with raised shields during arrow volleys and recover sooner from light spear pokes. |
| Archer | 20 → **25** | Fragile on its own; concentrated fire warrants a higher price. |
| Spearman | 25 → **30** | Reach and anti-cavalry defense. A grounded, facing spearman can spend stamina to stop a fast frontal charge and wound the horse; this does not stop a rear charge. |
| Banner | 45 → **40** | Situational morale support, with a smaller price premium over a front-line unit. |
| Lancer | 80 → **90** | Mobile attacker. Extra lance damage requires forward speed; a shield absorbs most of that bonus. A stopped or dismounted lancer no longer gets a charge bonus. |
| Dragon | 230 → **200** | Durable siege and area attacker, not a one-unit army. More health, less glancing arrow damage, and a quicker approach for its breath attack. Head hits still do full damage. |

No change to opening gold or the 14-unit cap. Player and CPU use the same prices.

## Reproducing the study

Run `node bench/unit-balance.cjs 6` or add a second argument to filter by matchup name. It runs the actual 30 Hz Conquest simulation with AI, seeded variation, different starting gaps and terrain positions, and both army sides: 12 bouts per matchup. The script reports gold, kill-based results, surviving units, and remaining health. To compare a different checkout, set `BALANCE_ROOT` to that checkout.

These are controlled field trials, not live player win rates. They exclude tower fire, reinforcements, and spending kill rewards. They establish directional tradeoffs and check counters, not a precise exchange rate for every map or army composition.
