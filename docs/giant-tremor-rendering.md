# Giant-tremor rendering (v0.3.102)

Previously the giant's visible shake was part of the backdrop's position
key. A stationary camera was treated as moving during a tremor, rerasterizing
the landscape and invalidating the resting-view cache.

The resting-view cache now stores the battlefield at the same backing
resolution without any shake. At paint time its sample window shifts
vertically inside the fixed folio border. Ten scene units of extra source
art at both edges cover the largest allowed tremor even at minimum zoom.
Terrain, trees, combatants, props, buildings and particles still use the
same vertical visual offset. The paper border and command pane stay still.
Camera panning and zooming still use the direct scenery painter. Asset
updates and cloud motion still refresh their normal caches.

No tremor timing, strength, sound, network traffic, or gameplay rules changed.
Rollback: `rollback/pages-v0.3.101`.

With 50 units and two active giants in a phone-sized Chromium fixture,
the old build painted the full scenery 37 and 39 times in approximately
40 display frames per run. The update painted it 14 and 13 times, while
the sampled maximum shake stayed identical. Device FPS and temperature
weren't measured.
