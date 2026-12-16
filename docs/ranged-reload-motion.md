# Ranged reload animation

The existing combat clocks drive distinct reload poses. An archer reaches
behind the shoulder, brings an arrow forward and nocks it. A crossbowman
lowers the crossbow, visibly spans it and brings a fresh bolt forward before
lifting it again. Field units still walk underneath the upper-body motion.
The same artwork stays full size in galleries.

This is presentation only: the Worker, shot timing, damage, movement and
network packets are unchanged. Keyframes reuse existing manuscript cutouts,
one scratch pose, and the existing frame rate, with no extra loops or assets.

At normal battle zoom, the middle of each reload uses a bounded cache of
small composites, so the repeated action needs only one draw per soldier.
With 50 ranged units in a phone-sized Chromium fixture, the optimized
candidate and baseline both had about 133–167 ms p95 frame intervals in
this software-rendered test. These measurements compare the builds but
are not physical iPhone frame rates.

## Smoothness correction

The previous far-zoom cache rounded a moving pose to 24 positions per
crossbow cooldown and 18 per bow cooldown. Whole-pose stamps are no
longer used. Normal zoom caches only the still weapon artwork and a
sleeve cutout, while each part moves continuously. A monotone cubic
curve carries speed through intermediate keys and the working hand
blends back to the weapon grip without a positional jump.
