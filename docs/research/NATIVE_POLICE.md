# Police crews returning to their cars

Police units (`src/simulation/WorldPolice.ts`) chase the player with the CCarAI missions, stop beside a player on foot or in a stopped car, and send their crew out through the native get-out clips. Crew members become armed street officers (`src/simulation/WorldPedestrians.ts`) that remember which unit and seat they left.

## Sources

- gta-reversed revision `0076f9017b4aeef7433957ac2bd8b6988e9df166`: `Tasks/TaskTypes/TaskComplexCopInCar.cpp` (fully reversed: `CreateSubTask`, `CreateFirstSubTask`, `CreateNextSubTask`, `ControlSubTask`, `MakeAbortable`), `TaskComplexPolicePursuit.cpp` (`GetNextSubTaskType`, `PersistPursuit`), `TaskComplexGoToCarDoorAndStandStill.cpp` and `TaskComplexEnterCar.cpp` (the go-to-door task's 0.5 radius, 4-unit slow-down distance, 50-unit and 30-second limits), `Entity/Vehicle/Vehicle.cpp` (`IsOnItsSide`).

## Behaviour

The PC `CCarCtrl::GenerateOneRandomCar` has separate checks for random
traffic and pursuit dispatch (`Control/carctrl.cpp` lines 664–685).
Random traffic can add a patrol car or motorcycle only at zero stars.
At one star, nearby patrols can pursue CJ. Dispatch can send a new
pursuit car from two stars up, except during an offensive gang war or
a defense once CJ joins it. A notification alone leaves dispatch available.
The browser [rechecks both paths](../../tests/police-dispatch.test.ts)
after loading so a change in wanted level or the start of fighting can
cancel a pending spawn.

During Grove 4 Life, CJ could end up surrounded by several cruisers at
one star despite `SET_ZONE_NO_COPS` in Idlewood. The zone flag restricted
ambient patrols, while a pursuit driver leaving the car opened a slot
for another dispatch. The [pursuit regression](../../tests/browser/combat-playtest.spec.ts)
checks both wanted levels and both types of gang fighting. The
[patrol test](../../tests/browser/patrol-car.spec.ts) covers the response
of a cruiser already in the street.

### Pursuit selection, speed and stopping

A clean patrol samples cruise speed 12–15 before road and traffic limits.
For a pursuit, the supplied PC matching project’s `Control/carai.cpp`
lines 482–504 and the Android instructions at 0x3c668c agree on the
two possible orders. The older gta-reversed transcription returned 6
on the second branch. The instructions return 2. The mission numbers
in `Control/autopilot.h` distinguish 2 (ram), 4 (block) and 6 (hold the
handbrake after blocking).

| Wanted level | Block | Ram |
| --- | ---: | ---: |
| 0 or 1 | Always | Never |
| 2 | 3/4 | 1/4 |
| 3 | 1/2 | 1/2 |
| 4 through 6 | 1/4 | 3/4 |

The browser uses one uniform draw at two stars and above. Both orders
start on the road. The [selector tests](../../tests/police-block.test.ts)
cover all four outcomes of the draw. A law-enforcement rammer switches
to blocking when the suspect rides a motorcycle.

The PC project labels `UpdateCarAI` a draft. The supplied iOS instructions
also show strict approach comparisons (0x10018921c and 0x1001892ec),
the law-enforcer speed adjustment after either close branch
(0x10018a4a0–4ac), and the strict 10-unit exit test (0x10018afe0–b02c).
The ordinary approach uses less than 20 horizontal units, or less than
40 head-on. On the first close tick the car retains its previous speed.
On subsequent close ticks, a two-star chase of a vehicle uses 27 inside
10 units, 30 inside 20, and 34 farther away. Speed uses 3D separation.
For a pedestrian, the stationary cap of 10 applies strictly inside 30
units and below 0.07 native speed (0x10018b838–890).

A blocking car leads the target by 60 times its planar velocity, capped
at 0.13 before multiplication. It enters the handbrake state inside
5 units of the predicted point. The car holds until the actual target
is more than 10 units away. `Control/carctrl.cpp` lines 7001–7108 use
squared distances. At exactly 10, the car still holds and its crew
stays seated. The [browser test](../../tests/browser/police.spec.ts)
checks both decisions with a live police car and a moving suspect.
The same prediction applies on foot. For a runner moving at 8 m/s
towards a patrol 12 m away, the capped lead is 7.8 m. That puts the
patrol 4.2 m from the intercept. It begins braking on the next tick.
Previously the car aimed at the runner's feet and discarded the stop
on every tick without a suspect vehicle.
The [scripted driver tests](../../tests/script-car-missions.test.ts)
exercise the same single-precision calculations near the boundary.

### Crew behavior

- Wanted presence counts a living cruiser crew separately from its vehicle,
  and likewise counts a mounted HPV-1000 officer and their motorcycle.
  Riding in a police vehicle excludes the vehicle itself, not the officers
  inside it. The distance check uses the occupied vehicle's origin when CJ rides.
  Officers entering or leaving a cruiser count once at the door anchor during
  the seat handoff, rather than disappearing until the new representation exists.
  A Police Maverick can count even outside the police dispatch list; an empty
  script-spawned one does not count merely because of its model.
- A patrol automobile checks a sounding alarm within 20 units in 3D if it's
  an active law enforcer and not forced to stop by an arrest. A police model
  alone does not qualify. CJ can be the driver or a
  passenger of the sounding car. The foot patrol's stolen-car scan likewise
  checks the law-enforcer flag rather than the body style.
- A foot patrol's incidental chase is distinct from wanted pursuit. At pin
  `7beed6d04dc4a113dcce06e096c1d432882896de`, `TaskComplexWanderCop.cpp`
  considers cached gangsters and criminals whose active task is
  `TASK_COMPLEX_WANDER`, not those answering another event (such as ducking
  after gunfire). It takes the first eligible candidate within 10 units in
  front and in clear sight. Only a successful scan starts the 30-second
  criminal-scan cooldown.
- NPC gunfire is ignored by officers already in CJ's pursuit or eligible to
  join it while CJ is wanted. An officer excluded by the pursuit cap can
  still respond to the shooter. CJ's shots pass this filter even during
  pursuit, and another officer's shots are not automatically inaudible.
  Hearing a shot does not itself make CJ or another officer a criminal
  target. The hearing check does not change the pursuit roster.
- `CTaskComplexKillCriminal` rejects mission-created targets and the
  native `COP`, `MEDIC`, `FIREMAN`, and `MISSION1` roles. A script's assigned
  ped type takes precedence over the model's type for this check.
  An idle officer’s damage decision uses the attacker's relationship:
  `Cop.ped` selects this task for threats and neutral NPCs, not for friends.
  An already active criminal task handles damage through its suspect queue.
  Before creating this task for damage or gunfire, the event handler
  checks active weapons: a non-mission officer without a gun drawn
  quietly flees an armed NPC, tracking them with a 60-unit safe distance.
  While fighting a criminal on foot, the officer can queue five additional
  suspects. New entries are marked wanted by police, begin with a 300-second keep deadline, use the
  extended cull threshold, and scale planar removal distance by 0.3.
  Hearing a shot does not immediately switch targets; damage from another
  queued suspect can switch targets if the current one is within 25 units
  and the new suspect is not in slot zero (the unpatched PC behavior).
  After a target is lost, the closest live queued suspect takes over. When
  the officer leaves the task, its retention returns to normal; that does
  not clear the suspects' wanted flags. `SET_CHAR_WANTED_BY_POLICE` writes
  that same flag on an NPC, and it follows the NPC between seated and on-foot
  bodies without affecting CJ's wanted stars. The flag's flee-by-any-means
  responses, partner propagation, vehicle retention, and initial task setup remain
  separate from this on-foot response.
- Exterior exit ambushes reject spots within one horizontal unit of a
  pedestrian or vehicle origin. Buildings, objects and vehicles can block
  sight from the door; a pedestrian merely crossing that line does not.
- A foot officer who returns to patrol after CJ loses his wanted level waits
  three seconds before accepting a new pursuit. This is separate from the
  retry delay when a fast-moving car passes a would-be pursuer.
- Dismounted officers use the normal pedestrian distance and grace rules,
  even while their cruiser is still tracked. A reference to their cruiser
  does not make them vehicle occupants. The resolved door or bike dismount
  position is sufficient to publish an existing officer even when no
  pedestrian path node is loaded; ambient foot patrol placement still
  requires a node.
- Foot officers do not join a new pursuit if the player's vehicle speed
  squared, in native units, times the squared 3D distance to the officer is
  at least 16. This also applies when the player is a passenger; it does not
  drop officers already in pursuit. A full roster rejects an officer that
  cannot displace a farther pursuer before attempting the speed test, so
  lack of a slot does not start the three-second retry delay. Displaced
  browser pursuers wait three seconds before trying to rejoin; native
  pursuit subtasks may continue before returning control to the wander task.
- During an active pursuit, only crews given `CTaskComplexCopInCar` reboard when the player drives off. That task is assigned to district police cars and Barracks crewed above one star, not Enforcers, FBI Ranchers or Rhinos. The officer must be within 4 units of the car, and the suspect must drive a different vehicle that is not crawling (`|m_vecMoveSpeed|² × TimeStep × 50 ≤ 1`, 5.5 m/s at 30 fps) within 10 units of the officer. The police car must have health left, not be burning and not lie on its side (right vector within 0.8 of vertical).
- At one star or more, `CCarAI::UpdateCarAI` orders police-car occupants
  out when the player's cull flags include `CAM_CLOSE_IN`, regardless of
  pursuit distance. The camera's position alone does not trigger this.
  HPV-1000 riders obey the same order, without the normal low-wanted
  dismount's siren toggle.
- The Rhino has no siren in pursuit or at a roadblock. Its ordinary close
  pursuit dismount checks the vehicle's original seed, strictly above 10,000.
  The separate handbrake stop checks distance without a seed test.
- Once the wanted level is clear, `CTaskComplexPolicePursuit` sends cops back to their vehicles (the entry is limited to the go-to-door task's 50 units).
- The cop runs to the door point and walks inside 4 units, then the car's anim group plays align, open (unless the door is already open or missing, or the group never opens doors), get in, and close from inside (unless the group skips it). The door follows `CVehicle::ProcessOpenDoor`'s windows.
- A driver back in the seat takes `CTaskComplexCarDriveMission` at once: the unit resumes its far/close chase (or cruises when the wanted level is clear), even if a partner is still outside.
- `CTaskComplexCopInCar::CreateNextSubTask` restores the active law-enforcer
  flag after a successful driver or passenger re-entry, not while the officer
  is still approaching the car.
- A seated driver waiting to get out measures a crawling suspect vehicle
  using its full 3D speed and distance from the driver's seat, not the
  distance between the two car centers in the road plane.
- If the suspect dies, `CTaskComplexCopInCar` ends once its current task can
  abort. The browser cancels pending door approaches without interrupting
  boarding animations already in progress.
- When a patrol driver steps out or is pulled out, the cruiser loses
  its active duty flag. A passenger leaving keeps the flag unchanged
  (PC `TaskCarAccessories.cpp` lines 2232 and 2585). A returning officer
  restores it once seated (`TaskPolice.cpp` line 1783). This affects
  [both weapon hits and ramming](VEHICLE_DAMAGE_GATES.md#active-police-vehicles).

## Reconstructions

- The partner can interrupt active foot pursuit to re-enter from `ControlSubTask`; the original driver cannot. A displaced officer can keep the arrest subtask without taking a roster slot while wanted and more than five units (3D) from the former vehicle. At or inside five units the officer seeks the former car, refreshing the target about once a second and turning to face it within its planar collision radius plus one unit. The seek times out after 50 seconds. The existing crew recall handles boarding after the seek; it does not model every parent-task transition. When both officers are eligible, the one nearest the driver's door takes the wheel and the other takes a passenger seat rather than jacking the driver.
- `PersistPursuit` does not drop a foot officer just because the player enters a `NoPolice` cull zone. An actual collision on the preceding step can move the officer out of the roster into a stationary pistol response. Leaving the zone clears that temporary post without changing ordinary roadblock officers. The browser uses blocked lateral sweeps as its collision signal and its existing stationary combat for the response, not the full native arrest task.
- On foot, Android checks for `FallAndGetUp` with a `SimpleFall` child at `0x68fe00` and `0x67a324`. A [voluntary vehicle rollout](JUMP_OUT_COLLISION.md), an evasive dive and an active get-up share parts of the recovery timer. None of those tasks qualifies. A knocked-off rider in the fall phase can qualify before touching down if the officer is in range.
- The published IPLs contain no `POLICES_DONT_GO` attribute rows, so the foot transition is exercised with a test zone rather than claimed as an unmodified-map playthrough. The separate `CAM_CLOSE_IN` attribute does have an exterior row on the San Fierro waterfront. `CCarAI::UpdateCarAI` uses the player's flags, not the camera's, to stop active law-enforcement vehicles and order their crews out.
- A cop returning to a cruiser can resume pursuit after a failed approach.
  [Opening a suspect's door during arrest](NATIVE_ARREST_TASK.md#selection-and-waiting)
  has its own rules. The fixed driver-door path checks the 50-unit distance
  but does not arm a general 30-second arrest timer.

## Verification

- `tests/cop-in-car.test.ts`: the 4-unit, crawling-vehicle, 10-unit and unusable-car rules, and the clear-wanted return range.
- `tests/browser/police.spec.ts`: an LAPD car stops beside the player on foot and both officers climb out; while the player sits in a car next to them nobody returns; once the player drives off at 12 m/s both officers walk back, the driver climbs in through the door it left open (align, get in, close from inside), the partner takes the passenger seat, the door ends closed and the car resumes the chase.

## Marine pursuit

PC `carctrl.cpp` lines 802–815 and 909–916 select a Predator on
a water link. [Dispatch](../../src/simulation/WorldPolice.ts) now
shares the pursuit limit with road vehicles. When CJ is in a boat or
swimming, it samples loaded water links 60–110 metres away, checks
for water and an off-camera location, and keeps 40 metres clear of
other boats and cars. Streaming completion checks the location and
wanted state again.

- [Helm controls](../../src/simulation/nativeBoatAI.ts) use missions
  21 and 64. An attack predicts up to two seconds ahead using 3D range.
  The twin guns check a strict 40-metre range and a **signed** angle
  below 0.15 radians. A swimmer draws a circling course with a lateral
  offset of 12 or 26 metres determined by the boat's seed. Both modes
  retain the full steering angle even in reverse (PC `carctrl.cpp`
  lines 7490–7644).
- PC `CarAI.cpp` lines 516–531, 561–587 and 1137–1154 select a mode
  and set speed according to the task at the start of the step.
  Switching from circling to attack keeps cruise speed 10 for that
  step. [Tests](../../tests/police-boat.test.ts) check both directions,
  all wanted levels and the split between attack and scripted go-to.
- Above one star the boat carries a driver and a pistol officer attached
  at local (0, 3, 2). The officer uses the standing gun task, stays
  outside the foot pursuit roster and ignores collisions with the
  supporting hull. The normal population distance test used to remove
  this officer almost immediately. PC `Population.cpp` lines 357–358
  skip that test for vehicle attachments. Explicit area clears remain
  separate.
- The driver uses the same armour calculation and critical-hit rules as
  a seated patrol officer. A fatal hit checks whether the driver can
  leave the hull immediately. The automobile's two-second delay applies
  only to cars (PC `TaskBasic.cpp`, `CTaskComplexDieInCar`). Losing
  the driver releases the helm and the pursuit slot.

The [browser test](../../tests/browser/police-boat.spec.ts) places CJ
at the helm off Los Santos, sets two stars and observes actual dispatch,
the driver's pose, a twin-gun volley, an independent pistol shot by the
officer on deck and a change of course when CJ swims. It checks that the
officer fires without requiring a hit. CJ boards again to end the swim
task. The test delivers a wound through the seated hit handler, then
fires a pistol through a hull contact at the rendered pilot's head.
The muzzle is staged and spread disabled. Chromium and WebKit verified
that the helm and target are released, then checked cleanup after
clearing wanted and leaving the area.

PC `carai.cpp` lines 1644–1677 refresh a one-second wait on every
step that a wanted suspect is on the wrong terrain for the unit.
[Road patrols](../../tests/browser/police.spec.ts) wait for swimmers
and boat occupants. [Boats](../../tests/police-boat.test.ts) wait for
pedestrians ashore and occupants of cars and bikes. An aircraft starts
neither wait. The mission and cruise speed still update. The steering
task applies 0.2 brake without handbrake through the first step beyond
the deadline, then resumes on the following step (`carctrl.cpp` lines
5149–5159). Previously the car could immediately resume a boost and
the boat could abandon its wait less than a second after reboarding.

PC `carai.cpp` lines 93–119 and 1341–1371 return visible patrols to
cruise when wanted clears or the police back off. A no-police zone
sets mission zero. The old helm always applied the handbrake. The
[water route](../../src/simulation/boatRoutes.ts) uses the same
junction selector and path steering as road vehicles. The search
restricts both ends of a link to water, including the first join near
shore. All 3,316 outgoing links on 1,596 water nodes in the supplied
map have navigation records. Patrols and civilians share the
[boat traffic check](#civilian-water-traffic).

The [patrol test](../../tests/browser/police-boat.spec.ts) keeps one
hull visible by disabling off-camera removal. The boat moves under
power at cruise setting 8 and resumes pursuit at two stars. On the
next stand-down it reacquires at one star and starts a block at speed
25 with no twin-gun volley. [Unit tests](../../tests/police-boat.test.ts)
cover the close approach and handbrake. At an offset of eight metres
on each axis the driver leaves the boat. The test stages that offset
and checks the live officer's 83 health and 17 armour after release.

The officer's spoken warnings remain open.

### Civilian water traffic

A water start in [traffic creation](../../src/simulation/WorldTraffic.ts)
previously ended the attempt. It now uses group 29 of the supplied
`cargrp.dat`. The Squalo, Speeder and Jetmax draw 25–35 and the other
five hulls draw 15–24 before truncation. PC `carctrl.cpp` lines 802–822,
932–949 and 1211–1250 require a 40-metre clearance check, a valid water
level and physics control. The browser also rechecks population capacity
and visibility after the model arrives.

The [roster](../../src/simulation/boatRoutes.ts) represents two loaded
models with a chance of a third. This approximates the streaming pool.
Live hulls supply the reference count. The least referenced model wins,
then the least used. A winner used twice is ineligible, even when another
model has fewer uses. A failed spawn consumes no use. See
[model and placement tests](../../tests/boat-traffic.test.ts),
`Streaming.cpp` lines 3219–3224 and `LoadedCarGroup.cpp` line 113
in the pinned reversed source.

The [browser check](../../tests/browser/boat-traffic.spec.ts) places CJ
at (2668.5, −2714.5), treats the spawn circle as off camera and speeds
up the search cadence. The normal selection, lane and approach checks
remain active. Both Chromium and WebKit showed a moving boat with a
rendered driver and a matching seated hit target. The test stages a
takeover and identifies the former driver in the pedestrian pool by
model and 77 health. PC `TaskCarAccessories.cpp` lines 1637–1654 put
the previous driver out on a seat change. A departing driver now tries
the deck before the side of the hull. The [walk to the wheel](PLAYABLE_BOATS.md#taking-the-helm)
has a separate keyboard test. `VehicleModelInfo.cpp` lines 705–706 give
boats [zero passenger places](../../tests/native-vehicle-passengers.test.ts).
The second officer on a Predator is attached to the deck.

PC `Control/carctrl.cpp` lines 2349–2364 and 2621–2654 check the other
vehicle's collision centre within 14 m on each horizontal axis. Its
height must be within 3 m of the projected forward line. At a 50 cm
gap behind a Reefer heading north, the Squalo, Tropic, Marquis and
Jetmax all miss the first check. Turning both hulls 45 degrees lets
all eight civilian models see the Reefer. Pitching the bow down by
0.2 radians fails the height check. The [geometry test](../../tests/boat-deck.test.ts)
uses the published collision bounds.

The browser test places the slower Reefer ahead and astern on the
closest diagonal at a fixed instant. It checks both pedal decisions.
PC `carctrl.cpp` lines 2737–2755 let one of two opposing drivers
break a standstill after 15 seconds. [The test](../../tests/boat-traffic.test.ts)
checks the exact time boundary and excludes CJ's boat. As with the
road driver, first-seen order stands in for pointer order. The chosen
driver blends the initial speed floor with the original cruise speed
and steers around traffic on subsequent steps. Sustained avoidance
during turns and a full standstill recovery at sea remain open.

## Wanted helicopters

### Dispatch and model selection

In the supplied Android 2.11.311 arm64 `libGame.so`,
`CWanted::NumOfHelisRequired` (0x4c66bc, table 0x25dad0) requests one
helicopter at three stars and two at four through six. Lower levels and the
police back-off flags request none. `CHeli::UpdateHelis` (0x6c97f0) also
zeros demand when `SWITCH_POLICE_HELIS` disables dispatch, the player is
in a no-rain zone, the current area is nonzero, or either weather ID is 19
(sandstorm).

`CWanted::UpdateEachFrame` restores news eligibility when wanted demand
falls to zero. `CStreaming::StreamVehiclesAndPeds` requests the VCN Maverick
only for two aircraft with that flag enabled. Dispatch selects the VCN
Maverick (488) when eligible, a Police Maverick (497) is present and neither
wrecked nor drowning, and neither slot holds a 488. Otherwise it selects
497. Destroying a VCN Maverick clears eligibility, so sustained four-star
demand can bring a second Police Maverick.

The check at 0x6c9948–0x6c99d4 waits for the selected model to be resident
and game time to exceed the deadline. It advances the deadline by 15,000 ms
from the current time even if demand is already met. It fills at most one
slot per check, always the first vacancy. Both occupied slots count before
cleanup, including departing or wrecked aircraft. The browser rechecks
demand and model selection after loading and discards superseded requests.

### Placement and flight

`CHeli::GenerateHeli` (0x6c9bf0–0x6c9e38) draws an angle of
`(rand() & 255) * 0.02453125` radians and places the aircraft 250 units
from the player along that bearing, facing back towards the player. If
either horizontal coordinate exceeds 3000 in magnitude, it reverses the
bearing once. The normal height is 50 above the player origin. A candidate
strictly within 350 horizontal units of native XY (−2322, −1653) instead
spawns directly over the player at the greater of 560 and player Z + 200.
Both paths enforce a minimum of 20 above `FindGroundZForCoord`. Rotor
speed starts at 0.165.
The response rotor gains 0.001 per game frame up to 0.22
(`CHeli::ProcessFlyingCarStuff`, 0x6c8b18–0x6c8b98).

| Aircraft | Mission | Cruise speed | Initial max / min altitude | Breaks off below |
| --- | ---: | ---: | ---: | ---: |
| Police Maverick | 40 | 70 | 20 / 12 | 230 health |
| VCN Maverick | 41 | 35 | 30 / 27 | 300 health |

Mission 40 uses `SteerAIHeliAsPoliceHeli` (0x3d908c). Mission 41 shares
`SteerAIHeliToFollowEntity` (0x3d8da8) with mission 39. Both update the
destination from the target and set the maximum altitude field to at least
the target's height, with a floor of 6 units rising to 25 beyond 50 units
of horizontal separation. `FlyAIHeliInCertainDirection` (0x3dc4e0) probes
for obstacles and ground clearance and drives the flight controls. A news
helicopter moving below 0.01 horizontal speed in native units turns its
bearing by 90 degrees inside its target distance and halves the clearance
used for that ground probe. The browser tracks the player origin on foot
and the occupied vehicle centre while riding.

### Searchlight and gunfire

In `CHeli::ProcessControl` (0x6c7c58–0x6c7f0c), mission 40 tracks
the player on foot or in a surface vehicle. Each aircraft starts with
six zeroed samples per horizontal axis. Once per second it records the
target's position plus two seconds of velocity. Aim interpolates between
the third and second newest samples and follows the current height.
Intensity is full through 40 horizontal units and fades to zero at 60.
The news pilot has no pursuit light or gun.

The firing clock resets below 0.9 intensity or when aim misses the target
by more than seven horizontal units. On foot the delays at three, four,
five and six stars are 10, 5, 3.5 and 2 seconds, halved in a no-police
zone. A vehicle gets a five-second delay. The first firing opportunity
checks the building ray from local (0, 3.5, −1) and restarts the delay
under cover. Each 20-damage round advances both ends by three units
along the sightline, with horizontal spread at the far end. The next
delay is 150 or 400 ms (0x6c7f10–0x6c82a4). The anonymous round checks
the surface's see-through flag (`FireOneInstantHitRound`, 0x7013b4–0x7013ec).

Gunfire also works in daylight. From 19:00 until 06:00, `PreRender`
transforms the lamp at (0, 3.5, −0.3) and draws the cone to the first
building or ground hit. The radii are 0.05 at the bulb and 20 at a range
of 100. Beam brightness follows the day/night balance and the pool fades
with intensity (0x6c90d4–0x6c9188, 0x6c9e74–0x6c9eec, 0x6ca350–0x6ca398
and 0x6ca6e4–0x6ca700). The two response lights share the renderer with
the eight script lights. They have no script handles.

A player driving the Police Maverick cannot switch on this lamp with
the horn in Android 2.11.311. The toggle exists at 0x6c7a64–0x6c7a8c,
but `CPad::HornJustDown` filters out helicopter subclass 3 at
0x49d7bc–0x49d7d8 before it checks the touch button.

### SWAT descent

Each police helicopter carries four officers. `SendDownSwat` (0x6c82b0)
checks the resident SWAT model, a 1-in-128 draw per game frame, distance
up to 50 and speed up to five units per second. The ground below the
seat must be dry and within 2.5 units of the player origin. Slots run
from 3 to 0. A script retaining model 285 can make SWAT available at
three stars. The browser reserves a seat while the officer loads.

The helicopter and `CREATE_SWAT_ROPE` use the same eight slots as
cranes and winches. Type 8 starts folded along local X and unrolls
under gravity. The officer samples the 32 nodes at 0.15 rope lengths
per second (0x4ba0e0–0x4ba158, 0x659eb0–0x65a0bc). A missing line
or a ground check within two units of the feet ends the task. Only the
helicopter disables the rider's physical collision on deployment.
A normal script order waits for release at 20 HP or above. Immediate
clears, critical damage, death, fire, drowning and water cannon impacts
can interrupt the descent (0x659b0c–0x659c48). Release restores collision
and clears the rider's velocity.

A full pool returns zero, which passes the sign check at 0x6c84f4.
The helicopter still uses the seat and the officer drops. The seat
registers its top for 170 game frames even after that failure. A slot
opening later can produce an empty line. The last frame rotates the
release impulse with the aircraft, then clears its world vertical
component (0x6c7b18–0x6c7ba8). Scripted tops instead stay pinned for
4000 ms. Both lines fall until the top drops below Z = −50. The browser
also bounds the lifetime of a released helicopter line by its estimated
fall time when physics stops outside the 200-unit camera range.

`CRope::Render` checks horizontal distance to the top (under 120)
and a sphere of radius 20 at node 16 (0x4b935c–0x4b9374). The renderer
uses the current draw camera for both tests, including scripted cuts.

During descent `CTaskComplexUseSwatRope::ControlSubTask` requests speech
context 177 (0x65a08c–0x65a0bc). Both helicopter and scripted descents
share the seven-second repeat delay plus 1–1000 ms jitter. Model 285
cycles through SWAT1, SWAT2, SWAT4 and SWAT6. The 32 phrases are the
original samples in banks 407–410 of the supplied Android `spc_ea.osw`.
Rebuild them with `python3 scripts/content/package-swat-speech.py /path/to/file.apk`.
The packager verifies the game, model list and speech archive before
copying the referenced clips.

### Departure and cleanup

After steering, damage below the threshold in the table switches the
pilot to mission 42 while preserving its altitude settings. When demand
falls, `UpdateHelis` keeps the first active slots in index order and assigns
mission 42 to surplus aircraft with both altitude fields set to 100
(0x6c9b20–0x6c9b94). `SteerAIHeliFlyingAwayFromPlayer` (0x3d91a4)
turns directly away from `FindPlayerCoors` and steers with distance 1000
and target braking disabled.

An aircraft already on mission 42 keeps its slot until its 3D distance
from the player exceeds 170. Wrecked and drowning aircraft release their
references and remain in the world for normal cleanup (0x6c99d8–0x6c9b1c).
The browser protects occupied aircraft, entry and exit transitions, remote
control and pending explosions from dispatch removal.
Taking the controls displaces the response pilot, so bailing out or
leaving the aircraft parked cannot restart pursuit. Riding as a passenger
preserves the pilot.

### Pilot hits and crashes

`CHeli::TestSniperCollision` checks the pilot seat, skips bulletproof
aircraft, writes the rotation balance and clears the remaining SWAT seats
(0x6ca820–0x6ca9d0). For a non-player helicopter other than models 465
and 501, the first `CHeli::BlowUpCar` sets health to zero and starts
mission 58 (0x6cab14–0x6cab4c and 0x6caeb8–0x6caec4). Crash steering
continues. The helicopter keeps its slot until impact or a second
destruction call produces a wreck. Only then do the passenger deaths,
vehicle statistics, explosion and news eligibility change. A lethal
explosive hit can arm the bomb timer before the first call.

`CAutomobile::ProcessCarOnFireAndExplode` advances the burn clock by
one fifth of the integer time step for fires started in flight on
full-size aircraft. Ground fires and RC aircraft use the full step.
The threshold is strictly above 5000 ms (0x6a4174–0x6a4208 and
0x6a4548–0x6a45a0).

The RC Baron, Goblin and Raider use the three-unit RC explosion
(type 12), without a full aircraft's follow-up rockets or fires
(`CHeli::BlowUpCar` 0x6cae30–0x6cae68, `CPlane::BlowUpCar`
0x6d0e4c–0x6d0e6c and `CExplosion::Update` 0x6f6af8–0x6f6b00).

### Verification

`tests/native-heli-dispatch.test.ts` covers timing, model selection, slot
reuse, loading races, placement and departure boundaries.
`tests/native-heli-ai.test.ts` covers steering and damage transitions.
`tests/browser/high-wanted-response.spec.ts` checks airborne placement
with the shipped aircraft and news replacement in free roam.
`police-heli-response.test.ts` checks fixed-clock timing, real roof
collision, transparent triggers and daylight fire. The browser tests
`police-helicopter`, `police-rappel`, `response-heli-crash` and
`response-heli-takeover` cover the pursuit, moving rope, landing, pilot
hit, descent, replacement, and control changes. The landing and crash
tests stage the aircraft over Grove Street. The pursuit test lets it fly
in from its generated position.

## Officers outside interior exits

[`CreateWaitingCoppers`](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Population.cpp)
requests up to 1/2/4/5/6/7 officers and 0/0/1/1/2/2 abandoned cars at one through six
stars. Placement can fall short when road nodes or clear ground are unavailable.
The officers face the exit and attack on foot without using ordinary pursuit
slots. Above one star they start with a drawn pistol. The browser uses the
resident district car and officer selectors, and cancels delayed placement
when a new entrance transfer begins or the wanted level changes.

## Officers on foot

Wandering officers scan nearby pedestrians in scanner order and look for an
eligible wanderer in front of them within 10 units. A script-created
gangster or criminal with the default stand-still task is not a wanderer.
Buildings and objects
block that sight check; vehicles, other pedestrians, and map dummies do not.
An accepted scan records event 25 (priority 1) for the officer and event 26
(priority 2) for the suspect, so scripts can observe both responses.
The chase response replaces the wander task, so the officer does not scan
for alarms, stolen police vehicles, or other criminals until the chase ends.
Acquiring a wanted star does not cancel that seek or count the officer
towards CJ's pursuit cap; a free officer can still join it.
The 30-second wait after spotting a criminal still runs on game time.
The seek follows a node route toward the last sampled target position,
refreshing it about once per second. The officer turns to face the target
after reaching it, or stops for a one-second tired animation when the seek
times out, before becoming available for player pursuit again.
The chased NPC's `CEventPedToFlee` starts an untimed sprint, separate from the
cop's seek timer. The NPC checks the cop's position once a second and retargets
after one unit of movement in 3D. Unless the cop is removed, the NPC flees until
more than 100 units from both the accepted cop position and its own starting point.
A wandering cop only checks the
player's current automobile, including when riding as a passenger, for an active alarm and raises the wanted floor to
one star strictly inside 20 units in three dimensions. Alarms in unattended
cars do not divert dismounted pursuit crews (`CTaskComplexWanderCop`).

## Roadblocks

Dynamic blocks use the shipped `roadblox.dat` node table. Eligible vehicle
pursuits roll as the player enters a node's 90-unit range. Scripted blocks
activate within 90 units without requiring a vehicle or any wanted stars;
clearing a script registration or leaving its range cancels queued placement.

[`CreateRoadBlockBetween2Points`](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/RoadBlocks.cpp)
fits up to five abandoned cars using collision dimensions. Across-parked cars
face the player's side and open their front doors for cover; Barracks always
park along the line. Rows laid out with up to three cars allocate two guards per
car, while longer rows allocate one. Guards spawn beside the cars once the
player is within 54.5 units in 3D, with offsets scaled by the collision-sphere
radius relative to the city's default police car.
Guards start with ten seconds of population grace and the extended 65-unit
hard removal distance; their link to a car does not exempt them from culling.
The browser uses a terrain-normal check for the native steep-slope rejection.
Police blocks also place up to eight physical `DYN_ROADBARRIER_6` props (the
native `MI_ROADWORKBARRIER1` index), spaced
by their collision width plus half a unit, five units toward the player.
They are replaced when a nearby block rebuilds and expire after ten minutes of
simulation time. Scripted gang blocks park along the line with extra half-unit
spacing, can use burning wreck props or damaged cars, and skip the police
barrier row. Non-law cars get standing, armed guards whose appearance comes
from a locally represented gang but whose ped type and weapon pool are GANG1.
Wrecked cars are scorched without a blast. The fire manager uses the native
entity-specific timers: about 60 seconds on a wreck prop and 3–4 seconds on
a vehicle. The script opcode's gang flag
interpretation, civilian resident fallback pool, and static wreck physics are
browser adaptations. Terrain
alignment, asset residency, clearance, and cleanup of other temporary objects
also differ. At high wanted levels the roadblock chooses a special
car only after its vehicle asset has loaded. If the matching officer is not
ready when guards are created, the city officer substitutes for it.

SWAT, FBI, and army overrides can request those assets without changing the
wanted level. Pursuit dispatch rolls for ready SWAT first, then considers FBI
and army only when SWAT is not required or not ready. Roadblocks pick army,
FBI, then SWAT, falling back to the district vehicle if the selected model is
unavailable. The flags reset with wanted state; no script setter is exposed.
Decoded special-response vehicles are retained while required or in use. The
officer remains resident until its vehicles and tracked crews are gone. The
browser releases these assets then rather than waiting for native memory pressure.

Default city and rural police cars need both their vehicle and officer models
resident. While a new district streams, car creation searches the other
resident pairs in native district order; ambient foot cops can use a loaded
officer even before that district's car arrives. The browser keeps the
departing pair until the replacement is ready and its tracked units are gone.
The native streamer marks old models deletable instead of evicting them on
that exact tick. City motorcycle patrols alternate on the native 30–50 second
timer below three stars and honor `SWITCH_COPS_ON_BIKES`. A patrol needs both
the HPV-1000 and `lapdm1` rider models. The rider is a cop in the seat and
after dismounting; a police roadblock skips creation if only the selected
motorcycle would be used. The browser keeps a car pair ready in parallel;
mounted patrols can join a pursuit and count against subsequent ground dispatch.
They approach directly inside 20 units and return to the road beyond
50. Inside 10 units the rider dismounts for a suspect on foot or in an
overturned vehicle. For an upright vehicle, `carai.cpp` lines 1218–1231
give COPBIKE a 20,000 ms limit. Movement at 0.05 native speed or faster
resets the timer. Each tick adds whole milliseconds to a 16-bit counter.
At 60 Hz the [rider test](../../tests/police-bike-pursuit.test.ts)
stays mounted at 1,250 frames and dismounts at 1,251. The browser requires
clear ground before releasing the rider.

The close steering order has its own 10-unit threshold in 3D
(`carctrl.cpp` lines 5510–5548). It applies full service brake, zero gas
and zero steering inside that radius. An officer can therefore brake
and stay mounted while the suspect drives. Farther out, the original
front test multiplies both forward components by the X difference.
When positive, the rider chooses between two points four units to
either side of the suspect vehicle. The comparison includes height
and takes the left point on a tie. The [patrol test](../../tests/browser/patrol-car.spec.ts)
reverses the target heading in place and checks the steering direction.

While the mount is in close pursuit and
has not been ordered to stop, its officer can fire a silenced pistol using
the shared NPC drive-by task (50-unit abort range, frequency 50, all
directions). The officer uses the four directional `cop_dvbyz` clips and
shows the silenced pistol while aiming. The motorcycle siren starts on the
close approach and stops on return to the far route, return to patrol, or a
dismount at one star or below. Exact native shot timing, dedicated
motorcycle dispatch, and some set-piece behavior remain open.

### Set-piece dispatch

PC `setpieces.cpp` 77–350 checks both wanted level and travel mode.
Officers and alley cars require a player on foot with at least one star.
Quick blockers and rammers require a vehicle and at least two stars.
Each quick spawn checks the vehicle's approach separately. The browser
uses the occupied vehicle's position and velocity, including passenger
rides and bikes. The [dispatch matrix](../../tests/native-set-pieces.test.ts)
checks all eight types. This corrects an earlier reading of combined
conditions in the community reconstruction.

Foot officers have ten seconds of removal grace and extended culling
distance. If a required second officer fails, the first is removed and
the pair can retry on its next frame slice. Only a successful pair starts
the four-second cooldown. A quick pair can succeed with one car.
Slow and medium cars have 25 seconds of removal grace, quick cars ten.

PC `carai.cpp` 1094–1121 switches from the fixed destination to the player
strictly below 1.5 units. Losing the wanted level in the initial approach
returns the car to patrol. Phase two orders the crew out below 13 units,
above 70 units, or when the law backs off. `MISSION_STOP_FOREVER`
zeros cruise and prevents automatic patrol resumption; a driver who reboards
can still take a new driving task. A driver with `CTaskComplexCopInCar` waits
before getting out and can take a new pursuit mission if the suspect drives off.
Quick cars start in the mission assigned by the set piece, without a forced
siren. [Live checks](../../tests/browser/native-set-pieces.spec.ts) cover
the launch, distance boundaries and failed officer pair.

PC `carctrl.cpp` 7111–7170 keeps the blocker's wheels straight. It adds
0.1 times the player's forward vector to player velocity, then predicts
when the player crosses the blocker's line. A zero lateral speed uses
0.01. A past crossing gives coasting. Otherwise the driver uses one
tenth of the predicted longitudinal gap as pedal demand, capped at full
pressure. Negative demand brakes a moving car and reverses a stationary
or reversing one. Brake pressure above 0.95 also applies the handbrake.

PC `carai.cpp` 1122–1134 and iOS 0x1001890c0–0x100189178 switch the
blocker to close pursuit if the player exits or moves **away** faster
than 0.05 game speed units along the horizontal direction from blocker
to player. The length divisor has a minimum of 0.001. [Controller
tests](../../tests/native-car-ctrl.test.ts) check the cutoff and pedals.

Cars and barriers query their rotated collision bounds before placement. A
slot can clear up to two overlapping ambient entities, but not the player
or mission entities. Buildings and dummies are excluded from the clearance
query; game objects still block it. Roadblock cars whose guards are still
pending are kept. More than two overlaps reject a slot without removals.
Otherwise, earlier removals remain if a later protected entity blocks the slot.
Vehicles, pedestrians, loaded script objects, uprooted map props, and temporary roadblock props use their native collision radius
around the entity origin against the inverse-rotated cube corners. Matches are
processed by the first repeat sector visited, then vehicle, pedestrian, and object.
Provider order approximates insertion order within a list; other props still use
Rapier overlaps.
Roadblock cars use the front and rear wheel-line road placement before the
native `up.z > 0.94` slope check. Ordinary distance cleanup gives a newly
placed roadblock car seven seconds before it can be removed.
Guards activate strictly within 54.5 units of the remote vehicle, occupied vehicle,
or CJ's ped origin, in that order. They use the higher of two ground probes and
start with the native fixed heading. Camera-specific centre overrides are not modelled.
The [gang guard check](../../tests/browser/roadblock-crew.spec.ts) records
the resident models when the guards are requested. Streaming can replace
a model before the guards appear. A guard whose model finishes loading
after its roadblock was removed is not published.
The roadblock's scripted attack applies even at zero stars and does not consume an
ordinary foot-pursuit slot. Unlike door ambushes, roadblock guards receive the
default `CTaskComplexKillPedOnFoot` without `waitForPlayerToBeSafe`. An
everybody-back-off interruption puts both police and gang guards on a
two-second pause and ends that scripted attack rather than resuming it
when protection clears. Gang guards return to standing when no other
event gives them a task.
Once on foot, the guards are deletable even if their car is still registered.
Scripted area clearing removes only those inside its bounds, without removing
the vehicle or exempting a guard because of its crew record.
Spawn clearance uses the same actor ownership check as area clearing:
active gang-war fighters and player-group members are not disposable
obstructions, even when a group allocator is not issuing a follow task.
Barriers trace down from two units above their placement point to world
height −1000, matching the endpoints of `FindGroundZFor3DCoord`; the browser
uses fixed, non-sensor colliders excluding known objects for that ground query.

## Overtaking and oncoming vehicles

The [maneuver selector](../../src/simulation/pursuitManeuver.ts) follows
PC `carai.cpp` 1522–1613 and `carai.h`. It runs in the ram, block and
motorcycle approach missions while the player has a vehicle. A temporary
boost can change on the next step. A waiting driver or one turning on
the handbrake finishes the action first.

When a faster player approaches from behind, a driver more than 12
units away waits for 250 ms. A 250 ms boost takes priority inside
20 units when the normalized horizontal headings have a dot product
above 0.8, player speed exceeds 0.6 and the pursuer trails by more
than 0.2 in game speed units. The driver aims 120 steps ahead, clamps
the angle and adds 0.012 forward speed per 50 Hz step before applying
full gas. PC `carctrl.cpp` 5341–5355 also applies this velocity change
for script action 23.

Opposing headings below −0.8 trigger a two-second handbrake turn
inside 45 units when player speed exceeds 0.3 and pursuit speed
exceeds 0.5. The signed projection on the driver's right axis must
be strictly inside ±15. Zero selects the right turn. On its roof a
car refreshes a one-second wait while the up vector's vertical component
is below −0.7. WAIT and BRAKE reset both the collision and movement
timers at expiry. The branch at iOS 0x10019881c shares the second
write at 0x100198c64.

[Boundary tests](../../tests/pursuit-maneuver.test.ts) exercise the
overlap, normalized forward axes, turn side and height. The
[patrol comparison](../../tests/browser/police.spec.ts) measures the
body velocity and pedals of a patrol and a scripted rammer. The
[motorcycle check](../../tests/browser/patrol-car.spec.ts) covers
a boost followed by a handbrake turn on an active patrol bike.

## Passenger pursuit warning

PC `carctrl.cpp` 5453–5459 asks a passenger to speak when a law
enforcement driver executes the close ram mission and the player's
vehicle exceeds 0.4 horizontal speed. Context 38 uses the existing
eight-slot wraparound selection. A muted first passenger still ends
the search. The [live test](../../tests/browser/passenger-speech.spec.ts)
uses a seated passenger and checks the request at and above
the speed cutoff with speech enabled or disabled. The supplied
passenger packs contain context 37 for stunt jumps. The pursuit
recordings and playback verification remain open.

## Temporary driving controls

PC `setpieces.cpp` and `setpieces.h` give a quick ambush car 100 ms of
GOFORWARD. The car starts with straight wheels and half throttle. In
`carctrl.cpp` 5215–5305 the controls still apply at the deadline and on
the first step past it. That step clears the action for the next update.
The [ambush test](../../tests/browser/native-set-pieces.spec.ts) samples
a blocker at launch, at 100 ms and on both sides of the handoff.
[Script tests](../../tests/script-car-missions.test.ts) cover actions
6–11 and 20–21. Road traffic and bikes also submit the final controls
before returning to normal driving.

## Reversing after a collision

PC `carctrl.cpp` 5171–5214 and 5322–5340 agree with iOS
`0x10019887c`, `0x100198a24–0x100198b00` and `0x100198bb4`.
Ordinary reverse mirrors mission steering and brakes at half pressure
above 0.04 forward speed. Straight reverse holds the wheels centered
and brakes above 0.1. Both back up at half throttle at the cutoff.
Reversing turns immediately use three-quarter throttle and steer to
the signed limit for the full three-dimensional speed.

On the first step past the deadline the car still consumes the reverse
command. Ordinary reverse and turns reset the contact timer then.
Straight reverse leaves that timer alone. The movement timer and time
of the last attempted recovery stay independent. The [persistent
contact test](../../tests/script-car-missions.test.ts) follows the
same blocked driver through all four recovery attempts. The
[browser checks](../../tests/browser/script-car-drive.spec.ts) use
a moving car and check the return to mission controls. The [police
check](../../tests/browser/police.spec.ts) separates two colliding
cars and observes the final reverse and first pursuit frames.

## End of a far-mission route

The supplied PC `Control/carctrl.cpp` lines 3749–3766, 4349–4449 and
5869–5906 distinguish the route search from direct steering. An earlier
note described a 60-unit fallback. The browser was actually picking
a random continuation. At a node decision a pursuing patrol now checks
the route towards the player. When a city route runs out, the closest
heading wins. The car can double back at a dead end.

In the countryside and desert, a failed search within 50 or a route
cost over three times the horizontal gap switches a rammer or blocker
to direct pursuit. The first tick aims at the current target. The next
tick uses the close mission's lead or ram offset. The
[desert patrol check](../../tests/browser/police.spec.ts) starts at
(625.125, 2485.5) near Verdant Meadows. The old patrol continued along
a route with 60 links remaining. The new one heads directly to
(640.75, 2451.375). The [scripted pursuit](../../tests/browser/rural-pursuit.spec.ts)
checks the same detour with a mission driver.

Beyond 50, a cruiser attempts to rejoin from its current position.
`carai.cpp` lines 779–789 and 867–878 and `carctrl.cpp` lines 9089–9122
keep the close mission on failure. The browser test removes the road
area for one tick. Restoring it permits the return to road pursuit,
which clears the siren and horn. Off-road recovery after a collision
still uses browser estimates for lateral distance, height and delay.

A cruising patrol counts road segments longer than 16 towards its next
lane change. During pursuit the ram, block, follow, kill and drive-by
orders hold their lane subject to the available lanes and script flags
(`carctrl.cpp` lines 4196–4230 and 4511–4540). Far escorts use the
distance between navigation points to update the countdown.
The [scripted lane tests](../../tests/script-car-missions.test.ts)
check that six pursuit orders consume no random lane draws.

## High-wanted crews

New district cruisers in ambient traffic use CJ's wanted level when the
crew is created: a partner is guaranteed from two stars, and from three
stars the driver and then (if needed) the partner get the shotgun roll.
Existing crews do not gain new occupants when the wanted level changes.
An already cruising car flagged as an active law enforcer orders its crew out, rather than starting a driving
pursuit, when a wanted CJ is strictly less than 10 units away along each
horizontal axis. Both that transition and the close-pursuit crew stop set
cruise speed to zero. A driver assigned `CTaskComplexCopInCar` still uses the
driver delay; the ambient cruise-speed roll is independent of that crew
assignment.
Close-pursuit cruisers use the occupied vehicle's speed and orientation,
including when CJ rides as a passenger, instead of treating him as a pedestrian. They switch from
ramming to blocking a bike and do not dismount beside an upright, moving
bike merely because it is within 10 units.
The default foot-officer model can fall back to a resident motorcycle
officer after the four district models; car-only dispatch still requires a
district cruiser and its officer to be resident as a pair.

An Enforcer carries four SWAT officers; a Rhino carries one Army soldier;
a Barracks carries an Army driver and partner at six stars. The Barracks
uses the district cars' optional shotgun allocation, but
`CTaskComplexPolicePursuit::SetWeapon` keeps a soldier's active M4.
The script seat and exit paths now report the same active weapon.
The free-roam scenarios type the wanted cheats and move CJ with the normal
controls. They select specific dispatch draws after asset streaming, so they
verify vehicle and crew composition, not natural dispatch frequencies.

Door-exit ambush officers need a clear grounded placement, not a pedestrian
path node. Their `CTaskComplexKillPedOnFoot` is independent of the normal
pursuit roster: the everybody-back-off flag pauses their attack for up to
ten seconds. They resume if the flag clears while waiting.
## Aiming at an officer

`CEventGunAimedAt::AffectsPed` reports `CRIME_AIM_GUN` when an eligible officer
sees CJ aiming, then admits the event. Reporting does not replace the officer's
response: the on-foot handler still checks event priority, active flight,
weapon state and the applicable decision maker. A scripted decision can
therefore select a response even though the crime has already been reported.
