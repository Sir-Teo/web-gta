# Tanker Commander

Block 43 exposed a crash during the truck delivery. The browser could
back the cab under the trailer and cross the marker with both occupants
alive. On arrival the script froze the cab, leaving the trailer dynamic.
Each subsequent tow update threw an exception while sampling the cab.
The scene could no longer finish.

## Script evidence

These are decimal offsets in the packaged PC MAIN and the supplied
modified Android 2.11.311 mainv1.scm. The PC cab and trailer are locals
327 and 334. Android uses 335 and 342.

| Event | PC | Android |
| --- | ---: | ---: |
| Check for hitch contact | 1285846 | 1344334 |
| Release the parked trailer | 1285877 | 1344365 |
| Start the pursuing car's recording 188 | 1286675 | 1345159 |
| Check for a broken link | 1291229 | 1349713 |
| Test cab or trailer at the depot | 1291599, 1291630 | 1350083, 1350114 |
| Freeze the cab | 1291850 | 1350334 |
| Move Catalina and CJ to the handoff | 1291864, 1291894 | 1350348, 1350378 |
| Start Catalina's departure recording 189 | 1294697 | 1353181 |
| Release the cab for cleanup | 1296874 | 1355359 |
| Start the trucking contact | 1296891 | 1355376 |
| Register CAT_3 and pay the reward | 1296974, 1297008 | 1355459, 1355493 |

PC MAIN starts the TRUCKS thread at 75812. That contact can launch
block 117 at 75954. The separate flag $716 enables the TRUCK_H help
message at 95502. The browser regression checks both the live thread
and the flag.

## Tow physics

The PC gta-reversed entries for CVehicle::UpdateTrailerLink and
UpdateTractorLink delegate to 0x6DFC50 and 0x6E0050. Their Android
symbols begin at 0x6E5E0C and 0x6E61AC. The two halves of the link use
the bar and hitch positions, orientations and velocities. The browser
represents a script freeze with a kinematic body. The
[chassis sampler](../../src/simulation/nativeChassis.ts) accepts that
body for a read by the [tow link](../../src/simulation/WorldCar.ts).
The drive solver still requires a dynamic body and the link only applies
impulses to dynamic bodies. The existing break limits still apply.

The [isolated test](../../tests/browser/trailer-tow.spec.ts) displaces the
trailer by 35 cm, checks that it closes the gap while the cab stays
still, then releases the cab and checks that it tows the trailer forward.
The [chassis tests](../../tests/native-chassis.test.ts) check that a
fixed world body remains invalid and the driving guard is unchanged.

### Collisions with other cars

PC `Core/Physical.cpp` lines 2472–2473 and 2916–2950 use the towing
vehicle's combined mass divided by its own mass as the **other** vehicle's
collision multiplier. This replaces that vehicle's heavy multiplier for
both mass and turn mass. It applies only when the tractor initiates the
collision. [Road impacts](../../src/simulation/WorldCar.ts) use the same
calculation as aircraft. Rapier's pair order stands in for the original
moving list, so both readers see the same initiating body.

With two 1,500 kg cars, a 3,000 kg trailer and 10 m/s closing speed,
the [contact tests](../../tests/car-last-damage.test.ts) measured the old
solver fallback at 150 in both orders. The calculated damage intensities
are 236.25 when the tractor initiates and 157.5 in the other order or
after release.

PC lines 2952–2988 apply the force after recording damage. For dynamic
road cars the browser adjusts the solver's existing normal impulses.
The vertical component drops to 30% below a signed up component of 0.7.
A player driver gets 80% of the contact offset from the vehicle origin,
before subtracting the centre of mass. In the test a contact one metre
from the origin with the mass centre halfway along it therefore keeps
60% of the original moment. A solid scenery hit disables both changes.
Rapier still solves contact spacing and friction.

Summing impulses separately for each shape launched a stationary rig on
the Flint slope. The correction now uses the net impulse per vehicle pair,
projected onto the strongest contact normal and capped at the incoming
impact. If the penetration exceeds what the relative point velocities
could produce in one step, Rapier alone separates that pair. This is a
browser safeguard. The [slope test](../../tests/browser/trailer-tow.spec.ts)
places the rig at (−122.52, −981.56) facing 175.7°. The stretched hitch
must release without either body exceeding 20 m/s or rising six metres
in 1.5 seconds. Four Chromium and six WebKit repeats passed.

