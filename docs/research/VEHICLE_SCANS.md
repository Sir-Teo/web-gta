# Vehicle and pedestrian scans

This comparison uses the supplied Android 2.11.311 ARM64 `libGame.so` and the
mission scripts in the APK and browser build. The checks below run in Chromium.
The Android addresses describe static observations.

## Which vehicle wins a tie

A pedestrian waits between scans for 16 AI calls. The first call and calls
18, 35 and so on refresh the nearest 16 references. A vehicle exactly on the
3D sense boundary is excluded. Equal distances retain encounter order, even
at the last slot. Deleting a vehicle clears its slot until the next refresh.
Moving it preserves its identity and consumers can check its current position.

- `CEntityScanner` at `0x5aa00c–660` visits the search rectangle in ascending
  native Y, then X. It clips each axis to sectors 0 through 119 and uses the
  16 by 16 repeat grid. A vehicle spanning several sectors contributes once.
- `CPhysical::GetBoundRect` at `0x4a0964` transforms the collision sphere.
  The sphere determines sector membership. The distance test uses the vehicle
  origin. Native arithmetic squares Y first, then adds X² and Z² with two
  fused multiply-adds. `EnterAnyCarAsDriver` uses that order for its live
  comparison at `0x63ea88–a4`.
- Add and teleport put a vehicle at the head of its lists. The ordinary
  collision pass walks the moving list newest first and reinserts each
  vehicle at the head of its sectors (`0x4ccf2c`). This reverses the initial
  order even when the vehicles are stationary or frozen. On-rail trains
  reinsert during control at `0x6d551c`. The dedicated train-position
  command only sets the new track position.
- `CVehicleScanner` at `0x5aa6a4–734` keeps scanning seated mission actors,
  including CJ. Other seated observers keep the previous vehicle list.

[The two-bus test](../../tests/browser/vehicle-scan-order.spec.ts) checks
opposite sides of a sector boundary, same-sector teleports, the next physics
pass, deletion and the live [boarding checks](SCRIPT_ATTRACTOR_QUERY.md).
[Train tests](../../tests/train-parked-car.test.ts) cover a predicted nose
and a parked car's collision radius on a 50-metre sector edge.

## Which pedestrian wins a tie

The Android pedestrian list starts eight bytes into each repeat sector.
`CPedScanner` selects it via class 1 at `0x5aa76c` and `0x5aa220`.
Both pedestrian collision models have a one-metre sphere at the origin
(`0x55c360–378`, `0x55c5e0–5f8`). A person near an edge can belong to
several sectors. The first visit determines their place among ties.

In the [Grove Street check](../../tests/browser/ped-scan-order.spec.ts)
two pedestrians stand 14 metres east and west of CJ. The western pedestrian
comes first because the search visits the lower X sector first. The same
pair then stands six metres either side of CJ within one sector. A teleport
puts the last person moved first. On the next collision pass, the person
who joined that moving list earlier takes priority. This also holds when
CJ is one of the targets and everyone is frozen.

- `CPed::Teleport` removes the pedestrian at `0x5903cc` and adds them
  again at `0x590420`. The explicit warp out of a vehicle uses this path
  (`0x41cc00`). Keeping the seat position on exit restores coordinates
  directly (`0x44904c–78`). Ordinary boarding preserves moving-list order.
- A living observer keeps scanning while seated. The walking and driving
  tasks read the same 16 references. A seated passenger occupies a place
  even when a walking task cannot act on them. If that passenger gets out
  before the next scan, the same slot resolves to the pedestrian on foot.
  Deletion leaves a hole. A failed model replacement releases its held
  reference, while a superseding replacement can still claim it.

