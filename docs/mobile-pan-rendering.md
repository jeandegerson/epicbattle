# Mobile Conquest pan-cache experiment

Base: v0.3.69 (`a20ac16`). Not deployed.

At fixed zoom, cache a padded world-anchored foreground during mobile Conquest pans. Preserve the existing backing resolution, and keep parallax, clouds, fortifications, troops and effects live. Resize, map changes, loaded artwork and giants uprooting trees invalidate the cache. Direct rendering remains for zoom, Arena, desktop and oversize views. The added raster is bounded at 3 million pixels (12 MB nominal RGBA, excluding internal browser copies).

30 focused render, terrain and garrison tests passed. Full suite: 246 pass / 7 fail versus 245 / 7 at baseline, same existing failures. A deterministic 60-frame pan regenerates the foreground at most four times, which measures avoided paint calls, not energy or FPS.

Preliminary software Chromium trials at phone size showed similar visuals but mixed time results: village improved in the median, uplands and meadow did not. Do not promote on this evidence. Measure repeated pans and stationary crowded battles on physical iOS devices at matching backing scales. Compare frame pacing and energy, and inspect exposed edges, shake and uprooting. Preserve the high-resolution original artwork.
