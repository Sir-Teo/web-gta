# Snail Trail

Block 52 runs as SCRASH2 in the PC script and the supplied modified Android
2.11.311 package. The browser uses the PC script. The Android checks used
mainv1.scm and libGame.so (arm64, build 84a3af6e60203efe45dc9f06b77ce5ca9e9dacc9).
All playable results below are from the browser.

## Following the reporter

The four older recordings lasted 126 to 168 simulated seconds. In an
isolated type 11 train test the trip to the Market marker alone took
about 197 seconds at 30, 60 and 120 simulation steps per second. The
first full-length run revealed a different problem after the train stopped.
The reporter was seated as a driver in carriage two. The browser could
only find exit points for cars, bikes and boats. It rejected the train
seat with `A_SEAT_WITHOUT_A_DOOR`.

| Check in execution order | PC script offset | Android script offset |
| --- | ---: | ---: |
| Check the Market marker | 1424217 | 1482838 |
| Get carriage 2 | 1434146 | 1492790 |
| Create the reporter inside it | 1434156 | 1492800 |
| Tell the reporter to leave | 1434177 | 1492821 |
| Watch for a stuck taxi for 30 seconds | 1427870 | 1486495 |
| Send the taxi to a waypoint | 1436886 | 1495530 |
| Start the greeting | 1429564 | 1488193 |
| Register SCRA_2 | 1443116 | 1501760 |
| Release three optional trains in a loop | 1443393 | 1502037 |

The [PC train code](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Train.cpp#L299)
returns the direction flag for the station side. Android reads bit six at
0x6D66BC. The PC [final placement routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleCarSetPedOut.cpp#L28)
is still unreversed. The [browser](../../src/simulation/WorldTrain.ts)
uses the right door clockwise and the left door in the other direction
near stations. It samples fixed surfaces beyond the carriage. Two level
samples near the sill keep the character off the lower track bed and the
sloping edge. This is a collision-based approximation. Explicit player
exit coordinates still take priority.

At Market the reporter reached foot height −1.508 and followed the stairs
to street level without moving the actor from the test. A simple offset
from the carriage had previously left the reporter beside the other track.

## Cleanup after the pass

The next run awarded SCRA_2, then stopped on handle zero while releasing
trains. The three slots at PC locals 84–86 and Android locals 92–94
can be empty. The optional trains depend on where CJ travels. Both
scripts visit all three slots during cleanup.

The Android command handler at 0x43B6AC skips the call on a failed pool
lookup. Its train routine at 0x6D7158 returns on a null pointer. The
[PC routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Train.cpp#L264)
walks from the supplied head through its successors only while a carriage
exists. The [mission host](../../src/simulation/ScmMission.ts) now ignores
missing script vehicles for this release only. Pending trains still wait
for their assets. A live train loses the mission flag on each carriage
and remains in the world.

## Speed during creation

A separate [browser test](../../tests/browser/script-mission-train.spec.ts)
places a stationary train on track 0 and repositions it before another
physics frame. The [PC controller](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Train.cpp#L828)
computes velocity from position changes. In the browser, the first
projection onto the rails moved the engine from its spawn point and
trailers from the origin. A same-frame reposition inherited those
displacements as velocity. The engine subsequently reported about
100 m/s. [WorldFleet](../../src/simulation/WorldFleet.ts) now clears
the synthetic velocity just after the initial projection. The later
movement and repositioning rules are unchanged.

## Verified replay

The [full browser replay](../../tests/browser/scrash2-trail.spec.ts)
launched the mission with San Fierro unlocked. The player collected
five rifle rounds and used two. The train stopped at Market. The new
reporter left the carriage at 315.45 seconds. He climbed the stairs,
rode in the taxi with the driver and met the contact at the pier.
At 549.33 seconds the mission had returned control and increased
both progress and the mission pass count by one. The run finished
the opening scene and reported no skipped commands, task mismatches
or dropped events.

The test assists CJ's travel, weapon selection and aim. It does not
move the reporter, train, taxi or contact, change mission locals, or
shorten the timers. Remaining checks include unaided pursuit, the suspicion and escape branches, optional trains
triggered by other routes and a live Android comparison.

## Connected replay

Start with the [Outrider checkpoint](OUTRIDER.md#connected-replay) and
the [campaign helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save).

```sh
SWEEP_TRAIL_FROM="$(countryside_slot escort outrider)" replay_countryside trail scrash2-trail
```

The Doherty contact starts block 52 at syndicate stage 6 and C.R.A.S.H.
stage 1. The [replay](../../tests/browser/scrash2-trail.spec.ts) follows
the scheduled service, waits for the reporter to reach the street and
follows his taxi to the pier. The browser skips the opening scene for
this run. It assists CJ with travel, weapon selection and aim. The NPCs
and vehicles use the game's own tasks.

| Operation | PC byte | Android byte |
| --- | ---: | ---: |
| Check story stages | 68007, 68014 | 75218, 75225 |
| Launch SCRASH2 | 68058 | 75269 |
| Read rifle ammunition | 1422525 | 1481146 |
| Create the five-round pickup | 1431962 | 1490606 |
| Register SCRA_2 and award progress | 1443116, 1443127 | 1501760, 1501771 |
| Advance C.R.A.S.H. and put sprite 43 back at the garage | 1443131, 1443148 | 1501775, 1501792 |

The first replay took 27 rifle rounds into the mission, collected five
and fired two. Both targets went down at the meeting. The mission passed
but the disc never opened. The replay had left the scope up. The save
disc checks whether the player can start a mission, including the
[attack task](OUTRIDER.md#mission-entry-while-aiming). The touch replay
now lowers the weapon and waits for the shot to finish before saving.

The second run loaded 29 rounds from the repeat Outrider save. It
returned control at 483.55 game seconds with 32 rounds, $47,492, 47
passes and 45 progress points. The Doherty save restored those values
and the five photographs. The C.R.A.S.H. thread was gone and one
syndicate thread remained. The next contact appeared at the garage at
18:35, outside the window for Ice Cold Killa.
