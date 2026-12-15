# Dragon breath against garrisons

The flame geometry already swept across field troops. Garrison damage, by
contrast, checked only one selected archer per breath. Castle raids were also
selected and steered around the gate, too far from the exposed gallery.

The dragon now approaches the active watchtower gallery or an exposed castle
gallery, brakes for the pass, and locks onto the live defenders' position at
wind-up. Each flame pulse checks every defender against the directional cone.
A defender can take damage at most once per breath. Base garrison damage and
its ±10% variation are unchanged, so a weak pass can leave survivors. The
dragon can aim directly at remaining defenders on the next pass. Gate damage,
siege order, and ground-fire damage are unchanged. With the gate closed, a
castle raid can hit the approach-side gallery but not the inner one. After
breach, the inner gallery can also be targeted. Defenders still shoot back.

The game briefly reuses its manuscript flame cutting where a defender was
hit. The scorch tick is in the shared simulation state and disappears on
rematch. No new image or texture is needed.

    git show 8f5202a2458e1940f489a8ffe2ce60f8febdfcda:pages-battle-worker.js >/tmp/old-dragon.js
    node bench/dragon-gallery.cjs /tmp/old-dragon.js pages-battle-worker.js
    node --test test/pages-dragon-gallery.test.js

The matched proximity fixtures use both sides, level ground and opposing slopes,
and functioning tower fire. At nominal damage the old dragon hit none of the
six approach-side castle galleries. The new dragon cleared all six, five in
one breath; it also hit multiple watchtower defenders in one pass in five
of six fixtures. These are controlled encounters, not guarantees for every
live attack. Roll back with `rollback/pages-v0.3.90` if needed.
