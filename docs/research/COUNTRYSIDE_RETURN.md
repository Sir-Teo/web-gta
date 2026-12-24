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
* Odd frames scan non-player pedestrians and tracked script riders. The
  APK branches on frame parity at `0x6AB07C`, checks the player at
  `0x6AB258` and flags a hit at `0x6AB31C`. The PC
  [pedestrian cleanup](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L3954-L3981)
  and [world update](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L2214-L2225)
  defer removal. The web version removes the handle and actor during
  the scan. Other traffic occupants and the debris effects remain open.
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
npx playwright test tests/browser/truth2-crops.spec.ts --workers=1 --repeat-each=3
```
