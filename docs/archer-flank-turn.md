# Bow archers hold their new facing after a true flank

When a bow archer has already started drawing, their facing is locked. A fresh target well behind them can now make them lower the bow and turn instead of releasing stale aim into empty space. After that particular turn, they preserve the new facing while the same real threat is in range, rather than facing the march direction again every time they recover. The existing turn debounce, attack timing, draw speed and arrow damage are unchanged. A valid front target keeps its shot. This does not change Arena takedowns or the crossbow behavior.

Across twelve mirrored flank encounters (opponent disappears or crosses behind mid-draw), baseline archers turned three to five times; the final rule turned once in each. The first rear shot was 15 to 52 ticks earlier. Six fixtures where the front target remained valid retained the baseline shot direction and timing. This is a targeted reaction, not a general override of squad facing.

Reproduce: `node bench/archer-flank-encounter.cjs BASE WORKER`. Broader regular-facing overrides are excluded; they caused regressions in some full battles.

Rollback checkpoint: v0.3.83 (8d1dd75b9dc967af4ae1b1d52773d60cb6108d58).
