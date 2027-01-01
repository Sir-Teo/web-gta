# Captured arrest-task choices and reach

The on-foot and upright-car police arrest paths use these captures for the task transitions.
`TASK_CHAR_ARREST_CHAR` also uses them for MUSIC3's arrest of the player and TRUTH2's arrest of an NPC driver.

## Reproduction

`scripts/research/native-arrest-task.py` runs the pinned arm64 iOS executable under Unicorn
2.1.4. It verifies SHA-256
`9bc5884cc0f671ad426b2d8143ec3db3a88c78ab756685ed4352af7a08471e78`, maps its Mach-O
segments and invokes the actual task selectors on synthetic object records. It intercepts
allocations, task constructors/factory requests, fall/weapon/clearance queries and down-time
writes. Unknown native calls fail the run. No executable bytes are published.

```
PYTHONPATH=/path/to/unicorn python3 scripts/research/native-arrest-task.py /path/to/executable
```

The checked-in `tests/fixtures/native-arrest-task.json` contains 44 captures, the executable
hash and function addresses. The functions are initial subtask `10042ABE4`, next subtask
`10042A1E8` and control `10042ADD8`. The command's inspected handler is `1001F0E94` with its
constructor tail at `1001F24D8`; task constructor `10042A0A4` installs vtable `1005BF478`.
Source/reference identities are recorded in [BUILDING_MODEL_SWAPS.md](BUILDING_MODEL_SWAPS.md).

## Initial tasks

A missing target yields no task. An on-foot target starts KillPedOnFoot with arguments
(−1, 0, 0, 0, 1). A bike or quad target starts DragPedFromCar with 100,000 ms of down time.
An upright ordinary car starts OpenDriverDoor; an overturned/on-side car starts DestroyCar.
A boat starts DestroyCar after selecting an actual firearm when the actor holds a melee weapon:
prefer an owned shotgun (25), otherwise an owned pistol (22), or give a pistol with ten rounds.

The packaged PC sites are MUSIC3 at 1016025 (array-selected actor, CJ target) and TRUTH2 at
1346098 (actor local 37, NPC target global byte offset 584, while the NPC is in a vehicle).
The iOS `mainV1.scm` has the same command in mission 33 (`STRAP3`, offset 1075735) and
mission 47 (`TRUTH2`, offset 1405208), with different local and global indices. The browser
uses the script-task queue and retains opcode 1764 for `GET_SCRIPT_TASK_STATUS`.

## Reach correction

Control at `10042AF28..10042AF6C` computes float32 XY squared distance and absolute Z
difference separately. A falling suspect qualifies when XY² ≤ 9 and |Z| ≤ 2. The native
point (3, 0, 2) therefore qualifies, even though its full 3D distance exceeds three. An X
input of 3.00000001 rounds to 3 in native float storage and qualifies too; 3.0001 fails.
A height of 2.0001 fails. The next-subtask path uses the same horizontal/height limits.

The older gta-reversed `ControlSubTask` candidate follows a retail-call return and uses a full
3D radius; that candidate is not evidence for the observed executable's reach. `copCanArrest` follows
the captured float32 test in both renderer Y-up and native Z-up frames. Eleven captured
eligibility cases compare against real SetDownTime(100000) calls, including rejection and
float boundaries. The down-time call occurs before the current task's abort check: a task
that refuses to abort can still receive the down-time update while retaining its current task.

## Other captured transitions and limits

The control method finishes for dead/missing targets, retains combat when the target is
getting up, seeks a falling target out of reach, and seeks a target another officer is already
arresting. The arresting task itself is retained. Vehicle-door clearance can switch sides;
a target entering a car or bike switches the current task accordingly. Successful driver or
passenger door next-subtask cases select ArrestPed; a failed driver-door case resumes combat.

Captures describe isolated method inputs. For example, the next method alone can select an
arrest task for a zero-health input, while the control method finishes that target first.
This does not establish that the isolated next-method input occurs during normal gameplay.
Separate probes invoke the opcode handler and the simple arrest's animation start and processing
methods. The opcode resolves a live target or passes a null target to the constructor, and assigns
the task under 1764 in either case. `StartAnim` at `100429E7C` requests animation 139 (`ARRESTgun`),
sets the actor's state to 49 and sets the suspect's state to 63 when the suspect allows that state change.
`ProcessPed` at `100429F74` still returns false after its animation callback. The browser holds the
arrest task and pose until the target or actor goes away or a script clears the task.

