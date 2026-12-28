# Vertical Bird from boarding to delivery

The early MANSIO2 recording stopped in the main loop at relative byte 1460. CJ and Toreno walked towards opposite doors of the Washington. When the conversation began, both stopped and neither ten-second entry deadline put them in the car. The waiting instruction alone did not identify the problem.

A browser trace showed the script issuing two looks during the approach. Toreno's primary order changed from entering the car to standing still. CJ's passenger task disappeared on the next update. A timed entry needs a live task to take effect at the deadline.

## Reference and correction

In the PC matching code, [script8.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script8.cpp#L725-L793) and [script9.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script9.cpp#L2232-L2267) send a direct look to the inverse kinematics manager. A look recorded into a sequence becomes a trigger at its place in that sequence. [The script constants](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.h#L145-L148) distinguish a 20-second default from the longer times selected by the individual commands.

The web interpreter now leaves the active task record and movement intact when a direct look begins. The existing handling for a passenger getting out still defers the look until the actor is on foot. The script task status for a direct head turn with no primary record is finished even while the head is turning. The [behavior harness](../../scripts/research/verify-mission-behavior.mjs) checks that a look starts and that the primary task and its status survive.

| Event | PC main.scm | Android mainv1.scm |
| --- | --- | --- |
| Driver, then passenger in seat zero | 2473686, 2473701 | 2525449, 2525464 |
| Check both occupants | 2474102, 2474110 | 2525865, 2525873 |
| Start car recording 208 | 2474125 | 2525888 |
| Look at one another during dialogue | 2475261, 2475393 | 2527035, 2527167 |
| CJ exits and walks to the dock | 2476565, 2476573 | 2528339, 2528347 |
| Restore control | 2476825 | 2528599 |

## What passed

The [browser check](../../tests/browser/mansion2-boarding.spec.ts) launches the mission with city access. Both the short run and a run with the full BHILL2 scene reached stage three under script control. CJ occupied passenger seat zero and Toreno drove before any fallback placement. The car moved away from the mansion, arrived at the harbour, and CJ got out near the scripted dock position.

The old car transition warned that the vehicle intersected the road.
[Road placement after streaming](SCRIPT_ROAD_PLACEMENT.md) resolved the
warning. The boarding test now checks for missed terrain support.

## Carrier, combat and delivery

The next failure was a pilot leaving a Hydra. At PC byte 2501347 the script checks whether a guard is in a plane. At 2501363 it issues `TASK_LEAVE_ANY_CAR`. The interpreter stopped with `A_SEAT_WITHOUT_A_DOOR: driver` because the browser resolved ordinary vehicle doors but had no exit for a scripted aircraft rider.

A seated pilot now uses the aircraft's clear disembark position. With no clear ground nearby, the pilot exits at the hatch and can fall onto the deck. An early attempt used a long ground probe here and put the pilot on the seabed. In the corrected carrier replay the pilot exited at about 13.4 m, settled around 11.2 m and remained alive.

| Event | PC main.scm | Android mainv1.scm |
| --- | --- | --- |
| Guard plane check and exit | 2501347, 2501363 | 2553174, 2553190 |
| Disable the SAM site at the panel | 2484749 | 2536567 |
| Check takeoff | 2487343 | 2539181 |
| Require both target groups | 2491319, 2491326 | 2543157, 2543164 |
| Check destroyed boats and jets | 2491394, 2491762 | 2543232, 2543600 |
| Stop on the runway and in the hangar | 2493804, 2494124 | 2545631, 2545951 |
| Award $50,000 and register MAN_2 | 2523976, 2523995 | 2575803, 2575822 |

The two scripts agree on these checkpoints. Their local indices and byte positions differ. The Android package is a modified 2.11.311 build. Its script and arm64 library were inspected statically. The browser runs the PC script.

## Hydra and Hunter weapons

The Hunter and Hydra fire one unguided pair from opposite pods per press. With a red lock the Hydra can instead fire a single guided missile, alternating sides. Each aircraft tracks the last shot time for each mode, starting at zero. The game clock must be strictly past that time plus 500 ms for an unguided pair or 1,000 ms for a guided shot. Android checks for a new press at `0x49d92c`. The [keyboard](../../tests/browser/hydra-lock.spec.ts) and [touch](../../tests/browser/hydra-touch-rocket.spec.ts) checks hold the button past the interval and verify that the volley does not repeat.

While Aim is held the Hydra scans along its nose, giving preference to aircraft and the previous target. With a fresh, zeroed visibility record the first ordinary sight check runs at game time 1,002 ms or later (`0x6e7edc–fc`). A clear target must stay selected for more than 1,500 ms before the marker turns red. Losing sight or changing targets during aiming restarts the timer. A vehicle with zero health stops qualifying immediately, including during the delay before an explosion.

The rocket press takes priority over the gun and the ordinary aim update. A pilot can release Aim and fire on the same frame using an existing red lock. The launcher checks sight again and requires the same target. If the check fails, the launcher requests an unguided pair. The failed scan can hide the marker while preserving the previous target and lock time. A second press before another aim update can therefore retry the original target (`0x6e6c60–ce8`, `0x702578`, `0x702638–40`). Releasing Aim without firing or changing aircraft clears the lock. The flight marker uses the local particle dictionary. Its projection and styling approximate the native effect.

| Behavior | PC reference | Android libGame.so arm64 |
| --- | --- | --- |
| Firing decision and lock duration | [Vehicle.cpp, GetPlaneWeaponFiringStatus](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L6586-L6665) | 0x6e6a50, 0x6e6ca8, 0x6e6d64 |
| Mirrored pair, sight check and alternating single | [Vehicle.cpp, missile firing](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L6846-L6991) | 0x6e7808, 0x6e7f88, 0x6e751c |
| Firing intervals and pod offsets | [CVehicle](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L2834-L2879) | 0x6e7cd0, 0x6e7d68 |
| Targetable flag and positive health | [CWeapon](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Weapon.cpp#L1330-L1351) | 0x700254–0x700260 |
| Target marker | [CWeaponEffects](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/WeaponEffects.cpp#L177-L211) | Target scan at 0x6e7e6c |

The [full replay](../../tests/browser/mansion2-flight.spec.ts) starts the mission directly with city access and lets BHILL2 play. It assists CJ's movement, vehicle entry, flight, aim and parking. The game handles pilot orders, the SAM switch, damage, objective completion and rewards. The [crew test](../../tests/browser/script-aircraft-crew.spec.ts) also orders a Maverick pilot out after CJ dismounts.

## Taking off and firing from a distance

The parked Hydra displayed vertical lift but started with its nozzles pointing forward. Applying full throttle immediately moved the jet 55 m across the ground in three seconds in the [keyboard regression](../../tests/browser/hydra-controls.spec.ts). The [PC plane constructor](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Planes.cpp#L179-L180) initializes the Hydra at the vertical limit. Starting there lets the pilot climb clear of the deck with W and use T to switch to forward flight. The scripted airborne start still points the nozzles forward. Space applies the wheel brake on a Hydra. The hover control applies to helicopters.

An anchored mission boat could draw a red lock while its collision body was disabled. A guided missile passed within a metre of the hull centre at a range of 350 m without exploding. Frozen mission boats now keep their collision bodies active beyond visual range. The [guided missile regression](../../tests/browser/frozen-boat-fire.spec.ts) checks lock, impact, destruction and return to normal streaming when the boat is released.

A separate browser run staged the mission up to boarding the deck Hydra. From there the pilot used keyboard and mouse input with read-only telemetry. The Hydra climbed vertically to 54 m, destroyed three pursuing jets and four boats, then returned to Verdant Meadows. The pilot switched back to vertical lift for landing and used forward thrust to taxi north into the hangar. The script registered `MAN_2` at (290.28, 2532.59, 17.61), with 2,000 aircraft health and no script errors or skipped commands. This run covers the flight and delivery from a staged start.

### Intercepting the last fighter

After losing all health, a non-player Hydra can keep flying in crash
mission 57. The mission tests `IS_CAR_DEAD` at PC 2491762 and waits
for the wreck or drowning state. That wait can last several seconds.
The assisted replay used to continue flying at the last opponent's
speed. In one observed run CJ hit the fighter and a ridge, losing
577 health before the runway phase.

The replay now keeps the assisted firing position clear of the sea and
terrain, adjusts gun elevation to match and stops following a disabled
jet's dive. The script still controls enemy flight and advances the mission
after the last target is dead. See [aircraft damage and crash steering](PLAYABLE_AIRCRAFT.md#chassis-impacts-and-crash-steering).

## The second carrier lift

The upper-deck Hydra (local 144) leaves on recording 209 when CJ
reaches the deck door, touches the second lift or boards another Hydra
(PC bytes 2485645–2485851). In a separate staged run, CJ used F beside
the nose of the lower Hydra (143) at (−1412.93, 515.80, 10.20).
Boarding raises lift 158 by 5 cm per script tick, from 9.648 to
16.688 m. Allow about five seconds before applying throttle. The jet
settled at 19.035 m. Holding W to lift and Q to turn north advanced the
mission to stage 6. Surviving guards can still hit the jet as it rises.

The aircraft height and dismount rays only checked fixed scenery.
On the lift, the instruments reported 60.4 m to the seabed. A brief
loss of wheel contact could also trigger automatic gear retraction.
Both rays now include solid scripted platforms. The
[lift test](../../tests/browser/carrier-lift.spec.ts) uses the carrier's
existing platform, runs the slide instruction from PC byte 2486009
and checks the deck reading of about 1.8 m and the gear during takeoff.

The returning pilot (134) stays unarmed in Hydra 142 during recording
211. Once playback finished, the pilot left the aircraft, reached the
lower deck at about 11.2 m, received weapon 31 and entered the same
attack loop as other guards. PC bytes 2518510–2518721 create the
aircraft and activate the pilot, 2498986–2499149 arm the guard,
2501363 orders the exit and 2504435 orders an attack on foot.

## Carrier approach and the SAM panel

The previous test put the speedboat 30 cm into the seawall of
`roadsSFSE13` (IPL 10858). It also subtracted 96 cm from the panel's
deck height, dropping CJ into the floor. Both contacts came from
assisted placements. The replay now starts the boat in open water at
(−1295, 695) and uses forward input to enter the carrier area. CJ walks
the last four metres toward the panel. The script takes over inside the
one-metre trigger. Both tests fail on terrain support warnings.

| Action | PC script byte | APK script byte |
| --- | ---: | ---: |
| Transfer the occupied car | 2474560 | 2526323 |
| Check the carrier approach | 2479426 | 2531222 |
| Supply the panel height of 10.203 m | 2480546 | 2532342 |
| Check the on-foot trigger | 2485303 | 2537139 |
| Position CJ at the panel | 2484247 | 2536065 |
| Start the first enemy jet in flight | 2490005 | 2541843 |
| Begin the dogfight | 2491170 | 2543008 |

## Forklift mechanics

In the first four assisted flights, the script removed both mechanics
before the recorder saw them board. Waiting near the ship separated two
problems. The lower mechanic could finish. The upper mechanic repeatedly
walked back into a barrier and stopped after 30 seconds.

| Action | PC main.scm | Android mainv1.scm |
| --- | ---: | ---: |
| Lower mechanic walks to vehicle 154 on PC, 162 on Android | 2512130, 2512134 | 2563957, 2563961 |
| Upper mechanic walks to vehicle 155 on PC, 163 on Android | 2512171, 2512175 | 2563998, 2564002 |
| Upper forklift drives toward the next deck position | 2517060 | 2568887 |

Both scripts request move state 4 and time −2. In the matching PC source
(`7703484ad`, `Control/script8.cpp` around line 961), this means walking
with no boarding deadline. `Task/TaskCarAccessories.cpp` starts a 30 s timer.
Its `ControlSubTask` at line 308 checks range and the live door without
expiring the walk. The same checks appear in gta-reversed (`7beed6d04`,
`TaskComplexGoToCarDoorAndStandStill.cpp` lines 172–237) and in the supplied
Android arm64 library at `0x643118`. A finite script deadline can still put
the actor in the seat. On long, obstructed approaches, the port uses its
existing floor and capsule checks to find intermediate points, then follows
the moving vehicle's door. This detour is a browser approximation.

Once boarded, the upper forklift dropped from 10.96 m to 0.74 m on the first
drive command. Beyond 100 m the port took the height of a nearby road even
with the deck loaded. The matching PC `Control/carctrl.cpp` at line 4724 and
Android `CCarCtrl::SwitchBetweenPhysicsAndGhost` at `0x3d3934` check collision
availability in both directions. The corresponding function in gta-reversed
calls into the executable. Mission cars under autopilot now keep their wheel
physics on loaded surfaces. The [browser regression](../../tests/browser/script-enter-car.spec.ts)
puts CJ on the far side of the ship and verifies that the mechanic walks,
boards without a deadline and drives more than two metres on the upper deck.

### The last three metres

The [deck crossing test](../../tests/browser/mansion2-forklift.spec.ts)
also caught a second fall, at the end of the drive. The forklift stopped
at X −1302.95 and Z 10.96, aiming for (−1300, 506, 10.195). The planar
distance was under three units. The 3D distance was still over three.
The car dropped to 0.74 m when its extra terrain disappeared. Keeping
terrain alone preserved height but left the driver stuck at the boundary.

The PC [driver task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L4012-L4050)
can reissue its drive after the [planar stop](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/CarAI.cpp#L303-L324).
Android checks the driver distance at 0x63e3c4–0x63e414 and collision
availability at 0x3d399c and 0x3d3a2c. The browser keeps the deck while
the driver task is pending. When that task renews a straight drive on
loaded terrain, the wheels get the steering and pedal command even if
the planar check stops the autopilot again in the same update. This is a
browser scheduling correction. Three repeated runs kept the deck and
released it after arrival.

## Patrol boat and remote walks

The first guard was supposed to leave a patrol boat, talk to a mechanic and
walk to the ramp. He passed the first bend in an isolated walk. In the live
mission the hull of vehicle 153 intersected his second waypoint.

The PC script clears the driver's tasks immediately at 2498740 and sets his
coordinates at 2498749. The APK uses 2550567 and 2550576. In the matching PC
source (`7703484ad`) see `Control/script10.cpp:2017`,
`Peds/PedIntelligence.cpp:3134`, `Task/TaskCar.cpp:3024` and
`Control/script.cpp:1535`. The Android arm64 `CTaskSimpleCarDrive::MakeAbortable`
checks priority 2 at `0x63bd08` and calls the set-out task at `0x63bd74`.
The gta-reversed function at PC `0x63c670` delegates to the executable.

The port kept a seated NPC in the boat, so the following coordinate command
moved the boat 23.17 m onto the deck. An immediate clear now releases the
seat before the next instruction, even as the on-foot model loads. Ordinary
task cancellation keeps the seat. An attached actor still uses the separate
detach command. The [patrol boat test](../../tests/browser/script-boat-driver.spec.ts)
and [seat and health checks](../../tests/browser/script-leave-car-tasks.spec.ts)
exercise these transitions.

| First walk | PC main.scm | Android mainv1.scm | Destination deck height |
| --- | ---: | ---: | ---: |
| Former patrol boat driver | 2499236 | 2551063 | 10.195 m |
| Guard climbing the second ramp | 2499282 | 2551109 | 17.227 m |
| Guard crossing to the far end | 2499328 | 2551155 | 10.203 m |
| Guard patrolling the flight deck | 2499398 | 2551225 | 17.227 m |

After the hull was cleared, the long crossing still stopped at (−1302.65,
491.46), 13.14 m short. The actor was waiting for collision outside CJ's
loaded scene. gta-reversed (`7beed6d04`) visits living mission cleanup
actors in `Collision/ColStore.cpp:306–317` and `IplStore.cpp:508–524`.
Android `CColStore::LoadCollision` starts at `0x3c2340`. The flag test
at `0x3c2540` precedes the spatial query at `0x3c2580`.

The port has two supplemental mission collision windows. Placement and
airborne actors are listed first, followed by scripted walks and drives. Actors
outside the current area, frozen actors and actors with loading disabled
do not request terrain. The [runway test](../../tests/browser/script-request-collision.spec.ts)
checks the opt-out, resumption on the original route and release after arrival.
The [flight test](../../tests/browser/mansion2-flight.spec.ts) records horizontal
arrival within 1.5 m and the distance of the feet from the assigned deck,
which must be under 1 m. These checks apply to the four first walks only.

## Alert posts

The patrol boat driver later sits down. His script changes from the seated
sequence to a run when the alarm sounds. The browser used to keep playing
`seat_idle` during the run. A second problem left him shuffling near
(−1345.15, 493.94) on his way to the first node at (−1345.25, 499).
Small sideways steps reset the single-frame movement check.

| Command | PC main.scm | Android mainv1.scm |
| --- | ---: | ---: |
| Sit down in the sequence | 2500324 | 2552151 |
| Run to the first alert post | 2502486 | 2554313 |
| Check the first post and turn | 2502885, 2502933 | 2554712, 2554760 |
| Run to the second post | 2502716 | 2554543 |
| Check the second post and turn | 2503360, 2503408 | 2555187, 2555235 |

The [sitting task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskBasic.cpp#L1160-L1209)
sets the duration to zero on ordinary interruption. At immediate priority it
delegates to the current subtask. The Android branches are at `0x628b88`
and `0x628ba0`. An ordinary clear posts a stand-still task on foot
(`Peds/PedIntelligence.cpp:3082`). The browser now lets the seated actor
finish standing up before starting the latest queued order. Immediate
clears discard the pose and queue together.

The [PC movement counter](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedIntelligence.cpp#L3440-L3496)
and Android `0x5b20d0–0x5b20f8` check displacement squared against 0.0625.
The browser uses impeded character sweeps as the contact signal, allows
four missed contact frames and checks progress on the 30 Hz pedestrian
tick. After 30 contact frames without a quarter metre of travel it retries
a short route. The browser's local search tries to rejoin the obstructed
node before searching to the final target. It preserves the later nodes,
the task timeout and the original destination. This detour search approximates
native collision response.

The [isolated test](../../tests/browser/mansion2-alert.spec.ts) checks both
clear modes, animation order and arrival without a timeout warp. The
[flight replay](../../tests/browser/mansion2-flight.spec.ts) uses the script's
two-metre limit on each axis and guard states 21 or 22 after the turn order.
The general recorder uses a 1.5 m horizontal radius and samples movement
every half second. A valid turn can precede that threshold.

### Holding the guard post

The flight replay now samples the turn conditions after every script
step. This catches the brief arrival at the exact trigger coordinates
without widening the two-metre box or extending the deadline.

After the turn, PC 2503551 sets `SET_CHAR_KINDA_STAY_IN_SAME_PLACE`
before the armed attack at 2503673. In the Android build the setter at
0x62615c writes bit 22. The armed task checks both stay flags before
seeking its victim (0x61cb90–98 and 0x61d760–68). The guard previously
ran about 60 metres from his post toward CJ's jet. The soft stay flag
now prevents that pursuit, including a detour to regain line of sight.
The guard can still turn, shoot and make short defensive movements.
The [guard firing test](../../tests/browser/mansion2-guard-fire.spec.ts)
checks both a clear path and a blocked sightline. It then brings CJ
close enough to take a hit, clears the order and checks that pursuit
resumes. A second case places CJ 30 metres away. The guard waits 100 ms,
then acquires a visible target in the outer half of the M4's target range
without leaving his post (0x61d200–58, 0x61d760–81c).

### Crouching under orders

Both attacks at 2503673 and 2504435 use opcode 0634 with flag 4,
3,000 ms and 60 percent. The Android handler passes all three words to
the attack task (0x42d304–32c). The armed task starts its last check at
zero. Once the game clock is strictly past the last check plus five
seconds, a standing guard checks the distance to the target. At less
than 20 metres in 3D he rolls for a crouch. A failed roll or a target
outside the radius still consumes that interval (0x61e2b4–388).

The secondary task lets the guard continue aiming at his target.
The gun waits for the crouch to blend in and pauses again during the
exit. Both blends run at four per second (0x69741c, 0x696e9c and
0x615c24–5c). The [live stance test](../../tests/browser/mansion2-guard-duck.spec.ts)
uses a shorter 1,200 ms duration and fixed chances of 100 and zero
percent so both outcomes are repeatable. It checks the M4 pose, muzzle
height, shot timing, health loss and recovery. The [script tests](../../tests/scm-armed-kill-order.test.ts)
execute the original mission instructions with their original parameters.

Of 25 uses of 0634 in the supplied script, 23 use flag 4. The other two
sites, RYDER2 at 844281 and DRUGS4 at 1166932, use flag 1. The parent
copies bit 0 at offset 0x18 into its armed child (0x61af68–78), then
clears the bit (0x61b36c–74). The constructor preserves the original
bit. A review of the supplied ARM64 build found no deliberate setter.
The browser leaves it clear instead of guessing what a reused slot held.

### Guard movement and cover

When a soft-stay guard renews an attack beyond five metres, he can
strafe for two seconds. The first 2.5 metres on the chosen side must
be clear of buildings, vehicles and objects. A blocked probe reverses
the direction once (0x61dd74–dea0). A bystander can stop the actual
movement. A crouched guard gets a roll command only after more than
three seconds since the last one (0x61e828–68). The
[movement cases](../../tests/browser/mansion2-guard-movement.spec.ts)
check a firing strafe, a roll into a bystander and an immobile guard
under the hard stay order. The roll plays once. It suspends fire and
carries the character through the usual collision sweep.

The [cover pool](../../src/simulation/npcCover.ts) holds 100 entries.
The building pass runs on frame 5 of every eight frames. It reads
effect 9 from the model, transforms the position and direction by the
placement matrix and checks the collision sphere against CJ's position.
While CJ rides in a vehicle the pass can retire buildings but adds none.
Vehicle and object scans run on frames 26 and 28 of each 32-frame
cycle (0x60c384–99c). Untouched map dummies become eligible only after
promotion to physical objects. Browser scans use the host's entity
order, so an exact tie can resolve differently on Android.

The nearest available point must be less than 15 metres away horizontally
and less than four metres away vertically. Building markers must face the
threat. The guard checks the route from the point raised one metre back
to his own position. He crouch-walks to within half a metre, then checks
the target from the new position. The [Sunset case](../../tests/browser/npc-building-cover.spec.ts)
uses a real marker on sunset07_law2. The carrier hangar has no marker,
so [the interruption case](../../tests/browser/mansion2-guard-cover.spec.ts)
supplies one. It also checks that cancelling the order frees the position
and stops further shots. A [parked car](../../tests/browser/vehicle-cover.spec.ts)
exercises VEHICLE_DOES_PROVIDE_COVER.

The [sight check](../../src/simulation/npcAttackSight.ts) retains a clear
result for five seconds for this mission guard. During that interval the
bullet itself can still hit the intervening ship. A blocked result can be
rechecked earlier if either actor moves more than two metres. The web
simulation uses the APK load monitor's default level. The high-load
three-metre threshold is covered by unit tests. The [deck test](../../tests/browser/mansion2-guard-fire.spec.ts)
checks the cache against a separate ray through the hangar roof.

### Parked forklift

The mechanic sometimes leaves forklift 155 at (−1326.49, 507.77) facing
234.29°. A guard taking the shortest next step around it repeatedly hit
the adjacent fixed obstacle at (−1328.13, 508.15). The same start without
the truck reached the post. The parked vehicle is now part of the
[alert test](../../tests/browser/mansion2-alert.spec.ts).

[TaskCollisionResponse.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCollisionResponse.cpp#L905-L1018)
keeps a point route and compares the vehicle's position and its forward
and right vectors. Android sets a 20-second walking timer and a 15-second
running timer at `0x6527d8` and `0x6527e8`. The movement and orientation
comparisons start at `0x652c0c` and `0x652c40`. The browser checks each
leg against fixed collision and keeps the corners for the current mission
node. It discards them if the vehicle moves over 0.25 m, either axis dot
product drops below 0.9, the order advances, the vehicle disappears, or
the attempt stalls or expires. The browser still approximates corner choice
with a padded footprint. See the PC geometry routine in
`Peds/PedGeometryAnalyser.cpp:269` and Android `0x59ac48`.

### Driving across the scene boundary

The mechanic in the upper forklift can take several routes. PC bytes
2517015–2517195 and Android bytes 2568842–2569022 target deck heights
of 10.195 or 10.203 m. The forklift body was at 10.96 m with CJ on the dock.
It dropped to 0.74 m in one update when the centre left the scene's
collision boundary. The fallback drove on a road at zero height.

[PC collision streaming](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Collision/ColStore.cpp#L297-L318)
continues checking mission vehicles after placement. The Android flag
and query are described [above](#patrol-boat-and-remote-walks).
The browser requests supplemental terrain 12 m before a scripted car
leaves the scene. This margin is a browser prefetch choice. It shares
the two existing mission windows and respects the car's loading flag.
The player, recorded paths, frozen and wrecked cars are excluded from
these additional requests. Existing windows can still be busy, and
the browser still uses road heights where collision is unavailable.

The [forklift regression](../../tests/browser/mansion2-forklift.spec.ts)
creates a mission car through SCM. It shifts CJ five metres along the dock
to put the boundary on a straight stretch before the obstruction. It checks
that the floor starts outside the scene, the forklift crosses on the deck
under physics, and the extra coverage ends when the drive finishes.

## Pursuit and takeoff

The [PC pursuit code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L8084-L8129)
predicts the target one second ahead. [FindPlayerSpeed](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/player.cpp#L346-L369)
uses the vehicle's current velocity when CJ is aboard. Android calls
FindPlayerCoors and FindPlayerSpeed at `0x3d89e8` and `0x3d89fc`. The
dogfight selects the vehicle or ped at `0x3d9db8`. Estimating speed from
CJ's last two positions missed a same-frame change in vertical speed by
6 m/s in the regression case. Attack pilots now read the live vehicle
body. On foot they aim at the ped origin.

[IsAlreadyFlying](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Plane.cpp#L288-L290)
and the Android implementation at `0x6cf220` set the last ground time
20 seconds in the past. This clears takeoff steering and allows immediate
gear retraction when a grounded AI plane is placed in flight.

[FlyAIPlaneInCertainDirection](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L7696-L7776)
searches twice. The first pass saves an alternate path toward the nose.
The second starts on the requested course and can replace the first
result. Android stores the first result at `0x3dbac8` and `0x3dbacc`,
then starts the second search at `0x3dbad0`. Returning early selected
a heading 16.5 degrees off a clear westward route. Turns under 30 degrees
also need a zero search angle. [Steering tests](../../tests/plane-ai.test.ts)
and [browser checks](../../tests/browser/script-plane-goto.spec.ts)
cover these cases.

### Reservoir pursuit

The pilot's rays started outside the loaded map. A Hydra flying at 75 m/s
toward a stationary target passed through the ridge and lost all health
about five seconds into the test. The [PC height probe](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L7648-L7689)
and Android `0x3db610–0x3db718` start one second ahead, then cast 200 m.
The browser now requests collision at the projected origin for a moving
mission plane. The lead is capped at the 110 m reach of the supplemental
window. The same area, cleanup and collision flags apply as for cars.

The [flight regression](../../tests/browser/script-plane-pursuit.spec.ts) holds the
target still and checks for a ridge over 80 m, a climb order above 120 m,
positive clearance of the body centre and survival. The [request test](../../tests/browser/script-request-collision.spec.ts)
checks that a late terrain reply is discarded if the script disables requests.
These windows cannot guarantee coverage of every ray. One timing variation
still damaged the jet. Its centre stayed above ground. The earlier dive
below sea level remains unreproduced. Campaign entry, unassisted flight
and live Android behavior remain open.

[N.O.E.](AIRCRAFT_DOGFIGHT.md#close-passes-in-noe) uses a separate command
with close-range maneuvers.

## Countermeasures

The Android 2.11.311 Hydra stores one last-fire timestamp for guns and flares. The guns use a 17 ms interval at the default rate (0x6e6f28, 0x6e6f7c–a4). The flares use 2,000 ms (0x6e6bd8–e8). Manual input and the incoming-missile flag both run through `GetPlaneWeaponFiringStatus` at `0x6e6bb0`. A release attempt after the timer expires spends the cooldown even when all 32 projectile slots are occupied. The flare inherits the aircraft's velocity, falls under gravity and retains 90% of its velocity per native time step (`0x6f742c`, `0x6f7a40`). An obstruction stops it at the previous position. If the obstruction moves away the flare can fall again. It expires silently after ten seconds.

Guided missiles appear on the radar as size-one traces, white for CJ's shots and red for hostile ones (`0x6f7c00`). A missile locked onto CJ's vehicle reports event 101 before checking flares. The frontend plays bank 59, sound 13 only when the same warning is no longer playing (`0x37d498`). Each missile compares the highest positive decoy rating with the current target using its matrix forward vector. A decoy must score strictly higher. It can win temporarily without clearing the original target. Only a missile still tracking the vehicle within 42 metres requests an automatic flare (`0x6f8990`).

The [countermeasure tests](../../tests/missile-countermeasures.test.ts) cover the distance boundary, cooldown, decoy selection in both slot orders and disembarking. The [browser checks](../../tests/browser/hydra-controls.spec.ts) exercise keyboard, emulated touch and automatic deployment. The flare glow remains approximate. Interception on a physical Android device remains unverified.

## Boarding from the water

The connected run reloaded the [78-pass mansion save](MANSION_ROOF.md#from-the-roof-to-the-driveway).
After the opening drive, CJ swam out from the Panopticon beach to the
Speeder. Jumping at the side of the hull brought him back down in the
water. The climb scan rejected every vehicle.

PC TaskJumpFall.cpp (ScanToGrabSectorList, lines 2684–2735) permits a
swimmer to grab a boat and ignores the boat's collision spheres for that
scan. The browser now tests the hull mesh and checks for room to stand.
The handhold follows the moving hull, including its rotation. A first
test reached the wheel but capsized the boat. During the pull-up, the
player's kinematic collider pushed against the hull. ProcessPed sets
m_pNOCollisionVehicle for this case. The browser now filters that
contact pair until the climb ends.

At 16 m/s, CJ could grab the Speeder but lost his grip as the hull
outran his 10 m/s approach speed. PC TaskJumpFall.cpp (lines 2128–2175)
adds the hull's velocity at the target after limiting CJ's approach.
The browser now carries him with the boat during each pull-up step.
The [climb test](../../tests/native-climb.test.ts) checks how turning
the hull changes the speed at the offset target.

The [boarding regression](../../tests/browser/boat-boarding.spec.ts)
uses the Speeder's collision model at 1 and 16 m/s. It checks the
pull-up, driver entry and angular velocity. On the repeat campaign run,
holding Space at the hull and pressing F on deck put CJ at the wheel
with 1,000 vehicle health. The boat stayed upright and reached 21 m/s.

## Connected campaign from the mansion

The 78-pass mansion save started Vertical Bird from the driveway.
Playwright drove the keyboard and mouse using position, objective,
camera and aircraft telemetry. The run used the game's scene skip
and ordinary reloads. It used no direct mission launch, character
placement, damage overrides, inventory changes or script edits.

CJ took the Speeder around the north end of the airport runway, left
the boat west of the carrier, swam through the stern door and climbed
the ledge near (−1434, 507). Earlier attempts missed the timed door
or ended in the stairwell firefight. On the successful run he disabled
the air defences at (−1288, 491) and stopped the last pilot on the
way back through the hangar. CJ had 18.5 health and no armour left.

Boarding the jet at (−1416, 518) and holding the brake brought it to
deck height. After a vertical takeoff CJ flew north, cleared the three
pursuers and all four boats, switched back to vertical lift for landing
and taxied into the Verdant Meadows hangar. The Hydra retained 2,000
health. MAN_2 raised passes and progress to 79, with $220,492 cash
after the $50,000 award. The airstrip save reloaded at 79 passes.
The game reported no skipped commands, abandoned threads or subsystem
faults. The connected run preceded the platform altimeter correction.

## Finding the reward after reloading

PC byte 2524140 enables generator `$5197`, a Hydra at (292, 2542, 16).
The 79-pass save retained that setting. The trailer exit puts CJ only
137 m away, too close for a normal 140–160 m approach. The browser
used up its 20-frame startup window inside the trailer. Walking east
to (433.71, 2531.94) triggered the generator, but the jet then appeared
on the roof, a separate [aircraft placement problem](PLAYABLE_AIRCRAFT.md).

[CCarCtrl::ReInit](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L198-L214)
starts a second timer. [GenerateRandomCars](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L531-L570)
waits for two eligible exterior frames before enabling nearby generators
for 20 frames. The [parking regression](../../tests/browser/generator-lifetime.spec.ts)
checks both the first exit and an ordinary return through the door.
Reloading the same save opened the window on frame 136, one frame
after CJ emerged. Both the Hydra and Rustler appeared on the hangar
floors while CJ stood at the trailer. Walking to (294.4, 2538) and
pressing F put CJ in the Hydra with 1,000 aircraft health. Switching to
forward thrust with T let the jet taxi clear of the hangar. After a
stop on the runway, switching back to vertical lift and holding W
raised the jet from 17.28 to 26.54 m with its health unchanged.
