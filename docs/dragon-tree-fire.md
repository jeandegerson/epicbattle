# Dragon breath can scorch battlefield trees (v0.3.108)

A released breath pulse tests the existing plume against the trunk and
canopy of registered foreground trees. Wind-up and flight do not burn
anything. Fallen timber is tested at its current position and angle.
Fire does not spread and does not change damage, movement, or giant pickup
rules. Once burned, a tree stays visibly scorched for the rest of the match.

The battle Worker sends the root, ignition tick, and contact height.
Uprooted timber carries its fire data in the existing giant prop packet.
Both peers use the same match tick to stop drawing flame after 4.5 seconds.
The old dragon flame cutout and a cached soot treatment of the original tree
are reused; no assets are added. Rollback: `rollback/pages-v0.3.107`.
