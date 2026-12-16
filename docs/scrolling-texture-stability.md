# Scrolling texture stability (v0.3.106)

Panning used to invalidate the resting-view cache every frame. On mobile,
the ground, rooted trees and brushwork now share one rolling world-space
raster. The river, banks, mill and reeds use a separate small window at
their existing parallax speed. Panning changes the sampled window each
frame rather than repainting those layers. No quality reduction or
position snapping is needed for the cached layers.

Density changes wait for the camera to settle. A severe-stutter fallback
can lower the extra wide-view ink detail once during a pan; it is never
raised mid-pan. Filtered meadow pigment keeps the original world repeat
as its position changes. Rematches, new art and uprooted trees invalidate
their caches. Interactive positions, controls and camera speed are unchanged.

In the 50-unit phone-sized Chromium fixture, about sixty consecutive
panning frames went from 60 foreground and 60 river paints to two
foreground and one river paint. Both directions, canvas size and world
alignment have separate checks. Measured frame intervals vary in the
emulator; this does not claim a physical-device FPS result.
Rollback: `rollback/pages-v0.3.105`.
