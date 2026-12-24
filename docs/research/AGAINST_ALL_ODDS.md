# Against All Odds and planted charges

Four assisted browser runs of block 44 ended with `CAT_4`, $2,000,
one mission pass and one unit of progress. All four finished with no skipped input, dropped frames or script errors.
The script has no named cutscenes. The robbery and return use in-game
dialogue.

## What the scripts check

Offsets are decimal bytes in the respective MAIN files. The Android
sample is the supplied modified 2.11.311 package. The PC script is the
target for money and progression.

| Event | PC | Android |
| --- | ---: | ---: |
| Check the door for explosion type 0 | 1309530 | 1368007 |
| Emit a second blast near the safe | 1309606 | 1368083 |
| Check the safe for explosion type 0 | 1309780 | 1368257 |
| Award $2,000 | 1316952 | 1375421 |
| Register CAT_4 | 1316983 | 1375452 |
| Add one unit of progress | 1316994 | 1375463 |

The door's secondary blast is at height 1003.216. The safe's box starts
at 1003.400. With the door broken, the first charge spent and the safe
still intact, CJ has to place the second charge high enough. The final run placed it above 1004.1. The script replaced `KEV_SAFE` with
`MAN_SAFENEW` and sent four stars of police after CJ.

## Charges on moving objects

The PC reference forwards `CProjectileInfo::Update` to 0x738B20.
In the arm64 library, the weapon 39 branch at 0x6f86e4 reaches the
impact checks at 0x6f8930. The call at 0x6f8958 passes the hit entity
and null offsets to `CPhysical::AttachEntityToEntity`. The reversed
PC implementation at 0x54D690 derives a local position and rotation.
`CProjectileInfo::RemoveDetonatorProjectiles` starts at 0x6f7da8
in the same Android library.

Previously the browser stopped a charge in world space. A car could
drive away and the explosion still occurred where the charge landed.
The [weapon system](../../src/weapons/WeaponSystem.ts) now follows the
hit body's translation and rotation and samples the pose again before
detonation. If the body disappears or is disabled, the browser retains
the last known pose. That fallback and attachment to individual animated
parts still need a native comparison.

## Reproduction

Run `SWEEP_VERIFY_CAT4=full npx playwright test tests/browser/cat4-betting.spec.ts --workers=1`.
The [scenario](../../tests/browser/cat4-betting.spec.ts) starts directly
with city access, $100 and a car. It assists movement, heading and weapon
selection. Keyboard input throws and detonates both charges and boards
the car. The script supplies the satchels, seats Catalina and handles
the robbery. The Pay 'n' Spray clears the wanted level and charges $100.
The final run drove from outside the cabin marker into the four-metre
arrival box with keyboard input. The test checks the reward, counters,
control and survival.

The original weapon tick ran before the car moved. A moving charge
could lag by about 8 cm in the browser even though detonation sampled
the correct position. The browser now refreshes attached projectiles
after physics and script placement, following
[CWorld::ProcessAttachedEntities](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L2345).
This refresh leaves projectile timers unchanged.

The [vehicle test](../../tests/browser/satchel-attachment.spec.ts)
samples the car in motion and after a turn. It checks the local hit point and
both potential blast locations. [Physics tests](../../tests/satchel-attachment.test.ts)
also cover two charges, same-tick detonation and removal of the carrier.
Ordinary travel from the campaign contact and live Android timing remain open.
