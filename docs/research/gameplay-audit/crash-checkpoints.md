# G01 · Saving after Burning Desire and Gray Imports

[Territory and checkpoint checks](territory-checkpoints.md) cover the opening radar, mission cleanup and saves through Reuniting the Families.

The opening checkpoint discarded all story milestones whenever global slot 456 was nonzero. A simulated campaign with 13 passes, including Burning Desire, returned an undefined checkpoint. Money and location alone could still survive. This matters even if the player never finished Sweet's earlier branch. CRASH becomes available independently once the second Loc mission and the contact call have completed.

## Script evidence

Offsets refer to the installed main.scm file. Global offsets in the table are in bytes.

| Script offset | Behavior used on reload |
|---|---|
| 181353–181490 | Loc progress above 1 allows the first call. Answering sets 5372 and creates the CRASH contact. |
| 727149–727178 | Burning Desire advances 1824 to 1 and sets bit 0 of 1624. Save only that pending bit from the shared word. The tutorial flag at 204 prevents a repeat prompt. |
| 62883–63115 | The contact selects mission 22 at 0, mission 23 at 1, and retires at 2. |
| 747363–747390 | Gray Imports advances 1824 to 2 and removes the contact. |
| 181662–181828 | Once Sweet is above 6 and CRASH above 0, an answered call sets 5384, changes a door and moves the Sweet contact. |
| 62753–62876 | Sweet at 7 and the answered call enable mission 21 at the new marker. |

The [checkpoint reader and restoration](../../../src/simulation/introCheckpoint.ts) validate CRASH progress, require its prerequisites and count both passes without adding mission respect. Only the relevant event bit is merged into the new runtime. The call's door and contact are reconstructed from the original instructions after the old marker is removed. [Slot labels](../../../src/simulation/Progression.ts) now recognize both milestones. As with the other branches, the label identifies a saved milestone and cannot establish the order of every completed mission.

[Round-trip tests](../../../tests/progression.test.ts) cover both counts before and after the call. The [phone checks](../../../tests/browser/safehouse-save-flow.spec.ts) boot from prepared saves at 844 × 390. They place the player three units from the actual restored marker, then cross the boundary using touch input. After Burning Desire, DRUGS3 launches. After Gray Imports and the call, the previous contact is gone and CRASH4 launches. Both passed in the first street approach and three further runs each. A direct placement on the first marker had logged a terrain obstruction. The street approaches produced no such warning.

These checks exercise checkpoint encoding, decoding and the next mission launches. They do not establish a complete playthrough, preserve the entire relationship simulation or repair an old save that already omitted the story. The [later checkpoint extension](territory-checkpoints.md) handles Sweet progress 8 and 9.

## First relationship and the next contact

