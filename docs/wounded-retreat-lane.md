# Wounded infantry abandon a blocked retreat route

An infantryman withdrawing behind an ally used to keep moving to the original refuge even if a nearby ground enemy stepped into the retreat route. The fighter now drops that specific order and returns to its normal combat decisions when the nearest enemy is alive, upright, near the same level and between the fighter and its refuge. It cannot immediately repeat the cancelled order. Attack, health, morale and healing rules are unchanged.

In six mirrored controlled encounters, knights, spearmen and axemen cancelled on the first simulation tick after an enemy stepped behind them. Before, they kept the retreat order another 31–88 ticks. Case fixtures do not script a killing blow; they measure orders, not survival rates. Safe withdrawals and cases with an enemy beyond the refuge were unchanged. A first prototype that cancelled whenever cover fell was rejected: equally safe soldiers recovered less health and re-entered the fight sooner for no benefit.

Reproduce: `node bench/wounded-cover-encounter.cjs BASE WORKER`. Long matches: `RANGED_SEEDS=26103,17402,34804 RANGED_SCENARIOS=cavalry,mixed node bench/courtyard-matches.cjs BASE WORKER 300`.

Rollback checkpoint: v0.3.79 (db3121074021e11b12f9c6a6c972f6958c48f486).
