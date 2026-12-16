# Terrain-aware infantry falls

The old infantry corpse started from a generic upright pose. Its horizontal
motion was essentially the same for a little hit and a heavy one; applying
one physics step per display frame also made the same fall settle differently
at different frame rates. A knockdown just rotated the whole standing cutout.

The field rig samples visible joint positions from the preceding live pose,
then seeds the fall with the reported horizontal momentum and the current
vertical motion. Eleven points with body-sized collision clearances follow
the world terrain and share a fixed 60 Hz clock. The player and combat hitboxes
remain authoritative; the joint solve is client-side presentation only. A
knocked-down survivor plants a hand while blending its feet and body back onto
the playable stance. Settled corpses stop costing physics steps. The fixed
solver has a bounded catch-up window when rendering stalls.

The infantry torso, heads, armor, crossbows and shields reuse their existing
art. Bows, shafts, the standard, and axe retain the established look. Dragons,
horses, giants, wizards and fighters currently controlled by a throw or
tornado keep their existing highly specific animations. This release does
not add tower entry, mounted dismount, or tornado-to-standing transitions.

Regression probes cover equal poses at 30/60/120 Hz on multiple terrain
profiles, momentum and live-stance inheritance, separation from the terrain
during recovery, and stopping the solver for settled bodies. In a two-browser
fixture, the same authoritative units fell on a slope on both seats and the
survivor returned to walking. This is not physical phone FPS verification.

Rollback: `rollback/pages-v0.3.94`.