[Passenger targeting](../../tests/browser/rider-sector-order.spec.ts)
checks the rival selected for a drive-by. [Seat transitions](../../tests/browser/ped-scan-seats.spec.ts)
check the observer and the observed person separately, including an observer
who starts in a vehicle. [Recruit boarding](../../tests/browser/recruit-scan-transfer.spec.ts)
checks that a follower retains one reference when joining CJ and leaving the car.
[Driver queries](../../tests/browser/script-car-queries.spec.ts) expose an
existing traffic or patrol driver to the same scan. The tests follow a
parking exit, a patrol officer returning to the wheel and a driver removed
while the walker model loads. If traffic removes the driver but keeps the
vehicle, a second query in the same tick returns an empty seat.
[Index tests](../../tests/ped-scan-index.test.ts) cover edge overlap, duplicate
suppression, ordinary movement and replacement in a different sector.

The closest-pedestrian getter returns a registered copy of slot zero
(`0x5aa650–660`, `0x5aa78c`). Deleting that person leaves no closest
pedestrian until the next scan. A [wanderer](../../tests/browser/ped-scan-closest.spec.ts)
within three metres of the next path point checks that person's live XY
position, even while they ride. A distance strictly below two metres blocks
the point. Otherwise the wanderer checks the closest vehicle against its
collision radius plus one metre (`0x66d988–da94`). The same first
pedestrian can attract a [seated glance](SCRIPT_ATTRACTOR_QUERY.md).

## Ambient occupants

Ordinary traffic adds the driver and passengers before the first script query. In the
supplied Android build, `GenerateOneRandomCar` adds the car at `0x3ca328`.
`SetUpDriver` and `SetupPassenger` both reach `AddPedInCar`. Its call to
`AddPed` at `0x5c44c0` puts the person in the world before direct seating
at `0x5c44f0`. The fire engine requests passenger index 0 and the ambulance
requests index 1 (`0x3c7234`, `0x3c70ec`).

The browser adds each actual occupant to the pedestrian grid. Reading a
seat for scanning leaves the mission handle unassigned. A later driver or
passenger query uses that same reference. [Cars and motorcycles](../../tests/browser/ambient-driver-scan.spec.ts),
[patrols](../../tests/browser/ambient-crew-scan.spec.ts) and
[emergency crews](../../tests/browser/ambient-emergency-scan.spec.ts)
exercise these paths. [Motorcyclists](../../tests/browser/ambient-motorcyclist-exit.spec.ts)
carry their health and armour through a dismount. The
[gang crew test](../../tests/browser/ambient-gang-scan.spec.ts) also checks
who gets credit for hitting CJ before and after the shooter gets out.
The [escape check](../../tests/browser/traffic-driver-reactions.spec.ts)
follows the same pedestrian from the street into a vacant driver's seat
and back out. Their previous weapon hit and attacker survive both changes.

The acquaintance check reads the cached pointers directly (`0x5b08d8–f8`,
`0x5ac34c`). The response passes the chosen person to the drive-by task,
which registers the reference (`0x4f9b94–a8`, `0x61e928–50`). In the
[targeting check](../../tests/browser/ambient-rider-threat.spec.ts), the
passenger sees the seat origin, aims at the rendered spine and follows
the motorcyclist onto the street. The same task survives the model load.
An [attached gunner](../../tests/browser/ambient-mounted-threat.spec.ts)
loses the driver outside the turret arc even while the scanner retains the
driver, then reacquires the target when the car moves back into range.

## Sense ranges

The intelligence constructor sets hearing and sight to 15 metres or 40 for
gang types 7 through 16. `SetCharCreatedBy(2)` overwrites both with 30 metres
(`0x5879f4–a20`, constant `0x268cc4`). This includes CJ during player setup,
script actors, interior residents and gang-war waves. A later
`SET_SENSE_RANGE` writes both values. The special handle −1 updates current
mission-created actors, including CJ, and leaves future defaults alone
(`0x42cf2c–30`, `0x42d968–bc`). Changes take effect on the next scan.
[Command tests](../../tests/scm-sense-range.test.ts) cover ownership changes
and the case where a model is still loading.

## Riding in a group

