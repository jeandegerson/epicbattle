# Crossbow field balance, v0.3.66

At v0.3.65 prices, five crossbowmen and ten archers each cost 250
gold. The archers won all 16 mirrored field bouts, with an average of
6.6 archers left. Crossbowmen also inherited the archer's 335-unit/s
running speed, faster than either knights (290) or spearmen (305).

## Change

A crossbowman now costs 40 gold (archer: 25). They run at 265 units/s
and can travel at most 150 while reloading. Health goes from 68 to 80.
Reload takes 72 ticks (2.4 s) instead of 90 ticks (3 s), plus the
existing preparation before firing. The crossbow keeps its 42-damage
field bolt, but field bolts do 30% chip damage through a shield rather
than 38%. Stationed crossbowmen retain their existing garrison fire.
The field AI considers shots slightly farther out and does not retreat
from ranged threats as early. It still seeks infantry cover when
reloading and remains vulnerable to cavalry.

## What the simulations show

- The same five-versus-ten matchup remains archer-favored: 16 archer
  wins, but the average winning bow line dropped from 6.6 to 4.4
  survivors. At the new prices the archers cost 50 more.
- The new equal-budget matchup is five crossbowmen vs eight archers
  (200 gold each). Crossbowmen won 22 of 28 mirrored bouts over two
  seed sets; the primary set averaged just 1.3 surviving crossbowmen.
  Crossbows are favored, not a guaranteed win. Nine archers at the
  same total as five hypothetical 45-gold crossbows won 26 of 28,
  so charging 45 would favor the bow line much more heavily here.
- Five crossbowmen vs eight knights finished within the fixture's
  50-second cap only twice in the primary set; the crossbow line won
  both. Timeouts are not treated as wins.
- Cavalry still punished unsupported ranged lines. With two spearmen
  escorting three crossbowmen, cavalry and an archer won 11 of 12
  holdout bouts, with a 205-to-180 gold advantage.

Run `node bench/crossbow-balance.cjs [worker-file] [seeds-per-side]`.
The benchmark runs the Pages Worker with seeded randomness, neutral
field starts, both army colors, no tower fire, no new recruits and a
fixed end time. These are AI-controlled field bouts, not a prediction
for all maps, formations or human opponents.