## Upright-car arrest in the browser

The additional static reference is the supplied Android 2.11.311 ARM64
`libGame.so`, SHA-256
`4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`.
Addresses below are hexadecimal. The PC comparison is
`pedrokilo/ReSA@d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7` under
`source/game_sa`. The iOS captures above remain separate executable probes.

### Selection and waiting

Ambient pursuit and the scripted `06E4` order share the same front-door
logic. For a seated target, Android's first selection at `0x68fac0` starts
with the driver door even for a passenger. The alternate front door is a
fallback when space on the driver's side is blocked. A protected occupant
in that alternate seat or zero passenger capacity prevents that attempt.
Only arresting the driver forces a stop. Arresting CJ as a passenger keeps
the driver in control.

The approach checks a strict 50-unit distance to the car in 3D. It slows
inside four units and aims for the door within half a unit. During approach,
a suspect already leaving the car and strictly within five units can make the
cop stop and wait for the actual seat release (`0x68fef8`, `0x64b72c`).
The second distance uses the seated pedestrian's position. The timed
passenger delay of `068B` already belongs to LeaveCar. An unrelated pause
earlier in a script sequence does not. Cancelling the exit while still
seated does not release a cop already in WaitUntilPedIsOutCar.

At `0x68fd50` ArrestPed requests an interruption with priority one and no
event. EnterCar at `0x634944` accepts this during approach. Once the cop
is waiting for a busy door, aligning, opening or testing a lock, that
request fails. An active exit at the end of opening prevents a seated
arrest. Cancelling it before completion permits the arrest.

WaitForCarDoorNotToBeInUse (`810`, `0x6359c0`, `0x645d88`) checks for
another occupant entering or leaving. A waiter has no claim of its own.
The browser tracks each cop separately and releases a claim when the
opening or paired pullout ends, the actor falls, the order is cleared or
the car goes away.

### Opening and refusal

The browser uses the vehicle's door anchors, IFP clips and timed door
articulation. EnterCar checks horizontal speed after alignment and at the
end of opening (`0x6368e4`, `0x6356d0`). Above 0.1 native units per frame
(5 m/s) the officer falls beside the door, with the corresponding spin
animation and two seconds down. A missing or fully open door bypasses the
lock check after alignment. Lock modes 2, 4, 5 and 7 refuse everyone.
Mode 3 refuses CJ and lets officers open the door (`0x6dc944`).

A failed lock check records one vehicle per arrest order. The comparison
at `0x68f2f0` and `0x68f49c` uses the suspect's current vehicle at
completion. Unlocking and reboarding it does not grant a second ordinary
opening attempt. A different refusal replaces that reference. A new order
starts without it.

Scripted officers can attack the actual vehicle after lock refusal, on a
rollover or when both routes close during the alternate approach. The last
case can select an existing shotgun or the occupant of the handgun slot
(`0x69017c`). That selection grants no ammunition.

### A pullout after lock refusal

A vehicle can become accessible while the suspect stays seated or after
the suspect gets back in. During KillPedOnFoot the stored vehicle prevents
another ordinary door arrest. An eligible officer can still switch from a
vehicle attack to DragPedFromCar (703). Android checks whether the opener
has a melee weapon at `0x690078`. Otherwise the two closest pursuit slots
qualify, based on distance to the player in three dimensions. Actor and
occupant flags, the lock, horizontal speed and room at the selected door
also affect the choice. A failed room test can be retried after two seconds
(`0x61afc4`, `0x61b200`).

ComputeTargetDoorToExit at `0x64e290` chooses a door for the suspect. The
opener commits to that door. At opening completion, ComputeSlowJackedPed
looks up whoever currently occupies the corresponding seat (`0x635860`,
`0x64df80`). The original arrest target stays attached to the order. For
example, a script can replace the driver mid-opening. The replacement is
pulled out and the officer resumes pursuing the original driver.

| Ordinary seat | Native door | Opener animation | Occupant animation |
| --- | --- | --- | --- |
| Driver | 10 | 364, left | 378, left |
| Passenger 0 | 8 | 365, right | 379, right |
| Passenger 1 | 11 | 364, left | 378, left |
| Passenger 2 | 9 | 365, right | 379, right |

