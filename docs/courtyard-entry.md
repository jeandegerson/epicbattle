# Keep the banner inside a breached courtyard

On a quiet approach to a breached castle, a banner knight now takes a rally position within the existing occupation strip, even if the rest of its company is ranged. Before, it kept trying to advance when it had no melee escort to follow, and could leave four soldiers inside. The normal combat and missile response takes over near defenders. A standing enemy watch, an intact gate, a credible nearby threat, a morale retreat, or a committed attack prevents the new movement order. No change to other unit orders or the five-soldier, ten-second rule.

In controlled mirrored encounters, a banner with four ranged soldiers won from both sides with the new rule. In the same encounters the old game reached five occupants, dropped to four, and failed to win within 20 seconds. A mixed force secured the inside eight ticks earlier, a five-man infantry company was unchanged, and four soldiers still could not win.

The broader positioning experiment is not included. It fixed one stalled grassland siege but left two mixed-army sieges short of the ten-second hold after previously winning.

Reproduce the encounter: `node bench/courtyard-encounter.cjs BASE WORKER`. Compare long battles and capture progress: `RANGED_SEEDS=26103,17402,43505,34804 RANGED_SCENARIOS=cavalry,mixed node bench/courtyard-matches.cjs BASE WORKER 300`.

Rollback checkpoint: v0.3.76 (aa6de596169a6909def8544a5ebd875310be3f99).
