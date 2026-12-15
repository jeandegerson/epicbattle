# Spear ranks against mounted lancers

There were two issues in live v0.3.91. In a frontal pass, the lance could land
a full blow while a spearman was already planted but before the horse was in
the shorter stop range. In groups the second rank could stay tied to a rider
that had already stopped, even as another charged.

The planted spear can now turn the frontal lance aside with light damage to
the defender, rather than taking its full momentum. The spear can catch the
front of a closing horse earlier. A genuine low frontal thrust also checks a
charging mount, at most once per strike. A ready second line can transfer its
attention to a follow-up rider; its original order still has a hard time limit.
The reserve uses its own view of the approach and cannot instantly catch a
surprise charge from behind. Slow, retreating, or rear attackers, ordinary
melee and missile defense do not get this special treatment. Unit prices,
maximum HP, critical odds and standard projectile parry odds are unchanged.

## Repeatable checks

    git show c2715f74d416b65b62fde20bf8772038991b2df3:pages-battle-worker.js >/tmp/spear-before.js
    node bench/spear-lancer-balance.cjs /tmp/spear-before.js
    node bench/spear-lancer-balance.cjs
    node bench/spear-lance-contact.cjs /tmp/spear-before.js
    node bench/spear-lance-contact.cjs
    node --test test/pages-prepared-spear-line.test.js test/pages-spear-lance-counter.test.js

The field study uses paired seeds and plays each scenario on both sides. It
removes towers and does not spend additional gold mid-fight. The contact
fixture counts the first full hit or brace; guarded chip can occur before a
brace. These are controlled test outcomes, not a guarantee for live battles.

In the 48 paired-side trials per case, six spearmen went from 10 to 26 wins
against two lancers (180 gold per side). Three spearmen with two bowmen went
from 11 to 32 wins against one lancer with two bowmen (140 gold per side).
The controlled frontal probe stopped 44/48 charges before a clean strike, up
from 24/48. Exhausted spearmen still cannot brace. The release branch leaves
v0.3.91 intact at `rollback/pages-v0.3.91`.
