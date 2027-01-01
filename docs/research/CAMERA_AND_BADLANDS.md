# Camera behavior and the Badlands handoff

## What counts as a photograph

[TakePhotograph in gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Weapon.cpp#L747-L844)
and the supplied Android arm64 libGame.so agree on the player camera.
After confirming camera mode, Android calls PictureTaken at 0x6fd054,
loads a float one and stat 0xa6, then calls IncrementStat at 0x6fd08c.
[Stat 166](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Enums/eStats.h#L145)
counts every successful shutter press, even when no target qualifies.
Collectible snapshots have a separate counter, 231.

The [weapon](../../src/weapons/WeaponSystem.ts) signals a photograph
only after the camera mode, ammunition and cooldown checks pass.
[Progression](../../src/simulation/Progression.ts) binds the history
count on startup, including for compact story saves. An older campaign
can supply a previously stored count. A snapshot total alone cannot
reconstruct the shutter count.

The script command TAKE_PHOTO only requests a frame and selects whether
to save it. Both [gtasa-pc-matching](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script13.cpp#L1211-L1216)
and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/GameCommands.cpp#L83-L86)
set the two camera flags here. The [group photo check](../../tests/browser/camera-group-photo.spec.ts)
verifies that a downloaded script photo leaves stat 166 unchanged.

## How a subject qualifies

The Android implementation rejects distances at or above 125 metres in
both loops. Compare 0x6fd16c and 0x6fd3d8, each followed by a branch
back to the loop. This resolves an inverted object condition in the PC
reconstruction. The ped's position determines range, then the head
determines framing. Objects use their origin for both. The middle 80%
of the image on each axis counts.

The view ray starts two metres forward. A ped's endpoint is 1.5 metres
toward the camera from the head. For an object, the endpoint is its
origin. Android calls CWorld::ProcessLineOfSight at 0x6fd2f0 and
0x6fd4e0. Its [flags](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.h#L112)
include vehicles, peds, objects and a see-through material check.
The [web ray](../../src/weapons/nativePhotograph.ts) follows loaded
collision shapes, skipping sensors and see-through surfaces. A first
hit on the subject itself qualifies. Before this change only fixed
bodies were tested. A parked van could conceal a subject and still
let the mission award credit. A [browser regression](../../tests/browser/native-photograph.spec.ts)
checks the same pedestrian before and after moving the van.

## Scripted ammunition changes

Badlands empties the camera at the proof marker, registers the pass and
returns 36 shots in the common cleanup if CJ still has the camera. The
[script regression](../../tests/story-territory.test.ts) starts at 1203391
with 59,999 shots. It follows the jump to 1204380 and the return through
1190789 into the cleanup at 1204451. Both counts are zero at 27 passes.
By the time 1204522 runs, CJ has 28 passes. The new film goes into
reserve because the clip was emptied at the marker.

Small Town Bank sets shotgun ammunition to 48 in three branches. The PC
[command handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script2.cpp#L412-L416)
calls CPed::SetAmmo. The implementations disagree about the clip.
[gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L1098-L1113)
uses the larger of the new total and the old clip. The supplied arm64
binary at 0x58de1c, particularly 0x58de58 through 0x58de70, agrees with
[gtasa-pc-matching](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L3265-L3294)
and uses the smaller value. Both SetAmmo and GrantAmmo (0x58ddac)
look up the slot first. The maximum total is 99,999.

The [inventory](../../src/weapons/Inventory.ts) keeps a partially
spent magazine when the script increases ammunition. The
[browser test](../../tests/browser/script-weapon-selection.spec.ts)
sets a pistol with three loaded rounds to 40 total and checks that
37 go into reserve. It also checks slot changes for a holstered SMG,
the cap after an addition and an unrelated empty slot.

## Campaign route

| Action | PC script offset | Android script offset |
|---|---:|---:|
| BCRASH launches 39 from Angel Pine | 65315 | 72526 |
| Give CJ camera 43 | 1194192 | 1252700 |
| Check the witness in the two photo branches | 1202198, 1203208 | 1260787, 1261797 |
| Open the proof return marker | 1203266 | 1261855 |
| Set camera ammunition to zero | 1203391 | 1261980 |
| Register BCRASH1 | 1204380 | 1262969 |
| Request call 8 | 182035 | 193926 |
| Start CAT and create sprite 37 | 182106, 182119 | 193997, 194010 |
| CAT launches 40 on the first visit | 65479 | 72690 |
| Load CAT_1 and add Catalina to the group | 1204990, 1208816 | 1263579, 1267405 |
| Open the bank marker among four robbery choices | 1210624 | 1269213 |
| Select the bank and launch 42 in MAIN | 1211446, 65670 | 1270035, 72881 |
| Set shotgun ammunition to 48 | 1246946, 1248018, 1249679 | 1305388, 1306460, 1308121 |
| Update stat 315, pay $10,000 and register CAT_2 | 1275638, 1275672, 1275693 | 1334098, 1334132, 1334153 |

[Run the checks](../port/README.md#check-the-camera-and-the-badlands-route).

The [Photo Opportunity replay](PHOTO_OPPORTUNITY.md) continues a different
campaign save. It covers automatic entry into camera mode on a bike, a
rejected wide shot and four close-ups without a zoom reset.
The contact is a choice between four missions. It has no pass key.
The trace for block 40 stops at the four choices so the next recorder
can observe the bank launch. The browser checks that Catalina boarded
CJ's car and that the marker actually led to CAT2. This tests the first
visit. The later CAT_2, CAT_3 and CAT_4 scenes belong to other visits.
