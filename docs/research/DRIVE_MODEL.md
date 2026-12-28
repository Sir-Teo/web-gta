# Vehicle selection when a driver loses the car

A Snail Trail taxi driver on foot could stand still after receiving the next
destination. No script error was raised. The old tests passed an already
decoded model of −1 to the runner. The actual mission passes zero to the
command handler. That handler used the ordinary object lookup, so the
runner never reached the walking branch.

## Model arguments

The PC [coordinate drive](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script8.cpp#L1005-L1036)
and [advanced point route](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script11.cpp#L1788-L1811)
read a vehicle preference separately from the current vehicle handle.

| Encoded preference | Meaning | Coordinate drives | Advanced routes |
| --- | --- | ---: | ---: |
| 0 | No specific model (−1) | 248 | 12 |
| 1 | Cheetah (415) | 39 | 0 |
| Other literal | Keep the model ID | 35 | 0 |
| Variable | Read at runtime, then apply the same rule | 2 | 0 |

Counts are script sites per edition, with the same order across the 135
paired mission blocks. The supplied 2.11.311 APK uses the same conversions.
In arm64 libGame.so the coordinate handler branches on zero at 0x42b134,
selects 415 at 0x42b140 or −1 at 0x42b8f4 and calls the task constructor
at 0x42b924. The corresponding advanced route addresses are 0x43eff0,
0x43effc, 0x43f688 and 0x43f6c0.

The [command handlers](../../src/engine/ScmGameCommands.ts) now convert
the preference when the task is issued, including tasks recorded in
sequences. Negative values stay numeric. This leaves ordinary object
lookups and the requested vehicle handle unchanged.

## Failure to find a seat

Both [PC matching](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3763-L3807)
and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexCarDrive.cpp#L90-L123)
try a car first. If entry fails and no model is requested, the driver
[retains the destination](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3996-L4000).
The next task [starts a walking route](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexGoToPointAnyMeans.cpp#L89-L100)
when no vehicle is named.

## When the requested car is unavailable

The [PC drive task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3735-L3807) leaves a different
vehicle before trying the named car. If entry fails, it tries to find
another driver seat. The [second PC reference](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexCarDrive.cpp#L70-L139)
agrees. In the supplied APK, the comparison at 0x63dbd0 selects
`CTaskComplexLeaveAnyCar` for a different car. Failed entry at 0x63d7e8
or 0x63d7f0 leads to `CTaskComplexEnterAnyCarAsDriver` at 0x63d898.

### Which vehicle can the driver use?

A named car normally takes precedence. For a driver starting on foot,
[an overturned automobile](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3793-L3840) sends the
actor to the automatic search. A named bike skips that check. The
Android code branches on the bike class at 0x63db40 and checks the
automobile at 0x63dba0. The [overturn test](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L600-L616)
uses orientation, wheel contacts and whether the occupant can step out.

[EnterAnyCarAsDriver](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L4171-L4203) checks the cached
nearest vehicle first. If it fails, the task compares current distances
across the remaining scan. The APK calls the eligibility check at
0x63ea04 and again at 0x63eab8. The [other PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexEnterAnyCarAsDriver.cpp#L18-L41)
omits the second check. The browser follows the APK and matching PC
code. During a long walk the [any-means task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskGoTo.cpp#L3454-L3486)
checks just the cached nearest vehicle. The [vehicle scanner](VEHICLE_SCANS.md)
uses sector traversal to break distance ties. Both CJ and mission drivers
continue refreshing their lists while seated.

The [eligibility rules](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarUtils.cpp#L671-L696) and
[second reference](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/CarEnterExit.cpp#L788-L859) agree on the main exclusions.

- A parked or ambient vehicle is eligible. The driver's own last vehicle
  can still belong to the mission. The APK checks ownership at 0x64e060
  and 0x64e108 and compares the previous vehicle at 0x64e114.
- [Trailers, RC vehicles and models without a front seat](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L7015-L7026)
  fail the drivability check. [Law enforcement models](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L2607-L2627)
  are excluded even with unlocked doors.
- The [driver's group](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedGroup.cpp#L2832-L2863) reserves a vehicle
  while a member is inside or approaching a seat. Scripted fire takes effect
  in the instruction batch that starts it. The car must have more than 600
  health and must not be [on its side or roof](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L2368-L2389).
  The APK rejects values at or below 600 at 0x64e150–0x64e160.
- [Clearance](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarUtils.cpp#L2136-L2153) is tested back toward
  the centre from half a vehicle length plus 1.5 metres ahead. A vehicle
  or building hit before the candidate blocks the choice. The APK adds
  1.5 at 0x64e200–0x64e214.
- A locked door does not remove the car from the search at 0x64e01c.
  After alignment, 0x636cc4–ce0 tests whether a door needs opening. Missing
  or fully open doors bypass the lock. At 0x6dc944, modes 2, 4, 5 and 7
  deny both CJ and NPCs. Mode 3 denies only CJ. On refusal the actor tries
  the handle (task 803), stands briefly (203) and leaves the driver in place.
  [Door replays](../../tests/browser/driver-selection.spec.ts) include the
  MUSIC1 instruction range that sets mode 3 and orders an NPC aboard.
  The unlocked empty-seat path still simplifies door alignment.

### Occupied cars and driver changes

A civilian can lose the driver's seat even if the walker has no reason
to dislike them. The test runs in one direction. The [walker's type and
respect or like masks](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedIntelligence.cpp#L3374-L3381)
determine whether the driver is a friend. The [second PC source](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/PedIntelligence.cpp#L622-L627)
agrees. The APK checks a mission driver, player, friend and group member
at 0x64e0a0–0x64e0d8. Its friendship function reads both masks and
compares the two types at 0x5b2754–0x5b27ac.

The [driver door](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarUtils.cpp#L543-L615)
of an ordinary car requires a pullout if a driver is present. The
[other implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/CarEnterExit.cpp#L562-L599)
and the APK at 0x64df44–0x64df48 check door 10. The browser shares the
door reservation and animations with pedestrians escaping in traffic.
It checks the relationship again before the pullout, then retires the
old traffic controller when the civilian reaches the street. If the
order is cancelled during the pullout, the civilian still finishes
getting out. That cancellation policy was tested in the browser.

The browser treats released script cars as world vehicles. For ordinary
cars it excludes reserved seats, service crews and protected drivers.
A [ridden bike](PLAYABLE_BIKES.md#taking-a-ridden-bike) can also qualify.
Giving the civilian a script handle with GET_DRIVER_OF_CAR keeps the
same driver eligible. A mission driver, a friend, CJ or someone in the
entrant's group rules the bike out of an automatic search. A named order
can still target a mission bike. The door selection checks 039E.

### Failed escort and roaming orders

The same initial search and one retry after failed named entry apply to
coordinate, escort and roaming tasks. The [base mission fallback](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3897-L3900)
ends the task if the search fails. The [roaming override](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3941-L3944)
instead starts [pedestrian wandering](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexCarDriveWander.cpp#L31-L33).
In the APK the base handler returns null at 0x63de14, while the roaming
handler branches to GetWanderTaskByPedType at 0x63dfec. The browser
keeps the roaming order active until interrupted. Temporary vehicle
controls use a separate task.

### Creating a requested vehicle

After an unsuccessful search, a nonnegative model preference starts the
[creation task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarAccessories.cpp#L3289-L3357). The browser
waits up to two seconds for a road node. The actor and the three-metre
sphere around the node must both be out of view, and the actor needs
clear space. The browser repeats those checks after loading the model.
Clearing the order during loading cancels the request. After the vehicle
settles, the actor gets the wheel, the car passes to ordinary world
ownership and the original speed, mode and driving style resume.

The APK checks visibility at 0x64b4ec and 0x64b528, loads 2,000 ms at
0x64b53c and tests clearance at 0x64b5d8. At 0x64b450 the static flags
skip cleanup. This agrees with PC matching. The [other implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleCreateCarAndGetIn.cpp#L45-L110)
uses the opposite static condition. The browser waits for collision
readiness before handing over the vehicle.

### Travelling by any means

The supplied Android 2.11.311 and packaged web scripts each issue
`TASK_GO_TO_COORD_ANY_MEANS` (0603) 117 times in 17 mission blocks.
The three instructions with vehicle −2 are WUZI2 patrol steps. The other
114 use −1. Both values mean no named vehicle. The Android handler
at 0x42c378–3d8 and 0x42d340–384 also treats a stale vehicle reference as
absent. Model −1 disables the periodic car creation used by some failed
driving orders. The command retains the original target and move state.

| Starting situation | First action |
| --- | --- |
| Walking without a vehicle | Follow the pedestrian nodes toward the point. |
| Walking with a named vehicle | Try the driver's seat immediately, without a timed warp. |
| Driving, or already in the named vehicle | Drive toward the point. |
| Passenger with no matching named vehicle | Wait for a safe exit, leave and reconsider the trip. |

During a walk the ARM64 code at 0x671b08–3c tests the squared distance
from the actor's origin in three dimensions. Only **above 2,500 m²**
can the closest scanned car interrupt the route. A failed attempt returns
to the walk and remembers that vehicle. At 0x671698–730 successful entry
starts a style-0 drive with speed −1. Positive existing cruise speed stays
in effect. At setup (0x63e354–364) and when refilling an empty cruise
byte (0x63e420–434), ARM64 truncates the speed to an unsigned integer
and caps it at 255. A negative speed therefore refills zero. The
[cruise tests](../../tests/script-car-missions.test.ts) cover both limits.

When the driver loses the seat, 0x63d8d8 restarts the drive at the same
sequence step. A missing vehicle, an overturned automobile or a failed
return to the original seat allows a full search even near the goal.
Ordinary completion instead queues a safe exit (0x6716d8–6fc) and a direct
approach in the original gait with a 0.5 m radius (0x671620–648).
The [task tests](../../tests/scm-any-means.test.ts) cover both branches,
including a fall between publishing the seat and the next script tick.

The [street replay](../../tests/browser/script-go-any-means.spec.ts) releases
a parked SUV while the actor walks, then crosses the 100 m physics boundary
while braking. A borrowed car keeps its road support through the exit,
without taking mission ownership. The final walk can use the covered-point
rule below. [Door approaches](../../tests/car-door-height.test.ts) reject
cars on other levels before projecting their footprints. In the
[bike crash replay](../../tests/browser/bike-drive-recovery.spec.ts), a
parked Greenwood below a raised platform previously deflected a rider
trying to remount.

[WUZI2](../../tests/browser/wuzi2-walk.spec.ts) exercises the packed −2
patrol sequence. [Driver selection](../../tests/browser/driver-selection.spec.ts)
also exercises the named vehicle path with a civilian driver. That case
uses a staged command. The [CJ](../../tests/browser/player-occupied-bike.spec.ts)
and [NPC](../../tests/browser/npc-occupied-bike.spec.ts) replays stop a
traffic PCJ-600 on Grove Street. Both use staged 0603 orders. The NPC
first passes over a friendly driver, then takes the bike and continues
toward the destination after the relationship changes.

[Script-directed CJ](../../src/simulation/playerAnyMeans.ts) keeps the
walking, boarding, driving and exit tasks in one sequence slot. Losing a
seat releases the drive immediately. The [motorbike replay](../../tests/browser/player-trip-recovery.spec.ts)
invokes the bike's pull-off path. The autopilot stays off until CJ gets
up, remounts the same bike and resumes the original drive.
A passenger can direct a named current car. With no named
car, CJ gets out first and the driver keeps the wheel. The seven identified
CJ sites in the supplied scripts are short on-foot moves. The longer
[driving](../../tests/browser/player-go-any-means.spec.ts) and
[passenger](../../tests/browser/player-trip-sequence.spec.ts) cases use
staged commands. On foot, CJ now keeps a route around a parked car across
frames, including on [short walks](../../tests/browser/player-walk-round-car.spec.ts)
that never trigger a vehicle search. If a script moves the car to a
different area mid-walk, CJ drops the detour. Shared-area cars still
block the path.

### Walking and retrying

Without a preference, or after failed creation, the actor starts running
to the original point. The [any-means task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskGoTo.cpp#L3417-L3518)
checks again for a requested model every three seconds on foot. The APK
loads 3,000 ms at 0x671a88 and 0x671bc0. Over 50 metres from the goal, a
newly available seat can also interrupt the walk. A vehicle acquired on
this leg uses normal driving defaults. At the destination the actor gets
out and finishes on foot. The [next route point](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L4131-L4152)
stays queued through entry and exit. The APK increments and compares the
route index at 0x63e884–0x63e894.

A car can coast over the destination while the driver gets out. A route
to the centre of the parked car previously left the driver walking into
the bodywork indefinitely. The [car response](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCollisionResponse.cpp#L1077-L1115)
and [geometry code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedGeometryAnalyser.cpp#L269-L433) trace the
approach through the car to find the far face. The browser computes a path
around the padded footprint and retains the original point for the
[side checks](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskGoTo.cpp#L96-L118). The APK calls the geometry
routine at 0x653248 and checks the four sides at 0x667374. During the
[temporary corner route](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCollisionResponse.cpp#L870-L903),
the browser compares each position with the original approach. It does
not combine a turn in front of the car with a later crossing behind it.
That combination could falsely complete the walk over five metres away.
The ordinary half-metre arrival radius is unchanged.

### Leaving the seat during a drive

A script can remove a driver without cancelling the destination. The
[seat task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3085-L3104)
ends when the vehicle or seat disappears. The
[parent drive](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3728-L3744)
then [selects an entry task again](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3794-L3837).
The [second PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexCarDrive.cpp#L70-L139)
agrees. In the ARM64 APK, 0x6412e4 returns task type 709. The branch at
0x63d700 calls slot 0x58, which resolves to CreateFirstSubTask at 0x63daf8
for the drive-to-point class.

The [position-preserving command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script13.cpp#L481-L496)
restores the actor's own position. In Highjack, César leaves the bike
at PC offset 1932080 or Android offset 1984921 and immediately attaches
to the truck. The [warp command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script4.cpp#L855-L869)
flushes tasks first. Each script has 237 warp instructions across 69
mission blocks. A warp during boarding must cancel the approach too.

The [interruption tests](../../tests/browser/driver-interruption.spec.ts)
check single orders and sequences, including the driver getting back
into the same car with the original speed and style. Deleting the empty
car leaves the actor walking toward the first point when there is no
replacement. The combined instruction test uses a staged driver for
the Highjack removal and INTRO2 warp.

With the car still parked, the stored seat position overlaps the car.
The walking controller can take the first steps through that body until
the capsule clears it. This exception applies only when the approach
begins inside the previous vehicle. Other obstacles and the boarding
checks stay active. This is a browser collision workaround.

Deleting an occupied vehicle is a different case. The
[vehicle destructor](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L513-L526)
flags the occupants for removal. A [mission actor](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L4583-L4614)
enters the dead state. The [second vehicle implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L351-L367)
and [ped implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L3954-L3979)
agree. ARM64 calls slot 0xb0 for the driver at 0x6d8f84 and each
passenger at 0x6d8fb8. That slot resolves to 0x590adc for CPed.
The occupied-car regression checks that the actor and its route disappear.

### Passenger driving orders in Ran Fa Li

The last Sabre in FARLIE4 starts with mission 5, which blocks the
player. The script puts the shooter at the wheel and gives the passenger
mission 29, the left escort. Previously the passenger reported completion
without assigning the escort. The car continued blocking the player.

| Original instruction | PC offset | Android offset |
|---|---:|---:|
| Create model 475 | 1478225 | 1536861 |
| Create driver, model 121 | 1478280 | 1536916 |
| Create front passenger, model 122 | 1478292 | 1536928 |
| Give the driver the shooting task | 1478354 | 1536990 |
| Check that the target car is alive | 1478410 | 1537046 |
| Give the passenger the left escort, cruise 100 and style 2 | 1478422 | 1537058 |

The [mission command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script9.cpp#L2881-L2905)
takes the actor and vehicle separately. If the actor is already aboard,
[vehicle identity](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3794-L3815)
selects the driving subtask. [Passenger animation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3203-L3220)
preserves the seat. The [mission setup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3965-L3979)
and [second PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexCarDriveMission.cpp#L31-L47)
assign control to the car. Seat changes require a separate operation.

The APK checks the same vehicle at 0x63dbd0. The matching path calls
slot 0x68 at 0x63dc84. For a car mission this resolves to 0x63e0ec, where
the code saves style, mission and cruise speed before assigning the new
target. The destructor restores these fields at 0x63d658–0x63d674.

The browser now tracks the task on its issuing occupant. Cancelling an
older task leaves a replacement order intact. A passenger order can
temporarily control a car with CJ at the wheel. In the
[handoff tests](../../tests/browser/passenger-coordinate.spec.ts) the
passenger replaces either a direct drive (05D1) or a trip (0603).
CJ stays in the seat. Cancelling the passenger's order returns control
unless an explicit vehicle status still holds it. Android starts the
exit after normal drive completion (0x67164c–650, 0x6716d8). The web
controller ends the earlier order when the passenger takes over and
skips its exit. This arbitration has not been compared on a device.

### Removing the driver

Deleting a driver differs from cancelling a task. The
[PC script helper](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script5.cpp#L418-L450)
calls [RemoveDriver](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L2119-L2137).
The [second implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/TheScripts.cpp#L1002-L1025)
and [engine handling](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L1487-L1495)
agree. The car is abandoned, the engine stops and the initial lock
(mode 5) becomes unlocked. An ordinary lock (mode 2) stays locked.
A removed police driver also clears law-enforcement status. The APK calls
RemoveDriver with false at 0x423ac0, checks mode 5 at 0x423ae0 and checks
the police type at 0x423af4. A passenger takes a separate branch at
0x423ab4. The browser ends the driver's task before clearing the car's
autopilot so a restored mission cannot keep an empty car active.

The [Sabre replay](../../tests/browser/farlie4-escort.spec.ts)
uses the original decision maker and spawn block against a staged lead
car. The [passenger tests](../../tests/browser/passenger-coordinate.spec.ts)
also cover a named car, an unspecified vehicle, the player at the wheel,
replacement orders and both lock modes.

The occupied motorcycle checks use a stopped vehicle. Browser clearance uses collision
queries and an object box around the driver. Corner routing and vehicle
settling approximate native physics.

## Resuming a drive after a crash

A rider who survives a bike crash gets a [fall and get-up task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventHandler.cpp#L1539-L1595).
A [stable overturned car](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventHandler.cpp#L765-L778)
causes a leave-car task. The [event handler](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventHandler.cpp#L452-L467)
uses the [event response slots](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedIntelligence.cpp#L2906-L2914).
They come before the [primary script task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskManager.h#L16-L24)
when the [manager selects the active task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskManager.cpp#L36-L72).

When control returns to the drive task, [the simple drive finishes if the
seat is gone](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3085-L3122).
[The enclosing drive starts its entry decision again](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3728-L3741).
In the supplied APK both responses write the event task at offset 0x40
at 0x4f87fc and 0x4fbdc4. The response slots are 1 and 2. The script
command uses slot 3. Task 709 selects virtual slot 0x58 at 0x63d700–0x63d70c.
That slot resolves to CreateFirstSubTask at 0x63daf8 for coordinate,
escort and roaming drives.

The browser releases the controls immediately and retains the current
request and sequence index. During a crawl the driver still occupies the
seat. On a motorcycle the rider loses it before landing. The next entry
decision waits until the exit, fall and get-up have finished. An explicit
task clear cancels recovery.

A driver who crawls out becomes an on-foot actor. The script runner can
resume before that actor's first vehicle scan. In one replay it sent the
driver walking past a car 11.55 m away. Both [PC implementations](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedIntelligence.cpp#L3255-L3267)
[scan before managing tasks](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/PedIntelligence.cpp#L951-L960).
The APK calls the scanner at `0x5B2154` and the task manager at
`0x5B2190`. The browser waits for the restored actor's first scan.
If that scan finds only the overturned car, walking remains valid.

The [bike tests](../../tests/browser/bike-drive-recovery.spec.ts) include
a single point, a sequence, cancellation during the fall, a deleted bike
and the first FARLIE4 motorcycle escort. The [rollover tests](../../tests/browser/driver-interruption.spec.ts)
exercise walking and taking a replacement car. These checks stage the
impacts or orientation and leave the entry and exit tasks to the game.

## Reproduction

Three Snail Trail orders use vehicle −1 and preference zero. Their PC
addresses are 1436886, 1437025 and 1437057, paired with Android 1495530,
1495669 and 1495701. The [browser regression](../../tests/browser/script-drive-model.spec.ts)
runs the first PC instruction with the original driver model and local
slots. It supplies a nearby destination in an empty street. A second case
changes the preference to 1 and frames the driver in the camera. Both
check the resulting order, destination and physical progress on foot.
A third case starts the driver out of view, selects a free bike, turns
the camera and has CJ take the seat. It checks that the driver continues
on foot while CJ keeps the bike. These are isolated cases. They do not establish how often a taxi is lost
during normal play.

The [vehicle selection tests](../../tests/browser/driver-selection.spec.ts)
run the same Snail Trail command with an available taxi farther away
than a protected mission car. They check the chosen vehicle, driver,
movement, goal, speed and driving style. Other cases cover overturned
cars, named bikes, group passengers, fire, damage and blocked departures.
A staged civilian in the nearer car exercises Snail Trail's original drive
instruction, including the pullout, the victim's health and armour and the
new driver's route. Separate checks cover a change of relationship, task
cancellation, simultaneous claims and a failed named escort or cruise.

The [driver recovery tests](../../tests/browser/driver-recovery.spec.ts)
run the original SWEET3 instructions at PC offsets 534168–534441 and
535113–535125 with the driver initially on foot. They also run the CPRACE
route command at 1088731, paired with Android 1147283, with a staged car
change and two nearby points. Both cases exercise mission instructions
in isolation.

```sh
npx vitest run tests/native-scripted-ped-tasks.test.ts tests/native-walk-round-car.test.ts tests/scm-tasks-from-schema.test.ts tests/scm-final-tail.test.ts
npx playwright test passenger-coordinate.spec.ts farlie4-escort.spec.ts driver-interruption.spec.ts driver-selection.spec.ts driver-recovery.spec.ts script-drive-model.spec.ts script-bike-rider.spec.ts --workers=1 --retries=0
```
