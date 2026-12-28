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

Ambient patrols use their sampled clean-wanted cruise speed (12–15)
before road-link and traffic limits, rather than all driving at 12.
In `CCarAI::UpdateCarAI`, close RAM/BLOCK missions keep their wanted-level
cruise inside the switch distance. Their branch calls `MellowOutChaseSpeed`
only beyond that distance; the APPROACH mission used by cop bikes is separate.
On that close approach, the bike uses the pedestrian suspect's actual
three-dimensional movement speed. The stationary slowdown applies at or
inside 30 units and strictly below 0.07 native movement units.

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
  The 20-unit approach and 10-unit dismount boundaries are inclusive.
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
- A cruiser loses its active law-enforcer flag when a slow pull-out removes
  the officer from the driver's seat, even before CJ takes the wheel
  (`CTaskSimpleCarSetPedSlowDraggedOut::ProcessPed`). Pulling out the front
  passenger does not clear it.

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
They follow road links until they get within 20 units, then approach directly,
returning to route following beyond 50 units. Within 10 units the rider
dismounts for a suspect on foot, in an overturned vehicle, or in a vehicle
stationary for at least 2.5 seconds. The browser brakes and requires clear
ground before releasing the rider. While the mount is in close pursuit and
has not been ordered to stop, its officer can fire a silenced pistol using
the shared NPC drive-by task (50-unit abort range, frequency 50, all
directions). The officer uses the four directional `cop_dvbyz` clips and
shows the silenced pistol while aiming. The motorcycle siren starts on the
close approach and stops on return to the far route, return to patrol, or a
dismount at one star or below. Exact native shot timing, dedicated
motorcycle dispatch, and some set-piece behavior remain open.

Foot-police set pieces give their officers ten seconds of removal grace and
the extended cull distance. If a required second officer fails to spawn,
the first is removed, but the setup still starts the native four-second
cooldown.
The native foot-officer and quick-car-pair triggers reject a below-threshold
player only when the player is in a vehicle. A foot-officer set piece can
therefore spawn at zero stars without turning into a wanted pursuit. Set-piece
cars get their own distance-cleanup grace: 25 seconds for slow or medium
pairs and ten seconds for quick cars.

Slow set-piece cars switch from their fixed destination to the player within
1.5 units. On a later update, phase two orders the crew out within 13 units,
at 70 units or farther, or when the law backs off. `MISSION_STOP_FOREVER`
zeros cruise and prevents automatic patrol resumption; a driver who reboards
can still take a new driving task. A driver with `CTaskComplexCopInCar` waits
before getting out and can take a new pursuit mission if the suspect drives off.
Quick cars start in the mission assigned by the set piece, without a forced
siren. Forward-and-back blockers enter close blocking if the suspect leaves
the vehicle or moves toward the blocker faster than 0.05 native movement
units per frame along the direction to the blocker. Only the unreversed
steering within the forward-and-back phase uses the ram intercept as a proxy.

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
A guard whose model finishes loading after its roadblock was removed is not published.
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

## End of a far-mission route

- A police car on a FAR mission routes over the car paths to the node nearest
  the player. Before this fix, a car that reached the end of that route took
  the longest road leading on and drove away, then re-routed back three
  seconds later. Near a player on foot it could circle for as long as the
  wanted level lasted.
- Now, with the route used up and the player within 60 units, the car stays on
  its last link and drives at the player. The existing close switch (20 units,
  or 40 head-on) and the crew exit at 10 units then take over.
- This is authored: the native car AI stops at the route's end, but when its
  crew leaves the car there is set in stubbed code.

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
