# Weapon hit variation, v0.3.67

Clean melee and projectile hits that are not critical now roll an
integer within ten percent of their nominal damage, rounded down to a
whole-point margin. All outcomes in that interval are equally likely.
For example, an unranked field crossbow bolt normally does 38–46
instead of always doing 42. Charge, momentum, resistance and honor
still determine the nominal damage. Shield blocks, spell effects,
burning damage, terrain impacts and siege damage do not get this roll.

Clean hits still have a 6% critical chance. A full-power unranked
field crossbow critical does 68, enough to defeat a healthy regular
archer. A shield cannot receive a critical; target damage reductions
also reduce the bonus. Garrison bolts retain their ordinary critical
rules. The crossbow still costs 40, with the same movement and reload
as in v0.3.66.

Both critical and normal rolls are made by the match authority and
do not draw from the movement or recruiting random streams. Clients
only receive the resulting wound and critical marker. The existing
critical impact sound and ink burst remain distinct.
