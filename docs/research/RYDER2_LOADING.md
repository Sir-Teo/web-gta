# RYDER2 dock loading

The [delivery test](../../tests/browser/ryder2-delivery.spec.ts) exercises
the physical pickup, drive, loading cutaway, return for another crate
and release of the parked Mule.
Its default route takes two warehouse crates. To check the entire loading
objective with one forklift, run each command separately from the project root.

```sh
npx playwright test tests/browser/ryder2-delivery.spec.ts --workers=1 --retries=0
RYDER2_FULL_LOAD=1 npx playwright test tests/browser/ryder2-delivery.spec.ts --workers=1 --retries=0
```

## Staged loading test

The test stages the stopped Mule, Ryder on foot, CJ and an empty forklift.
It links a copy of mission 26 in memory to run the original cargo setup,
vehicle collision switch, timer, loading cutaway and completion check. It
skips the approach, combat, reinforcement AI, dialogue and getaway. Traffic
and pedestrian density are zero and scene drawing is off. No test code
moves the cargo or writes the delivery count.
After seating CJ, the driver uses keyboard input and observes the simulation.
The script itself reseats CJ and backs the forklift away during each cutaway.

Both supplied scripts create 17 objects of model 1558 in a 25-slot array.
The script sets their mass and turn mass to 1000 each. The long route takes
two outside crates followed by four from the warehouse, using array indices
13, 20, 4, 6, 5 and 7. The short route uses 4 and 6. The tests verify each
original handle, lift height, attachment through the turn, entry into the
loading volume, selected array index, increment, removal of the original
object and physics body, and recovery of control in the same forklift.

## What the scripts check

The comparison used the supplied Android 2.11.311 APK and the browser's
packaged script and recordings. Offsets are absolute bytes in the two SCM
files. Branches and variable references differ between builds. After
normalizing them and the model references, 19 selected regions covering
631 instructions agree. The two recording entries 523 and 524 match.

| Operation | Android `mainv1.scm` | Browser `main.scm` |
| --- | --- | --- |
| Require six deliveries | 870209 | 811180 |
| Create crates | 875760–876437 | 816666–817343 |
| Stop playback 524 | 882206–882221 | 823130–823145 |
| Switch to collision model 3081 | 904053–904463 | 844975–845385 |
| Scan cargo and handle the cutaway | 884941–885631 | 825863–826553 |
| Check completion | 886000–886115 | 826922–827037 |

The script can stop recording 524 once its timer exceeds 10,600 ms.
Matching Ryder's position and heading in three earlier dock replays to
the interpolated recording gave 10,733.25 or 10,733.50 ms. The test uses
the former. Using the last frame at 13,269 ms moves the target about
1.865 metres east, well outside the acceptance box.

The script replaces the stopped Mule's collision with `FAKE_MULE_COL`
while CJ sits in the forklift and Ryder is alive outside the van. The
target is 2.61 metres behind and 1.04 metres above the Mule's origin,
along its local axes. The test computes this from the live matrix and
checks it against (2770.84334, −2417.69463, 14.78355). The script tests
the crate origin against world-axis half widths of (0.71, 1, 1.12).

The script scans in ascending slot order with both vehicles alive and CJ
seated in the mission forklift. The first eligible observation sets a latch.
A valid observation after the timer exceeds 500 ms selects the crate.
The latch can survive a gap in eligibility. The mission does not require
attachment to award a crate, so the test independently checks that the
forklift picked it up and carried it. After six deliveries and the last
cutaway, browser local 35 becomes 99.

