# RYDER2 dock loading

The [delivery test](../../tests/browser/ryder2-delivery.spec.ts) exercises
the physical pickup, drive, loading cutaway and return for another crate.
Its default route takes two warehouse crates. To check the entire loading
objective with one forklift, run each command separately from the project root.

```sh
npx playwright test tests/browser/ryder2-delivery.spec.ts --workers=1 --retries=0
RYDER2_FULL_LOAD=1 npx playwright test tests/browser/ryder2-delivery.spec.ts --workers=1 --retries=0
```

## How the loading area is set up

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

The comparison is static on Android. The browser retains its script's
Mule health of 2500 at 823725. Android assigns 2750 at 882801. This test
does not measure survivability under fire or prove a full mission pass.
See [vehicle loads](MOVABLE_VEHICLE_PARTS.md#forklift-and-dumper-loads)
for the physics and release conditions.
