# One handoff when a rear guard is disabled

A reserve knight can take over when the original rear guard is killed, knocked down, grabbed, or otherwise physically disabled during an active defense. The same archer and attacker still have to qualify, the backup must be free to act, and there must be two other fighters ahead to maintain the line. The replacement inherits the original expiry and cooldown instead of getting a new pursuit window. A second disabled guard does not start another handoff. No health, stamina, collision, damage, purchase or siege changes.

In eight controlled knocked-down and fatal-breach cases with a free reserve and two soldiers still ahead, the replacement took the order at the next five-tick squad check. Cases with a healthy guard, retreating enemy, or a thin front did not switch. That includes a replay in which two infantry remained alive, but one dropped behind the backup and so no longer counted as part of the front. The controlled cases measure the response, not a survival increase.

Reproduce: `node bench/rear-reserve-handoff.cjs BASE WORKER`.
Rollback checkpoint: v0.3.86 (1f306fd10e052b47720b47fb1a93be4f8c271e32).