The browser uses the rear bench anchor for the rear doors. While the paired
clips play, the occupant keeps the seat and the officer keeps the door.
When the opener finishes first, WaitUntilPedIsOutCar (829) waits for the
victim to leave. Pulling a passenger out leaves the driver in control.
A script can still identify its target during a delayed on-foot model
load. Removing the handle ends the order.

**Recovery after a pullout.** For an ordinary car, the victim task (824)
uses SlowBeDraggedOut (823). It retains the seat through the victim clip
(821), then removes the occupant and restores the weapon slot
(`0x649140`–`0x64927c`). A normal queued seat change waits for this
handoff. An immediate warp can interrupt the animation. The living victim
goes directly to GetUpAndStandStill (206), whose first child is SimpleGetUp
(205) at `0x679b30`. The browser keeps the last animation frame until
there is space to stand. The pullout itself never creates a SimpleFall.
A separate knockdown can still produce an arrest.

**Script interruptions in the web game.** A sequence starting with
`072A` or `072B` waits at its current step while the victim clip owns
the seat. The officer can release the door on the next simulation step.
Deleting CJ's vehicle cancels that clip and restores his weapon within
`DELETE_CAR`, so the next script instruction sees the on-foot weapon.
Warping or deleting a borrowed driver invalidates the old victim before
its callback can create another pedestrian. Patrol and traffic drivers
keep changes to health and armour made during the animation. These
interruption checks exercise browser state and script ordering.

### Who moves with the vehicle

The two actors have separate line-up tasks. The officer closes the last
gap to the door over 600 ms and follows it during SlowDragPedOut (820).
The victim starts on the seat matrix. After the first fifth of the clip,
the victim faces along the vehicle's heading and moves out by a fraction
of its handling seat offset. Both rows use the front get-in animation's
offset with their own seat dummy. The vertical blend uses the handling
group's jacked-out time.

Once the victim clip passes 1.7 s, its horizontal position and heading
stay fixed in the world (`0x648dbc`, `0x64f1e8`). Scripts can still see
the occupant in that vehicle. The bus driver's short clip finishes before
this switch. At release, the final horizontal root offset rotates with
the victim. The two ground probes use the higher surface. A separate
clearance test starts from the current door and reflects the horizontal
X offset on right doors (`0x64cd38`). If the path is obstructed, the
ordinary forced placement search finds another spot. The released actor
faces the car's current heading.

### Coach, Rhino and Bus

At `0x6485d4` and `0x649e8c`, the opener and victim agree on whether
to skip the paired clips. A special victim takes LeaveCar (704) with
zero delay and the skip-close flag. Normal door clearance and the lock
mode still apply. This route ends without a get-up task.

| Vehicle and occupant | Door the officer opens | Victim action |
| --- | --- | --- |
| Coach 437 driver | Left front | Leave via right front |
| Rhino 432 driver | Left front | Leave via left front |
| Bus 431 driver | Left front | Play the paired bus clips and get up |
| Bus or Coach passenger | Right front | Passenger zero leaves via right front after opening |

Every passenger on the Bus or Coach leads the officer to door 8. The
approach checks protection on the occupant at that door. After a fresh
opening (802), the officer looks up passenger zero, even when pursuing
someone in seat 7. An open or missing shared door takes a separate path
that skips the passenger pullout. The arrest order stays on the original
suspect.

A [locked Bus replay](../../tests/browser/arrest-shared-exit.spec.ts)
exposed a stall on the way back from the driver door. After the front
passenger's protection cleared, the officer stopped at the bumper at
(2496.85, −1673.69) for more than 13 seconds. Computing a new corner
on every step lost the chosen path. Arrest now uses the same
[door route](../../src/ped/nativeWalkRoundCar.ts) as boarding. It
keeps the corner order until the capsule clears the vehicle or the
door moves by 0.1 units. Other vehicles can still block the next leg.
The [unit test](../../tests/script-arrest-doors.test.ts) checks route
retention across approach steps.

