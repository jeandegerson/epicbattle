# Giant throw presentation (v0.3.97)

The infantry cutout rig now follows the giant's existing grip position. At
release the torso spins with the throw, with different arm and leg motion,
while a dropped captive has much less rotation. The same rig carries its
last airborne pose and impact velocity onto the local terrain and into
recovery. No new art, Worker rules, damage, collision or packet fields.
Wizard victims still use their bespoke rendering.

Tests cover the grip anchor, no abrupt rotation at release, both directions,
terrain contacts, carryover into a fixed-step fall, and low-spin drops.
Rollback: `rollback/pages-v0.3.96`.
