# Crossbowmen at a closed gate

Previously, a ground defender directly behind the timber counted as an imminent melee threat, and a nearby crossbowman retreated before turning to shoot. With the watchtowers gone and the door still closed, the crossbowman now holds its position if the only nearby threat is a low, unmounted defender blocked by the gate. It can still react to arrows and immediately resumes normal field behavior when a real firing lane opens, a nearby enemy comes outside, or the gate is destroyed. Normal bolt damage, reload, targeting elsewhere, and gate collisions are unchanged.

In sixteen mirrored controlled encounters (two ranged classes, two starting distances, defenders on either side of the door), only the close crossbow/inside-defender case changed. It stopped backing away for 23 simulation ticks in either direction while delivering the same damage to the timber over twelve seconds. The defender remained unharmed behind the door, and the outside-defender cases kept their movement and damage. The legacy server does not have the Pages field-crossbow controller, so this repair is scoped to the Worker used for current Conquest.

Reproduce: `node bench/gate-approach-encounter.cjs BASE WORKER`. Full-match checks: `RANGED_SEEDS=26103,17402,34804 RANGED_SCENARIOS=cavalry,mixed node bench/courtyard-matches.cjs BASE WORKER 300`.

Rollback checkpoint: v0.3.77 (1dbeda7c919048df2268c96c5c09d332d645dc14).
