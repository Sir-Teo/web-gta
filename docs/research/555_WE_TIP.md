# 555 We Tip

PC block 51 runs as SCRASH3. The supplied Android 2.11.311 package
calls the same block SCRASH1. Both use SCRASH1 for the opening scene
and SCRA_1 for the pass. The Android evidence comes from the modified
package's mainv1.scm. All play tests ran in the browser.

The [connected San Fierro tests](SAN_FIERRO_CALLS.md#the-garage-route)
cover the wanted warning, recovery with a street bribe, failure inside
the car park and returning to the same contact.

## Approaching the Merit

The older recording ended at the wanted-level warning VAL_B3. A
separate problem appeared later at the hotel. Pressing F beside the
blue Merit could send CJ around the front of the car even when the
door was clear.

The [flat-pad regression](../../tests/browser/car-entry.spec.ts) uses
model 551. With CJ 2.35 m to either side of the car centre, each door
target is about 0.80 m away. Before the fix the distance grew to at
least 3.78 m on the left and 4.72 m on the right. The right approach
cancelled as blocked. Both tests now require a successful entry with
the approach staying within 1 m of the target and taking less than one
second at 60 Hz. The test records the selected door before CJ slides
into the driver's seat.

The stand point is about 0.32 m outside the Merit collision box. It
falls inside the browser's 0.45 m corner clearance. The old segment
test could therefore see a collision near the end of a clear approach.
The PC [door task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexGoToCarDoorAndStandStill.cpp#L241)
projects the endpoints onto the vehicle outline before asking the
[geometry analyser](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/PedGeometryAnalyser.cpp#L668)
for intermediate corners. That calculation uses a 0.175 m radius and
returns no corners if both points are outside the same face.
[Player entry](../../src/simulation/CarEntry.ts) applies this early
exit in vehicle-local coordinates. It keeps the wider clearance for
detours and the existing collision, door occupancy and height checks.
This is a planar approximation of the PC route.

## Comparing the mission scripts

Offsets are decimal byte positions in the respective script files.

| Check | PC | Android | What the scripts do |
| --- | ---: | ---: | --- |
| Wanted level | 1403869 | 1462408 | Read the wanted level before the valet pursuit. |
| Uniform | 1406780, 1406872 | 1465319, 1465411 | Read the dead valet's drop position and create the pickup inside the garage bounds. |
| Attorney | 1410122, 1410301 | 1468661, 1468840 | Pause, drive to the curb and check sequence step 2 as the driver leaves. |
| Timer | 1411588 | 1471166 | Desktop starts 150 seconds on boarding. Touch starts the countdown on the first garage exit. |
| Garage | 1411872, 1412141 | 1470378, 1470647 | Detect the approach, then drive inside under script control. |
| Return | 1413260, 1413476 | 1471888, 1472111 | Cross the entrance marker and stop the car in the underground parking box. |
| Phone call | 1414166 | 1472794 | Reach the call marker on foot. |
| Reward | 1421458 | 1480079 | Register SCRA_1 after setting stats 304 and 336. |

Touch mode follows the APK. Android initializes the timer variable at
1461794 and checks the start flag at 1471152 before displaying the clock.
Visible damage on the return sets phase 7 at 1473013. A second trip
through the garage leaves the original countdown running. Phase 20 has
a separate reset at 1471813. The unit test exercises that branch directly.
The browser replay reached the ordinary repair path. Both Android 0A6F
instructions at 1471217 and 1471846 pass mode 99, which skips the save.

## Replay scope

The [browser replay](../../tests/browser/scrash3-valet.spec.ts) starts
the mission directly with San Fierro unlocked. It supplies a rifle,
aim and player positions. The original valet drives into the garage.
CJ collects the scripted pickup, waits for the attorney to leave,
boards with F and drives from staged approaches outside each marker.
The game handles the garage sequence, replacement car, parking check,
phone call and arrest. The test checks the blue paint on both cars,
the pass, progress, rewards and restored control.

The repair replay dents a rear door after the first visit to the
garage. The game must detect the damage and direct CJ back. The test
checks for a different, undamaged Merit with both colours preserved
and less time on the original clock. In the December 23 run the clock
read 138.58 seconds after the dent and 128.75 after the repair. A
separate attempt that kept trying to park a damaged car expired with
VAL_47 and no progress.

The touch replay from the Doherty save saw 150 seconds with no clock
on the first approach, 148.416 on the trip back for repairs and 133.104
remaining when the parking check cleared the clock. The save reloaded
with 40 passes and both valet rewards. The run used assisted travel and
aim, keyboard driving and a skipped opening scene.

The run with the full 45-second opening scene reached the hotel again
after two repairs. A car parked near (−1696.8, 987) could collide with the
Merit when the test staged the final approach. The second repair left
125.778 seconds on the same clock. Parking cleared the clock at 120.333
seconds. The save again retained both rewards and 40 passes.

The revised approach starts outside the parking box at (−1692.05, 984.8).
It requires keyboard acceleration into the box, checks for visible damage
and verifies that the clock clears after stopping. The replay parked with
1000 health and 133.896 seconds remaining after one repair.

See the [replay commands](../port/README.md#replay-555-we-tip).
Ordinary campaign travel, losing an existing wanted level, the
separate valet side job and live Android
timing still need independent checks.