The [passenger scan](../../tests/browser/rider-scan-order.spec.ts) reads the
16 cached pedestrian references in order. Live visibility uses the observer's
seat or attachment origin and the target's current raised or ducking point
(`0x5b08d8–f8`, `0x5ac330–654`, `0x59d084–184`). A personal response uses
the greater of weapon target range and sense range plus five. OG Loc has a
scripted 80-metre override after boarding in both SMOKE1 (APK offset 914042)
and TWAR7 (browser offset 854990). This gives him an 85-metre abort range.

A group response uses 60 metres. After discovery the allocator pairs the
nearest available members of the two groups, including enemies outside the
scout's cached list. It excludes CJ on the responding side. Drivers take part
in pairing and then skip shooting. Unmatched members use the living enemy
leader or first living follower (`0x60b20c–65c`, `0x60bd04`).
[The group test](../../tests/browser/group-drive-targets.spec.ts) places
the second opponent outside both passengers' sense ranges.

When the player's group responds to an attack, assignments persist between
event scans. The first dispatch starts a five-second timer. Replacing a
member in the responding group forces another assignment while keeping
the original deadline (`0x5a1a68–1ba4`, `0x60bbc8–bc4c`).

## Ordinary passenger generation

Android's ordinary traffic branch requests zero to 99 passengers at
`0x3ca6b0`. The vehicle's capacity bounds the count. Each available place
adds one on a draw strictly below 0.125. A van caps the total at one after
the draws. Setup then tries the passenger indices in order (`0x3cc66c–738`).
Stretch, Taxi and Cabbie skip an empty front seat. Duplicate models can
also cause a passenger to be removed (`0x6dc1d4–354`). A skipped attempt
does not add another draw. Two other generation paths request a minimum
of one, so the zero minimum applies only to the ordinary branch here.

The [passenger selection tests](../../tests/native-traffic-passengers.test.ts)
cover float rounding, the model duplicate rules and gang fallbacks.
[Special traffic cases](../../tests/browser/traffic-special-passengers.spec.ts)
show the result of controlled rolls on real vehicles. Three successful
rolls put two passengers in a Taxi, one in a Pony and three in a
Families Greenwood. With a single successful roll the Taxi remains empty.

## Queries and handoffs

A [fresh car](../../tests/browser/traffic-passengers.spec.ts) reserves
each installed seat before a script requests any handles. Opcode 0431
checks capacity before reading a slot. Opcode 0432 reads the slot directly.
Index −1 names the driver in both cases (ARM64 `0x424ee4–f50`). The browser
rejects lower indices. [Police, medics, firefighters and gang crews](../../tests/browser/traffic-passenger-crews.spec.ts)
use the same queries. A reservation by itself contributes no passenger.

When someone leaves, the walking body inherits the seated identity,
vitals and damage history. [Carjackings](../../tests/browser/traffic-jacking.spec.ts),
[motorcycle dismounts](../../tests/browser/traffic-pillion.spec.ts) and
[damage and evacuation](../../tests/browser/traffic-passenger-events.spec.ts)
exercise both named and unqueried riders. The [disposal check](../../tests/browser/traffic-passenger-disposal.spec.ts)
follows model references and scan slots across area clears and distance culling.

## Buses and coaches

Bus 431 and Coach 437 call unindexed `AddPassenger` at `0x6465a4`.
After a rejected model, the next successful attempt uses the first
vacant seat. In the [duplicate-model case](../../tests/browser/traffic-special-passengers.spec.ts),
both buses fill seat zero and a Landstalker fills seat one. The test
stages the bus and its driver on Grove Street because the traffic
generator requires two lanes in the direction of travel for either bus.

The seated render flag hides passengers of both models and the Coach
driver. The Bus driver remains visible (`0x646630`, `0x646e88`).
[All eight seats](../../tests/browser/bus-occupant-visibility.spec.ts) keep
their bone transforms and hit spheres, including the five extra seats
that share the front passenger dummy. Exit animations remain visible.

For animation groups 15 and 16, `ComputeTargetDoorToExit` selects the
front-right door for every passenger and the front-left for the driver
(`0x64e290–bc`). A [stopped bus](../../tests/browser/bus-passenger-exits.spec.ts)
can let the driver and one passenger leave together. A second passenger
keeps their original seat while the first uses the door. The waiting task
checks both entry and exit flags before it starts (`0x645da0`).