An officer doing only the removal waits in task 829. When CJ takes a
vehicle as its driver, he starts GetIn (807) as the Coach or Rhino driver
steps out. If the left side is blocked, CJ can board through the shared
right doorway without pulling out the passenger beside that door.

### When CJ chooses a door

For an ordinary attempt to take the wheel, `EvaluateCarPosition` passes
an unassigned door to `GetNearestCarDoor` (`0x4b0060`). A driver in
CJ's group or protected by `039E` excludes the car from selection before
either approach (`0x64d710`). An ordinary front passenger with either
protection redirects a right-side approach to a clear left door, even
when the driver's seat is occupied (`0x64d810`, `0x64d8ac`). The browser
also checks the affected occupants at the end of opening, so a script
can protect a driver while CJ is approaching from either side.

The Dumper, Rhino and Combine have the force-door flag and only a
left-front door frame. The earlier branch at `0x64d6b8` tests that
side directly. If it is blocked, the right side cannot substitute.
The Camper has both front frames and follows the ordinary checks.
A missing panel after damage still has its frame. See the
[selection and model checks](../../artifacts/apk-checks/arrest-special/guard-door/reference/findings.md).

An NPC driver being pulled out holds the car during the animation.
When that animation ends or loses its occupant, a simultaneous passenger
exit by CJ cannot keep the brake applied. CJ's own entry can still hold
the vehicle while he climbs in.

### Pulling a rider off a bike

An officer pursuing a mounted suspect and a script actor running `06E4`
can both start DragPedFromCar (703) on a motorcycle, bicycle or quad.
The [Android task traces](../../artifacts/apk-checks/arrest-bike/reference/README.md)
put this choice before the upright-car and lock checks. The officer
approaches a clear side of the driver seat. A protected driver, a group
member or an occupied passenger seat targeted directly can prevent the
pull. An arrest order against a seated NPC stays with that actor while
the approach is blocked.

If the chase started on foot, the decision changes when the suspect
boards. An officer with a melee weapon or one of the two closest
pursuers can switch to a pull. An armed script actor outside those slots
targets the vehicle instead. A new order given after the suspect has
boarded can start the pull directly.

At the saddle, horizontal speed above 5 m/s can knock the officer down.
Otherwise the officer reserves the approach and starts the left or right
elbow animation. A second officer must wait for the rider to leave.
After 0.3 s the driver and any rear rider play their own two-tick hit
clips. The rider leaves at about 0.333 s and the officer finishes the
58-tick animation. A different officer may arrest the falling suspect
in the meantime. Removing a rider during the hit leaves a replacement
in the same seat alone.

The [type 55 release](../../artifacts/apk-checks/arrest-bike/reference/knock.md)
uses the unleaned seat and the bike's velocity. A blocked seat triggers
vertical probes, a search around the vehicle bounds and finally a nearby
pedestrian node. The driver plays `BIKE_fall_off`, and the rear rider
plays `BIKE_fallR`. The [fall animations](../../artifacts/apk-checks/arrest-bike/animations/bike-jacked.md)
advance in flight. Their forward motion takes effect on contact with
the ground, so a higher release can produce a shorter slide. Restoring
player control after the fall caps the remaining lie at half a second.
The arresting officer can still keep the suspect down.

See the [browser checks and capture notes](../../artifacts/apk-checks/arrest-bike/README.md)
for the motorcycle, BMX, quad, paired-officer and passenger cases.

### Following a suspect into a vehicle

PC `TaskPolice.cpp` lines 345–381 and 484–515 distinguish the first
selection from the switch out of foot combat. A scripted rifle officer
outside the closest two pursuit slots opens the driver door for an
initially seated suspect. When the suspect boards during the chase,
the officer attacks the vehicle instead. The [door transition test](../../tests/browser/arrest-door-transitions.spec.ts)
saw 25 vehicle damage with a pistol, no door claim and CJ still driving.

The same test stages three armed street officers in a foot pursuit at
Grove Street. All three originally headed for the driver door. Now the
two closest officers approach it and the third targets the car's centre.
Moving the third closer than both openers after boarding leaves the
attack in progress. Placing CJ back on foot releases that target.
This covers the selection and its lifetime in the street pursuit.
The street officers still use their ordinary gun combat for the shots.