The [Burning Desire replay](../FOOD_DATES.md#burning-desire-and-the-first-save)
starts from a branched 12-pass save. MAIN launches CRASH1 at the donut
shop. After the rescue, save and reload, Denise's marker, active and
lifetime counters and girlfriend respect must already be present.
The compact format above is still valid before the first grant. From
then on the save disc uses the full campaign snapshot.

The shorter [two-save test](../../../tests/browser/food-date.spec.ts)
loads the pending grant, checks the next date, answers call 18 and
reloads the relocated Sweet contact. Crossing the marker launches
CRASH4 in both browsers. The test uses staged travel between locations.

## Gray Imports after Los Sepulcros

The [Los Sepulcros replay](../STORY_TERRITORY.md#the-cemetery-and-the-return-to-grove-street)
can write a 15-pass disc save. Keep that file outside Playwright's
output folder and set `SWEEP_DRUGS3_LOAD` to its absolute path.
Run the [mission sweep](../../../tests/browser/mission-sweep.spec.ts)
with the following options for the dock arrival check.

```sh
SWEEP_STAGE_DRUGS3_DOCKS=1 SWEEP_SECONDS=270 node_modules/.bin/playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
```

Chromium left the Johnson house, approached the restored donut shop
marker from the east and crossed it with the touch stick. MAIN launched
block 23. The test skips CRASH3A, places CJ at the dock marker once
the script enables it, and assists navigation, weapons and aiming.
The first run broke the keypad with one hit but followed the dealer
past armed guards. CJ died to weapon 29 on the south side of the
warehouse. The replay now checks the current occupants of the guard
slots for a clear shot. Several slots change hands during the chase.

The retry hit the keypad once and took the damage branch at 734626.
The script advanced to stage 11, registered `CRASH_3` at 747367 and
incremented 1824 to 2. CJ retained $500 and 96 mission respect with
no wanted level. The next disc reload and street exit retained 16
passes, one date and 200 girlfriend respect. The test writes
`after-imports.json`. The dealer died before the recorded vehicle
chase in this run. The separate pursuit check below waits for his car.

### With the dock drive

With `SWEEP_DRUGS3_LOAD` still set, omit the dock staging flag and
allow time for the assisted drive from the donut shop.

```sh
SWEEP_SECONDS=430 node_modules/.bin/playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
```

The Chromium run reached the arrival check in a vehicle with no dock
placement. CJ drove up to the warehouse and got out. The keypad took
one shot. The mission reached stage 11 and passed, with zero skipped
commands, abandoned commands or page errors. On reload the donut shop
marker was gone, Sweet was at stage 9, mission respect was 96 and the
newest pass was `CRASH_3`. This still uses the assisted player, the
opening skip and a staged trip to the save disc. The [alignment check](../../../tests/missionAlignment.ts)
flags the skipped opening as `playback`. It tracks cutscenes separately
from vehicle recordings.

### Recording 342

With `SWEEP_DRUGS3_LOAD` pointing to the 15-pass save, use the
following command to require the opening, the dealer’s escape by car,
the mission pass and the next save.

```sh
SWEEP_VERIFY_ALIGNMENT=1 SWEEP_DRUGS3_CHASE=1 SWEEP_STAGE_DRUGS3_DOCKS=1 SWEEP_SECONDS=465 node_modules/.bin/playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
```

The replay holds fire on the dealer. It follows him through the two
office triggers at 742042 and 743419 and down to the Banshee. At
745765 the mission starts recording 342 with car AI. The probe checks
the dealer is aboard, the recording index advances and the car moves
more than 30 metres horizontally. The [recording tests](../../../tests/browser/script-car-recording.spec.ts)
also exercise AI startup and conversion from driverless playback.

Chromium finished CRASH3A at 71,000 ms without skip input. Recording
342 advanced from index 0 to 288, a displacement of 35.6 metres at
the observed sample. The test repositioned CJ once and fired one
minigun shot at the moving car. The mission passed with no alignment
issues, skipped commands, abandoned commands or page errors. The
resprayed save retained $400, 96 mission respect and one successful
date on the street after reloading pass 16.

The replay stages the dock arrival, assists movement, weapons and
aim, and stages access to the save disc. Following the entire route on
foot timed out.

A later Chromium run combined the full opening, the drive to the
docks and the recorded chase in one mission. It began with the save
from the two-drive cemetery run. CJ reached the dock marker by car
and the script took branch 734626 after one hit on the keypad.
Recording 342 advanced from index 0 to 288 with the dealer aboard
and a horizontal displacement of 35.7 metres. One assisted placement
and one minigun shot ended the pursuit. The run passed the alignment
check and reloaded 16 passes with $400 and 96 mission respect. The
post-save street exit retained one successful date and no donut shop
marker. A player-controlled pursuit and matched PC timing remain open.

### Replaying the linked saves

From the repository root, the following sequence keeps each run’s
output in a separate directory so Playwright cannot clear an earlier
save when starting the next test. It uses the post-Burning Desire
fixture with Denise’s registration pending. The runs share the
campaign through the in-game saves. Each run opens a new browser
profile. The route uses assisted controls and combat as described
above and in the [territory replay](../STORY_TERRITORY.md#doberman-at-glen-park).

```sh
(
  set -eu
  route=$(mktemp -d "${TMPDIR:-/tmp}/grove-route.XXXXXX")
  echo "$route"
  SWEEP_DOBERMAN=date SWEEP_DOBERMAN_SAVE=1 \
    node_modules/.bin/playwright test tests/browser/doberman.spec.ts \
    --workers=1 --retries=0 --output="$route/park"
  park=$(find "$route/park" -name after-doberman.json -print -quit)
  test -s "$park"
  SWEEP_SWEET7_LOAD="$park" SWEEP_SWEET7=streets SWEEP_SWEET7_SAVE=1 \
    node_modules/.bin/playwright test tests/browser/los-sepulcros.spec.ts \
    --workers=1 --retries=0 --output="$route/cemetery"
  cemetery=$(find "$route/cemetery" -name after-sepulcros.json -print -quit)
  test -s "$cemetery"
  SWEEP_DRUGS3_LOAD="$cemetery" SWEEP_VERIFY_ALIGNMENT=1 \
    SWEEP_DRUGS3_CHASE=1 SWEEP_SECONDS=680 \
    node_modules/.bin/playwright test tests/browser/mission-sweep.spec.ts \
    --workers=1 --retries=0 --output="$route/docks"
)
```

### Continuing to Home Invasion

Set `route` to the directory printed above. Start a server in a
separate terminal with `PLAYWRIGHT_TEST=5446 npm run dev -- --port 5446 --strictPort`.
The [touch replay](../CLOSEST_STEALABLE_OBJECT.md#home-invasion-after-gray-imports)
imports only the original save slot from Playwright storage. It uses
Start Game and Load Game in a fresh Chrome context.

```sh
imports=$(find "$route/docks" -name after-imports.json -print -quit)
test -s "$imports" && node scripts/research/home-invasion-touch.mjs \
  5446 "$imports" "$route/house" --save
```

The output includes `home.jsonl`, screenshots and, after the slot 2
reload and street exit, `after-home-invasion.json`. The Chromium replay
saved at 14:27 with 17 passes, 99 mission respect and $400. The script
checks Ryder stage 1 at the lockup, inside the reloaded house and on
the street. Keep the original docks export to repeat the mission.
Traffic and the approach to the garage can vary.

### Starting Catalyst from slot 2

Keep the same server and use the raw slot written above.

```sh
node scripts/research/catalyst-touch.mjs 5446 "$route/house/after-home-invasion.json" \
  "$route/train" --through-getaway --save
```

The [Catalyst driver](../../../scripts/research/catalyst-touch.mjs)
also accepts the earlier ten-pass save. On the 17-pass route the
original walk to the pistol pickup was blocked by a parked car.
This slot carries a loaded rifle from the assisted missions. The
driver now checks the inventory before taking that detour. Loading
the exported slot in a fresh Chrome context and walking to Ryder
launched RYDER3. The opening played for 86 seconds with nine actors,
track 720 and no skip. [The earlier route](story-recovery.md#catalyst)
describes the automated aim and the bridge exit used for the getaway.

### The train and the return to Grove Street

One run left CJ unarmed after three HUD taps. Both subsequent runs
checked the equipped weapon while cycling. They took three and two
taps respectively to reach weapon 31. Both cleared the two guard
waves and threw ten crates from the moving train. The driver uses
observed positions and velocities for aim. No actors, crates or
vehicles were placed during either run.

The handoff moves with the train. The driver now follows a line
between the tracks in `tracks.dat` and `tracks4.dat`. Both replays
crossed the bridge. With 64.359 seconds left on the cargo clock,
the first run handed back the Picador near (2251, −1547). The
spray shop cleared all three stars, incremented the respray counter
and charged $100. The drive back registered `RYDER_3` at 807318,
with 18 passes, $300, 106 mission respect and Ryder stage 2.
The second run had 69.177 seconds left after the throws. A police
car blocked the spray-shop doorway and the driver exhausted its
reverse attempts there. That run did not pass.

### Robbing Uncle Sam after the save

The successful run walked back to the Johnson house and saved at
04:05. The reload and street exit retained 18 passes, 106 respect,
$300, no stars and Ryder stage 2. The [opening check](../../../scripts/research/robbing-uncle-sam-opening.mjs)
loads that export in a new browser.

```sh
node scripts/research/robbing-uncle-sam-opening.mjs 5446 \
  "$route/train/after-catalyst.json" "$route/uncle"
```

Walking to the marker started RYDER2. The check samples `ryder2a`
after 3.5 seconds with four actors and track 719. The optional
[docks replay](../../../scripts/research/ryder2-docks.mjs) continues
from the same marker. Each command starts a fresh Chrome context.

```sh
node scripts/research/robbing-uncle-sam-opening.mjs 5446 \
  "$route/train/after-catalyst.json" "$route/warehouse" --docks
node scripts/research/robbing-uncle-sam-opening.mjs 5446 \
  "$route/train/after-catalyst.json" "$route/loaded" --load
node scripts/research/robbing-uncle-sam-opening.mjs 5446 \
  "$route/train/after-catalyst.json" "$route/getaway" --getaway
node scripts/research/robbing-uncle-sam-opening.mjs 5446 \
  "$route/train/after-catalyst.json" "$route/return" --save
```

The first option checks arrival in the original Mule with Ryder,
the gate cutscene and both keypad shots. The replay cycles to the
rifle already in the assisted save. At the north end of the wall,
the approach leaves room for the takeoff animation. Jumping from
right against the wall repeatedly missed the ledge in separate
free-roam practice. Once inside, the replay uses the guards'
positions, the camera projection and touch drags to aim. It checks
that both doors have opened and CJ has boarded the mission forklift.

The second option continues through [six deliveries](../RYDER2_LOADING.md#releasing-the-mule).
The [shared driver](../../../tests/browser/ryder2Loading.ts) sends
synthetic touch pointer events to the visible steering, pedal, handbrake
and Lift controls during loading. The other legs use Chrome touch
events. The campaign takes four boxes from the warehouse and two
from the yard, in array order 6, 4, 7, 5, 20 and 13. Each original
object must stay attached during the turn and reach the van. Neither
the script nor the replay needs a different forklift. Unlike the staged
test, this route retains the mission dialogue, enemies and their fire.

Both longer routes continue to the pursuit. Ryder stands in the back
of the van. Pressing Horn requests a throw when the mission enables
it. The first exploratory run used pauses between groups of actions
and left the horn alone. It reached the other side of the bridge
before the pursuers destroyed the van near (2334, −2128). It also
exposed a [suspension error](../RYDER2_LOADING.md#releasing-the-mule)
and led to a check of [Ryder's hit volume](../RYDER2_LOADING.md#ryder-in-the-cargo-bay).

The replay waits in the forklift for 1.8 seconds after the loading
cutaway. A running approach to the driver's door sometimes ended in
a blocked entry. The driver can press Enter again once the task ends.
In the pursuit, samples include the two trucks, the box in hand and
the ten tracking slots. One attempt destroyed the first truck after
the second horn signal. The other truck pinned the Mule near the
bridge entrance. On a later run all [four throws](../RYDER2_LOADING.md#throwing-a-crate)
cleared the Mule but missed a truck running 2.4 m off centre.
That attempt lost the van on the street west of the yard. The
driver now waits for a live pursuer behind the cargo bay. The
last box can still be thrown with the reserve counter at zero.

The west wall blocks entry. A separate rehearsal drove into the
yard from the south. Another walked from the area to the Johnson
house and checked saving in slot 2, reloading and leaving the house.
Both used staged starts with population suppressed and retained
18 passes. The campaign's `--getaway` check requires 19 passes, last
mission `RYDER_2`, 111 mission respect, Ryder stage 3, stat 310 set
to one and no stars. The `--save` option repeats the checks after
the walk home, save, reload and exit before exporting `after-uncle.json`.

### The service alley and the return walk

The first drive toward the service alley ended against the wall near
(2254, −2060). At the far end of the bridge, the revised driver aims
for (2231, −2023) and turns east into the alley. A connected run from
the Catalyst slot reached Emmet's yard at 513,050 ms. The Mule had
927 health left of the 2597 recorded at boarding. Ryder still had 350.
The driver used all four horn signals. One pursuing vehicle reached
zero health. The trace does not establish what caused the final hit.

At 528,733 ms the script returned control with 19 passes, `RYDER_2`,
111 mission respect, $300 and zero stars. There were no vehicle
recoveries. The first trip home stalled near a tow truck at
(2453, −2006), before the save disc. The walk now turns west just
south of the gate to avoid crossing the centre of that junction.

The obstructed view on that walk led to a [parked tow truck
test](../../../tests/browser/follow-camera-occlusion.spec.ts). With the
player 36 cm outside the cab, the minimum camera distance of 45 cm put
the eye 9 cm inside. A 48 cm lag in the follow target increased the
penetration to 57 cm. The [renderer](../../../src/render/Renderer.ts)
now recasts from the current position when the walking camera compresses
below 45 cm and permits a 5 cm arm. Chromium and WebKit both measured
31 cm of clearance in the two close cases and retained the 2.9 m view
on the open street. These are browser adjustments. The original PC
camera distance in this situation has not been measured.

A later attempt stopped at the edge of a raised platform on the south
side of the alley. The route now turns toward (2361, −2010.6) before
reaching the platform. A drive staged on the bridge with traffic
disabled checked the level approach. A separate run from the Catalyst
save crossed that section in live traffic at a height of 13.61–13.62 m
in all 14 samples between x = 2366 and x = 2386.

That run used all four horn signals and reached the yard at 511,933 ms.
The Mule retained 1598 of 2588 health and Ryder retained 267.5 of 350.
Both pursuing vehicles had reached zero health by arrival. The pass came
at 527,716 ms. The walk home reached the disc and saved in slot 2.
After reloading the page and choosing that slot, the house and street
checks both read 19 passes, `RYDER_2`, Ryder stage 3, stat 310 at 1,
111 mission respect, $300 and no wanted stars. There were no recorded
vehicle recoveries. This is the assisted `--save` route from the
18-pass export. It still needs a manual playthrough.

### Running Dog

The first two runs started from the 18-pass Catalyst branch. Repeated
weapon 28 hits destroyed Smoke's Glendale in the first. A second run
reached both scenes and the foot chase. At the handoff the runner had
200 health, CJ had control near (2442.07, −1370.23) and the script
printed `SMK2_17`. With no further input, the runner crossed the fence
at the road and turned toward the getaway. The engine reported false
for `IS_CHAR_PLAYING_ANIM RUN_GANG1` even while displaying a run.

The pinned PC source uses the same association lookup by name for
0611 and 0393 in `Scripts/Commands/CharacterCommands.cpp`. The
synchronised clip calculation in `Plugins/RpAnimBlendPlugin/RpAnimBlend.cpp`
weights duration divided by speed. With one active gait, the multiplier
in `CAnimBlendAssociation::UpdateTimeStep` (0x4D13A0) reduces to the
speed of that association. The browser advances the NPC clock and
scales the displacement from its existing eased gait. Changing clips
discards the previous speed, including when a script changes the
walkcycle. A pause preserves the requested movement so the script
can resume the same association.

Model 108 uses `gang1` in `peds.ide`. Its run is `run_gang1` and its
sprint is `sprint_panic` in `animgrp.dat`. The [browser test](../../../tests/browser/script-ped-style.spec.ts)
runs bytes 887997–888221 on a moving LSV1 ped with local 175 set to
each branch. The [stride test](../../../tests/alongside-animation.test.ts)
checks elapsed clip time, ground distance, pause, resume and switching
back after a sprint. In a staged chase using the packaged point list,
nested sequences and speed loop, the first run settled at 6.59 m/s
(1.5×). Step (1, 3) sprinted at 5.90 m/s (1×). The script asks for
`SPRINT_CIVI`, which does not match this sprint. Step (1, 4) set local
175 and the next run reached 5.27 m/s (1.2×). These measurements
describe the browser implementation. A frame comparison with the PC
game is still open.

An assisted campaign run from the 19-pass Robbing Uncle Sam save went
through the contact on foot, both full scenes (`smoke2a`, six cast members
and track 725, then `smoke2b`, six and 726) and the same chase. The
Glendale started at 1,000 health. A Ballas passenger fired 55 rounds
and left it at 278. A collision brought it down to 261.1. CJ vaulted
the fences, followed the road to (2200, −1290) and intercepted the
runner as he circled back through the yards. The replay used the M4
already in the save and steered the sight with touch drags. The
`SMOKE_2` pass registered at 421,533 ms with 114 mission respect,
$300 and no wanted stars. The walk home, slot 2 save, reload and
exit retained those values and 20 passes. Health was 125 after reload.

The [replay](../../../scripts/research/running-dog-touch.mjs) uses
position, sequence and camera samples to automate touch input. Run it
against the development server with a storage export from the docks.

```sh
node scripts/research/running-dog-touch.mjs 5173 after-uncle.json artifacts/dog --save
```

The first success used a prototype of this route. A replay exposed a
missing reference in the shared aim helper. Subsequent attempts also
lost the Glendale to fire at 240 health and lost CJ while waiting in
the street. See the [passenger weapon checks](../FORCED_RANDOM_CAR_MODEL.md#passenger-weapons)
for changes since that first success. Traffic, weapon draws and combat
can still change the outcome.

The repeat with the shared touch helper and the population weapon
draw reached the same result from the 19-pass save. No drive-by shots
registered during this drive. The Glendale kept at least 894 health.
CJ fired two M4 bursts in the chase and had 108.5 health at the end.
Slot 2 loaded with 20 passes in the house and after leaving it.

### Wrong Side of the Tracks

Loading that 20-pass slot started `SMOKE3` at the next contact. The
opening scene had eight cast members and track 727. The replay used
touch steering for the Glendale drive south to the station marker
(1783.21, −1933.13), watched the platform scene, then used Enter on
the Sanchez. Smoke boarded behind CJ and four actors rode the train.
During the first chase the front of the bike lifted, the turn continued
to the right under left input, and a wall impact ejected CJ near
(1833, −1973). The [contact test](../PLAYABLE_BIKES.md#steering-on-the-rear-wheel)
isolates one missing force. This launch uses neither a cutscene skip
nor a script warp into the bike.

The second run changed how the replay moves between touch buttons.
Lifting and tapping Gas on each steering change could request a
wheelie. The replay cancels the previous set of touches when steering
changes and checks the train and bike every 34 ms plus browser latency. It used the earlier
bike physics. The four riders left the train near x = 2161 on the
straight, y = −787 on the climb north, and x = 2460 and 2652 on the
coastal stretch. Smoke fired from the passenger seat. CJ drove back
along the east side of the city and triggered the original drop-off.

At 639733 ms the game registered `SMOKE_3`. CJ had 100.25 health,
21 passes, 119 mission respect, $300 and no wanted stars. CJ walked
back to the Johnson house. Slot 2 reloaded with 125 health and the
same progress in the house and outside. The replay reads live
positions for steering and sends touch events. It does not position
the actors, change the train speed or assign any damage.

```sh
node scripts/research/smoke3-touch.mjs 5173 after-dog.json artifacts/rail --save
```

The repeat with rear-wheel steering also reached `SMOKE_3`, at
646183 ms with 100.25 health and the same stats. It ended at the pass.
Neither run requested a wheelie. The repeat sampled rear-only
support 18 times and the earlier one 10 times. These are samples,
not distinct wheelies. The [bike tests](../../../tests/browser/bike-steering.spec.ts)
exercise both steering directions with one wheel lifted.

### Just Business

The [replay](../../../scripts/research/just-business-touch.mjs) starts
from the 21-pass Johnson house save. Smoke's marker launched `DRUGS1`.
The opening played `smoke4a` with three cast members and track 728.
The script put CJ and Smoke into the Glendale. CJ drove to the plaza
on the south and west roads. The drive, aim and gunfire use touch
events with position and line-of-sight assistance.

The [area test](../../../tests/browser/script-area-transfer.spec.ts)
runs the decision maker setup at 917828–917875 and the eleven guard
placements at 920693–921909. It waits for the script to finish, since
a model or weapon request can suspend the thread. Chrome and WebKit
kept the guards inactive outside, grounded eight in the atrium and
three on the balcony, then disabled all eleven back on the plaza.
The test holds them at their starting points by omitting the combat
orders. In the full fight the guards can take the stairs. In 229
samples with the atrium active, CJ and every living guard stayed at
or above z = 20.087. This covers one route through the interior.

In that attempt the exit checks at 929459–929562 succeeded. Smoke
had 500 health. During the plaza fight CJ kept shooting across Smoke's
path from the doorway. The trace shows consecutive 33-point losses
to weapon 31 and the last rounds landing on Smoke. He died after three
exterior guards. The replay now moves past Smoke before aiming west,
targets the guard shooting at him and stops firing as soon as it
observes a downed target or a rifle hit on Smoke.

A separate test staged the contact approach and Glendale arrival,
cleared the 11 inside and seven outside, then played the bike chase
through the scripted dismount. This registered `SMOKE_4` with 22
passes and 129 mission respect. The [touch mission settings](../../../src/engine/androidMissionOrders.ts)
start the bike at 3,000 health. The packaged script alone sets 2,000.

The next run used the whole route from Smoke's marker. CJ and Smoke
reached the bike with 125 and 390 health. After boarding, the replay
sampled recordings 252, 258, 272 and 282. CJ fired 297 rounds during
the passenger section. The grate check at 964703–964762 took the
weapon 28 branch (`281@ = 2`). The bike finished with 2,860 health.

At 481716 ms CJ was standing at (2822.38, −1540.31). The game
registered `SMOKE_4`, 22 passes, 129 mission respect, $300 and no
wanted stars. CJ followed the pavements south, then west along the
railway and north to Grove Street. The return triggered a territory
attack notice. The Johnson house disc still saved the game. Slot 2
reloaded at 23:32 with Smoke's progress at 4. The house and street
checks retained the pass, respect and money. No subsystem faults,
skipped commands or abandoned scripts appeared in the sampled states.

```sh
node scripts/research/just-business-touch.mjs 5173 after-smoke3.json artifacts/business --save
```

A repeat from the same 21-pass slot fired 278 passenger rounds and
cleared the grate again. The bike had 2,940 health at the last sample.
CJ finished with 108.5 health and $372. Reloading the second save
restored his health to 125 and retained $372, 22 passes and 129
mission respect on the street.

Both runs used the build preceding the [passenger prompt update](../PLAYER_BIKE_PASSENGERS.md#controls-and-ownership).
The replay assists aim and uses the mobile mission settings. Manual
aim and a comparison with the original PC chase are open.

## Management Issues

Run from a Johnson house save after Just Business. With `--save`,
the replay also attempts the journey home, a save in slot two, a
reload and a second check outside. The driver reads the live mission
car, escort positions and damage. It uses touch controls throughout.
Street traffic and gang attacks can interrupt the attempt.

```sh
node scripts/research/management-issues-touch.mjs 5173 after-business.json artifacts/management --save
```

On the 22-pass save, global 455 was 2. CJ drove the Greenwood from
Grove Street to Burger Shot. Approaching the contact at (790.54,
−1627.91) started MUSIC3. The replay watched STRAP3A with five actors
and track 735. At 16:00 the script put CJ near (794.6, −1597.1).
The straight route to the parked car ran into a recessed storefront
at (803.04, −1604.20). The camera showed only the wall.

### Turning at the storefront

An isolated walk started at the scripted street position. The camera
was still in front of the wall. A separate probe at yaw 9.071 showed
18 cm of camera travel. The [old steering calculation](../../../src/render/Renderer.ts)
used the shortened camera position as its next reference and stopped
turning altogether below 50 cm of horizontal separation.

In the supplied PC source, `CCam::Process_FollowPed_SA` writes
`m_aTargetHistoryPos[0]` before `CameraColDetAndReact`. The ordinary
outdoor and indoor rows of `PEDCAM_SET` have minimum follow distances
of 4 m and 3 m. The renderer now keeps this history separate from the
eye. [Stick steering](../../../src/render/cameraLook.ts) uses the
heading correction, angular speed limit and smoothing from those rows.
The browser still supplies the pitch, movement speed and look controls.
Moving platforms, forced turns and the PC collision cone need separate
checks.

At 25 fps with a 26 cm sideways step, the earlier [browser test](../../../tests/browser/follow-camera-occlusion.spec.ts)
measured a turn of −0.0191 radians in the open and zero at an 18 cm
limit. The test now uses a 32 cm step to reach the angular correction
cap and checks both views against the same outdoor turn.
A repeat of the isolated approach showed CJ and the two walls. The
building still blocks the direct walk.

### Damage on the convoy car

Going east around the storefront reached the Greenwood. The driver
of the marked Elegant turned south before CJ caught up. In a separate
test with the approach staged, CJ pulled the driver out and took
the car at 1,000 health. Another attempt scraped the previous car
at the junction. The repair message appeared at 993.43 health.
This was on the earlier build. The trace did not identify which
component triggered the message.

MUSIC3 checks health above 700 and `IS_CAR_VISIBLY_DAMAGED`
independently. The latter reads `bIsDamaged` in PC `script4.cpp`.
`CVehicle::SetComponentVisibility` sets this flag on selection of the
damaged model. The panel, bumper and door handlers in `Automobile.cpp`
check the model's damage mask. The supplied gta-reversed
`CVehicleModelInfo::PreprocessHierarchy` requires both an intact and a
damaged atomic on the component.

The [vehicle installer](../../../src/simulation/installNativeCar.ts)
now checks for both meshes after grouping the frames. The
[browser regression](../../../tests/browser/script-area-occupied.spec.ts)
previously reported visible damage for a missing left rear wing on
model 507 and a missing left rear door on model 401. The first hit now
records panel state 1 or door state 2. Neither alone sets the flag. Denting the Elegant's
front door sets the flag at full health. Repairing the door leaves it
set until the whole car is fixed. The [assembly test](../../../tests/native-car-install.test.ts)
also checks empty frames and a damaged mesh outside the component.

The PC handlers at `script10.cpp` lines 1161 and 1276 call
`CDamageManager::ApplyDamage` with an impact of 150. The old browser
commands assigned state 2 directly. The [script test](../../../tests/browser/script-car-components.spec.ts)
now checks that the first hit on the front wing breaks the light, a
second hit advances the panel, and a second door hit leaves it free
to swing. Disabling visible damage blocks both commands.

The [collision tests](../../../tests/native-car-damage.test.ts)
also cover a separate error in `CAutomobile::VehicleDamage`. The
browser compared the offset on a left hit in the wrong direction.
A central impact damaged the left wing. The left and right conditions
now mirror each other. Impacts beyond 0.7 of the half-width select
the wing directly. Beyond 0.5 they also need inward force above 0.5
and an impulse above 0.35 times mass. The bonnet threshold is 0.3
times mass, with a separate one-in-four weapon chance after a dent.

### Approaching the Elegant

On the hill south of the junction, the Greenwood stopped facing the
Elegant. CJ ran between the cars and selected the Elegant near
(1158.70, −969.25). During the next 1.3 seconds he crossed the middle
of its bumper. Entry cancelled as blocked even though CJ had started
moving sideways.

The old player task sampled nine points on a line and chose a corner
on every step. Crossing the centre of the bumper could send CJ back
to the other corner or straight into the car. In the supplied PC
`TaskCarAccessories.cpp`, `ComputeRouteToDoor` constructs a point
route for the follow task. [Player entry](../../../src/simulation/CarEntry.ts)
now uses the same [point route](../../../src/ped/nativeWalkRoundCar.ts)
and [projected collision box](../../../src/simulation/nativeCarFootprint.ts)
as pedestrians. It tracks remaining distance along that route.
The browser retains its own capsule clearance and stall timer.

The [two fixed-step checks](../../../tests/browser/car-entry.spec.ts)
select a door, move CJ across the centre of a stationary Elegant's
bumper, then follow the entry through to the seat. Both failed before
the change. They check that the first steps steer towards the chosen
corner and away from the bonnet. The fixture is on flat ground with
an NPC driver. It isolates the change of side from the slope and
the gap between the two cars.

### Staged drive to the pier

A separate rehearsal moved the Greenwood to the contact, skipped
STRAP3A and placed CJ beside the marked car. CJ took the Elegant
through the touch controls at 1,000 health and parked at 952.5.
The lead driver set off for the awards venue. The rear driver followed
and both passengers boarded CJ's car. Tapping Exit at about 29 m/s near
(836, −2053) triggered the slow-motion shot. CJ landed in the water.
The script registered STRAP_3 at 23 passes, 134 mission respect, $300
and zero stars. This rehearsal ended before the return to Grove Street.

### A repair during the drive

On two drives, braking with about 21 m left between the cars led
to a head-on collision. The driver got out and fired while CJ was
trying to reach the marked door. On the next successful interception
the controls applied the handbrake from 42 m and made the approach on
foot. CJ pulled the driver out and took the car at 1,000 health.
Passing the Greenwood triggered STP3_22 at 996.52.

MUSIC3 marks the shop at Santa Maria. At 1001281 and 1001300 it
checks the vehicle's health and damage flag. A touch drive entered
the [Temple shop](../GARAGE_SERVICE.md#the-adjacent-doors-in-temple)
instead. The car went from 968.52 to 1,000, the respray count went
from two to three and the balance went from $300 to $200. Turning
too early on the way out brought back STP3_22 at 989.94. Stopping
near (1305.8, −1141.0) with the message already gone left the mission
in stage 1. The [replay](../../../scripts/research/management-issues-touch.mjs)
now checks for a second impact after repair.

In a separate exit check, the driver reversed straight out of the bay,
steered left in reverse once clear of the doorway and braked with the
car pointing east. The car still had 1,000 health at (1105, −1041).
The starting car was staged in the shop. The drive from Grove Street
also needed an adjustment at the railway. Going straight west at
Y −1752 left the car on the tracks behind a wall. The road goes west
at Y −1732 before crossing near X 2185.

### From the house to a dry landing

Two runs started at the Johnson house after Just Business. Neither
moved the mission car by script or skipped STRAP3A. The opening
played for 108.624 seconds with five actors and track 735. In the
first run the driver braked when the marked car was within 42 m.
In the second, the driver stopped near the south end of the street
and waited for the Elegant to approach. In both runs CJ took the
car at 1,000 health, pulled up at (1306.4, −1137.5) without needing
a repair and reached the awards stop at full health.

| Touch replay | Last position before Exit | Speed | Car health | CJ after the jump |
| --- | --- | ---: | ---: | --- |
| Moving approach | 836.73, −2029.33 | 27.48 m/s | 926.78 | 841.13, −2048.83 |
| Waiting approach | 834.75, −2030.61 | 27.48 m/s | 953.01 | 839.11, −2050.11 |

Both jumps followed the STP3_34 cue. CJ stayed on the pier while
the car went over the edge. Both runs registered STRAP_3 with 23
passes, 134 mission respect, $300 and zero wanted stars. The
[replay](../../../scripts/research/management-issues-touch.mjs)
uses the moving approach. Traffic can force a different outcome.
On the return from the second drive an occupied car stopped across
the walking route near (858.71, −1786.23). The shared
[street controls](../../../scripts/research/og-loc-travel.mjs)
now try a sideways step when CJ cannot advance.

The first replay followed the streets home on foot via the railway
crossing at X 2185. It saved in slot two, reloaded the slot through
the menu and stepped outside again. Both checks retained STRAP_3,
the same counters and balance, zero wanted stars and global 455 at
3. The exported slot is `after-management.json`. This is an automated
phone-sized Chromium run with access to live actor and car positions.

The first frame of each pass looked up through the deck. MUSIC3
requests a camera jump cut at 1011871, then its cleanup can request
one again at 1012140. Mission cleanup also calls the ordinary
interpolating restore before the next camera update. The
[mission check](../../../tests/browser/music3-on-time.spec.ts)
observed the unwanted blend on the first update after STRAP_3.
See [camera restoration](../SCRIPT_CAMERA_TRANSITIONS.md#two-restores-in-one-update).

### A sprint stop at Burger Shot

During the House Party invitation replay CJ ran across the Greenwood's
bonnet and tried to enter from the left. He could not turn for the
first half second of the approach. The run-stop clip fixes the
heading, so the movement during that clip carried him away from the
next corner. The browser counted the entire interval toward its
1.2-second obstruction timeout and cancelled the entry.

The [entry test](../../../tests/browser/car-entry.spec.ts) uses the
player model and movement clips from the supplied archive. It starts
a sprint stop and places CJ at the recorded bumper offset with the
clip still active. The same start from rest had passed. The test
reproduced the cancellation with the stop, then reached the driver
seat once the progress measurement followed the player through the
stop. The 1.2-second threshold remains a browser choice.

## High Stakes, Low-Rider

Starting from the Johnson house after Management Issues, CJ drove to
El Corona and entered the parked Voodoo. CESAR1 played CESAR1A with
four actors and track 659. After the scene the screen stayed black,
with CJ on foot and the mission still at stage zero.

The supplied PC script source at Control/script.cpp lines 3631–3676
and StoreCarCharIsIn at 0x469481 explain why the origin of the car
matters. STORE_CAR_CHAR_IS_IN at 1096171 borrows a traffic or parked
car for mission cleanup. CESAR1 clears the area both before and after
the scene, then needs the same handle for WARP_CHAR_INTO_CAR at
1096906. A script-created car already had that protection.
The [contact test](../../../tests/browser/script-cesar-contact.spec.ts)
now releases both test vehicles to the street before boarding.
It caught the missing claim during the cutscene and passed through
the staged race handoff after the fix.

[Command tests](../../../tests/scm-ped-flags.test.ts) distinguish
the saving and non-saving forms. [Ownership tests](../../../tests/script-stored-car.test.ts)
cover a repeated store, switching to a car the mission already owns,
and cleanup of the last borrowed vehicle.

The next [touch drive](../../../scripts/research/high-stakes-touch.mjs)
used the Blade parked south of the contact. CESAR1A played for over
34 seconds and the script returned CJ to the same vehicle. On the
longer route back through Idlewood, César waited near the end of the
flyover until CJ was closer. Both drivers reached the grid and CPRACE
started course zero with the original player car and five opponents.
Straight lines between checkpoint centres led the car off the road
at the bends. The next route uses the supplied vehicle path nodes to
choose turns between gates. The controller reads checkpoint positions
and steers with the HUD. The first complete drive followed the
flyover, passed all eleven gates and reached the pier in about 105
seconds. The first rival reached it at 94.6 seconds. No campaign
pass was awarded.

### A win from the House Party slot

The next drive started with 24 passes, $300 and the STRAP_4
checkpoint. The controller waited half a second for the adjacent
car to move across before accelerating. It used the Blade throughout
CESAR1 and CPRACE, with no writes to position, timers or standings.
After all eleven gates the game registered one win, first place
and 100 seconds. CESAR_1 advanced to stage one. The pass counter
rose to 25 and the balance to $1,300. Mission respect stayed at 144.
The return turn wedged the car between another lowrider and a
lamppost on the pier, so this run ended before the save disc.

On a second run the controller braked later and carried more speed
through the turns. CJ finished first in 93 seconds and drove the
Blade back to Grove Street. He climbed over the car on the way
to the house. Saving in slot two and loading that slot from the menu
retained the win, place, time, balance and pass count both inside
and outside. The next walk to Sweet started DRUGS4.

The separate [race save test](../../../tests/browser/race-save.spec.ts)
stages the gates to isolate the save. An unoccupied mission vehicle
can require a full campaign snapshot. The test reads the place and
time from the stored script globals in that case, or the opening
checkpoint fields for a compact save, before checking the same live
stats and script state on reload. Chromium and WebKit passed.

Another drive from the same House Party save finished first in
94 seconds. This time CJ backed out from the shops at the end of
the pier before turning around. The manual slot at home and the
automatic slot at the finish retained that run's record. In clean
Chromium and WebKit profiles, Resume restored CJ as driver of the
Blade on the pier, with $1,300, 25 passes and a best time of 94.

To check both saves, run the touch drive against the campaign menu,
then pass its automatic slot to the browser test. Use a new output
directory for each run. The house input is a JSON slot exported
by the House Party replay.

```sh
node scripts/research/high-stakes-touch.mjs "$PORT" "$HOUSE_PARTY_SLOT" "$OUT" --save
SWEEP_CESAR1_AUTOSAVE="$OUT/pier-autosave.json" npx playwright test tests/browser/race-save.spec.ts -g 'Resume returns'
```

## The motel stairs

The [full mission test](../../../tests/browser/drugs4-motel.spec.ts)
stages its first interior waypoint upstairs. Both Chromium and WebKit
passed the staged rescue and getaway. Walking in from the street
exposed a separate problem on the way to that waypoint.

DRUGS4 uses TASK_TOGGLE_DUCK at 1110159. At the foot of the
stairs the IMY_MOTEL_INT collision mesh steps from 1024.796875 to
1025 before rising another 1.796875 over 2.921875 horizontal units.
The crouched controller's 10 cm step limit stopped CJ at the edge.
The standing controller could also lose most of a short stride there.

The supplied PC source in Peds/Ped.cpp, CPed::ProcessEntityCollision
at 1991, uses a leg line below the collision spheres. Our capsule
instead meets the lip with its rounded end. The [movement retry](../../../src/simulation/characterMovement.ts)
checks whether a walkable plane across the tread width projects
back to that lip. It checks overhead clearance before retrying
the original stride. Flat ledges still use the stance's step limit.

The [collision tests](../../../tests/character-movement.test.ts)
cover the two stances, a steep incline, a gap, a low ceiling and a
tall lip. The [browser test](../../../tests/browser/motel-stairs.spec.ts)
stages CJ at the bottom, uses the crouch button and walks both
flights with the keyboard. Chromium and WebKit reached both landings
while grounded and crouched.

The 93-second house slot also reached both landings using touch
controls in the mission. The opening scene played with five actors
and track 687. All three passengers boarded the Greenwood on Grove
Street. CJ entered the motel on foot and reached the upper hall
with 125 health. He died in the crossfire near the western stairs.

## The motel vent

DRUGS4 starts SWT_VENT_01 at 1121668. For officer 75 to reach the
hall, the animation must still be playing at progress 1 on the same
script tick (1121766–1121833). A nonfatal rifle hit could replace
that animation with DAM_STOMACH_FRMLT. The officer then stayed at
1033.32, above the hall floor.

In the supplied PC reference, Events/EventDamage.cpp asks the active
task to abort with urgent priority. Tasks/TaskTypes/TaskSimpleAnim.cpp
at 0x61a790 refuses that request when the clip disallows interruption.
The [pedestrian damage handler](../../../src/simulation/WorldPedestrians.ts)
now passes that refusal to the existing damage animation selection
after applying the wound.

The [browser regression](../../../tests/browser/mission-ped-tasks.spec.ts)
starts three officers on the same clip. The same torso hit reduces
health equally on the first two. Only the interruptible clip gives
way to a hit reaction. A fatal shot still kills the third officer.
Chromium and WebKit both observed the first officer's final frame.

In a separate run with staged mission entry and armour, touch controls
reached the room off the west hall. FIN1_DA played and health rose
from 67.425 to 125. CJ reached Sweet with 58.01 health. Outside,
the helicopter's health fell from 2000 to below 1250 under M4 fire.
The observer tried to read Sweet's released handle during the switch
to the getaway. This run ends before the passenger shooting section.

## The rooftop and the two getaway drives

The [touch replay](../../../scripts/research/reuniting-touch.mjs)
reads the running mission to guide movement and aim. It uses touch
events to walk, drive, change weapons and shoot. For the rooftop and
getaway tests below, a separate harness launched mission 37 directly,
skipped the opening scene, moved the car and CJ into position, and
assisted the shotgun shots at the last two guards. Touch input took
over at rooftop stage 11. These results cover that portion of play.

The helicopter starts with 2,000 health. At 1133498–1133545 the
script orders a retreat below 1,250. An M4 burst can take too long
to protect Sweet. A continuous minigun burst can destroy the helicopter
above him. The replay checks health while Fire is held and releases
the button once the retreat starts. The stairs descend from the east
edge of the roof. The script checks CJ at 1134322 and Sweet at
1134502, so either can trigger the escape.

The two ATTACH_CHAR_TO_CAR commands at 1139192 and 1147743 put CJ
behind the rifle. The mounted camera uses a centred sight with
field-of-view scaling. The HUD keeps the on-foot Fire button.
The [Chromium gesture check](../../../tests/browser/player-scope-timing.spec.ts)
holds Fire, drags the same finger, checks that both the camera
and shot count advance, then verifies that shooting stops on release.

The Greenwood starts at 6,000 health. DRUGS4 subtracts 1,000
before checking for failure at 1139675–1139751. It does not repair
the car between recordings 332 and 331. These were individual
Chrome runs at 667 × 375. Traffic and combat varied across runs.

| Touch strategy | Health after 332 | Result on 331 |
| --- | ---: | --- |
| Separate aim and fire gestures | 1,675 | Car lost near 2387, −1389 |
| Track a vehicle while holding Fire | 3,050 | Car lost near 2070, −1319 |
| Track the armed passenger and the boarding officers | 3,275 | Reached the roadblock with 2,100 |

The last run fired 139 and 173 shots on the two legs. The script
takes over vehicle damage for the crash. After the closing dialogue
it registered LA1FIN1, 26 passes and 159 mission respect. The cash
balance was $1,311. The staged save was excluded from the campaign.

## Reuniting the Families from the race save

The next run began at the Johnson house with the 93-second race
result. Chrome used a 667 × 375 touch viewport. The replay reads
actor positions, line of sight, weapon state and script progress to
guide touch input. It watched the opening scene and drove to the
motel with three passengers. It used no mission launch command,
coordinate writes, direct damage calls or scene skips.

Both officers reached the hall floor at 1029.82. The recovery scene
in the west room played FIN1_DA and restored CJ from 41.025 health
to 125. He reached Sweet with 9.17 health. On the roof the mission
restored 125 health. The helicopter retreated with 768 health and
Sweet reached the escape with 417.5 of 500.

| Recording | Shots | Greenwood health at entry | Health before handoff |
| --- | ---: | ---: | ---: |
| 332 | 153 | 6,000 | 4,475 |
| 331 | 173 | 4,475 | 3,650 |

After the crash CJ was on foot at (2170.60, −1515.47) with
115 health, $1,326 and no stars. LA1FIN1 registered as pass 26.
Mission respect rose from 144 to 159. The next contact flag at
global byte 1832 advanced to one. The script removed the mounted
rifle at 1162119.

The [Resume test](../../../tests/browser/los-santos-contacts.spec.ts)
imports only the mission autosave. Both Chromium and WebKit restored
the exit, health, cash, weapons, contacts and counters with no
abandoned threads, skipped commands or subsystem faults.

From the same mission exit CJ walked east above the flood channel,
returned to Grove Street and saved at the disc in slot two. After
loading through the menu he had 125 health. The indoor and outdoor
checks both retained the 26 passes, 159 respect, cash and contact.
The replay exports this slot as `after-reuniting.json`.

```sh
node scripts/research/reuniting-touch.mjs "$PORT" "$RACE_SLOT" "$OUT" --save
export SWEEP_DRUGS4_AUTOSAVE="$OUT/rescue-autosave.json"
npx playwright test tests/browser/los-santos-contacts.spec.ts -g 'Resume after'
PW_WEBKIT=1 npx playwright test tests/browser/los-santos-contacts.spec.ts -g 'Resume after'
```

Another attempt died walking back to the recovery room. The replay
now turns inside when the helper starts moving and waits there for
her to arrive. The mission requires her to stop within three units
of the room target at 1122373.

## Temporary relationships in The Green Sabre

SMOKE3 sets MISSION1 to hate PLAYER1 at 896539. The race and
rescue saves still contained that edit. The Green Sabre reuses
MISSION1 for Sweet and three allies. On hearing a shot, their
decision table at 1182448 selects a kill task for a threat and
has zero weight for the player. The stale relationship classified
CJ as a threat. In one staged fight all 15 recorded hits on CJ
came from the three allies.

The supplied iOS build ends CMissionCleanup::Process by removing
types 24–31 from each of the five masks of types 0–23. It then
empties all five masks of types 24–31 (0x1001caa40–0x1001caccc).
The two helpers at 0x10035e3dc and 0x10035e408 clear one bit and
one whole mask respectively. PC CPedType::Save at 0x5D3CD0 writes
the resulting masks.

The [runtime](../../../src/engine/ScmRuntime.ts) clears both directions
after releasing mission entities. The shipped ped.dat has no edges
involving these types, so the tracked script edits cover them all.
The [checkpoint reader](../../../src/simulation/relationshipCheckpoint.ts)
discards stale mission roles from older slots. Version two of the
relationship table retains edits made after cleanup. The [tests](../../../tests/relationship-checkpoint.test.ts)
cover both save formats, a non-mission termination, the highest
type bit and permanent gang relationships.

On the same save all four allies now classify CJ as the player.
Chromium and WebKit each resumed the original rescue autosave with
MISSION1 hostility absent and Grove Street respect intact.

## The Green Sabre from the rescue save

The [touch replay](../../../scripts/research/green-sabre-touch.mjs)
starts with the 26-pass house slot from the rescue. It checks the cast
and track of FINAL2A (seven actors, 688), waits for the call to finish,
then drives to the meeting. CJ walks around the wall in the alley
and enters the Bravura for FINAL2B (13 actors, 689). The mission
orders him out at 1171402. The replay taps Enter again before driving
north. The route uses the paved ramp at x = 1715. A path through the
switched-off links at x = 1786 ended at a staircase.

One drive expired at the last intersection. On another run CJ reached
the fight in 101 seconds with eight points left on Sweet's bar. Two
of Sweet's three allies had already died by the time CJ got control.
The last attacker held his position behind cover. LA1FIN2 orders this
attacker to (1633, −1065) at 1180130. The loop at 1183936–1184006
can tell him to crouch and stay there. The replay now changes position
if the barricade blocks the walk or two bursts miss the same target.
It uses the live actor positions and carries the minigun from the
rescue save.

Two full drives from the house cleared the intersection after
that change. The driving times start when CJ has reentered the
Bravura and end when LA1FIN2 takes control.

| Drive | Defence | Shots | CJ health | Sweet health | Stars before police scene |
| --- | --- | --- | --- | --- | --- |
| 92.88 s | 45.60 s | 127 | 92 | 9 | 2 |
| 91.98 s | 56.13 s | 199 | 108.5 | 18 | 2 |

The health readings above are at the end of the defence. In the
second run two more hits landed during the fade. LA1FIN2 starts
that fade at 1178235 and waits for three recordings, the police
models and a timer before disabling control at 1178749. Both
mission autosaves had 92 health and no wanted level.

Both runs played BCRAS1 (six actors, track 631) for 71 seconds
and BCRAS2 (eight actors, track 632) for 91 seconds. Each time
CJ walked to the Angel Pine disc, saved in slot two and reloaded
at (−2039.78, −2529.10). Both disc saves restored 125 health,
27 passes, LA1FIN2, $1,326, 159 mission respect and no stars.
The income thread still had 13,667 and 2,434 ms left in the
respective mission autosaves.

The [separate ending check](angel-pine.md#full-campaign-autosaves-at-angel-pine)
covers the temporary income pickup and the camera grants.

```sh
node scripts/research/green-sabre-touch.mjs "$PORT" "$RESCUE_SLOT" "$OUT"
export SWEEP_SABRE_AUTOSAVE="$OUT/pine-autosave.json"
npx playwright test tests/browser/angel-pine-checkpoint.spec.ts -g 'Resume after'
PW_WEBKIT=1 npx playwright test tests/browser/angel-pine-checkpoint.spec.ts -g 'Resume after'
```

## House Party

The [street replay](../../../scripts/research/house-party-touch.mjs)
started with the 23-pass Management Issues save. CJ drove to Burger
Shot, watched STRAP4A with two actors and track 736, and drove the
Greenwood back to Grove Street. OG Loc's contact advanced from stage
three to four. The invitation earned no pass.

At night MOB_LA1 selects call six at 180551–180691. STRAP checks
the shared mission flag at 63870 before checking the player's position
and time. The first return reached the marker with ANSWER still on
screen. In the next run CJ tapped Action and heard MLOC03A through
MLOC03H before approaching the marker. The [call test](../../../tests/browser/house-party-call.spec.ts)
moves CJ onto the marker during the first line. It checks that the
last line still owns the flag and that MUSIC5 starts after hang-up.

The [scene test](../../../tests/browser/house-party-scenes.spec.ts)
stages the evening visit and checks STRP4B1 in the house with ten
actors and track 737, then STRP4B2 in the street with nine actors
and track 738. It follows the transition back to CJ's control and
checks for live opponents. Both the scene and the call tests passed
in Chromium and WebKit.

### From the invitation to the next save

The full Chrome replay used a 667 × 375 touch viewport. It played
the invitation and both evening scenes without skipping. During
the fight it used the HUD to select the M4, aim and fire. The
controller reads opponent positions and checks the line through each
target for Sweet, including the space behind the target. Earlier
attempts hit him when a shot continued past an attacker. The replay
also steps back if the bridge parapet blocks the shot.

After the third wave CJ had 39.2 health and Sweet had 100.
The closing dialogue and fade finished before control returned.
At game time 680233 ms the script had registered STRAP_4 and
advanced the OG Loc contact to stage five. CJ walked home, saved
at the disc in slot two and reloaded through the menu. Both the
indoor and outdoor checks retained 24 passes, 144 mission respect,
$300 and no wanted level. This is an automated run with aim
assistance. Manual touch difficulty remains unmeasured.