## Blocked doors and moving exits

On a stopped car, the door used by the animation can change without
changing the occupant's seat. The ARM64 leave task at `0x63a064` tests
the requested door. If the path is blocked it checks the opposite
seat on the same row and the entry flag for that door. The opposite
door must have clearance too. Models with `FORCE_DOOR_CHECK` require
the corresponding vehicle node. The [sedan tests](../../tests/browser/blocked-car-exit.spec.ts)
cover all four directions. A [bus or coach passenger](../../tests/browser/blocked-bus-exit.spec.ts)
can use the left front door if the driver is absent. The rider's
handle, health, scanner identity and seat index stay with that rider.

[Clearance](../../src/simulation/nativeCarExit.ts) follows the seat-to-door
line, a 0.35 m sphere, overhead clearance and a downward support check
(`0x64cb7c`). An overturned car raises both probes by half a metre.
The exit task chooses the side before choosing a crawl animation.
When neither door works the task skips the normal animation and
tries a sequence of positions around the body, roof and nearby path
nodes (`0x63a590`, `0x587eb4–0x588794`). A separate check at set-out
handles an [obstruction added during an exit](../../tests/browser/blocked-player-exit.spec.ts).
The browser serializes passengers who pick the same fallback door.
When a walker remains there, the next rider tries adjacent pavement
first. These two safeguards keep browser actors from overlapping.

A [moving bus](../../tests/browser/moving-bus-exits.spec.ts) can receive
simultaneous leave orders. A sensible driver keeps braking during
the wait (`0x645be0–0x645c88`). Canceling the order releases the
traffic controller. A passenger waiting for a stop leaves the
driver's cruise target alone. Immediate moving exits follow the
original door into the rollout, then check placement (`0x63a2d8`,
`0x647948`). The rider inherits velocity after collision correction.
A recruit already leaving keeps the seat during both the departure
delay and the [walking model load](../../tests/browser/seated-group-cleanup.spec.ts).

[Scripted traffic exits](../../tests/browser/moving-bus-exits.spec.ts)
return a task handle to the order that started the animation. An
ordinary task clear during a get-out or jump lets the animation finish
and discards any queued follow-up. An immediate clear closes the
selected door and releases the seat. An order watching a population
exit can stop watching without canceling the underlying animation.
[Emergency drivers](../../tests/browser/emergency-driver-exit.spec.ts)
report an existing medic or firefighter exit through the same query,
so a second order cannot start a duplicate animation.

## Passenger exit timing

The [player exit tests](../../tests/browser/player-passenger-clips.spec.ts)
check the rendered clip, seat pointer, door reservation, collision and
driver on every sampled frame. The selected door determines the
get-out and outside-close clips. At a stop, the passenger keeps the
original seat until the close finishes or the task skips the close
(`0x63a19c`, `0x63a174`). Aiming with controls enabled or moving can
skip the close. With controls disabled, a held aim button has no effect.

The [line-up](../../src/vehicle/nativeExitLineUp.ts) uses normalized
animation time to move outward and straighten the body. The handling
group's critical time controls the vertical blend separately. For the
standard group, the height holds through the first half of the clip.
The second half blends toward the ground in world space. The close
then holds a fixed point outside the car.

For a moving automobile, the jump pose stays at the original seat
until animation time exceeds 70 ms (`0x64791c–0x647948`). The on-foot
roll continues from that elapsed time. The [wall check](../../tests/browser/blocked-car-exit.spec.ts)
samples velocity at set-out, after placement correction and before the
next physics step.

The script queries `0448` and `0449` test the active task
(`0x425084–0x4250d4`). Driving and gang drive-by count as sitting.
[Weapon selection](STOWAWAY.md) follows the same exit phases.
A pending button press can still leave the driving task active.
Once leave-car starts, the rider can be waiting, getting out or closing
a door with both sitting queries false and the seat still occupied.
[Passenger warps](PASSENGER_WARPS.md) cover the converse case of a
rider aboard without a numbered seat.

