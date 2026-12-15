# Axeman shield follow-up

At 45 gold the v0.3.92 axeman did not justify its premium against knights
(30 gold). In mirrored, equally seeded open-field bouts on the Pages Worker,
two axemen defeated three knights 5/48 times. Against a single knight they
won 22/48 with normal banner recruitment, or 20/48 against ordinary shield
knights only. Even weakening shields in an isolated prototype did not improve
the two-versus-three result in the pilot sample.

The new axeman selects a committed chop more readily when a knight is
holding a shield in front of him. A medium or heavy shield hit (or the
actual breaking hit) briefly identifies that specific defender. After the
axe's active swing finishes, the axeman can recover while stepping in and
take one quick follow-up. He will not chase a defender who counters, gets
away, or is protected by a closer threat. The action never skips the active
swing and does not give a free hit against a shield still held in place.
No damage, shield durability, HP, recruitment cost or missile-defense stats
were changed. The follow-up is Conquest-only.

    git show c4daee5d7d6302fbe11f6c2fd689154c891b5647:pages-battle-worker.js >/tmp/axe-before.js
    node bench/axeman-shield-opening.cjs /tmp/axe-before.js
    node bench/axeman-shield-opening.cjs
    node bench/axeman-knight-balance.cjs /tmp/axe-before.js
    node bench/axeman-knight-balance.cjs

In matched scripted openings, axemen followed up on 36/36 qualifying medium
or heavy bashes before a knight that dropped its shield raised it again.
The old axeman did so in 0/36. This isolates a real timing improvement,
not a live win guarantee. In the autonomous equal-budget field sample two
axemen won 8/48, up from 5/48. A pair backed by two knights won 21/48
against five knights, up from 19/48; axe-only armies are still a weak buy.
Rollback: `rollback/pages-v0.3.92`.
