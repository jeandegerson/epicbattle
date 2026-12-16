# High-detail ink in the wide view (v0.3.105)

The wider shot in the player's comparison still lost the fine separations
between helmets, armor and shields despite the earlier scenery-filtering
fix. A wide overview on a high-density phone now paints those cutouts and
tower art into a denser backing canvas. The expensive scenery tile stays
at the existing adaptive density; panning reuses that same tile. The
extra procedural grain pass is skipped in this mode, so the original
cutout detail is not veiled by additional full-screen texture.

The ink pass is capped at 1.625× CSS density for normal fights and
1.375× for crowded fights, and never exceeds about 1.04 million total
backing pixels. A short frame-pacing gate can drop the extra ink pass under sustained load without changing gameplay. It does not change the close-up renderer,
graphics assets, world positions, or any gameplay or network rules.
Rollback: `rollback/pages-v0.3.104`.