For a boat, the initial arrest switches a melee officer to an owned
shotgun or pistol. If neither exact weapon is available the officer
gets a pistol with ten rounds. A different handgun in that slot does
not satisfy the check. A later boarding only selects an existing gun.
The [inventory tests](../../tests/scm-npc-weapon-slots.test.ts) cover
both shotgun types and replacement of a Desert Eagle. An officer who
already has a firearm keeps it.

The [06E4 boat test](../../tests/browser/script-boat-arrest.spec.ts)
stages a fixed Speeder broadside at Grove Street. In Chromium and WebKit
the officer fired on the hull with either CJ or an NPC at the helm.
The first hit took 25 health and left nine rounds. When the driver
was placed back on foot, the same order kept its target and dropped
the hull attack. This isolates task selection from wave motion and
the shore approach.

The [aircraft test](../../tests/browser/arrest-aircraft.spec.ts) gives
the officer a pistol and then a nightstick. During foot combat, an NPC
boards a Maverick or CJ boards a Hydra. Before the fix the NPC order
ended and CJ's officer kept the nightstick. In both browsers the
officer now selects the stored pistol, keeps the same order and hits
the aircraft for ten damage. The aircraft are held over Grove Street.
The test covers boarding during foot combat. Starting an arrest against
an already seated pilot and pursuing an aircraft in flight require
separate checks.

### Scope

The staged tests cover ordinary cars, the Bus, Coach, Rhino, NRG-500,
BMX and Quadbike. The Android comparison is static. Frame order,
collision surfaces and exact hand and foot contact can still differ in
the browser. The quad capture still shows the rider's legs overlapping
the rear tyres. Other pursuit-roster transitions, the special frontal
approach by a running civilian, and ambient arrests near moving boats
need separate checks.

## Validation

The browser regressions exercise the original MUSIC3 and TRUTH2 instruction bytes with staged actors.
They check a zero-wanted player arrest, the NPC driver door and forced stop, the actor's held animation,
and release of the driver on task cleanup. The ambient regressions cover arrest after a nightstick fall,
a bike pull-off, an upright driver door, a blocked driver side, and a locked door. These are controlled
task checks within the live game. Uninterrupted playthroughs of MUSIC3 and TRUTH2 are still unverified.

The additional checks in `tests/native-arrest-doors.test.ts`,
`tests/script-arrest-doors.test.ts` and
`tests/browser/arrest-door-transitions.spec.ts` exercise float boundaries,
competing officers, interrupted exits, mode-specific locks, model loading,
reboarding and the car damage target. The browser tests run the web game.
Android evidence for these branches comes from static inspection.

The paired animation and handoff checks run in
`tests/browser/arrest-pullouts.spec.ts`,
`tests/browser/arrest-player-pullout.spec.ts`,
`tests/browser/arrest-traffic-pullout.spec.ts`,
`tests/browser/arrest-crew-pullout.spec.ts`,
`tests/browser/arrest-ambient-pullout.spec.ts` and
`tests/browser/native-dragged-out.spec.ts`. They exercise both seat rows,
weapon restoration, release timing, ordinary and immediate warps, and a
later fall. A borrowed traffic occupant retains its scanner reference and
mission handle through the transfer to a walking actor. A patrol driver
keeps the police role, model, health and armour. In the two-star pursuit
check a pistol officer moves from the refused driver door to the rear
passenger door after the lock changes. The driver keeps control.

The interruption cases run in `tests/browser/arrest-player-sequence.spec.ts`,
`tests/browser/arrest-delete-vehicle.spec.ts` and
`tests/browser/arrest-traffic-interrupt.spec.ts`. See the
[verification report](../../artifacts/apk-checks/arrest-pullouts/README.md)
for the failing samples, corrected results and the Android reference.

The [special exits and placement checks](../../artifacts/apk-checks/arrest-special/README.md)
cover both actors when a car moves mid-clip, late obstructions, a rotated
right-side exit, first-passenger protection, special driver exits and
direct player entry. See `arrest-vehicle-lineup`, `arrest-door-geometry`,
`arrest-shared-exit`, `arrest-special-exits`, `special-driver-jack`,
`protected-door-choice` and `script-driver-jack` in `tests/browser`.
The `car-entry-pullout-hold` and `car-entry-forced-door` unit tests use
the published vehicle models, animation clips and physical clearances.
