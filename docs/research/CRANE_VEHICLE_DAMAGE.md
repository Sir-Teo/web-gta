# Unloading an imported car at Easter Basin

## Failure and cause

The Club crossed the ship rail at 1,000 health. Releasing it on the dock
could leave it at 1 health or destroy it. Lifting the magnet immediately
after release reduced the damage but still left the car at about 595 health.
The damaging contacts identified INDUS_MAGNET, model 3053. The car and
magnet were moving vertically at almost identical speeds during the hits.

A [stationary test](../../tests/browser/crane-magnet-impact.spec.ts) removes
travel and drop height. It lowers the magnet onto a parked Club and releases
it without winding the rope back up. Before the fix, health fell from 1,000
to 1 while the 100 kg magnet rested on the roof. The vehicle treated the
solver impulse separating overlapping shapes as a new crash on each step.

## Native behavior

The [PC release routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Rope.cpp#L33-L41)
clears the load, restores hook collision and waits 60 updates before picking
up another load. Android arm64 CRope::ReleasePickedUpObject at 0x4ba304
also clears both physical flags, restores collision at 0x4ba338 and writes
60 to the delay at 0x4ba340. The delay governs pickup. The magnet can
still make contact during that interval.

In the [PC two-body collision code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Physical.cpp#L2900-L2951),
the contact normal, lever arms, mass and turn mass determine the effective
masses. Each body's contact speed includes its angular velocity. Android
arm64 CPhysical::ApplyCollision at 0x4a60e0 computes a shared normal speed
at 0x4a7014–0x4a7020, skips a non-closing hit at 0x4a7024–0x4a702c and
stores the two intensities at 0x4a707c–0x4a7080. The Android checks use
the supplied modified 2.11.311 APK statically.

## Changes

[ScriptObjectViews](../../src/simulation/ScriptObjectViews.ts) captures
incoming velocity and spin before the physics step. For moving, unbreakable
script props with ordinary mass, [vehicle contacts](../../src/simulation/vehiclePropContacts.ts)
use the existing two-body calculation at the solver contact points. The
strongest closing hit for each body supplies the damage record. Contacts
with no closing speed contribute no crash damage. Rapier still resolves
motion. The [unit test](../../tests/vehicle-prop-contacts.test.ts) covers
co-motion, separation and a 20 m/s impact above the damage threshold.

The crane cab provides CJ's support. Terrain streaming still checks
clearance while operating a crane. Previously it also looked for a static
floor at cab height. CRANE2 attaches CJ to the base at PC offset 850 and
Android offset 889 and disables character collision at 919 and 958.

## Playthrough coverage

The [touch test](../../tests/browser/import-crane.spec.ts) orders a Club,
works the crane with touch gestures, lowers and releases the car on the
dock, raises the hook, exits, enters the driver's seat and drives over
three metres. It checks health at delivery, the debit and import counter,
script failures and terrain warnings.

The [setup](../../tests/browser/importClub.ts) seeds progress, day and money
and runs the relevant STEAL4 instructions. The success instruction at PC
1795426 or Android 1853916 clears the lock tested by both CRANE2 scripts
at 269. Omitting it in a test would leave the entry prompt disabled.
Approaches to the board, cab and driver's door are assisted. The
[board reload tests](../../tests/browser/import-board.spec.ts) cover a car
left aboard the ship and a released delivery. The [export tests](EASTER_BASIN_EXPORTS.md)
use staged deliveries. A continuous campaign remains unchecked.

## Leaving a suspended load

The second [crane test](../../tests/browser/import-crane.spec.ts) raises
the Club above the berth and leaves the cab without pressing release.
CRANE2 leaves the crane at PC 4511 or Android 4559 and detaches CJ at
4574 or 4622. The web run still had the car on the magnet after exit.
The import manager independently tests the berth at PC 127228 or Android
139088. The vertical tolerance is five units around height 16.3281.
It can release script ownership at PC 127294 or Android 139154.

The test waits for the loss of ownership, visits the Angel Pine save disc
and reloads. An ordinary on-foot [campaign checkpoint](CAMPAIGN_VEHICLES.md)
omits the released vehicle. Its old handle stays reserved. On return the
hook has no load, the board reports one import and the balance is $72,000.
The test sets Wednesday again and orders a second Club. It checks the new
vehicle handle, two imports and $44,000 remaining. The checkpoint was
written at a save disc after leaving the cab. The test does not simulate
an Android interruption during crane operation.