The comparison is static on Android. The web archive specifies 2500
health at 823725. The [touch adjustment](../../src/engine/androidMissionOrders.ts)
for mission 26 at relative offset 14417 sets 2750, matching Android
at 882801. The [order tests](../../tests/android-mission-orders.test.ts)
check both values. The staged test uses the raw block. The campaign
replay observed 2750 before the pursuit. Loading alone does not prove
the van can survive the getaway.
See [vehicle loads](MOVABLE_VEHICLE_PARTS.md#forklift-and-dumper-loads)
for the physics and release conditions.

## Releasing the Mule

The [campaign replay](gameplay-audit/crash-checkpoints.md#robbing-uncle-sam-after-the-save)
found a problem after the last delivery. CJ was still seated in the
forklift when the van rose from 13.74 to 24.87 metres with Ryder aboard.
Leaving the forklift let the van fall back onto the road.

The script unfreezes the Mule at 828616. Until CJ exits the forklift,
the truck still has collision disabled. At 845350–845378 the script
deletes the temporary shell and restores the truck's collision. The
browser disabled the chassis but continued casting the suspension
rays. All four picked up support. In isolation the truck gained
2.85 m/s vertically in the first 33 ms and reached 24.64 metres
within 1.8 seconds.

The PC reference gates the collision pass on `GetUsesCollision()`
in [CPhysical::ProcessCollision](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Entity/Physical.cpp#L255).
See also the [099A flag checks](FROZEN_VEHICLES.md#android-211311-checks).
[Wheel queries](../../src/simulation/NativeRaycastVehicle.ts) now refresh
with an empty mask while collision is disabled. Both transitions
[wake the parked car](../../src/simulation/WorldCar.ts) so its cached
wheel state cannot outlast a support change. The
[unit test](../../tests/native-vehicle-forces.test.ts) distinguishes
gravity alone from disabling collision and checks fresh contacts on
restoration.

After the two or six staged deliveries, the browser test releases
the freeze and holds CJ in the forklift for 1.8 game seconds. It
checks zero contacts and less than 1 cm vertical movement. A scripted
exit then runs the original collision swap. All four wheels must
regain support on the yard surface.

## Ryder in the cargo bay

The [damage test](../../tests/browser/ryder2-guard.spec.ts) stages a Mule
above the street and runs 828095–828256 to attach Ryder and create his
hit volume. The script sets its scale to 0.5 and leaves it vulnerable
to bullets. Model 3090, `NF_PED_COLL`, has a 0.1 damage multiplier
and no break effect in `object.dat`. The browser previously disabled
its collider when it became an attachment. That made the health check
at 833911 ineffective.

The [object view](../../src/simulation/ScriptObjectViews.ts) now lets
bullet queries hit this volume without aim assist or solver forces.
In the staged test, a round from behind reduces object health from
1000 to 995. Running 833895–834168 twice changes Ryder's health from
350 to 333 on the first execution and leaves it at 333 on the second.
The test then releases the vehicle above the road and verifies that
the attachment provides no wheel support. This isolates a single
scripted hit. The direction and frequency of shots in a chase depend
on the pursuing vehicles.

Enabling the volume also shortened the stationary driver's rear view
from 8 m to 3.117 m. The [camera filter](SCRIPT_CAMERA_TRANSITIONS.md#object-modes)
now respects the model's camera byte 1. The test checks the on-foot
filter, seats CJ and verifies that the rearward cast reaches the full
8 m. In a campaign attempt the trace recorded both direct damage
and a separate 17-point loss from the scripted health check.

```sh
npx playwright test tests/browser/ryder2-guard.spec.ts --workers=1 --retries=0
```

## Throwing a crate

The second [cargo bay test](../../tests/browser/ryder2-guard.spec.ts)
runs the pickup at 835278–835377. The crate follows node 6 (bone 24)
with offset (−0.096, 0.246, 0.142) in the hand's axes. Moving the
Mule four metres used to leave the crate 4.15 m from its target.
The [mission](../../src/simulation/ScmMission.ts) now refreshes both
hands of all active holders after the skeletons update. Attached
actors use the [occupant renderer](../../src/render/VehicleOccupants.ts)
for their bone transforms.

The pursuit loop sets Ryder's heading to the Mule's heading plus 180°
at 834342–834383. The test includes this turn. The attachment alone
allows a full swivel and left him facing the cab in the first test.
It plays VAN_THROW and checks the command at 836264 before and
after the 0.292 marker. The subroutine at 849098 preserves position
and orientation across DROP_OBJECT. It enables motion and collision,
adds −10 times the van's horizontal forward vector to the velocity,
and excludes the Mule from collision at 849265. The first throw sets
282@ and reduces 127@ from six to five. The reserve at 304@ decreases
earlier, during pickup. A zero reserve can still leave one in hand.

Tracing the first physics step revealed a separate problem. The
collision exception ended while the body was still at the pickup
position. At 33 ms the speed was correct but the exception was gone.
By 67 ms the crate had collided with the Mule. The [object view](../../src/simulation/ScriptObjectViews.ts)
now queues the held pose on the kinematic body and starts a newly
dynamic solid prop before the next contacts. The [unit check](../../tests/script-melee-wake.test.ts)
moves the hand again between the last render and release.

The [forced drop](CLOSEST_STEALABLE_OBJECT.md#forced-drops-and-collisions)
of the 10 kg CM_BOX starts in contact with the cargo bay in this setup.
It has no residual velocity when the script adds the backward speed.
With Ryder facing back, the release was 3.88 m behind the centre in
Chromium and 3.91 m in WebKit. The box travelled about 2.5 m in
266–283 ms. The first pursuing truck was stationary nine metres
behind the stationary Mule. The original 836623–836721 contact
branch deleted the crate and produced a type 11 explosion at the
impact point. A moving target can miss, and the full mission can
also detonate a damaged crate at 836841–836915.

## Gunfire on the road

A separate road test started a 1000-health Mule west of the drop.
A Ballas passenger fired 76 Micro SMG rounds before the van exploded.
The manager was playing the full drive-by animation continuously and
firing at the mounted gun cadence. A deterministic test of the old
street shooter emitted four rounds at frames 13, 19, 26 and 33 at 60 Hz.

[Gang car passengers](../../src/simulation/GangDriveBy.ts) now use the
[script passenger burst timer and pose](../../src/simulation/scriptDriveBy.ts).
The attack frequency sets the delay between bursts. Within a burst,
shots use the five-frame loop at 30 Hz. Between shots the animation
returns to the hold at 0.2667 seconds. Magazine refill and the two-second
reload pose run concurrently. The [PC task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleGangDriveBy.cpp)
and the Android reload check at 0x61f208 underpin these timings.

The attack wave already specified frequency 50 (iOS 0x1001b1580).
The ambient crew now uses [the threat response](../../src/simulation/nativeRiderThreat.ts)
frequency 90 (iOS 0x1002a15d8). Applying that response to the browser's
ambient attack car is an inference. The ambient spawner, vehicle pursuit
and line-of-sight probe remain approximate. RYDER2's army passengers
already use TASK_DRIVE_BY at frequencies 40 and 60 (837845 and 838398).
Their weapon damage and rates are unchanged.

The [unit test](../../tests/npc-seated-shot.test.ts) fixes the random
draws at the midpoint and uses a four-round magazine. The street
shooter fires on frames 38, 48, 86 and 96. The [wave test](../../tests/browser/gang-wave-drive.spec.ts)
uses the actual 50-round magazine with CJ in sight. It checks 14 shots,
36 rounds left, an aiming hold through seven seconds and a second burst.
These checks isolate cadence. A later test with traffic still lost the
Mule after 61 shots from a different attacker.

The same test file checks all four firing directions with a live
passenger. The old side selection played a driver's clip when CJ was
on the left. Its fixed muzzle missed the weapon by 0.54–0.75 m. The
crew now uses the [right-seat clips](../../src/simulation/passengerDriveBy.ts),
including the cross-roof, forward and rear poses. The body turns
toward CJ. The muzzle follows the hand and weapon offset while
the shot trace starts at the adjusted collision face. Until the
matching clip loads, the window supplies a fallback position.

The iOS attack-wave setup at 0x1001b16bc–1710 gives the first
passenger weapon 28 with 1500 rounds, style 8 and frequency 50.
The [wave test for ammunition and range](../../tests/npc-seated-shot.test.ts)
also covers a two-round reserve and the 100 m exit test. Crossing
outward after entering the radius ends the passenger's task once.
Exactly 100 m does neither. The driver keeps the pursuit mission.
Ambient crews retain their existing supply and time limit.

```sh
npx vitest run tests/npc-seated-shot.test.ts tests/script-driveby-native-collision.test.ts
npx playwright test tests/browser/gang-wave-drive.spec.ts --workers=1 --retries=0
```
