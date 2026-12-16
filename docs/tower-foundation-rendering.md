# Tower foundation rendering (v0.3.107)

The original soil cut at each tower base applied a clipped repeating
manuscript pattern directly to the battle canvas on every redraw. With a
watchtower visible, that operation accounted for almost all of the measured
Canvas submission time in a 50-unit phone-sized Chromium trace. In the
software-rendered five-frame sample the foundation calls took about 3.9 s
before and under 1 ms after warming the strip cache; this is trace-specific,
not a handset FPS guarantee.

A small transparent world-anchored strip now holds that same pattern and
outline. The key includes its ground elevation, source pattern, width and
backing-density tier. The strips scroll and shake with the same world
coordinates as the towers; manuscript sprigs, defenders and damage are still
drawn separately. No texture files, combat rules or network messages change.

Articulated cutouts also build a single equivalent matrix per limb or hinge.
In a ten-frame 50-unit trace this eliminated 4,057 selected Canvas calls
(15% of the counted calls), with the same 4,255 image draws. The unit tests
compare the original transform's corners, including mirrored and folded
limbs. The foundation test checks reuse, alignment, source/terrain changes
and bounded allocation. Rollback: `rollback/pages-v0.3.106`.
