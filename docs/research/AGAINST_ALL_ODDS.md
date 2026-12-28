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
still intact, CJ has to place the second charge high enough. The keyboard
replay aims his throwing hand at the front of the safe. It checks both the
hit object and the position inside the mission box. The script replaced `KEV_SAFE` with
`MAN_SAFENEW` and sent four stars of police after CJ.

## Charges on moving objects

The PC reference forwards `CProjectileInfo::Update` to 0x738B20.
In the arm64 library, the weapon 39 branch at 0x6f86e4 reaches the
impact checks at 0x6f8930. The call at 0x6f8958 passes the hit entity
and null offsets to `CPhysical::AttachEntityToEntity`. The reversed
PC implementation at 0x54D690 derives a local position and rotation.
`CProjectileInfo::RemoveDetonatorProjectiles` starts at 0x6f7da8
in the same Android library.

The supplied Android `weapons.col` contains one sphere for model 363 at
record 0x1c0. Its radius is 0.201 m and its centre is 0.05452 m below
the model origin along local up. The [weapon system](../../src/weapons/WeaponSystem.ts)
sweeps that sphere against physical shapes, including surfaces that bullets
can pass through. Android samples discrete poses (0x53bc58 and 0x4a2f48).
Rapier’s continuous sweep approximates the contact time. The model origin
is the point used by the mission and the explosion.

At 0x4ab6bc the game stores a pose relative to the vehicle chassis or
the forklift's moving frame. Bike lean enters on placement at 0x4aab98.
The browser also updates the pose immediately before detonation.

At 0x4aad0c the game writes the latest world pose before checking a live
object's collision flag. At 0x4aadb8–4aae0c and 0x4ab30c–370 model 363
releases if that flag is clear. Gravity resumes and restitution returns
to 0.1 for a thrown charge. The last point velocity and spin carry through
unless the charge had collision force disabled. Deleting the parent instead
clears its registered reference without restoring collision. The charge
then stays at its last pose. A forklift returning to zero also clears the
link without restoring collision (0x4ab404–428).

## Reproduction

Run `SWEEP_VERIFY_CAT4=full npx playwright test tests/browser/cat4-betting.spec.ts --workers=1`.
The [scenario](../../tests/browser/cat4-betting.spec.ts) starts directly
with city access, $100 and a car. It assists movement, heading and weapon
selection. Keyboard input throws and detonates both charges and boards
the car. The replay waits for the mission to resume checking explosions
after its dialogue before pressing the detonator. The script supplies the satchels, seats Catalina and handles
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
The [prop checks](../../tests/browser/satchel-object.spec.ts) disable
collision on a raised container and remove a streetlamp placement.
The [forklift check](../../tests/browser/satchel-vehicle-frame.spec.ts)
tracks a charge as the forks move.
Ordinary travel from the campaign contact and live Android timing remain open.
