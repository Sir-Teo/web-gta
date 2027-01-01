# Body Harvest and the return to Catalina

## Why the combine missed the crop

Model 532 could drive across a marked plant without damaging it. The first
plant stayed on the map and the field counter stayed at 44. The mission
checks the damage on each world object, so the fix belongs in vehicle and
object handling.

There is a discrepancy between the references. In
[gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Automobile.cpp#L5317-L5372)
the model test reads the automobile's own index. A combine can never
match either plant ID. The
[matching PC implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L4516-L4591)
reads the candidate object's model, visibility and damage flags. The supplied
modified 2.11.311 APK agrees. In ARM64 libGame.so, ProcessHarvester starts at
`0x6AAFEC`. The object branch reads the model from the object at
`0x6AB0F4`, tests flags at `0x6AB10C–0x6AB118` and reaches ObjectDamage
at `0x6AB1E4`. This is a static comparison.

[WorldCar](../../src/simulation/WorldCar.ts) checks horizontal speed above
0.5 m/s for a player-driven combine. The [blade test](../../src/vehicle/nativeCombine.ts)
projects offsets onto the vehicle's axes. The forward distance must be
strictly between four and five metres, with less than four metres of
lateral and vertical separation. The rotation matters on sloping fields.

* Even frames apply 99,999 damage to visible, undamaged grassplant or
  grasshouse placements. [The world update](../../src/main.ts) uses the
  same stored damage as fire. The script decides when to remove the
  marker and advance its counter.
* Odd frames scan the pedestrian pool in descending slot order, including
  traffic drivers, crew and script riders. The
  APK branches on frame parity at `0x6AB07C`, checks the player at
  `0x6AB258` and flags a hit at `0x6AB31C`. The PC
  [pedestrian cleanup](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L3954-L3981)
  and [world update](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L2214-L2225)
  release the seat immediately and defer entity removal. In the browser
  the seat and any associated handle clear together. An on-foot actor
  stays on the removal list until the next pedestrian control step.
  The [traffic test](../../tests/browser/combine-traffic.spec.ts)
  separates the two hulls vertically so a crash cannot explain the
  result. It places the seat inside the blade volume on a Landstalker
  and a PCJ-600. Chromium and WebKit both cleared the driver and scan
  reference with and without a prior script query. Both vehicles and
  CJ remained. Exact handle lifetime within a frame and other crew
  types still need verification.
* The [PC discharge sequence](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L4593-L4660)
  starts a single 20-frame countdown on contact. Braking stops the
  scan but the countdown continues while the player drives. Seven
  particles come from the exhaust emitter at local (−1.2, −3.8, 1.5).
  [Streaming](../../src/vehicle/nativeCombine.ts) retains the four
  models while driving, including time at rest. It releases the model
  references after exit and renews them on the next ride.
  Counts 7, 6, 4, 3, 2 and 1 create models 2906, 2907, 2905, 2908,
  2905 and 2906 respectively. The objects inherit the full chassis
  orientation. The initial velocity points back along the forward axis
  with spread on the two horizontal world axes. The
  [object pool](../../src/engine/ScmObjects.ts) excludes them from
  checkpoints and reclaims them when their slot next comes up in the
  32 population batches. The field test records the model sequence,
  the particle requests and all six releases. It checks for a rendered
  object with dynamic collision before removal. An individual piece
  can expire between renders. This uses the standard PC effects settings.
* PC `CAEVehicleAudioEntity::AddAudioEvent` at `0x4f7224` plays
  event 115 on the first pedestrian contact. Sample 4 comes from the
  player's harvester bank 69 in slot 40. It follows the vehicle with
  roll-off 2 and speed variance 0.05. The [audio test](../../tests/native-audio.test.ts)
  checks the loaded-bank gate, the position after movement and suppression
  of overlapping hits on the same combine. The field replay checks that
  the parked machine has no event and the moving one registers the sound.
* The [PC animation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L5707-L5751)
  and Android `0x6AEC98–0x6AEE74` drive the reel from forward speed,
  the header from both front suspension heights and the cab from filtered
  roll. There is no reel drive in reverse. Its rotation is measured
  relative to the header in the test.

The [field test](../../tests/browser/truth2-crops.spec.ts) directly starts
Are You Going to San Fierro?, positions a combine and stages two actors.
At rest both actors and the first plant remain. Driving forward removes
the inside actor, leaves the outside actor, turns the reel and changes
the field from 44 to 43. The first marker disappears. A separate case
uses fire. These tests cover a single target and do not certify clearing
the whole field under the time limit.

## Script comparison

Offsets below are decimal byte positions in PC main.scm and Android mainv1.scm.
The four available-job flags are locals 238–241 on PC and 246–249 in
the APK. The same script logic uses different global offsets as well.

| Event | PC | Android |
|---|---:|---:|
| Enable eight combines and register TRUTH_1 | 1335211–1335267 | 1393680–1393736 |
| Launch King in Exile | 65924 | 73135 |
| Enable the cabin, contact and save marker | 1318477–1318511 | 1376942–1376976 |
| Set available destinations | 1209477–1209680 | 1268066–1268269 |
| Offer call 10 and create César's contact | 182772–182856 | 194663–194747 |
| Offer call 0 and change territory | 182464–182700 | 194355–194591 |
| Retire Catalina after the fourth job | 65939–65958 | 73150–73169 |
| Advance the story after the first race | 67427 | 74638 |
| Offer call 16 and raise the wanted cap to five | 182953–183046 | 194844–194937 |
| Launch TRUTH2 | 66668 | 73879 |
| Start with 44 plants | 1335930 | 1394399 |
| Read damage and decrement for the first plant | 1338962–1339023 | 1397431–1397492 |

## Walking to Body Harvest after trucking

The [touch replay](../../scripts/research/body-harvest-touch.mjs) reads the
[disc saved after trucking](TANKER_COMMANDER.md#from-the-badlands-save-to-flint).
The return to the disc was staged. Subsequent walking and the answer
button use synthetic touch with position feedback.

```sh
node scripts/research/body-harvest-touch.mjs 5173 "$root/depot/after-truck.json" "$root/harvest"
```

Sweet called in Dillimore on this route. Reload kept global 5436 set
and 5428 clear. CJ answered call 15 in Angel Pine and walked through
town to (−2198.87, −2261.20). TRUTH1 launched at 117.783 seconds.
The motel scene played for 150 seconds with five actors and track 758.
At 268.616 seconds CJ had control outside, with TRU1_1 displayed and
29 passes. This checks the handoff through the travel objective.

Add `--drive` to continue to the farm. A second replay boarded the
hospital ambulance at 282.283 seconds and parked south of the ridge
at 506.333 seconds. CJ got out, ran around the eastern fence and
followed the high ground back west. MAIN 1319793 triggered on foot
at 594.933 seconds. The introduction showed TRU1_2 through TRU1_4.
At 615.166 seconds CJ had control and all 125 health. The driver in
local 38 occupied the replacement combine in local 34. The replay
checks both handles at stage 5 to distinguish it from the vehicle
shown during the introduction.

Add `--board` to continue through the theft. On the longer replay
the same save reached stage 5 at 617.266 seconds. CJ took the
tractor in local 90 up the lane, stopped near (−1050, −1081)
and got out with all 125 health. He vaulted the wall by
(−1050, −1067), ran across the field and intercepted the driver
as the machine turned east. At 709.100 seconds CJ was driving
the replacement, with 75.5 health and TRU1_5 on screen.

The [cab approach test](../../tests/browser/body-harvest.spec.ts)
isolates a failed boarding from the opposite side. The header spans
local X from −4.312 to 4.208, while the entry animation puts the
driver's door at −3.455. A path ending inside that rectangle failed
the clearance test. [The route planner](../../src/ped/nativeWalkRoundCar.ts)
now follows the corners to an exterior point before turning in to
the original door. The staged test starts five metres to the right
of an empty combine and taps Enter once. It checks that CJ passes
outside the front or rear edge and takes the seat.

A separate field test staged the entrance, then used touch to evade
the tractors, climb the wall and board the moving combine. The script
showed TRU1_5. On touch, the [mobile mission rules](../../src/engine/androidMissionOrders.ts)
set the replacement machine to 10,350 health at relative offset 3689.
Desktop uses 9,000. The [order tests](../../tests/android-mission-orders.test.ts)
check both values. The field test stopped at the delivery objective.

The [standalone mission test](../../tests/browser/body-harvest.spec.ts)
runs without a campaign save. It launches mission 46, skips the motel
scene and places CJ at the on-foot trigger. It verifies the tractor
in local 90 has 2,000 health on desktop and 4,000 on touch. It checks
the change of combine and driver, the new machine's health on each
platform and the first ten metres of southward travel under its driver.
Both input modes passed in Chromium and WebKit.

West of the stone wall, a staged combine went around (−1210, −1064),
turned east between the buildings and returned down the central lane.
At the destination, a [separate test](../../tests/browser/native-prop-smash.spec.ts)
aims the header down the seam near X = −987. Both DYN_MESH_2 panels
must break and the player must still be driving on the far side.
This test starts with a moving combine on the flat ground.

## Delivery from the trucking save

```sh
node scripts/research/body-harvest-touch.mjs 5173 "$root/depot/after-truck.json" "$root/harvest" --deliver
node scripts/research/king-in-exile-touch.mjs 5173 "$root/harvest/harvest-autosave.json" "$root/exile"
```

The first command starts at the Angel Pine disc with 29 passes and
$7,326. From there the replay uses touch with live positions, script
state and vehicle telemetry. It leaves the motel scene running for
150 seconds and keeps CJ under normal player control between scenes.
The return from trucking to the starting disc was staged earlier.

| Game seconds | Observation |
| ---: | --- |
| 508.200 | The ambulance stopped south of the ridge. CJ continued on foot. |
| 616.966 | The introduction ended with the replacement combine and driver. |
| 656.316 | CJ stopped the tractor south of the wall with 125 health. |
| 709.100 | CJ took the moving combine with 100.25 health. TRU1_5 appeared. |
| 793.416–807.483 | Three short reversals freed the cutter from the tractors. |
| 888.333 | The gate took control with CJ at 75.5 health and the combine at 6,952. |
| 946.283 | TRUTH_1 registered after the 17 MCES05 lines. Respect rose from 159 to 164. |

The route uses the western opening, then crosses the farm southbound
at speed. Turning east too soon leads into the firs near (−1021, −1426).
The replay turns near Y = −1432, follows the hillside around the ravine,
breaks through the mesh and approaches the barn from the east. Other
attempts got pinned by the farm vehicles or went over the drop. The
outcome depends on the traffic and the attackers.

The second command opens the autosave with Resume in a new browser.
The player returned at Leafy Hollow with 30 passes, 75.5 health and
$7,326. The eight combine generators were active. The first trucking
job and its $1,000 income survived alongside the Angel Pine contact.

## King in Exile from Leafy Hollow

```sh
node scripts/research/king-in-exile-touch.mjs 5173 "$root/harvest/harvest-autosave.json" "$root/exile" --drive
```

The [return replay](../../scripts/research/king-in-exile-touch.mjs)
found a parked Walton near (−1122, −1659) after Resume. The [route](../../scripts/research/angel-pine-roads.mjs)
retraces the ridge, then turns towards Angel Pine. CJ stopped at
(−2044, −2493) at 254.450 seconds. The approach from the west avoids
the save disc beside the trailer. CATCUT started at 266.750 seconds.

The replay sampled 80.725 seconds of BCESAR2 with track 626, followed
by MCAT01A through MCAT01H. At 365.116 seconds the trailer marker
was gone. The cabin had a contact and a save marker. The save count
rose from 14 to 15. Saving at the Angel Pine disc and loading slot 2
restored 125 health, $7,326, 164 respect and 30 passes. The replay
checks the cabin unlock, the eight generators and the trucking totals
again after loading, then writes `after-exile.json`.

This is a browser run with synthetic touch controls and live position
feedback. The `--stage` option isolates the trailer by placing CJ nine
metres west of it. The run above drove from the autosave instead.

## What the connected replay checks

The tanker route starts from the staged Badlands reward. The
[farm replay](../../tests/browser/catalina-return.spec.ts) opens the slot
written after calls 24 and 15. CJ boards with the entry control, delivers
the combine and receives five respect. King in Exile opens save disc 15
without adding a second pass. Both the combine reward and the truck depot
remain available.

The [later visits](../../tests/browser/catalinaCampaign.ts) start at
Catalina's restored marker. The betting shop, liquor store and bank starts
show three, two and one choice respectively. Each visit waits for Catalina
to board, then stages the trip to the chosen marker. The $100 respray
comes out of the tanker money. The bank run collects three ATM payouts,
passes the alley and rescues Catalina. The final reload has all four job
flags, three robberies, 33 passes and $18,592 in this run. Pickup amounts
can vary.

[Disc saves](../../tests/browser/countryside.ts) also check that the
second-job call creates a single César contact and the third-job call
changes control of ELCO1, ELCO2, LMEX1A and LMEX1B. The new values for
gang 2 are 40, 40, 30 and 30, with gangs 7 and 1 cleared in those zones.
Travel, alignment, aim, case collection and remounts are assisted.
The approach to the cabin includes a full introduction in the farm test
and skipped introductions in the later job tests.

## Why 37 passes and 35 progress points are correct

The [race replay](../../tests/browser/cesar-campaign.spec.ts) starts with
33 passes and progress 33. Course 0 is already marked won in the tanker
save. Courses 7 and 8 both start unwon. Each first win credits one progress
point and one pass. Each follow-up scene registers one more pass. Only
course 7 pays $5,000. The scene after course 8 displays a dollar figure
without a second money instruction.

| Script operation | PC | Android |
|---|---:|---:|
| Course 7 progress, payment and pass | 1091557–1091590 | 1150109–1150142 |
| BCESAR4 pass | 1356020 | 1414508 |
| Course 8 progress and pass | 1091631–1091642 | 1150183–1150194 |
| BCES4_2 pass | 1356684 | 1415172 |

The test supplies a car, uses keyboard controls for twelve seconds at
each start and then assists checkpoint travel. The connected run skips
the four race cutscenes. The [separate race run](MISSION_BRANCHES.md#second-race)
plays them through. Both first places and $23,592 survived the cabin
reload. MAIN advances the story variable at PC byte 256 to 5 after
course 7. The four completion flags still represent four distinct jobs.
Call 16 raised the wanted cap from four to five. Another reload retained
the new cap and The Truth's marker, which opened TRUTH2. This route
stops at mission entry. The [Doherty continuation](DOHERTY.md#connected-replay)
takes this save through the field, the Camper drive and the garage pickups.

## Reproducing the connected save

The [first choices](COUNTRYSIDE_SAVES.md) can still be run separately.
For the connected route, keep a separate output directory for each step.
Each command reads the save from the preceding run. Use an empty directory
so that no existing Playwright output is overwritten.

```sh
out=$(mktemp -d)
countryside_slot() { find "$out/$1" -name "$2.json" -print -quit; }
replay_countryside() { npx playwright test "tests/browser/$2.spec.ts" --workers=1 --retries=0 --output="$out/$1"; }
SWEEP_VERIFY_CAT3=campaign replay_countryside tanker cat3-tanker
SWEEP_CATALINA_FROM="$(countryside_slot tanker Truth-contact-reload)" replay_countryside harvest catalina-return
SWEEP_CABIN_FROM="$(countryside_slot harvest cabin)" replay_countryside betting cat4-betting
SWEEP_CABIN_FROM="$(countryside_slot betting job-2)" replay_countryside quad cat1-quad
SWEEP_CABIN_FROM="$(countryside_slot quad job-3)" replay_countryside bank cat2-bank
SWEEP_RACES_FROM="$(countryside_slot bank job-4)" replay_countryside races cesar-campaign
npx vitest run tests/native-combine.test.ts
npx playwright test tests/browser/body-harvest.spec.ts tests/browser/combine-traffic.spec.ts --workers=1
npx playwright test tests/browser/native-prop-smash.spec.ts -g 'adjoining mesh'
npx playwright test tests/browser/truth2-crops.spec.ts --workers=1 --repeat-each=3
```
