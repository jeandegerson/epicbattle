# Tornado landings (v0.3.96)

On-foot soldiers use the same manuscript cutouts and joints in the air and
after a tornado releases them. The terrain solver begins at the last displayed
airborne pose, keeping bounded limb rotation while the release redirects the
hips. It settles the body against the actual slope and blends survivors into
the same hand-braced recovery as ordinary knockdowns. Stale or offscreen pose
samples fall back to the normal animator. Wizards retain their bespoke rig.

The change is client-side only. The authoritative Worker, spell damage,
status durations, movement, and online packet format are unchanged. New
tests cover exact handoff coordinates, stale samples, angular momentum,
flat/sloped/crest contacts at 30/60/120 Hz, survivor recovery and corpse rest.
Rollback: `rollback/pages-v0.3.95`.
