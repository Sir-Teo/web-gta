# Alternate openings and César's races

The scene check counts every literal load site in a mission block. A single
successful run can miss a scene because the script branches. The comparison
now links separate recordings with finished playback in `remaining.md`.
Those links leave the original pass, scene count and alignment verdict intact.

## Early returns

Each alternate opening below exits before the normal mission objectives.
The [browser checks](../../tests/browser/mission-alternate-intros.spec.ts)
launch each mission directly, let the scene finish, and check the return
position, exterior area, player control, progress, pass count and money.
The stat values are test inputs. All three runs returned without a reward.
After the return the test opens the scripted save menu and reloads the page.
It checks that the gate stat survives, progress stays at 26, the pass count
stays at 27 and no mission remains active. Those values are staged before
the direct launch. The test does not play the preceding campaign.

| Block | Trigger used | Alternate scene | PC load offset | APK load offset | Normal scene path |
| --- | --- | --- | ---: | ---: | --- |
| 56 WUZI2 | Lung capacity 50 | W2_ALT | 1495014 | 1553654 | WOOZIE2 |
| 81 MAF4 | Fat 601 | D8_ALT | 2004344 | 2056587 | DESERT8 |
| 82 DES10 | Fat 601 | D10_ALT | 2035074 | 2087469 | DES_10A, DES_10B |

WUZI2 tests stat 225 at or below 50 with the keyboard bypass inactive.
The script returns CJ to (−2154.815, 641.316) and displays WZI2_60.
The two airstrip scripts use stat 21 above 600 and return CJ to
(419.449, 2529.914). These are script coordinates in metres.

## Second race

PC MAIN 67162 and Android MAIN 74373 require the story variable to exceed
three before the second result visit can launch. The test sets that variable
to four and starts at visit five. MAIN sets the race index to eight at
PC 67527 and Android 74738. The race win advances the visit from seven to
eight. MAIN then sets nine at PC 67349 and Android 74560 and starts block
48 again. The test supplies the car, assists travel through checkpoints and
uses the sweep's health and wanted adjustments. It verifies the two pass
registrations independently. A separate [save and reload check](../../tests/browser/cesarRaceSave.ts)
now starts each route at its contact after a full campaign save. It stages
the BCESAR thread and progress before saving. The first route approaches
the marker by car at the position in globals 2012, 2016 and 2020 (PC 66835, APK
74046 with the global offsets reduced by four). The second marker is at
(-513.936, -188.314, 77.46) at PC 67230. The script runs block 48, then 35,
then 48 again. A second save must keep the visit at 5 or 10, the win flag,
first place, best time and both passes. The two starts are independent.
The [connected campaign test](../../tests/browser/cesar-campaign.spec.ts)
instead starts with the Catalina story value at four and the first
visit at zero. It stages these globals and BCESAR only before the initial
save. The game sets up its own second contact after the first win. The
test uses that live marker for the next approach and keeps the same
campaign running through both results. It supplies the entry car, moves
to the contacts, uses keyboard input for the opening twelve seconds of
each course and assists the remaining gates. It checks control, all four
scenes, the pass keys, the two separate best times and a final save and
reload. Driving the entire route under human control remains open.

| Transition | PC byte | Android byte |
| --- | ---: | ---: |
| Select the first countryside course | 67477 | 74688 |
| Award $5,000 for the first win | 1091575 | 1150127 |
| Place the new marker and advance the story | 67404, 67427 | 74615, 74638 |
| Select the second course and set stat 342 | 67527, 67541 | 74738, 74752 |
| Count the second win without a second cash award | 1091635 | 1150187 |
| Set stat 322 at visit ten | 66712 | 73923 |

The [Android adjustments](../../src/engine/androidMissionOrders.ts)
change the initial driving order speed from 50 to 35 in CPRACE.
Subsequent cruise settings for these courses use 42, dropping to 15 when
a rival is more than four checkpoints ahead. The special area on course
eight uses 35. These are script arguments. The handling code still caps
the vehicle's cruise setting and road conditions affect actual speed.
See also the [vehicle model and recovery comparison](DRIVE_MODEL.md).

```sh
SWEEP_CESAR_CHAIN=1 npx playwright test cesar-campaign.spec.ts --workers=1 --retries=0
```

| Visit pair | Race key | Scenes | Block 48 pass key | PC registration | APK registration |
| --- | --- | --- | --- | ---: | ---: |
| First | RACE07 | BCESAR4, BCESA4W | BCESAR4 | 1356020 | 1414508 |
| Second | RACE08 | BCESAR5, BCESA5W | BCES4_2 | 1356684 | 1415172 |

