# Manuscript landscapes: development checkpoint

## v0.3.62 release

Conquest now chooses among six manuscript landscapes. The match host supplies
the terrain, family and interactive tree roots, and both seats keep two castles
and four watchtowers. The map art and Worker update together; AI development
and combat rules are not part of this release.

The rollback branch [rollback/pages-v0.3.61](https://github.com/jeandegerson/thearmedman/tree/rollback/pages-v0.3.61)
preserves the previous production tree at `5485066272dc818a9af2731880ebdd3787aab8bb`.
To roll back, publish that tree as a new commit on `gh-pages` (no force-push)
and check the served HTML, loader and battle Worker.

This is the first release of the six landscape families, not the end of the
artistic work. Browser performance checks use emulated phone viewports; they
do not establish device heating, battery impact or performance on iOS hardware.

## Development checkpoints

These notes record the earlier development iterations on
`dev/manuscript-landscapes`, before v0.3.62.

## First scene: the orchard, not yet a release

- Two transparent cuts occupy the cultivated scene's existing growing
  grounds: ordered groups of four, three and two on each side, with
  open siege shelves and varying location, scale and foliage. Each
  type has one small WebP; both load only when needed. The canvas
  uses its existing stamp/background cache. No new per-frame filters.
- The authoritative Worker supplies tree position, height and art variant.
  Fixed spacing fits an entire group into its interval instead of moving
  separate trees onto the same coordinate. Host and guest see the same
  rooted, carried, airborne and fallen trees. The foreground no longer
  invents a second set of trees from the seed; distant decorative trees
  are disabled for Conquest. Arena remains unchanged.
- Fig: Vienna, ÖNB Cod. Ser. n. 2644, f. 4v, late 14th century; original
  scan from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Tacuinum_vienna_sn2644_f004v_fichus.jpg)
  with dating verified against the [manuscript catalogue](https://manuscripta.at/?ID=36297).
- Pomegranate: Biblioteca Casanatense MS 4182, late 14th century;
  [public-domain plate](https://commons.wikimedia.org/wiki/File:1-albero,_Taccuino_Sanitatis,_Casanatense_4182..jpg)
  and [catalogue](https://animalsplants.unimi.it/data/1382-theatrum-sanitatis-rome-biblioteca-casanatense-ms-4182).
  Both assets use source pixels only, with masking and intraplate leaf collage.
  Rebuild with `python scripts/extract-orchard.py /path/to/source-scans` (Pillow
  and NumPy; filename conventions inside the script).
- Rejected: an East Wind hillside cut brought back the isolated wedge
  effect. No new stones or that hillside were integrated. For the orchard
  midground, evaluate a low painted field terrace and turn elements into a
  continuous register before trying mountains. Bodley 264 IIIF manifest is
  accessible; use only the fourteenth-century part, not fifteenth-century
  additions. Dates/rights must be resolved at folio level before using any
  new plate.

## Checks

- Seeds: 104 deterministic layouts checked for repeatability, playable
  slopes, mirrored terrain, tower clearance, two castles, four watchtowers
  and non-coincident tree roots.
- Two Worker seats tested across an initial match and a reset. Crown
  variant and facing agree from rooted art to landed object; no stale cut
  roots after reset. The existing giant throw/reuse and ordered-siege
  tests were exercised. Worker seat parity is not a public Supabase test.
- Browser smoke: desktop Chromium and the iPhone 13 viewport profile in
  Chromium, CPU Conquest with troops recruited. Device heat, actual
  iOS/WebKit and Android hardware and real networking remain unverified.
- The full baseline had 215 pass / 10 fail. The development suite has
  219 pass / 9 fail: three new tests and a repaired outdoor test
  fixture that had no landscape state. The nine remaining failures
  reproduce on production. No new regression was detected by this suite.

## Release gates still open

Finish the orchard composition (the current midground is sparse). Build
and compare the six distinct landscape families with several seeds and
multiple camera positions. Capture terrain, castles and action under
a representative combat load, and check two browser clients via the relay.
Measure mobile rendering and network frame size against the current live
revision. After the core is convincing, add seasons, weather, day parts,
building variants, animation and ambient sound with the same source standard.

## Orchard midground revision

Added a single (34 KiB) lazy atlas: a terrace cropped below the pomegranate
and two unoccupied patches of grain from the Casanatense MS 4182 plate.
`scripts/extract-field-atlas.py` records reproducible crop and mask
coordinates. In the game the low terrace and narrower cereal rows sit in
two parallax registers, clipped to the land so rows cannot appear suspended
against the sky. Whole placements are culled offscreen. No gameplay or
Worker files changed.

Previewed both sides at four seeded camera positions, paired against the
previous orchard build in desktop and iPhone 13 profile Chromium. Removed
an earlier placement that floated over the horizon. The render tests now
exercise deterministic culling, draw bounds and one-time image loading.
Also isolated the existing HUD geometry fixture from unrelated
browser globals. Real-device rendering, public relay play and the other
landscape families remain release gates.

## River valley prototype

- Replaced the indistinct “rolling valley” seed profile with “river valley.”
  The renderer also recognizes the legacy name when connected to an
  older host. Seed selection, foreground tree placement, walkable terrain,
  two castles and the four watchtowers are unchanged.
- The blue channel, green banks, mill and dam all come from the lower
  margin of the [Luttrell Psalter, f. 181r](https://commons.wikimedia.org/wiki/File:Psalm_103;_a_watermill_-_Luttrell_Psalter_(c.1325-1335),_f.181_-_BL_Add_MS_42130.jpg)
  (British Library Add MS 42130, c. 1325–1335). Masked pieces retain original
  pigments. Long-water marks are made by compositing and turning an intact
  area of the source water; the banks and roof have their own source texture.
  The mask does not introduce new colored pixels. The mill is a single
  landscape landmark, not a third defensive structure. Rebuild with
  `python scripts/extract-river-atlas.py /path/to/whole-folio.jpg`.
- One lazy image serves river, shores and mill; offscreen tiles are skipped.
  No per-frame vector fills stand in for water and no simulation or
  network payload fields were added. The existing background cache is
  used when the camera rests.
- Confirmed the river seed and tree rows match on both Worker seats.
  Focused tests also exercise deterministic shoreline masks, full atlas
  bounds, camera culling and one-time loading. Desktop Chromium and
  iPhone 13 and Pixel 7 emulated viewports were checked on four seeds.
  This is not a real-device thermal or latency measurement.
- The river is behind the combat lane. Before releasing, refine its bank
  transitions and make the slope palettes and scale distinctive across all
  families. No bridge mechanics, wheel animation or water audio in this
  pass. Public production was not changed.

## Rocky uplands

- Uplands now generate a distinct mirrored battle profile: approach rises
  in broad stages to level watchtower shelves, then falls into an open
  saddle. Both seats get that same profile from their match host. Other
  families keep their original height draws. No unit stats, movement
  parameters, watchtower coordinates or siege rules change. Verified
  climbable gradients and level shelves across the upland seed sample.
- A single ~49 KiB lazy WebP packs a primary ridge, a lower double shoulder,
  two footslope cuts, and an asymmetric ochre ledge. Every image comes from the existing public-domain
  Casanatense MS 4182 facsimiles of the hunting scene, East Wind, and
  [South Wind](https://commons.wikimedia.org/wiki/File:32-vento_meridionale,_Taccuino_Sanitatis,_Casanatense_4182..jpg), dated
  late fourteenth century. Removed figures and dark marks using matching
  pieces of the original hillside; near slopes are masks of figure-free
  source areas. No loose boulders or architectural fragments. Two
  parallax registers keep the peaks distinct from the playable heights.
- Rebuild with `python scripts/extract-upland-atlas.py /path/to/scans`
  (the sources are named hunt.jpg, wind.jpg, and south.jpg). The candidate Bodleian
  Holkham 48 digitization was not used: its library reproduction is
  released under CC BY-NC, whereas the Casanatense plates are public domain.
- Compared four seeded camera positions at desktop and two phone viewport
  profiles. Reworked an early monotonous ridge into alternating broad
  peaks and a lower double shoulder. Browser profiles are emulated;
  hardware smoothness is unverified. The refinement selects one of three
  full ridge compositions per seed: a high shoulder opening into a gap,
  elongated low folds with a late peak, and an asymmetric saddle. South
  Wind contributes the folded rock face; its building, figures, leaves
  above the ledge and red page frame are outside the cut. The atlas stays
  below 52 KiB and the Worker and interactive landscape are unchanged.

## Woodland prototype

- Added tall chestnuts from ÖNB Cod. Ser. n. 2644, f. 17r (1380–1399)
  and a low wind-bent tree and stemless scrub from Casanatense MS 4182
  (late 14th century). All three cuts are lazy transparent WebPs
  totalling roughly 54 KiB. Rebuild from the credited chestnut and
  East Wind plates using `scripts/extract-woodland.py`.
- A host-authoritative woodland now has three asymmetrically spaced
  groves on each mirrored flank, with 26 roots in total, level-of-art
  variation in the crowns, and an open middle at least 356 world units
  across. Tower approaches are clear. The new art IDs are carried into
  carried, thrown and fallen tree objects without changing giant rules.
  Terrain elevations, recruitment and siege rules did not change.
- Moved scrub out of the distant sky register onto the ground behind
  the large trunks, after rejecting the first preview's airborne-looking
  strokes. Decorative cuttings have no trunks and don't pass as trees.
- Browser viewport checks compared four woodland seeds at desktop,
  iPhone 13 and Pixel 7 sizes. Focused tests check both host seats' prop
  state, culling, alpha format and root/monument clearance. Live Pages
  unchanged; real-device performance and actual multiplayer are still
  release gates.

## Open grassland prototype

- A shallow meadow replaces the generic hill sequence on grassland seeds.
  The host still supplies the same terrain and six interactive trees to
  both seats, preserves the two castles and four watchtowers, and keeps
  every tower on a level foundation. Verified rise is under 8%, with
  meadow heights no higher than 94 world units.
- New ground wash and small leaf/grass cuts are from the unoccupied banks
  in Casanatense MS 4182’s *Fishing* and *East Wind* plates, both late
  14th-century public-domain facsimiles. The first ground quilt repeated
  obvious shapes, so the final version uses only quiet overlapping
  pigment patches. Distinct, sparse plant groups are separately anchored
  on the walkable silhouette. One cached pattern and two small transparent
  cuts load only for this family (roughly 22 KiB total).
- Rebuild with `python scripts/extract-meadow.py /path/to/scans` from the
  linked Fishing and East Wind scans. Reviewed four seeded views in
  desktop Chromium plus iPhone 13 and Pixel 7 viewport profiles. No
  real-device or public relay claims. Village is the remaining prototype.
- Village source to use next: the upper-right thatched hut in Fishing
  is a usable figure-free vernacular building. Separate dwelling shapes
  should be gathered from comparably dated scans; do not use siege
  towers as houses or count backdrop structures as attack objectives.

## Inhabited countryside prototype and six-family milestone

- The sixth profile has a low, rolling road and separated little hamlets.
  The huts and houses are background landmarks in the painted middle
  distance; no collision bodies, additional towers, or targets were
  introduced. The match host continues to supply identical family,
  terrain and root placement to both seats. Added the new family to the
  seeded distribution, so some seeds from the five-family draft now
  map to different families.
- One lazy atlas contains the original Fishing hut and yard, plus two
  domestic collages from the Cheese and Bread plates, all Casanatense
  MS 4182 (late 14th century). Removed figures and animals by assembling
  existing roofs, plaster and door/window cuts, not generated drawing.
  No crenellations borrowed from a castle. To reproduce, run
  `python scripts/extract-village.py /path/to/scans` against the
  credited fish.jpg, cheese.jpg and bread.jpg.
- All six families are now playable in the development build: orchard,
  river valley, uplands, woodland, open grassland and village. Check
  against production remains before publication: full play of invite
  Conquest through the relay, real mobile performance where access
  permits, and a final per-family visual polish pass. A church and
  further rural monuments can be added when a distinct verified source
  can be cleanly cut. Production remains the rollback reference, not
  this prototype.

## Invite and rendering validation

- Used the ordinary browser invite UI in two independent contexts
  (iPhone 13 and Pixel 7 profiles in headless Chromium). A disposable private
  room went through the configured Supabase Broadcast service; the host and
  guest reached opposite seats, agreed on seed, family, terrain, roots and
  siege objects, and both saw a recruited knight and archer from opposite
  armies. Received both complete updates and delta updates. The secure
  test bridge used the environment's network proxy and system trust store
  because headless Chromium's direct socket did not establish through
  that proxy. This is not a relay substitute: both sockets subscribed to
  the real service. The isolated local Broadcast fixture also passed
  separately. No public queue, service settings or production files changed.
- `bench/landscape-invite.cjs` is the repeatable UI check. Serve a checkout
  with a local static file server and point the script to its URL. Optional
  tooling: Playwright Core and a Chromium binary. `TEST_RELAY=local` uses
  only an in-process Broadcast fixture. `TEST_RELAY=bridge` uses the real
  project through the configured HTTPS proxy (requires ws and
  https-proxy-agent, and a system-trusting Node runtime); it doesn't log
  the invite or the game's client key.
- Initial software-rendered browser measurements indicated extra panning
  cost in grassland and village relative to production. This was a
  workload screen, not an iOS/Android device benchmark. The next patch
  precomposes the meadow's two texture registers once and skips legacy
  paint loops that emitted no artwork in seeded Conquest. It does not
  lower the resolution settings. The focused test verifies one ground
  pass per draw and exactly two prepared textures.
- In a second comparison on identical seeds against the unoptimized six-family
  branch, meadow panning no longer showed the same slowdown in the test
  browser at the same backing size. The village was still slow in that
  browser despite fewer no-op draws. Diverse workloads and renderer
  timings varied substantially, so no device-FPS or heat claim follows.
  `bench/landscape-render.cjs` measures stationary and panning samples
  against a second static checkout and records both backing size and
  adaptive scale. Before production: profile village panning further,
  validate on actual mobile hardware, and finish the per-family visual
  polish. Keep the last verified live commit as the rollback.

## Village panning follow-up

- A diagnostic sweep at fixed backing size showed that per-piece village
  drawing and the full sky multiply pass both added work. Complete
  animation-frame timings varied considerably even between consecutive
  sweeps of the same scene, so they could not establish a device-FPS gain.
- Baked each hamlet into a small transparent stamp at the current backing
  density. Panning now composites each visible hamlet once, in the same
  position and with the same source pieces, yard and front-to-back order.
  Offscreen hamlets are not built. The match seed and backing density
  invalidate only the active stamp set.
- The sky's gradient-and-grain composite is now a cached full-height
  strip only one grain tile wide, at the original backing density. Cloud
  motion and parallax remain live. It uses the original path during
  zoom or if the compatible pattern transform cannot be used.
- In an A/B/B/A software raster benchmark, 112 fixed camera positions
  per pass, the median of the six measured pass medians improved from
  20.45 to 15.35 ms. The corresponding pass-p95 median was 29.05 to
  19.15 ms, at the same 844×1438 backing. This measures background draw
  and synchronized raster only; full animated-frame p95 was inconclusive.
  To repeat, start static servers for both checkouts and pass their URLs
  and directories to `bench/landscape-raster.cjs` (Playwright and Chromium
  optional development tools).
- Saved three fixed-position comparison images with identical canvas
  transforms, seed and cloud time. Mean RGB difference was 0.37–0.42
  levels out of 255; fewer than 0.7% of pixels differed by more than
  eight levels in any channel. No assets or mechanics changed.
- 24 focused tests passed; full suite 233 pass and the same 8 failures.
  No public deploy. Still verify real devices and finish landscape-by-
  landscape visual polish before promotion.

## Riverbank and settlement edge polish

- Smoothed the meander control points without changing camera or terrain
  coordinates. Replaced the broad opaque riverbanks with narrow, muted
  strips of original Luttrell earth, varying with the bends. A few small
  groups of genuine Casanatense rushes break the near bank where there
  is room. No tree or siege props were added. The updated river atlas
  rebuild now accepts the Casanatense Fishing plate as its
  second argument after the Luttrell folio.
- Recut the village yard from quiet ground above the dark escarpment in
  Fishing, preserving the source ochre and traces of grass. Its eased
  outline sits under the buildings instead of reading as a pale slab.
  Village stamps are still precomposed, and there is no extra yard draw
  during panning. The river still uses one lazy atlas; the small bankside
  accents are culled before drawing.
- Inspected before/after images at matching river and village seeds and
  camera positions, in mobile and desktop Chromium. No engine or
  networking changes, and no production promotion during this pass.
  Continue with the broader art comparison and real-device validation
  before a release.
- All 24 focused tests pass. The full-suite reruns had the eight known
  failures plus an intermittently failing existing combat test, alternating
  between the rear-facing knight and mounted contact cases; both also
  failed intermittently over 24 stand-alone retries on the unmodified
  parent. The production Worker and server simulation are byte-identical
  to that parent.

## Orchard composition follow-up

- The first orchard's independent pale strips were too much like separate
  stickers. Its new lazy field atlas has two complete paired plots, each
  built offline from the original cropped shelf, harvested wheat, and
  one distinct leafy bed. The quiet surrounding soil uses the existing
  separately credited pigment wash, and further crops sit in their own
  parallax register. The groups are deliberately staggered in width,
  height and depth rather than appearing at equal intervals.
- A new source is the [Casanatense MS 4182 vegetable plate](https://commons.wikimedia.org/wiki/File:2-ortaggio,Taccuino_Sanitatis,_Casanatense_4182..jpg)
  (late fourteenth century, public-domain reproduction). The green bank
  is extracted entirely to the left of the gardener and tree. All
  orchard source photographs are now linked in the game's credits.
  Rebuild from pom.jpg, wheat.jpg and kitchen.jpg with
  `scripts/extract-field-atlas.py`.
- The renderer now composites a field group as a single draw, with
  culling and fewer pieces in view; the atlas is about 40 KiB and no
  engine, battle terrain or interactive-tree data changed. Matched-seed
  phone and desktop previews and 24 focused tests were checked. This
  work remains on the development branch.


## River valley refinement

This revision works from the public-domain 1200×1714 Luttrell Psalter
folio 181r scan and the 1000×1121 Casanatense Fishing plate, already
linked in the game credits. The former water crop was downsampled and
then stretched across the whole river. The replacement cuts native
pixels, keeps the deep current and shallows separate, and applies the
painted textures to a winding channel with exposed banks and clusters
of reeds. The low floodplain shelves leave clear battle lanes;
watchtower and castle foundations stay level. No visible rooted trees
are decorative: the Worker supplies the same taller trees to both
clients and to the giant interaction system.

Rebuild with `python scripts/extract-river-atlas.py mill.jpg fish.jpg`
using the original whole-folio scans linked in credits. The WebP still
loads only in river matches. Tower art is taller without moving
defenders out of the lower gallery or shrinking them; siege health,
reach rules and capture rules are unchanged.

## Millrace and blue current

The visible channel beside the wheel is assembled from the public-domain
Luttrell folio 181r scan. The main channel now uses the original painted blue
curl marks, replacing a nearly green patch which made the river read as a
smudged band of grass. The newly unmasked second finial and stretch of millrace
were attached to the existing building, ending before the fish traps, with
a footing cut from unoccupied ground on the same page. The scene aligns that
painted channel to the river bend rather than lining up the bottom of the mill.
A single compact atlas keeps the loading, culling and rolling-cache paths.
Interactive trees, random map generation, siege positions and the Worker are
unchanged. Original files are linked in the river credits.
