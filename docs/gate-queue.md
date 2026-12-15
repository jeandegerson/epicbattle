# Clear gaps in the siege queue

Previously, the gate approach queued behind any ally in front, including a prone fighter the movement solver would already allow troops to walk past. Knights, spearmen, mounted lancers and axemen can now step into a clear gap when the ally is prone or displaced. If a defender is actually outside nearby, the original pacing and fighting behavior remain. The solid gate, watchtower order, weapon reach, damage and shared movement physics are unchanged.

In eight mirrored clear-lane encounters, the first strike landed 18 ticks (0.6 seconds) earlier. All sixteen controlled encounters with a standing ally or an outside defender kept the same timing and gate damage. The authoritative Pages Worker and legacy server received the same queue check separately.

Reproduce: `node bench/gate-queue-encounter.cjs BASE WORKER`. Full-match comparison: `RANGED_SEEDS=26103,17402,34804 RANGED_SCENARIOS=cavalry,mixed node bench/courtyard-matches.cjs BASE WORKER 300`.

Rollback: v0.3.78, fb16294d7c8d3c0b58bae134c2296a6d8b3d943e.
