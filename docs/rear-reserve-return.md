# End the reserve pursuit when the rear is clear

A reserve that broke off to meet a flanker no longer waits for the next squad update when the flanker is clearly running away, has stopped attacking, and no other live opponent is near the archer. The knight drops that particular target read and returns to normal formation logic. This does not force a knight to march forward when the battle calls for something else. A second rear threat or a sustained attack keeps the escort response.

In the six mirrored withdrawal fixtures, the old build issued two more pursuit ticks while the new one issued none. About a second later, the knight had made 13–25 more world units of forward progress. When the target fell, another attacker was still close, or the original attacker kept pressing, the response remained the same. A separate proposal that assigned a new return route even when the ordinary AI was doing fine was rejected, because it slowed the knight in controlled trials.

Reproduce: `node bench/rear-reserve-return.cjs BASE WORKER`. The normal charge, collision, damage, rank assignment and movement speed are unchanged. This repair is in the Pages Worker used for Conquest; the legacy server has no rear-reserve planner.

Rollback checkpoint: v0.3.85 (e1581ea0d258848827b77e21e9adadedb0108c42).
