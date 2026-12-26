# A Home in the Hills

An assisted browser replay of block 102 reached `MAN_1`, advanced the
story and awarded 40 respect. It played all 160 seconds of BHILL1 and
used keyboard input to open and steer the parachute. Seven Triads landed
and the script opened the mansion. The test supplies weapons and assists
travel and aiming after landing. It leaves health, objectives, mission
timers and rewards to the game.

## What changed

- **Ramp.** Three of the four Triads died near the aircraft in the
  first reproduction. The port applied a standing jump immediately.
  In gta-reversed `7beed6d04d`, `CTaskSimpleJump::ProcessPed` (0x680C60)
  waits for `StartLaunchAnim` (0x67D7A0) before `Launch` (0x679B80).
  The two 0.2-second clips in the supplied PC ped.ifp move forward
  by 1.036 and 0.834 metres. [Pedestrian movement](../../src/simulation/WorldPedestrians.ts)
  uses their forward motion before testing for a ledge and launching.
  It reads the pedestrian's walk, run or sprint action and uses the
  existing jump speed and force calculation. NPC movement uses single
  clips, so this does not verify intermediate animation blend weights.
- **Touchdown.** The fall pose flag survived a switch to the parachute
  animation. Each slow landing cost 15 health. A non-interruptible pose
  that takes over clears the old fall animation flag. Impact speed can
  still cause damage. After landing, the mission deliberately changes
  the four health values to 20, 40, 30 and 25.
- **Water.** Near (1278.81, −779.68) an interior pool at Z 1082.73
  shares horizontal coordinates with an exterior roof at Z 95.
  The unfiltered water query selected the pool and played a water
  landing on the roof. The submerged check now uses the pedestrian's
  height like the buoyancy calculation. The [pool check](../../tests/browser/mission-ped-tasks.spec.ts)
  checks both elevations.
- **Reinforcements.** Three more Triads spawn at X 1000, around
  280 metres from CJ. Releasing the remote collision data after initial
  placement stopped the parachutists at their spawn points. [Mission
  collision requests](../../src/simulation/ScmMission.ts) now include
  airborne actors. The [remote drop test](../../tests/browser/script-request-collision.spec.ts)
  checks that the initial script wait clears, the floor stays available
  during descent and the request ends on the ground.

## Why the entrance stalled

The mansion script first reads the visible area and checks whether CJ
is within five units of the street marker. It then waits for CJ's own
area to change. Updating both areas at arrival broke that sequence.
The interior exit at X 1263.08 lies 5.085 units from the marker at
X 1257.995. The old replay only advanced when CJ moved back toward
the door.

The PC and Android IPL records agree on the entrance, exit and two
model 1536 hinges. The Android archive places them in
`lahills_stream2.ipl`, entries 26 and 27. Both object.dat files give
Gen_doorEXT15 response 7. The [scene query](../../src/simulation/nativeScene.ts)
checks for an available swing or lock door within ten units of the
entrance in three dimensions. It uses the panel's orientation and
approach side for CJ's walk target.

In gta-reversed, see `ObjectData.cpp`, `EntryExitManager.cpp` and
`EntryExit.cpp`. The PC reconstruction of `TransitionFinished` is
commented out, so I checked the supplied Android arm64 library too.
`TransitionStarted` calls the door search at 0x3e90ec. The door task at
0x67308c uses a point 0.75 along the panel and 0.5 from it.
`TransitionFinished` writes the visible area at 0x3e8618 when starting
a walk-in. CJ's area changes at 0x3e87c4 on arrival.

The [browser transition](../../src/main.ts) keeps the current collision
scene installed through the fade and restores the old visible area on
a failed load. The [entrance tests](../../tests/browser/native-entry-exit.spec.ts)
check the two area values and simulate a load failure and an expired
response. The [entry manager](../../src/world/nativeEntryExits.ts) keeps
the half-second fade for warps. Exact camera placement and the hand
animation against each door still need comparison.

## Reference checks

Offsets in the first table are decimal bytes in main.scm and the
supplied modified Android 2.11.311 mainv1.scm. The second table uses
offsets in the respective streamed scripts. The APK comparison is static.