PC `Vehicle.cpp` line 957 and `Physical.cpp` lines 3775–3796 distinguish
soft contact between towing partners. The browser keeps the contact
record but skips hard collision damage between linked partners. Their
separation forces still come from Rapier.

### Trailer contact at full reach

On the fifth delivery the browser stopped at Easter Bay Airport, at
(−1752.76, −705.27). The two PETROTR support rays touched at fractions
0.8862589187 and 0.8999999871. A towed trailer keeps a minimum reach
of 0.9. The second contact passed a double-precision comparison, then
its compression rounded to 1. That violates the suspension frame's
requirement that each supplied contact be under compression.

The [support solver](../../src/simulation/nativeTrailerSupport.ts) now
compares the contact fraction and reach as single-precision values
before deciding whether to apply spring and grip. The [regression
test](../../tests/trailer-support.test.ts) uses both measured rays.
The left spring still applies force and damping. The right leg has
no contact at the limit, and a fraction one float below still works.

## Scope of the mission replay

The [mission test](../../tests/browser/cat3-tanker.spec.ts) launches the
block with city access. Travel to the cab, alignment in front of the
hitch and the long trip to the depot are assisted. Keyboard input
boards the cab, reverses onto the hitch, pulls away and drives the last
stretch through the delivery marker. The script supplies both vehicles,
seats Catalina, freezes the cab and plays the departure. The test
checks the $5,000 award, one pass, one unit of progress, the job counter,
player control, wanted level and the trucking contact.

