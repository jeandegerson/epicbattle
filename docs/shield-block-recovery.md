# Shield-block recovery (v0.3.103)

Medium and heavy melee contacts against an intact shield can produce a
brief follow-through. The shield tucks, the knees take the load, and the
rear foot reaches back and catches on the local slope. While the sole is
planted, the renderer translates its world position back through the body
transform so foot placement does not slide with torso recoil. Stance blends
back into ordinary motion. Attacks, an airborne fighter, a broken shield
and knockdowns retain precedence over the presentation pose.

The Worker adds a short-lived visual cue to the existing guarded impact.
It does not change damage, pushback, stamina, shield durability or attack
timing. Light hits and projectile blocks do not create this cue.
Rollback: `rollback/pages-v0.3.102`.