To repeat both restored starts with their full scenes, use a separate trace
directory for each course.

```sh
for second in 0 1
do
  SWEEP=48 SWEEP_ASSIST_TRAVEL=1 SWEEP_CESAR_SAVE=1 SWEEP_SECOND_CESAR_RACE=$second \
    SWEEP_FULL_CUTSCENES=1 SWEEP_SECONDS=410 SWEEP_BEHAVIOR_DIR="artifacts/cesar-save-$second" \
    npx playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
done
```

## Indexed pass labels

Block 35 stores 25 eight-byte labels beginning at PC local 85 and Android
local 98. The final switch reads the race number at global byte offset
1408 on PC or 1404 on Android. Cases zero through 24 contain registrations
indexed by that same variable. Index eight selects RACE08 from PC 1044016
and Android 1103228, then registers it at 1091642 and 1150194 respectively.
Case zero can also register CESAR_1. The stadium cases use literal keys.

The [instruction test](../../tests/cprace-pass-keys.test.ts) runs the PC
initializers and each indexed registration in isolation. A separate
[course sweep](../../tests/browser/race-tournament.spec.ts) registered
RACE00 through RACE24 at all four tournament venues. Each run staged the
unlock, contact and initial selection, then moved the assigned vehicle
through the checkpoints that the game created. The aircraft also received
height assistance during the results fade. Each first win added one pass
and one unit of progress. With the other 24 flags seeded, RACE01 awarded
$1 million once. Repeating it did not increment either counter or pay again.

## Tournament controls and return

The selector draws RACES_0 without creating a script menu. PC block 35
reads left and right at 1048284 and 1048160, Back at 1048388 and Select
at 1048465. Android pairs those reads with widgets 52, 53, 55 and 54
respectively at 1107452, 1107324, 1107560 and 1107769. The web touch
controls now offer two arrows, a check mark and X during that window.
Closing it expires its pad reads immediately so the regular controls
cannot show stale arrows during the next half second.

The comparison at PC 1093938 is negated. A finish moves CJ onto the
contact, so TRACE opens the selector again. Back leaves him four metres
north at the first venue and four metres east at the other three.
The [touch test](../../tests/browser/race-touch.spec.ts) wraps the
selection in both directions, leaves, re-enters and starts a course.

All APK checks use the supplied modified package as a static reference.
The sweep leaves unassisted handling, opposition, progression from a
normal campaign save and live Android behavior unverified.

## Lowrider grid and race records

CESAR1 is a handoff. Block 36 finishes by setting the request at PC
1099478 (global byte 9344) or Android 1158003 (byte 14892). MAIN
64532–64564 / 71743–71775 launches block 35 with race index zero.
The pass comes from CPRACE at 1091144 / 1149696. A recording ending
with block 36 should show CESAR1A and zero added passes.

| CPRACE operation | PC byte | Android byte |
| --- | ---: | ---: |
| Check a rival for world collision readiness | 1043048 | 1102260 |
| Place CJ while seated | 1050933 | 1110226 |
| Create a car at the same point | 1051023 | 1110316 |
| Turn it toward the course | 1051040 | 1110333 |
| Compute an offset from the car | 1051426 | 1110719 |
| Read the road height | 1051614 | 1110907 |
| Delete the temporary car | 1052979 | 1112272 |
| Write time and register stat 259 | 1062053, 1062065 | 1120585, 1120597 |
| Write position and register stat 258 | 1062125, 1062137 | 1120657, 1120669 |

[Mission clearance](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/TheScripts.cpp#L692-L770)
protects the occupied car. [Script car creation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1600-L1633)
can keep a new car static pending world collision. The web simulation
also has to handle asynchronous loading between these operations.
Both cars could tumble while CPRACE was still measuring the grid.
One missed ground query put a rival below the road, leaving the
script waiting at relative PC 890.

The [placement guard](../../src/simulation/WorldCar.ts) only applies to
a script car created at the occupied car's origin, within 25 cm horizontally
and one metre vertically, with placement already resolved. The new body
stays out of the physics solver during overlap. Separation, disposal of
the original, player control, a driver or autopilot releases the guard.
The ground check stays independent. This is a web physics adaptation.

The [early save](../../src/simulation/introCheckpoint.ts) now keeps the
best place and time in seconds. It restores PC global bytes 8840 and 8960
and stats 258 and 259, consistent with [CStats::Save](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Stats.cpp#L714-L721).
Older saves retain their existing win flag. No time can be recovered
from that flag alone. The [browser tests](../../tests/browser/race-save.spec.ts)
cover both the Ganton compact save and the later Angel Pine campaign save.
