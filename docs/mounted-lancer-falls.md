# Mounted lancer falls (v0.3.98)

The mounted painter samples the visible rider's saddle transform, stride,
shield arm, lance arm and horse speed. On a horse casualty the infantry
rig starts at the recorded saddle pose and carries the gallop into a
forward pitch; if the rider is killed first, the body instead follows
the hit and the surviving horse keeps its existing independent movement.
Ordinary dismounts and tornado capture are excluded.

The fall is visual only. Damage, hitboxes, stamina, horse AI, and the
online packet format stay as before. The rider rig uses the field slope
and shows contact before it gets up or settles.
Rollback: `rollback/pages-v0.3.97`.