| Mission instruction | PC | Android |
| --- | ---: | ---: |
| Read the visible area | 2439267 | 2491022 |
| Locate CJ at the street marker | 2439294 | 2491049 |
| Read CJ's area | 2439353 | 2491108 |
| Jump CJ from the ramp | 2439677 | 2491432 |
| Print the landing prompt | 2439807 | 2491562 |
| Accept a roof zone from 0 through 5 | 2440147 | 2491902 |
| Start the first reinforcement's parachute | 2440578 | 2492333 |
| Set the first squad's health | 2440957–2441026 | 2492712–2492781 |
| Enable MADDOGS | 2441267 | 2493022 |
| Order the first pair of Triads to jump | 2444235 | 2495990 |
| Order the other pair to jump | 2444412 | 2496167 |
| Check PARA_LAND on a reinforcement | 2444986 | 2496741 |
| Count a completed landing | 2445062 | 2496817 |
| Check roof height above 94.5 | 2449255 | 2501010 |
| Begin the interior dialogue | 2454109 | 2505864 |
| Request the chase through the other exit | 2467509 | 2519272 |
| Read the visible area on exit | 2467597 | 2519360 |
| Read CJ's area on exit | 2468631 | 2520394 |
| Start car recording 708 | 2469483 | 2521246 |
| Show MAN1_30 | 2470114 | 2521877 |
| Register MAN_1 | 2471063 | 2522826 |
| Award 40 respect | 2471103 | 2522866 |

| Stream and instruction | PC | Android |
| --- | ---: | ---: |
| player_parachute.scm enters canopy state 3 | 2372 | 2376 |
| parachute.scm reads height above ground | 706 | 706 |
| parachute.scm checks water during canopy flight | 3597 | 3601 |
| parachute.scm plays PARA_LAND | 5139 | 5143 |
| parachute.scm plays PARA_LAND_WATER | 5514 | 5518 |

## Replay coverage

The [browser test](../../tests/browser/mansion1-roof.spec.ts) launches
the mission directly with the city unlocked. Its default check stops
after all four launches. Roof mode checks the first squad at full health
on dry ground, CJ's landing, the second squad in flight and the entrance.
Full mode continues through the door without repositioning CJ on the
other side. It checks 12 room stages, the exit, the driver on recording
708, damage to the car and the victory cue. The script adds one mission
pass, one progress point and one to global 626. Control returns with
zero wanted stars. See the [replay commands](../port/README.md#replay-a-home-in-the-hills).

The staged replay assists room traversal, keeps CJ near the moving
target and aims a supplied minigun.

## Approaching from the casino save

The connected run loaded the [77-pass Four Dragons save](SAINT_MARKS_BISTRO.md#leaving-the-airport)
and walked through the casino to the contact. Skipping the opening
cutscene left MANSIO1 at relative byte 266, waiting for
`LOAD_SCENE_IN_DIRECTION` at Las Venturas airport. The replacement
terrain follower covered CJ and had no pending request. It never asked
for the separate camera view, and the terrain hold stopped the clock.

The terrain loop now checks an outstanding script request against the
installed view and primes the active follower when the view is missing
and it has no request in flight. The
[campaign test](../../tests/browser/mansion1-campaign.spec.ts) runs
with `CAMPAIGN_BISTRO` set to the path of the saved slot. It checks the
transfer from the casino to the aircraft. Both the test and the keyboard
run reached the Andromada after the fix.

## From the roof to the driveway

I used Playwright keyboard and mouse input, with position, camera and
script telemetry to guide movement and fire. I deployed the parachute,
held back as the roof approached, landed near (1280, −781) and defended
the Triads. From the west parapet I dropped to the side entrance.

The hallway ambush starts behind CJ. I turned back at the end of the
hall, then took the stairs and ran through the lower corridor. In the
locker room I collected the body armour near (1268, −804). The walkway
along the west and south edges of the pool leads to the exit. All 12
room stages advanced and the front door opened. The first pursuit on
foot ended with MAN1_24 when the car got away, leaving 77 passes.

On the retry, I selected the rocket launcher before going outside.
After control returned I fired toward the bend as Big Poppa drove
past. The blast destroyed both cars. CJ survived with 46.55 health
and 1 armour. MAN1_30 played, MAN_1 raised both passes and progress
to 78, and respect rose from 724 to 764. Global 626 advanced to 1.
The game reported no abandoned threads, skipped commands or subsystem
faults. This route does not verify a sustained pursuit by car or play
on an Android device.
