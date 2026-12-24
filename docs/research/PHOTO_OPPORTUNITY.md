# Photo Opportunity and the rooftop camera

The garage contact starts block 58 after the [San Fierro calls](SAN_FIERRO_CALLS.md).
The rooftop looks like an ordinary camera scene. The mission actually
attaches CJ to a frozen, invisible mountain bike. That explains why
testing the handheld camera alone missed two problems.

* The viewfinder required Aim, which could be hidden. Attaching with
  weapon 43 now opens it automatically. Detaching releases it.
* A short input lock while the mission loaded each new arrival reset
  the zoom to 70°. The viewfinder now stays open during that lock.
  The player still cannot fire during loading.

## Comparing the scripts

These are decimal byte offsets from the start of each main.scm. The
Android column uses the supplied modified 2.11.311 package. The web
runtime executes the PC script.

| Event | PC | Android |
|---|---:|---:|
| Garage launches block 58 | 68767 | 75978 |
| Give CJ camera 43 with 30,000 units on the roof | 1559500 | 1618332 |
| Attach to bike 510 with 110° horizontal and 70° vertical limits | 1551294 | 1610118 |
| Set heading to 135° after attachment | 1551331 | 1610155 |
| Read the field of view | 1559640 | 1618472 |
| Require less than 20° for the four subjects | 1560363, 1561251, 1562292, 1563225 | 1619195, 1620083, 1621124, 1622057 |
| First wide shot prints SYN1_05 | 1560507 | 1619339 |
| Detach after the last subject | 1563658 | 1622490 |
| Register SYND_1 | 1565443 | 1624275 |
| Give another 24 units of film | 1565474 | 1624306 |
| Award 15 respect and set stat 316 | 1565505, 1565514 | 1624337, 1624346 |
| Next garage launch at stage one, block 59 | 68819 | 76030 |

The garage stage is at global byte 2180 on PC and 2176 on Android.
The field of view is in local 146 on PC and 154 on Android. These
offsets are specific to the builds above.

## Camera behavior

[The PC script handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script9.cpp#L2177-L2194)
passes both angles to [the ped attachment code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L4630-L4702).
In the Android arm64 library, 0x590dac compares the weapon to 43 and
0x590db8 selects mode 46. The call at 0x590e20 resolves to
SetNewPlayerWeaponMode. AttachPedToBike stores the vertical angle at
offset 0x960 at 0x5911e0. Process_M16_1stPerson reads it at 0x45990c
and the horizontal angle at 0x459a38.

[gta-reversed forwards this camera routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Cam.cpp#L1009-L1011).
The [PC matching source](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Camera.cpp#L2912-L3084)
shows how the view tracks the mounting side and tilt. The
[browser camera](../../src/render/Renderer.ts) uses the head position
on a bike. During a turn, the [angle limits](../../src/weapons/nativeFirstPerson.ts)
begin easing back at 75% of the allowed angle and stop a large input
at the outer edge. The [correction per simulation step](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Camera.cpp#L492-L496) uses 5% of the
excess. Android uses the same factors at 0x459a1c–20, 0x459a30 and
0x459b4c. The final vertical limit is 1.2 radians (0x459c08–1c).

On foot the standing camera starts 0.3 metres behind the head and
0.1 metres above it. The [PC wheel handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Camera.cpp#L2679-L2745)
scales the pending zoom target. The browser maps one notch to 120
[wheel units](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Pad.cpp#L263-L280),
a scale factor of 1.084. The [unit tests](../../tests/native-first-person.test.ts)
include successive notches and reversing direction before the lens settles.

## Terrain streaming during an attachment

The [pickup truck test](../../tests/browser/script-player-attached.spec.ts)
moved CJ while he was standing in the bed. The terrain loader twice
reported no support under his feet. It had required a static floor
within 0.2 metres even though the truck was holding him above the road.
A frozen pose can also sit above the ground.

The [window installer](../../src/main.ts) now checks these poses for
obstructions using the existing [clearance test](../../src/simulation/nativeSceneDestination.ts).
It keeps the scripted height. Grounded players on foot still need
terrain support. The pickup test checks that no support override is
recorded during the ride.

## Connected replay

Use the same shell and save directory as the
[San Fierro replay](SAN_FIERRO_CALLS.md#connected-replay).

```sh
SWEEP_PHOTO_FROM="$(countryside_slot calls schools)" replay_countryside photo photo-opportunity
SWEEP_JIZZY_FROM="$(countryside_slot photo photo)" replay_countryside jizzy photo-opportunity
```

The [test](../../tests/browser/photo-opportunity.spec.ts) starts at 41 passes.
It uses the garage marker, enters the car with the keyboard, waits for
César to board and exits at Angel Pine. It assists travel, vehicle
placement and the climb. It determines where to aim from the subjects'
head positions and sends touch drags through the look control. The zoom
and shutter use the on-screen controls. The mission determines success,
failure and rewards.

A wide photo at 70° triggers SYN1_05. One zoom below 20° lasts through
four accepted close-ups. The replay samples every animation frame from
zoom release to the end of the rooftop phase. It checks for a lost
viewfinder or a return to 20° or wider. Two touch runs used seven drags each.
The viewfinder stayed ready and below 20° across 2,492 sampled frames
in the first run and 2,488 in the second.

| Saved value | Schools unlocked | After Photo Opportunity |
|---|---:|---:|
| Missions passed | 41 | 42 |
| Progress | 39 | 40 |
| Respect | 179 | 194 |
| Money | $23,592 | $23,592 |
| Photographs taken | 0 | 5 |
| Stat 316 | 0 | 1 |
| Garage syndicate stage | 0 | 1 |

The [photograph counter](CAMERA_AND_BADLANDS.md) includes the rejected
shot. Compact saves store it in photographsTaken. The mission flag is
separate. After reload, one SYND thread remains and SYN1 has ended.
The second command loads this save in a fresh browser and verifies
that visiting the garage starts exactly one SYN2 thread for Jizzy.
The [Jizzy replay](JIZZY.md#connected-replay) continues through the
club visit, rescue, convoy and next campaign save.

### Still to verify

The browser retained 30,024 exposures. [Giving a weapon](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script2.cpp#L574-L589)
sets the player's chosen slot. [Attachment and release](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L4652-L4740)
save and restore the current weapon's ammunition.
[Another grant](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L3187-L3208)
adds to an existing weapon. Check the active slot at attachment on the
original game, including a run with another weapon equipped. The final
grant alone does not establish the expected total.

Other open checks include the close obstacle and near clipping behavior
at high zoom, special helicopter steering at the yaw limit, unassisted
travel and framing, and suspension on a physical phone.
