# Dragon passes on archers behind a watchtower (v0.3.109)

The ground formation's watchtower screen filtered out visible archers
before the dragon could assess targets, so the dragon oscillated between
the tower and isolated infantry. Airborne dragons now scout a short
distance beyond the next watchtower. A cluster of at least three live
archers or crossbowmen can justify one bounded air pass. The dragon uses
space between the tower and the cluster when available; otherwise it
overflies the position and turns back. The approach holds its direction
instead of reselecting a side every tick, and exits if the group disperses,
the approach expires or the dragon takes enough damage. It never flies
through a shut keep gate. Breathing geometry, damage, windup, cooldown,
watchtower ordering and projectile contact remain unchanged.

Replay with `node bench/dragon-screened-archers.cjs pages-battle-worker.js`.
With four ranged fighters behind a watchtower and two melee distractors,
the previous engine hit none in 24 mirrored tests. The updated dragon
set fire to at least three in all 24 tests, with first contact about
3.5–4.1 seconds after the seeded approach began. The extra moving-group
tests run existing projectile flight and impact code; incoming arrows
still injure the dragon. Existing gallery raids and tree-scorch tests pass.
Rollback: `rollback/pages-v0.3.108`.