A late departure can expose Catalina to lethal gunfire. The PC script
checks death or submersion at 1295519 and 1295524. A separate failure
sequence begins at 1291229 when the link breaks. Neither failure message
identifies the frozen-cab crash. The mission test stages the road pursuit.
The [separate drive](#road-delivery-from-the-station) covers it.
The [first trucking delivery](#first-trucking-delivery) starts from a
saved campaign with the depot open. Live Android timing remains open.

## Touch replay from Angel Pine

Use the disc save from the [Badlands replay](gameplay-audit/angel-pine.md#from-angel-pine-to-first-date)
and the installed assets on a development server. The optional flag takes
the third robbery marker on foot and continues through the departure.

```sh
node scripts/research/first-date-touch.mjs 5173 "$root/after-badlands.json" "$root/tanker" --tanker
```

The [hookup](../../scripts/research/tanker-touch.mjs) reads the positions
of the cab and the two tow points. It uses the touch pedals and steering
to drive across the forecourt, align, stop and reverse. The replay records
the angle, speed and controls in maneuver.jsonl. It checks both directions
of the link again after the departure. Traffic, police and combat can
interrupt the attempt.

In a continuous run from the 28-pass disc, the script entered CAT3 at
617 seconds. Model 514 took model 584 in tow at 657.183 seconds. Both
were still linked at 667.850 seconds as the pursuit began. CJ and
Catalina were in the cab. The pass count was still 28. A later attempt
to get out and back in timed out waiting for the passenger.

The script clears the tanker's proofs at 1286223. At 1291117–1291218
the stationary cab can provoke a rate-100 drive-by aimed at Catalina.
Getting out changes the target to CJ at 1295472. Later orders such as
1288042 request an aim point five units behind Catalina at rate 50.
In the supplied PC script10.cpp at 877–919 a task already aimed at the
same ped keeps its current parameters. A separate accuracy change still
takes effect. The [gunner](gameplay-audit/passenger-and-escort.md#seated-gunners-during-the-tanker-pursuit)
still uses the ordinary shot, occupant and vehicle damage paths.
A separate run starting at the station reached (209, −634) with both
occupants alive and the trailer linked. Weapon 28 had reduced the trailer
to 248 health. The tanker burned before the depot.

In another station run the gunner started with accuracy 40, frequency
100 and a zero offset. At 66.466 seconds accuracy dropped to 20 while
the target, offset and frequency stayed unchanged. Shot 111 reached
Catalina's head (piece 9) at 105.383 seconds near (142, −681).
The game still had the trailer attached with 268 health. The previous
scene disables critical hits at 1208786, but CAT3 replaces Catalina at
1280003 or 1280034. The [seated branch](NPC_CRITICAL_HEADS.md#reference-and-execution)
allows fatal head hits on that new actor.

## The passenger slot after First Date

In a 28-pass campaign replay CJ left the cab, returned and found
the passenger door occupied. At 719.316 seconds CAT3's Catalina had
12 health and stood 0.81 metres from the door in the road plane.
Seat zero already held handle 1039, a street follower with model
`cat`. The two records belong to separate actors.

First Date adds its actor to the group at 1208816 and finishes
at 1212442. PC `script5.cpp`, `CleanUpThisPed`, removes a mission
follower unless the script keeps tasks. The browser discarded the
handle before the next group update could clear the body's follow
flag. The old actor could then reboard through the street roster.

[Cleanup tests](../../tests/gang-visibility.test.ts) check both task
policies and reuse of the first group slot. A [browser regression](../../tests/browser/script-group-follow.spec.ts)
checks that an actor released on foot remains in the population but
cannot board as a street recruit. The campaign replay checks the
street roster immediately after CAT3 takes over.

## Road delivery from the station

The [touch replay](../../scripts/research/tanker-touch.mjs) also has a
longer route. It reads mission vehicles and the delivery result. Movement,
boarding, steering and pedals all go through the touch controls.

```sh
node scripts/research/first-date-touch.mjs 5173 "$root/after-badlands.json" "$root/delivery" --deliver
```

A station-only trial loaded the 28-pass slot, placed CJ on the forecourt
and launched block 43 directly. From that point CJ boarded, reversed
onto the hitch and stepped out after the scene. While CJ waited east of
the truck, the pursuing car crashed near the pumps at (656, −575).
Its health fell from 928 to zero at 97.750 seconds. CJ and Catalina
reboarded the cab. The tanker still had 890 health. CJ drove out on the
east side, west through the countryside and south to the depot. The
script took control near (−48.39, −1139.36) with both occupants alive
and both halves of the link intact. Control returned at 250.283 seconds
with 29 passes, CAT_3, zero wanted stars, 98.6 health and $6,326.

This trial did not save an automatic checkpoint. Direct mission launch
can miss the active mission flag at SCRIPT_NAME. The
[mobile save gate](../../src/engine/androidMissionAutosave.ts) reads the
flag there. The longer replay checks the campaign handoff separately.
It also checks the depot sprite, TRUCKS thread and the first job counter.
The pursuer can survive and catch up, so delivery remains sensitive to
traffic and shooting.

The optional `--direct` switch with `--deliver` keeps both occupants in
the cab. On the route that stops at the station, the pursuing car can
hit a fuel pump. CObject::Explode (Android 0x53c270–29c) assigns the
blast to the player, including in a chain. In one campaign replay the
pursuer reached zero health at 712.700 seconds. The wanted level rose
to one and police arrested CJ before Catalina boarded. In another the
gunner survived and shot at CJ on foot.

With `--deliver --defend`, the replay uses the weapon selector and
touch aim to fire at the pursuing car on foot with the 41 SMG rounds
already in the save. The test reads the fuel cap position to guide aim.
In one station trial the car caught fire beside the truck and the blast
killed CJ. A run from Angel Pine lost Catalina during the firefight.
A separate run without this switch timed out waiting for her to reboard.
The [successful drive](#from-the-badlands-save-to-flint) used the same controls.

The `--short-wait` switch limits the pause on foot to 17 seconds. In
one station trial both occupants boarded but the pursuer caught up.
An Angel Pine run showed another risk even before the hookup. The cab
moved during the opening scene. CJ reached the passenger side just
as Catalina boarded, pulled her out and shuffled to the driver's seat.
The script removes her from the group at 1283395. Attempts to reboard
left her standing outside. The touch replay now approaches within
1.7 units of the driver's door and proceeds to the hitch. The mission
checks for an absent passenger at 1286085 and seats her at 1286150.
The replay still requires her to be aboard at stage four.

### Autosave at the campaign handoff

The third robbery branch in MAIN writes 1 to global byte 1636 at
65688, then launches mission 43 at 65695. CAT3 names itself at
1279780. Starting mission 43 directly skips the initial write. The
later write at 1281232 occurs after the mobile save gate samples the
flag. The [two launcher tests](../../tests/android-mission-autosave.test.ts)
run those script instructions and the flag clear at 1297185. Only
the MAIN path requests an autosave at 004E. These checks isolate
the request from checkpoint serialization and loading.

A separate start at the station used the shorter wait. The pursuer
was destroyed at the pumps. Catalina boarded, the rig reached Flint
and CJ received $5,000. The script recorded 29 passes and one TRUCKS
thread. The direct launch produced no CAT3 autosave. A drive from
the Angel Pine disc reached the same hitch but timed out after CJ
reboarded, with Catalina alive and still outside.

After the passenger door change, both returned to the truck in a
campaign run from Angel Pine. The rig left Dillimore at 715.350
seconds. The pursuing Sabre survived and its gunner reduced the
trailer to 220 health near (−46, −827). MAIN 1295583 checks whether
the trailer is dead and 1295597 prints CAT3_07. The message appeared
at 837.200 seconds. This confirms reboarding under pursuit. The run ended before the pass.

Another wait on foot ended with CAT3_08. The pursuing Sabre struck
the cab from the side while the trailer stayed almost stationary.
The forward-axis dot product fell from −0.150 to −0.294 over the last
300 ms of recorded contact. The last sample still showed a link.
The failure message appeared 100 ms later. PC `vehicle.cpp` line 6094
breaks the link below −0.3, consistent with the turn. The samples
do not identify the exact frame or exclude another break condition.

### From the Badlands save to Flint

Use the 28-pass disc save from the [Badlands drive](gameplay-audit/angel-pine.md#badlands-from-the-green-sabre-disc-save).
This Chromium replay reads live positions to steer and aim with synthetic
touch input. It starts at Angel Pine and enters CAT3 through MAIN. No
travel, damage, ammunition or mission progress was staged on this leg.

```sh
node scripts/research/first-date-touch.mjs 5173 "$root/after-badlands.json" "$root/flint" --deliver --defend
node scripts/research/trucking-touch.mjs 5173 "$root/flint/tanker-autosave.json" "$root/depot" --check-save
```

CJ answered Sweet’s call 24 in Dillimore. First Date began at 563.150 seconds. After hitching the trailer in
Dillimore, CJ left the cab and fired at the Sabre's fuel cap from the
side. The Sabre reached zero health. The SMG had 24 rounds left of
the original 41. Catalina survived with 56 health. Both reboarded.

All 202 samples from 719.266 to 826.016 seconds showed the trailer
attached. Cab health fell from 998 to 340 and trailer health from
1,050 to 1,043. The wanted star cleared before Flint. The delivery
scene began at 826.150 seconds. The $5,000 payment brought cash to
$6,326. The game recorded CAT_3 as pass 29, progress 29, a completed
tanker job and one TRUCKS thread. Resume loaded the automatic slot
at (−86.345, −1127.094, 0.103). CJ walked to the depot contact and
started TRUCK with the same cash and no wanted stars.

The first job went to the yard at (95.87, −154.36). The on-time
payment brought cash to $7,326. Only the return to the Angel Pine
disc used staged travel. Reload restored 29 passes, progress 29,
one delivery and $1,000 in trucking earnings. Global 5648 still held
24 but the completion flag at 5436 was already set. The next call
was 15 from The Truth. A save that reached CAT3 before Sweet rang
can instead receive both calls after the robbery.

## First trucking delivery

The [depot replay](../../scripts/research/trucking-touch.mjs) takes a
29-pass CAT_3 checkpoint. To repeat the assisted setup, supply the
First choice reload disc from the campaign test. The browser moves CJ
to a point 2.4 m west of the contact. Walking into it starts TRUCK
through the TRUCKS thread. Boarding, acceleration, braking and steering
use touch input. The optional save check moves CJ back near the disc
after the payout and loads slot 2 through the menu.

```sh
node scripts/research/trucking-touch.mjs 5173 "$root/First choice reload.json" "$root/trucking" --stage --check-save
```

The PC script attaches the trailer at 2776507. For job one, 2778368–8479
chooses one of four destinations. At 2770003–0087 either the cab or the
trailer can enter the 8 m box, but the link must still be intact and CJ
must be driving. Both vehicles have to stop before the script orders
CJ out. A late delivery halves the fee at 2775589. The job counter at
byte 32636 advances at 2784773 and stats 161 and 162 at 2784923–4930.
The single progress award is for the eighth delivery.

The first complete road run took a 514 and 584 to (95.87, −154.36).
The wall north of the marker blocks a direct approach. The truck went
east through town and entered from the other side. At 167.600 seconds
control returned on foot. The $500 late payment brought cash to $5,500.
The game recorded one delivery and $500 in earnings. Both story counters
stayed at 29.

Two faster deliveries reached the same yard before the 11:15 deadline.
The first took control of the truck at the marker at 155.100 seconds
and returned control to CJ at 156.133 seconds. On the second, the payout
was complete at 151.583 seconds. After the staged trip back to Angel Pine,
a save to slot 2 and reload restored $6,000 in cash, one job, $1,000
in earnings, both story counters at 29 and one TRUCKS thread. The other
three first-job destinations need road runs.

## Fragile cargo

Start with the slot saved after the on-time first job.

```sh
node scripts/research/trucking-touch.mjs 5173 "$root/after-truck.json" "$root/fragile" --stage --check-save
```

The second job selects type 2 at PC MAIN 2776517–6659 and one of two
yards at 2778554–8674. The script assigns both vehicles a damage allowance
of 500 plus a reserve of 250 (2774069–4160). At 2775310–5455 it takes
the lower integer health, assigns it to both vehicles and calculates
the percentage above the reserve. The script drops the fraction before
applying the percentage to the fee at 2775750–5830. The
[checkpoint test](../../tests/side-job-checkpoint.test.ts) damages each
vehicle in turn. With 649.99 health the script uses 649, credits 79%
of $1,500 and restores $2,185 in total earnings after saving.

In the touch replay both the 514 and 584 started at 750. After the staged
approach to the contact, CJ boarded and drove to (1338.29, 348.90, 18.41)
with touch controls. The first route missed a turn at the depot exit.
Moving the steering point west to (−87.5, −1107) let the trailer clear
the turn. On arrival at 281.983 seconds both vehicles had 748 health.
The script credited 99%, or $1,485, at 282.983 seconds. After staged
travel back to Angel Pine, slot 2 restored $7,485 in cash, two jobs,
$2,485 in trucking earnings, one TRUCKS thread and both story counters
at 29. The other yard at (1403.83, 399.43) still needs a road run.

## Third delivery under pursuit

Use the disc slot from the fragile cargo run.

```sh
node scripts/research/trucking-touch.mjs 5173 "$root/after-truck.json" "$root/third" --stage --check-save
```

PC MAIN 2776673, 2777350 and 2778191 select Los Santos, mode 4 and
one of four yards at 2779408–9619. The $1,000 base plus $1,000 for
mode 4 gives $2,000. At 2770311–0471 the trailer must be inside the
40-unit box and outside the 20-unit box around (−76.1692, −1128.963,
0.0781). This starts the three-star pursuit. At 2775888–5951 a lower
level returns to three and a higher level survives. The
[checkpoint test](../../tests/side-job-checkpoint.test.ts) checks
both cases, the trailer trigger, the payment and the separate clearing
of the wanted level at 2784940.

The first truck lost its trailer beside a police SUV at 38.733 seconds.
The next trip held the accelerator through the straight sections.
The trailer was at (−95.98, −1134.36) with zero stars at 18.316 seconds.
At 19.016 it was at (−101.27, −1140.52) with three. The truck followed
the coast through Los Santos to (2112.66, −2070.38, 12.55).
At 293.583 seconds the cab and trailer were still attached with 350
health each. One second later the full $2,000 had been paid and the
stars had cleared. The staged return to Angel Pine and slot 2 reload
restored $9,485 in cash, three jobs, $4,485 in earnings, zero stars and
both story counts at 29. The other three yards need complete drives.
This run preceded the patrol road rejoin and lane changes.

## Fourth delivery to Angel Pine

Use the slot saved after the third delivery.

```sh
node scripts/research/trucking-touch.mjs 5173 "$root/third/after-truck.json" "$root/fourth" --stage --check-save
```

MAIN 2776687 and 2777308 select area 4 and timed mode 2. The three
yards at 2779651–9825 are at (−1888.62, −1711.84), (−2117.23, −2380.51)
and (−1545.44, −2747.03). The route planner reads a separate copy of
the installed road graph. The first trip stopped under a bridge at
(−162, −1493). The second used the south exit and the coast road,
clearing the hairpin near (−798, −2463). The only staged travel was
to the contact and from the yard to the disc.

The rig reached the second yard at 413.883 seconds with both halves
at 996 health. At 414.950 the first late payment of $1,500 brought
cash to $10,985. Reloading slot 2 restored four deliveries, $5,985
earned and both story counters at 29.

The clock on the HUD is a deadline. The script compares elapsed
milliseconds in local 47 with local 81. At 2774349–4751 the first
interval is 140 times the truncated planar distance in local 93.
The next two are 84 times that distance and the last is 120,000 ms.
At 2775465–5692 equality holds the current fee. Each missed deadline
halves the fee until the last miss fails the job. The
[packaged script tests](../../tests/side-job-checkpoint.test.ts)
check all three reductions and failure. They also check the
progression gates at 2768533–8573 and 2768666–8706. After four
deliveries stat 181 must reach one for the next job. After six
it must reach two. These checks leave the saved city access intact.

A second drive from the same three-job slot kept the accelerator down
below 16 m/s on stretches where the next 40 metres stayed within 20
degrees of the cab heading. The last moving sample recorded 343,000 ms
against a 358,960 ms deadline. The handoff extended the deadline by
15 seconds (MAIN 2770101). The truck entered the yard at 343.216
seconds with 998 health for both halves. At 344.250 seconds the full
$3,000 was paid. Slot 2 restored $12,485 cash and $7,485 in trucking
earnings, with both story counters at 29.

## Fifth delivery to San Fierro

Use the slot saved after the fourth delivery with city access one.

```sh
node scripts/research/trucking-touch.mjs PORT after-truck.json OUTPUT --stage --check-save
```

MAIN 2776517, 2777180 and 2777625 select region 5, fragile cargo
mode 3 and a $4,000 fee. Both halves start at 500 health and have
a 250-point damage allowance. The [script test](../../tests/side-job-checkpoint.test.ts)
uses 498.9 trailer health and checks that truncating health and then
condition yields 99% and $3,960. The saved totals carry into the
sixth job, which draws region 4 or 5.

The [touch replay](../../scripts/research/trucking-touch.mjs) reads a
second copy of the installed road network to plan the drive. It stages
travel to the contact and back to the Angel Pine save disc. The driver
boards the cab, clears the depot wall, slows at the turn near (−299,
−871) and takes the road past Easter Bay Airport. This route exposed
the [support contact crash](#trailer-contact-at-full-reach).

After the fix the truck reached (−1650.93, 437.57) at 306.500 seconds
with 488 health on both halves. The script paid 95% of the fee at
307.533 seconds. Reloading slot 2 restored five deliveries, $11,285
in earnings, $16,285 cash and both story counters at 29. The other
three San Fierro yards still need road checks.

## Sixth dispatch and trailer recovery

MAIN 2776715–6739 draws region 4 or 5. The sixth load uses mode 4
and pays $5,000 in either region. The fee includes an extra $1,000
at 2778025. The trailer starts the three-star pursuit when it leaves
the inner 20-unit box while inside the outer 40-unit box.

The [script test](../../tests/side-job-checkpoint.test.ts) checks
the shared 60-second countdown for leaving the cab or losing the
trailer. MAIN 2773937–4067 advances it only after the next deadline.
Both the driver and the link must return. Zero still allows recovery,
and the next decrement fails the job. The replay now pauses its route
to pull clear, wait for the support legs and back onto the hitch. See
[the depot recovery](#recovering-a-detached-trailer).

Use the five-delivery slot and the same command as for the fifth
delivery. The optional `--blueberry` route crosses the bridge to the
north. In two attempts there the police helicopter held its aim long
enough to set the rig on fire. The successful drive used the shorter
hillside road, keeping the throttle open below 10 m/s on the climb.
The replay stages travel to the depot contact and back to the disc.

The rig reached (−1559.50, −445.12) at 280.683 seconds with both
halves at 866 health and three stars. The timer had moved to its
second interval, but this load still paid $5,000. At 281.683 seconds
the wanted level was zero. Reloading slot 2 restored six deliveries,
$16,285 earned, $21,285 cash and both story counters at 29. A return
to the contact at city access one displayed TRK_H17 and left all
four counters, money and city access unchanged.

## Northern dispatches

The [packaged script tests](../../tests/side-job-checkpoint.test.ts)
cover the seventh job's timed fragile cargo. It draws region 6 or 7,
starts at $7,000 and applies the timer reduction before the cargo
percentage. A first late interval and 625 health pay $2,625.
The eighth uses region 8, mode 6 and $10,000. The pursuit maintains
a minimum of four stars without reducing a five-star chase.

For an isolated road test, use the 60-pass DESERT4 slot with city
access two and no deliveries. The harness copies the six-job count,
stat 161 and stat 162 into the running test session. Both source
files stay intact. The cash balance and story counters are those
of the later slot.

```sh
node scripts/research/trucking-touch.mjs PORT loop.json OUTPUT --stage --jobs-from after-truck.json --check-save
```

The seventh touch drive approached the fenced yard from the east.
The direct line from the road node at (334.4, 1355.4) hit the fence.
The second route went through the opening near (288, 1409) and
reached the marker at (274.27, 1382.78) after 273.066 seconds of game
time. Both halves had 747 health. Truncating 497 / 500 to 99 percent
paid $6,930. Reloading slot 2 restored $102,422 cash, seven jobs,
$23,215 trucking earnings and the original 60 and 59 story counters.

## Eighth delivery and depot handoff

The [replay](../../scripts/research/trucking-touch.mjs) uses the disc
slot from the seventh delivery. The following command verifies departure,
arrival, payment and a fresh save. It stages travel between the two
ends of the route and the return to Angel Pine.

```sh
node scripts/research/trucking-touch.mjs PORT after-truck.json OUTPUT --stage --stage-arrival --check-save
```

The first direct placement at Las Venturas missed all four stars.
MAIN 2770345–2770471 checks local 75, the trailer. The trailer must
be inside the 40-unit box around the depot and outside the 20-unit
box. [Script tests](../../tests/side-job-checkpoint.test.ts) cover a
miss followed by a crossing. The replay now leaves Flint under touch
control and requires four stars before moving the still-attached pair.

The approach from (2549, 1646) reached the marker at (2596.52, 1738.58)
with the cab and tanker at 998 health. TRUCK paid $10,000, cleared the
wanted level and ran the depot scene. The disc reload restored $112,422,
61 missions passed, 60 progress points, eight deliveries and $33,215
earned from trucking. The active Flint pickup at (−82.25, −1135.5, 0.5)
retained its $2,000 rate and $2,000 limit. The last story mission
remained DESERT4.

## Continuous eighth drive by the coast

```sh
node scripts/research/trucking-touch.mjs PORT after-truck.json OUTPUT --stage --coast --check-save
```

Use the seventh delivery slot above. The harness places CJ near the
Flint contact and later returns him to the Angel Pine disc. Between
those steps the automatic touch driver follows the beach road, turns
north through Los Santos and enters Las Venturas on the divided road.
It reads live positions, rounds the turns before the centre of each
junction and varies speed along the straights. Police can force the
trailer past its hitch limit. A previous drive reached the junction
near (2066, 834) and lost the trailer there.

On the completed drive, `positions.jsonl` recorded 632 positions from
13.183 to 459.733 game seconds. Summing the 3D distances between samples
gives 6,535.48 m. The largest step was 16.98 m and the longest interval
was 800 ms. The trailer was attached in every sample. All 622 samples
after the departure flag showed four stars. The rig reached
(2595.55, 1735.03) at 460.4 seconds with 290 health on both vehicles.
The $10,000 payout, depot scene, wanted reset and new disc reload
reproduced the figures above. The alternate inland route, recovery
during pursuit and an eight-job run from a single new game remain open.

## Recovering a detached trailer

PC `Vehicles/Trailer.cpp` lines 194–243 clear the static-frame counter
as the supports extend. The parked-vehicle check could put the trailer
to sleep while its nose was on the road. With the cab five metres ahead,
the hitch started at Z 1.513 and fell to −0.147. It was still there
when the 60-second countdown reached zero. Reversing immediately pushed
the trailer back with a gap of about 2.1 m.

[WorldCar](../../src/simulation/WorldCar.ts) now keeps the body active
until full extension. The [regression test](../../tests/trailer-detachment.test.ts)
starts with a sleeping PETROTR, measures the hitch after deployment
and checks that the settled trailer can sleep again.

Use the seventh-delivery disc from the northern dispatch check.

```sh
node scripts/research/trucking-touch.mjs 5173 "$root/job7/after-truck.json" "$root/rehitch" --stage --stage-unhook --stage-arrival --check-save
```

The replay detaches the trailer and moves only the cab five metres
forward before departure. Touch input pulls ahead to leave room.
At 23.883 seconds the hitch reached Z 1.336, and CJ reversed across
the 8.34 m gap. The game's tow scan reconnected the pair at 27.383
seconds. The countdown had reached 46. Locals 105 and 84 both cleared,
the gap closed to less than 1 mm and both vehicles retained 1,000 health.
The replay logs both tow points, inputs and the countdown in
`recovery.jsonl`. The four-star departure and final junction ran under
touch control, with the middle of the trip staged. The $10,000 payout
and disc reload restored $112,422, eight deliveries and the $2,000
Flint asset. A disconnect under live pursuit can still leave the cab
at too sharp an angle or with insufficient space.

## Flint depot income in older saves

INITIAL 200532 sets the rate and cap to $2,000 each. The eighth
delivery increments the mission and progress counters at 2784857
and 2784859, sets the guard at byte 5968 and starts the cutscene
through local 114. Only that cutscene creates the income pickup
at 2770845 and stores its handle at byte 7732.

Older compact slots could keep the pickup while losing the guard
and route count. [Progression](../../src/simulation/Progression.ts)
now restores the guard and a minimum route count of eight when
rebinding this site. A higher count survives. The pickup cannot tell
us the exact earnings or lifetime delivery total, so stats 161 and
162 retain their saved values.
The [browser check](../../tests/browser/angel-pine-checkpoint.spec.ts)
loads an older compact fixture, saves at the Angel Pine disc and
reloads it. Chromium and WebKit each found one pickup, the rebound
handle, the guard and the original story counters.

## Collecting Flint income

Use the eighth job's disc slot from the run above. The replay stages
travel between Angel Pine and the depot, approaches the dollar marker
on foot from five metres west, and uses the save menu and slot 2.
It checks both the cash balance and the live pickup value, including
the exact amount written back to the new save.

```sh
node scripts/research/flint-income-touch.mjs PORT after-truck.json OUTPUT
```

The coastal drive left $19.11945 at the depot. Both visits from that
slot paid $19 on the first collection, cleared the pickup balance and
saved $112,441 cash. The business earned $1.38889 in one run and
$0.55556 in the other before the next save. Each reload preserved the
new balance. Returning to the pickup left both amounts untouched.
The depot retained its guard, eight jobs and $33,215 in delivery fees.

The [threshold test](../../tests/browser/asset-revenue-save.spec.ts)
starts just west of the marker with $9.99. In Chromium and WebKit a
visit at that value paid nothing. Moving beyond ten metres let the site
earn more. The next visit paid all whole dollars and cleared the balance.
Reloading near the pickup prevented another payment.