## Closing a car door from outside

[Scripted and traffic occupants](../../tests/browser/npc-outside-close.spec.ts)
keep their original seat, identity and exit door until the close ends.
The outside animation uses the physical door's slot 29–32 at the
standing position. For instance, a bus driver gets out using the bus
clip and closes the door with `CAR_close_LHS`. A missing or already
closed door needs no animation. An unlocked flee order can leave it
open. This requires both the skip flag and lock state 1
(`0x63a19c–0x63a1e8`). An ordinary task clear lets the close finish.
An immediate clear closes the selected door and ends the reservation.

At the start of a close, `0x645138–0x645188` resets the vehicle's
sleep counter and adds 0.001 to each native component of its linear
and angular velocity. [WorldCar](../../src/simulation/WorldCar.ts)
applies that change once on an active dynamic body. A scripted
freeze, a recording and an unloaded vehicle retain their own motion.

[Police and emergency crews](../../tests/browser/crew-outside-close.spec.ts)
reserve the same physical door during GetOut and the outside close.
The patrol and medic tasks request a normal exit at `0x693398` and
`0x6587a4`. A fire response can request an open door. The same lock
check applies. [The crew controller](../../src/simulation/serviceCrewExit.ts)
keeps the model at the doorway while the close plays. A second
script order observes that exit and inherits the same pedestrian
handle, health and scanner reference.

## Motorcycle and quad exits

[The rider](../../tests/browser/bike-driver-exit-speed.spec.ts) and
[the player on the back seat](../../tests/browser/player-pillion-exits.spec.ts)
use the speed checks at `0x6dca3c` and `0x6dcb70`. One rejected
button press on a two-wheeler slows both velocity vectors by 10%
unless the rider is barred from jumping by a passenger. It leaves
no queued exit. A normal script order can wait for a safe speed.
Command `1570` skips that wait and uses the jump when stepping
off is impossible. The quad uses the automobile speed limits.

Ten of the fourteen models have a rear seat. At rest, the passenger
tries rear-left door 11 and then rear-right 9. The rear dummy and
the final root key of slot 10 supply the line-up. The clip comes
from slot 24 or 25, even on the NRG-500 where the left exit uses
`BIKEs_getoffRHS`. The two-wheel probe raises the line by 0.20 m
and the clearance sphere by 0.55 m above the exit point. The quad
uses the automobile probes. When both sides are blocked, the driver
can be placed outside immediately. The passenger waits until the
driver leaves, then checks for a safe position without restarting
the exit animation (`0x647e20–0x647e94`). Clearing a wall alone
does not end that wait.

During a jump, [BikeMount](../../src/simulation/BikeMount.ts) uses
the occupied saddle until animation time **exceeds** 350 ms.
At 60 Hz that is the 22nd tick. The rider inherits the current
vehicle velocity after placement correction, ignores contact with
the vehicle while clearing it, and finishes the same clip on foot
(`0x64784c–0x647a24`). Its root displacement is applied once.
[Physics tests](../../tests/bike-pillion-exit.test.ts) check the
leaned saddle, ground correction, inverted heading, late obstruction
and interruption. Clearing the task mid-exit keeps the aligned
position when it is clear. A warp uses its own destination.

[Scripted riders](../../tests/browser/script-bike-exits.spec.ts)
and [traffic riders borrowed by a script](../../tests/browser/borrowed-bike-exits.spec.ts)
have independent tasks for the two saddles. The traffic driver uses
the existing motorcyclist view. The driver's flags cover the two
front doors and the passenger's cover the rear pair
(`0x63a65c`, `0x26bbe0`). When JumpOut releases the seat, ordinary
entry waits for the last frame of slot 33. A forced warp can interrupt
the roll. The physical seat count changes at release. The script
sequence advances at the end of the clip, with no extra GetUp.

