# Scripted evasive dive movement

TASK_DIVE_AND_GET_UP (0645) now moves CJ through EV_DIVE's extracted root curve. Script NPCs use
the same curve instead of a constant distance spread across the clip. The player turns before
starting the dive and rotates a quarter turn after the pause, before the get-up collision check.

## Source and asset evidence

In gta-reversed revision `4281f82d8af83e14935ac84a69dfd1ceebb9f256`,
CTaskComplexEvasiveDiveAndGetUp::CreateSubTask (`0x653820`) starts AchieveHeading with multiplier
2.0, then EvasiveDive, Pause with the supplied milliseconds, and GetUp. CreateNextSubTask
(`0x656000`) subtracts pi/2 from current and aiming rotation when the pause ends, before GetUp.
CTaskSimpleEvasiveDive::StartAnim (`0x655F20`) blends EV_DIVE at 8 and ends on its animation callback.
AchieveHeading's default tolerance is 0.2 radians.

Published ped.ifp SHA-256 is `f7483f49080a0f833dc73ef09aa2224f99a9e90757fa5c2b7db5505cbef33eac`.
EV_DIVE lasts approximately 2.333333 seconds. Its translated Root track runs from
`(0.09765625, 0.0205078125, -0.234375)` to
`(-0.0048828125, 6.7607421875, -0.9375)`: horizontal change is
`(-0.1025390625, 6.740234375)`. By one second it has already moved 4.263671875 along native Y;
the remaining third of a second has no horizontal movement. Constant-speed travel misses this timing.

## Integration and limits

In the supplied gta-reversed revision `0076f9017b4aeef7433957ac2bd8b6988e9df166`,
`Animation/AnimAssocDescriptions.h` lines 133–134 mark both EV_STEP and EV_DIVE as partial
associations with velocity extraction. Neither sets the separate X velocity flag. The
[reaction binding](../../src/render/NativeCharacter.ts) leaves X and Z on the skeleton.
Both simple tasks request blend speed 8. The [controller](../../src/animation/pedReactionMotion.ts)
weights the forward delta by the blend at the end of the step. At 60 Hz the dive covers
1.273 units in the first half second and 6.622 in total on unobstructed ground.

EV_STEP faces against the escape direction. The 1.067-second clip backs up, then comes partway
forward. At 60 Hz the [standing actor check](../../tests/ped-get-up-vehicles.test.ts)
reaches about 1.355 units back at two thirds of a second and returns 0.448 by the end.
The earlier constant speed covered only 0.257 units in the first 16 ticks.
Both reactions move through capsule collision. During CJ's dive the knockdown suppresses
ordinary walking and pad input. Death rejects motion and invalid values cannot advance the simulation.

The player task keeps sequence ownership while it loads, turns, dives and recovers. Replacement
invalidates an outstanding animation load. After its pause, the player's existing get-up path tests
for a car over him with the quarter turn already applied. Teleports and a different fall clear the
dive state. Ordinary falls and hits do not acquire root movement from this path.

Overlapping association blends, changes to reaction speed/current time while the dive runs, general
task abort/event arbitration and separate aiming-rotation state remain incomplete. The player still
uses the existing knockdown clock for dive/pause/get-up timing; this is not full native task parity.
Vehicle-attached NPC dives now have a separate [turn/detach runner](ATTACHED_DIVE.md); player and
object-attachment cases remain unsupported.

[Unit tests](../../tests/script-dive-motion.test.ts) cover the installed clip's forward curve, capsule collision,
pad suppression, death/invalid motion, turn-before-dive sequence ownership and stale loading. The live
script-dive browser check verifies both NPC and player travel, the player's final quarter-turn heading
and completed task status. The evasive and under-car get-up regressions exercise the shared paths.
