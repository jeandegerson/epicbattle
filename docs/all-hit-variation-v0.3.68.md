# Damage spread on every impact, v0.3.68

Each positive health or durability loss rolls a uniformly selected
multiplier from 0.900 through 1.100, in 0.001 steps. The mean remains
the nominal damage. Fractional health is kept in the simulation so
even a one-point hit can vary. The roll happens once, after the game
has worked out the nominal damage from charge, honor, armor,
shield chip, or a critical. A full block still does zero.

This covers melee and arrows, field and garrison bolts, dragon fire
and burning, giant stomps and throws, wizard spells, horses and
garrisons, axe damage to shields, and damage to gates and watchtowers.
Tower rewards, hit cooldowns, stamina costs and non-damaging effects
are unchanged. A wound visual records the actual health removed, not
a second damage roll.

Critical chance is unchanged at 6% on an eligible clean contact.
An unranked field crossbow bolt rolls 37.8–46.2 on an ordinary hit
or 61.2–74.8 on a critical before clipping to remaining health. Roughly
half of clean crits can therefore one-shot a full-health 68-HP archer.
The host rolls damage once; both online players see the resulting hit.
