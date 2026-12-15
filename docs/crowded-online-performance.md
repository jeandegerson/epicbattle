# Crowded Conquest updates (v0.3.89)

The host still runs the authoritative 30 Hz Worker. Online alone was repeatedly
packing unchanged terrain, tree layouts and castle data in the changing war
object, checking fighter fields through JSON stringify, and parsing snapshots
even when they were not due for relay. Guests also serialized reconstructed
deltas only for the page to parse them again. The drawing loop additionally
rebuilt the roster membership and unit field list every paint.

V2 peers receive only changed war fields between full keyframes. Both versions
use direct comparison of parsed fields; frame cadence and the ~1.5 s interval
for keyframes stay unchanged. Deltas remain relative to their keyframe, never
to another delta. Optional fields that disappear (a fading wizard spell, for
example) are explicitly removed. Old hosts and guests still interoperate.
The page now consumes already-decoded guest frames, and paint reuses field
lists from the last snapshot. No image, resolution target, combat or relay
configuration changed.

Reproduce the recorded-render-input comparison:

    git show e6b09b1187616d5a6202351ebeaab61370fcbb13:pages-online.js >/tmp/old-online.js
    node bench/crowded-snapshots.cjs /tmp/old-online.js

The 50-unit, 540-tick match emitted 180 sampled packets. In one local run, frame
payloads totaled 2.73 MB before and 2.28 MB after (16% less). Median codec time
for the same sample was 248 ms before and 146 ms after (41% less across both
sides combined). These are replay and local CPU measurements, not a prediction
of FPS, device temperatures or internet latency. Regression tests compare
exact reconstructed state, keyframe recovery, disappearing effects, rematch
terrain and v1 compatibility. The previous release remains available at
`rollback/pages-v0.3.88`.