An [overturned quad](../../tests/browser/quad-overturn.spec.ts) uses
the car response. After more than 2 seconds inverted, an eligible
occupant receives an exit delayed by 100–399 ms. Either accessible
side uses `CAR_crawloutRHS` in a fixed world frame. Two-wheel bikes
skip that clip (`0x647390–0x64741c`).

## Scripted exits and replacements

* [Everyone leaves](../../tests/browser/everyone-leave-bike.spec.ts)
  (`068B`) gives the driver an immediate start. Occupied passenger
  slot *i* waits `250 + 500*i + floor(500*r/65536)` milliseconds,
  where *r* is the low 16 bits of the random draw. Empty slots
  advance the index without consuming a draw. This includes CJ.
* [Leave and flee](../../tests/browser/player-leave-and-flee.spec.ts)
  (`05CF`) skips the speed wait and requests an open door. An actor
  on foot starts fleeing at once. The exit and the flight share one
  sequence index. The flight finishes after 1,000,000 ms or when
  the actor is more than 60 m from both the start and threat in 3D.

### Seat warps

The direct driver and passenger commands (`036A`, `0430`) flush tasks
and assign the seat during the script call (`0x41cb1c–0x41cb40`,
`0x425364–0x42538c`). The [task commands](../../tests/browser/queued-driver-warps.spec.ts)
(`072A`, `072B`) go through `GivePedScriptedTask` at `0x43a968`.
Issuing a task leaves occupancy unchanged and reserves no seat.
An active exit can delay that actor's warp. A pending event can go
from status 0 to finished (7) between script reads. An ordinary clear
can run it, while an immediate clear cancels it (`0x5b1a50–0x5b1a5c`,
`0x5b1ce0`).

[Ordinary requests](../../tests/scm-passenger-creation.test.ts) of equal
priority keep insertion order, with room for 16 events. A grouped NPC
has one replaceable command (status 4, `0x5a04ac–0x5a04d8`). Actor
`-1` adds a [sequence step](../../tests/scm-sequences.test.ts).
Passenger index `-1` requests the first free seat at execution.

Both paths check the occupant when assigning the seat. They set a
different occupant out unless an exit is underway. Even a dead occupant
can be displaced. The browser preserves health and scan identity.
An [NPC driver already leaving](../../tests/browser/mission-driver-warps.spec.ts)
finishes the exit with a separate pose and hit targets. The new driver
takes control immediately (`0x646b60–0x646c18`, `0x646d04`). A passenger
already leaving keeps the named seat. The incoming rider can then be
aboard [without a numbered seat](PASSENGER_WARPS.md)
(`0x646448–0x646520`, `0x64659c–0x6465a8`).

The supplied scripts contain five task warps, all for NPCs. Sweet has
two driver requests in SWEET1, Toreno one in MANSIO2. OG Loc and the
girlfriend in GFDATE have passenger requests. The [SMOKE1 skip branch](../../tests/browser/smoke1-warp.spec.ts)
checks that CJ is already driving while Loc receives his Tec-9, ammunition
and group orders on foot. Loc then takes the rear seat with the same
handle and scan identity. Assisted runs covered the
[ordinary pursuit and delivery](../../tests/browser/twar7-pursuit.spec.ts)
and [Vertical Bird opening](../../tests/browser/mansion2-boarding.spec.ts). Both routes
can bypass the recovery warps.

## Limits

The APK comparison is static. Chromium tests control model choices, rolls,
positions and some event timings. They do not measure how often particular
vehicles or passengers appear during play. Loading order, collision correction,
acquaintance lighting and task timing can change what a scan sees.
Rapier approximates the game's physical contacts and uses the loaded
path areas for the last placement attempt. Police and emergency crews
use their own placement and ground probes. Fleeing uses the web route
planner, so exact paths may differ. The browser models a queue for seat
commands and subsequent primary orders. Other Android events share
the native queue. Actor loading can delay a following order, and the
comparison establishes no fixed delay or order across actors. An
unassigned NPC has a script matrix but no separate indexed occupant model.
