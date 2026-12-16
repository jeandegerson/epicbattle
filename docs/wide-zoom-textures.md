# Wide-zoom texture treatment (v0.3.104)

Wide mobile shots could render the full view at one backing pixel per CSS
pixel (or less on Android under load). Small manuscript cuttings were also
first enlarged into a stamp and then shrunk again. The renderer now samples
the original cuttings directly and filters the repeating ground pigment once
for the wide view, without moving its repeat in world space. Close zoom
uses the native scan and the existing backing-density limits.

On a settled wide view and within a bounded viewport size, iOS keeps a
1.125× backing-density floor and Android 1×. The canvas does not resize on
each zoom increment. Sustained load at the minimum frame-rate target can
still lower backing density. This is a rendering-only change; no new images,
network packets or gameplay changes.
Rollback: `rollback/pages-v0.3.103`.
