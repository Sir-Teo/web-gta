# Playable aircraft

The original seven fixed-wing models are supported: Rustler 476, Beagle 511, Cropduster 512, Stuntplane 513, Shamal 519, Nevada 553 and Dodo 593. Nine helicopters (Leviathan, Hunter, Seasparrow, Sparrow, Maverick, News Maverick, Police Maverick, Cargobob and Raindance) and Hydra 520 bring the hangar total to seventeen. Scripts additionally support RC Baron 464, RC Raider 465, RC Goblin 501 and Andromada 592, for twenty-one assembled aircraft models. DFF geometry, TXD textures, COL collision, IDE wheel sizes, CARCOLS paint, base handling mass/inertia and flying-handling coefficients come from the existing hash-verified static archive and resource lock.

The map hangar places the selected model at browser coordinates (321.52, ground height, -2502.31) on Verdant Meadows, facing west. The shortcut uses the runway center and heading from the iOS takeoff lesson. The script sets X and the runway bounds at offsets 2092869–2092979, then creates and points the Rustler at offset 2096719. From the former mid-runway eastbound start, a failed climb ran into the aircraft boneyard. The shortcut now uses the longer westbound runway and settles each selectable model on the terrain. [Pinned iOS script](https://github.com/Google61/gta3sa.app/blob/67f70cb72eb207aeca650ea9e8c10b0e7dda166a/mainV1.scm)

The hangar loads a 180-metre detailed window plus original distant LODs out to 1,000 metres in the same world and enters the aircraft. The original fixed-model IPL plane spawns also load nearby. RC models are controlled through the mission remote-control path. Andromada is available to scripts, including its [moving cargo ramp](MOVABLE_VEHICLE_PARTS.md#andromada-cargo-ramp-and-aircraft-host). Skimmer and airliners remain unsupported.

## Simulation and presentation

Flight runs `CVehicle::FlyingControl` as the iOS executable has it (`src/simulation/nativeFlyingControl.ts`), in native units, replacing the earlier fixed-step browser flight adapter: `CPhysical`'s gravity and air resistance (`fDragMult / 2000`, times `fGearUpR` with the gear up), the plane branch with its stall timer, and `CPlane::ProcessControlInputs`' input smoothing and propeller speed. The pinned [CVehicle::FlyingControl reference](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Entity/Vehicle/Vehicle.cpp) has only a fragment of that routine. Side grip, brakes and nose-wheel steering on the ground remain the browser's (`src/simulation/WorldPlane.ts`).

Rapier uses the original COL body plus support spheres at native wheel frames. Shared wheel atomics are replicated onto empty wheel frames. Damaged and low-detail alternatives are hidden, and propellers and control surfaces animate. Pilot-controlled landing gear takes about one second to move, then switches the wheel colliders and drag. Script commands can set either endpoint immediately. Pose interpolation remains in the renderer while the controller owns simulation state.

The aircraft follows the player camera and minimap, hides the on-foot character and disables its collider while occupied. Leaving requires low speed, ground contact and a clear capsule-sized exit beside a wing. Airborne terrain replacements preserve the aircraft's physical pose/velocity instead of requiring pedestrian ground support. Original terminal LODs load out to 1,000 metres around every exterior window, flying or not, while nearby detail and collision keep a 180-metre window. Existing loading pauses protect its edge. See [aerial streaming](AERIAL_WORLD_STREAMING.md) for memory policy, active IPL selection and remaining limits.

## Fixed-wing status and power

The browser runs the web mission script. The comparisons below use static
inspection of Android 2.11.311 ARM64 and the script from the supplied APK.
The offsets are decimal bytes from each script's start. Each pair gives
`SET_CAR_STATUS` (03A2) and the following flight order.

| Script and model | Web | Android | Order |
|---|---|---|---|
| [ZERO1](../../tests/browser/zero1-aircraft-status.spec.ts) RC Baron | 1858829 → 1858994 | 1915933 → 1916098 | 04D2 |
| ZERO1 RC Baron | 1859347 → 1859580 | 1916451 → 1916684 | 04D2 |
| [MANSIO2](../../tests/browser/mansio2-aircraft-status.spec.ts) Hydra | 2489966 → 2490014 | 2541804 → 2541852 | 0710 |
| MANSIO2 Hydra | 2490147 → 2490195 | 2541985 → 2542033 | 0710 |
| MANSIO2 Hydra | 2490328 → 2490376 | 2542166 → 2542214 | 0710 |
| MANSIO2 flyby | 2517946 → 2517994 | 2569773 → 2569821 | 070F |

A script plane starts in 4 with the engine off (0x3cca04–30). All six
sites select 3, allowing AI steering even in an empty cockpit. The order
determines whether the engine starts.

* 04D2 selects 3 again and sets the engine bit (0x6a5804–60). A powered
  RC Baron can apply thrust immediately. Other planes need propeller
  speed above 0.05 or squared native speed above 0.05 (0x6cdae4–6cdb48).
* 0710 starts an intact engine and preserves status (0x43a814–74).
  All three pursuing Hydras follow CJ under power.
* Direction 070F and attacks 070E and 08A2 preserve both fields
  (0x439fbc–0x43a038, 0x443050–74). The flyby has initial velocity
  and scripted throttle 1.5. Its engine stays off as it loses height.
  This is a browser trajectory. Static inspection establishes the
  command effects, without measuring an Android flight path.

[Control handoffs](../../tests/browser/plane-control-handoff.spec.ts)
exercise player status 0, AI status 3 and abandoned status 4 in the
same seat. A 036A warp restarts an intact engine even when the same
pilot returns (0x646dc0–e0). [Remote status 8](../../tests/browser/rc-aircraft-status.spec.ts)
works without seating CJ. These three active statuses (0, 3, 8) share
the flight gate at 0x6cd36c. In 4 the propeller loses 0.003 per native
time unit above 0.18 and 0.001 at or below it. The engine shuts off once the
incoming spin fits within a final slow step (0x6cdb98–6cdc04).
[Physics tests](../../tests/plane-status.test.ts) cover both rates and
the RC Baron's first powered step.

[CASINO2](../../tests/browser/casino2-aircraft-status.spec.ts) also accepts a
Dodo at the quarry. During the fade 01B4 disables the pad while CJ
still drives. The plane holds both brakes and limits the velocity vector
to 14 m/s before gravity and flight forces (0x6cd028–98). That limit
ends when 03A2 selects 3. Both 0477 calls request a right handbrake turn for
1,500 ms. The turn writes wheel steering −1 radian while retaining the
plane's last flight inputs (0x3d4378–cc). It applies on the first steering
tick past the deadline. Mission 0 straightens the wheels on the next tick.
The browser still approximates braking and yaw across the whole airframe.

## Controls and limits

W/S controls throttle and braking, down/up arrows raise/lower the nose, A/D banks, and Q/E operates the rudder and ground steering. Use 2, numpad plus, or G to toggle supported gear. Space brakes on the ground, F enters/exits, and M opens the map. Flight telemetry reports local forward airspeed, height above the raycast ground, throttle, gear and low-speed stall warning.

Only the Rustler, Shamal, Hydra, Nevada and Andromada offer a gear
control. Android `CPlane::ProcessControlInputs` (0x6ccc50–0x6cccc0)
requires airborne wheels, flying handling resistance below 1 and a model
other than the RC Baron. The Beagle has a gear frame but its resistance
is 1. The [fleet test](../../tests/browser/planes.spec.ts) checks entry
help, input and actual gear movement on all 21 models. The flight panel
uses the same eligibility check.

Helicopters use `heliFlyingControl`, the helicopter branch of `FlyingControl`. The throttle controls the collective. The native rotor frames rotate as the rotor spins up before liftoff. Hold Space to brake the drift with the helicopter hover control (`heliHoverInputs`). T switches the Hydra's nozzle direction. Past the VTOL angle the Hydra uses the Hunter's helicopter handling (`hydraThrustAxis`).

In the browser, Ctrl fires the mounted guns. On the Hunter and Hydra, press B once per rocket volley. The rocket button takes priority over the gun on the frame you press it. Touch controls show Rocket only on a Hunter or Hydra with weapon controls enabled. A fitted winch takes its place. Each unguided volley fires from both pods and ignores its own aircraft. Wait more than half a second between pairs or more than a second between guided shots. The guns and each rocket mode have separate firing intervals and unlimited ammunition.

For a guided shot in the Hydra, hold the right mouse button until the marker turns red, then press B. On a controller hold D-pad left and press Circle (B on Xbox). D-pad up toggles VTOL. On touch hold Aim and tap Rocket. Tap VTOL to switch flight modes. To drop a flare press U, press D-pad down or tap Flare. Wait more than two seconds after firing the guns or deploying a flare. A guided missile tracking the Hydra within 42 metres also requests a flare automatically. Incoming guided missiles appear in red on radar and trigger a warning tone while locked onto your vehicle. See [Vertical Bird](VERTICAL_BIRD.md) for the lock conditions and replay checks.

Weapon hits and hard impacts reduce aircraft health; destruction releases occupancy and damages the player.

Missions, autopilot and exact flight dynamics remain unfinished. Source aircraft carry no `_dam` visual variants (audited Rustler/Maverick against Greenwood), so damage reads through the smoke/fire bands and stopped rotors. The project remains a recreation in progress.

### Flying school

The [campaign replay](FLIGHT_SCHOOL.md) now covers the touch lesson menu, a failed takeoff, retry, all ten grades, graduation and the next two mission starts, both circuit starts and airport access before and after the licence. Leaving the menu restores the HUD.

`DESERT5` checks `IS_CAR_IN_AIR_PROPER` once the Rustler climbs above 25 units in the takeoff lesson. Both the mission vehicle handle and the player vehicle alias now account for aircraft wheel support and solid building or vehicle contacts. The mission's keyboard gear instruction uses 2. [Pinned iOS script](https://github.com/Google61/gta3sa.app/blob/67f70cb72eb207aeca650ea9e8c10b0e7dda166a/mainV1.scm) · [Native collision check](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Scripts/Commands/VehicleCommands.cpp#L86-L93)

The browser saves the ten best grades, lesson availability and selection, the introduction and licence notice flags, and the flying skill stat. `INITIAL` sets the defaults first. The loaded script determines the address of the school globals, which differs between desktop and iOS.

The final skydive records its passing grade before closing the results. After `DESERT5` awards the pass, the browser saves the country mission stage and whether its story marker is active. On reload the saved stage and completion flag let the original `DESERT` contact thread open the next mission. Loading a save does not issue another graduation reward. [Pinned iOS script](https://github.com/Google61/gta3sa.app/blob/67f70cb72eb207aeca650ea9e8c10b0e7dda166a/mainV1.scm)

Graduation fades back in before mission cleanup, so the browser's fade-out cleanup branch cannot give control back. The browser releases the player's controls at `MISSION_HAS_FINISHED` when that run of `DESERT5` has registered the pass. The same contact starts `DESERT6` immediately after graduation and after a reload.

### Entry and exit clips

Entry/exit clips resolve through each model's handling anim group (`AssocGroupId 88+n`), verified against the shipped `handling.cfg` rows: Rustler/Hunter/Cropduster/Stuntplane align and climb from `animations/rustler.ifp` (`Plane_align_LHS/getin/getout`); Hydra aligns from ped and climbs from the rustler block; Shamal uses `animations/shamal.ifp` throughout; Nevada aligns from ped and climbs from `animations/nevada.ifp`; helicopters, Beagle and Dodo use ped `CAR_*` clips throughout. F starts the align (where one resolves) and getin clips at the door with controls locked and occupies the seat when the sequence completes; F after landing starts the getout clip at the cleared side spot and restores collision when it completes. Death or arrest cancels the phase (exiting lands on foot). Door-only open/close phases have no aircraft equivalent and are skipped, as is the native approach/door task sequence.

### Scripted warps during entry and exit

CJ has no occupied aircraft seat while either door clip runs. A scripted
warp could leave the clip active. When it finished, the old aircraft
could reclaim CJ as pilot or turn his collision back on inside the new car.
The browser now cancels the pending aircraft transition before applying
the warp. An interrupted exit restores CJ at the door first, so the new
seat or coordinates determine his final position.

The [Maverick checks](../../tests/browser/aircraft-entry-interruption.spec.ts)
interrupt entry with a warp to a Greenwood passenger seat and interrupt
exit with a warp to the driver's seat or a point on foot. They check
occupancy, collision, camera exclusion and the last vehicle immediately
and again after the old clip would have ended.

### Pilot seating

The player sits at the aircraft's `ped_frontseat` dummy, mirrored to the driver's side as `GetSeatPositionInVehicle` does, with the ride set that `CVehicle::ProcessDrivingAnims` picks for every vehicle type (gta-reversed `Vehicle.cpp`, 0x6DF4A0): the weak, standard or pro set by driving skill (the new-game skill selects the weak set), its `_slow` look clips at `|m_vecMoveSpeed| ≤ 0.4`, and the look-left/right blend `|m_fSteerAngle / 0.61|`. The aircraft's steer angle is the bank input times the handling steering lock. The reverse-gear look-back is skipped for helicopters and planes, as in the native test. Verified in a Maverick at Verdant Meadows: the pilot's `CAR_sit_weak` pose shows through the left cabin window.

### Releasing a scripted pilot

Releasing an aircraft (01C3) leaves its pilot's order intact. Releasing
the pilot (01C2) keeps the same driver in the cockpit. Unless the script
set `SET_CHAR_KEEP_TASK`, Android's `CleanUpThisPed` (0x423be0–c00,
0x423df4–e78) sends a helicopter to (10000, −10000, 1000) on mission 20
or a plane to (10000, 10000, 1000) on mission 22. Both altitude limits
become 1000. The release leaves engine, speed and status alone.

The [Maverick and Rustler checks](../../tests/browser/aircraft-pilot-release.spec.ts)
compare pilots with and without the keep flag, first immediately and
again after half a second. [Crash checks](../../tests/aircraft-pilot-release.test.ts)
confirm that missions 57 and 58 continue despite the destination change.
The tests cover the handoff through the first steering updates only.

### Flight refinement

The two refinements below were made to the earlier browser flight adapter, which `nativeFlyingControl.ts` has since replaced; there, gear-up drag is `ApplyAirResistance` times `fGearUpR`.

Bank-induced yaw measures wing tilt against the aircraft's horizontal heading, so equivalent banks turn consistently in all compass directions. Exactly vertical attitudes omit the undefined horizontal bank correction.

Gear-up drag now multiplies the browser's base quadratic drag by the original `gearUpResistance`, matching the multiplier used by the verified native gear endpoint. This replaces the universal 0.75 factor: Rustler uses 0.2, Shamal/Nevada 0.3, and the supported fixed-gear profiles 1.0. The base aerodynamic force remains an approximation; this does not import the native force integration or gear animation.

Original wheel frames roll about their native X axle using signed local forward travel and the existing tire radius. They coast down in the air, interpolate between simulation steps, and preserve their authored frame centers. Contact still uses the aircraft's ground estimate, not individual tire slip or native plane suspension; the exponential spin decay is a presentation approximation.

## Main rotor contacts

The supplied Android 2.11.311 library checks player and remote aircraft in
`CHeli::ProcessFlyingCarStuff` (0x6c8cec–0x6c8df0). The main rotor first
becomes dangerous above speed 0x3c75c290 (about 0.015), well before lift
at 0.15. Spin-up adds 0.001 per game frame or 0.003 for remote helicopters,
checking the 0.22 limit before each single-precision addition (0x6c8b48–ac).
The browser uses 30 game frames per simulated second. Android's frame
limiter can select 30 or 60 (0x368390–0x3683d4, 0x368924).
Wind-down uses elapsed simulation time.

`CHeli::Render` keeps the solid blades visible at full material opacity
and hides the moving rotor meshes (0x6c9690–0x6c973c). Texture alpha
still applies. `PreRender` decreases the main and tail phases separately
(0x6c9204–0x6c92fc, 0x6c9568–0x6c9580). The main multiplier is 1.66
for models 447, 469, 487, 488 and 497 and 1 elsewhere. The tail
multiplier is 2 for the Leviathan and 2.3 elsewhere.

The rotor center comes from the `static_rotor` frame. Its renderable
atomic supplies the radius. The [geometry tests](../../tests/native-rotor-disk.test.ts)
check all 11 helicopter models against the supplied archive. For example,
the Maverick's center is 2.550 units above its origin with radius 5.718.
The aircraft's current orientation defines the disk normal. The box extends
0.05 units to each side of the rotor plane (0x6df44c–0x6df538, 0x884c6c).
The pedestrian's posed hit spheres have to intersect the box and penetrate
the rotor sphere. A single contact is enough (0x6dfa34–0x6dfa50).

The collision applies a physical push and sends a damage event with
base damage 1000, weapon 50 and torso piece 3 (0x6dfd24–0x6dfe00).
Armour and collision protection still apply. A piloted helicopter is
the damage source and receives vehicle kill credit. The [browser check](../../tests/browser/heli-rotor-strike.spec.ts)
keeps four pedestrians beside a stationary Maverick. It verifies the
unpiloted case, a hit, collision protection, clearance below the blades,
lateral clearance and one check per game frame. Characters attached
outside a vehicle retain collision and do not receive a launch impulse.
Seated occupants have collision disabled (0x590cf0–0x590d2c, 0x6465cc,
0x646d98). The [attachment test](../../tests/browser/heli-rotor-attachment.spec.ts)
compares two attached characters and a passenger. It checks a protected
attachment and toggles `SET_CHAR_COLLISION` on the other one while
the rotor is spinning. The RC Raider test
checks that a remote hit gives no player kill credit and respects
player-only damage protection.

### Walls, props and other vehicles

`BladeColSectorList` keeps the deepest contact per entity, ignores
temporary objects and model 345, and filters contacts by their height
above or below the disk (0x6df97c–0x6dfc60). The browser tests installed
COL spheres, boxes and triangle meshes. It excludes suspension helpers.
Rapier supplies the mesh contact position and normal, so exact edge
ties or a hub inside a symmetric box can resolve differently.

Above 0.15, a closing impact pushes the helicopter away and the
blades exert a turning force. The rotor slows to 0.15. Below 0.075 a
positive spin reverses (0x6dfc74–0x6dfd1c). The strongest damage record
is processed on the next game frame. If the fuselage hits a fixed surface in the same
frame, the stronger impact wins. The same rule applies when the
fuselage and the rotor both strike a moving vehicle.
The other vehicle receives no direct blade damage. A stationary Rhino still multiplies the helicopter's
collision damage by 15 (0x6a51c0–0x6a51dc).

The spark burst uses the contact projected onto the rotor plane and the
blade's tangent speed plus helicopter movement (0x6dfad8–0x6dfb74).
Each eligible hit emits 16 particles from `prt_spark`. The sound uses a
shared 150–249 ms delay with a clock-reset check (0x6dfeac–0x6dffc8).
The [wall test](../../tests/browser/heli-rotor-wall.spec.ts) checks sparks,
slowdown and recovery against the east face of towerlan2. The
[prop and vehicle test](../../tests/browser/heli-rotor-strike.spec.ts)
compares temporary and mission objects, then moves a car into the disk.

### Chassis impacts and crash steering

The Android build records the strongest individual impact
(0x4a1040–0x4a10c0). Before each Rapier step, `AircraftImpactFrame`
samples both bodies' linear and angular velocities, centers of mass
and handling data. A solved vehicle contact confirms the hit. The
relative speed at the contact, effective masses and rebound determine
the damage on each side (0x4a6c70–0x4a6ce4). The browser's extra wheel
spheres can support a landing without submitting hull damage.

The [Maverick and truck test](../../tests/browser/heli-moving-impact.spec.ts)
checks blade and fuselage hits independently. Cars, bikes and boats
also receive hull impacts. A boat takes half its normal turn mass into
the calculation and uses 0.1 elasticity. A direct recording supplies
finite mass and velocity, then playback clears its own collision record
(0x409f18–24, 0x6ba11c, 0x4a2c0c). Against a moving tractor, the order
of the pair can change the mass ratio. The browser uses Rapier's pair
order as an approximation of Android's moving list.

The [Rustler and Infernus test](../../tests/browser/plane-moving-impact.spec.ts)
checks a separate damage rule. A fixed-wing plane loses health even
on a light contact and keeps its previous weapon and attacker.
`CPlane::VehicleDamage` scales the intensity with prepared handling
and the player or strong-vehicle divisor (0x6cf4f4–0x6cf5ac).
It requests destruction above half the mass in intensity units or
when positive health drops to one or less. Component damage has its
own threshold. Visual component deformation remains incomplete.

On the first accepted destruction, a fixed-wing plane enters mission 57
unless its status is 0 or it is an RC Baron (0x6d0a74–90). Those cases
wreck immediately. [Crash tests](../../tests/aircraft-crash.test.ts)
include an empty plane in 0 and CJ aboard in 3. Mission 57 preserves
status and engine state. In 3 the pilot holds pitch at −0.3 and applies
full bank and rudder in the direction selected by the aircraft seed
(0x3d503c–0x3d506c). A parked plane in 4 stays unpowered. A second
destruction request produces the wreck. Non-player helicopters use
mission 58, except for the RC models. The Rustler test follows a real
hit through descent and impact on the Verdant Meadows runway.

The abandoned-plane rest check follows the motion averages in
`CAutomobile::ProcessControl` (0x6a7a3c–0x6a7e60, 0x6a8594–b8).
After eleven quiet control frames on fixed ground the body sleeps.
This stops gravity from repeatedly damaging a settled belly landing.
Control, a shove or loss of support wakes the aircraft.

## Verification

Browser tests assemble and dispose all twenty-one supported aircraft models, take a Rustler off from Verdant Meadows through real keyboard input, check map navigation and airborne gear, and reject an in-flight exit. A Dodo landing/braking/exit test uses an isolated test floor to verify physical settling and restored player collision. `tests/plane-entry.test.ts` covers the model-to-clip mapping, phase completion timing and that every mapped clip exists in the packaged IFPs. Car and map regression scenarios remain enabled. The hangar tests exercise the development controls. The production build omits the developer hangar.

Production takeoff decisions now sample the visible speed/AGL at a regular
100 ms cadence and use the sample that crossed the threshold. Playwright's
default polling backs off to one second, enough to travel another 28 metres
at 100 km/h before pulling up; another read before the key press adds delay.
That cadence change initially retained rotation above 100 km/h and continuous
elevator through 15 m AGL, with key release in finally. A captured production
failure reached 108 km/h and 8 m AGL before a collision near the boneyard.
The dedicated takeoff/gear/airborne-exit case and an instrumented reproduction
pass; production also passes with the regular cadence. The failure and native
control/position samples are retained in artifacts/occupant-exit-vitals-flight-*
for further investigation of flight behavior.


The October 21 RC integration adds separate control/camera/streaming focus and delayed hand-back without seating CJ; see [remote control](REMOTE_CONTROL.md). Script aircraft placement includes the suspension-adjusted native base height, and [SET_HELI_STABILISER](HELICOPTER_STABILISER.md) reaches the rotor-axis and stick branches.

### Production takeoff piloting follow-up (October 26, 2026)

Regular polling alone did not resolve the intermittent check. A later
production trace rotated at 101 km/h, peaked at 15 m and lost forward speed
to 58 km/h while full elevator stayed held. An instrumented development run
showed the same continuous input driving pitch to about 45 degrees and forward
speed to 57 km/h; that run barely cleared 16 m. Roll/rudder were zero, throttle
was full and terrain hold was false. Releasing at 5 m with the original rotation
speed still peaked at 15 m in another production trial.

The verifier now builds speed past 115 km/h before rotation and releases the
elevator at 5 m AGL, then lets the aircraft climb. It still requires more than
15 m AGL within the same 20-second climb deadline and checks airborne gear
operation. This is an authored test-pilot choice; flight forces, input smoothing,
controls, terrain and vehicle data are unchanged.

The corrected production run rotates at 116 km/h, releases at 108 km/h and
5 m AGL, and clears 16 m 2.846 wall seconds after rotation. Walking, native car
entry, map waypoint, pause/resume, saved-game return and gear checks also pass,
with no page errors or failed requests. Successful samples are retained in
artifacts/aircraft-rotation-margin-production.json; the original and 5 m-release
failures remain in artifacts/npc-ambient-seats-flight-failure.* and
artifacts/aircraft-release-5m-failure.json. These trials do not establish matched
retail PC flight dynamics or resolve all aircraft/streaming behavior.

### Gear-check throttle follow-up (October 26, 2026)

A later production run cleared takeoff and reached 21 m AGL, but its gear check
failed with throttle at zero. The failure capture briefly showed Gear UP
afterward. Native ProcessControlInputs (`0x100469930`, already used by
WorldPlane.stepGear) automatically lowers fully retracted gear within 30 units
of the ground when acceleration is released. The verifier released W before
pressing G, making Gear UP a transient state. It now keeps climb power through
the gear check and screenshot, then releases W. The native gear algorithm,
transition timing, altitude/speed thresholds and aircraft dynamics are unchanged.
The failure HUD and samples remain in artifacts/player-float-gear-failure*.

A subsequent run rotated at 116 km/h while already in a 12 m hop. Releasing
as soon as AGL was at least 5 m cancelled that rotation immediately, and the
climb peaked at 15 m. The release target is now max(5, rotation AGL + 3), so an
existing hop still receives a short measured pull. The original greater-than-
15-m requirement and 20-second deadline are retained. Production passes with
this relative-climb release and throttle held through gear retraction, without
page errors or failed requests. Verified samples are retained in
artifacts/player-float-production-verified.json; the initial-hop failure remains
in artifacts/player-float-takeoff-115-failure.*.

The map shortcut now starts the Rustler on the westbound lesson heading. Production
smoke checks a settled start, builds to 112 km/h, and eases off the elevator once
the aircraft has gained at least three metres or drops below 100 km/h. It
still verifies climb and gear retraction using the visible HUD and keyboard.

## Parking after the CASIN10 return flight

A landed Shamal could fall through the unloaded runway while CJ walked
towards the Las Venturas airport gate. The runway could leave the collision
window before the plane left the 250 m physics radius. The return flight’s
airborne-start flag also persisted after landing.

The [parking regression](../../tests/browser/aircraft-parking.spec.ts)
settles two Shamals on the runway, one with the airborne start and one
parked normally. It moves CJ to the gate, waits for the runway collision
to disappear, then brings him back. Before the fix both planes fell about
25.5 m in 1.6 seconds. A landing now clears the startup flag. An unattended
parked aircraft waits for collision to return and resumes within 10 cm of
its original height. This test isolates the landing and streaming sequence
and does not run the mission.

## Verdant Meadows hangar floors

[CCarGenerator::DoInternalProcessing](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/CarGenerator.cpp#L172-L261)
starts its vertical probe one unit above the generator elevation, using
the full column only for a missing elevation. The browser checked the
correct floor before loading the aircraft model, then probed again from
1,000 units high during installation. That second query picked the roof.

[WorldFleet](../../src/simulation/WorldFleet.ts) now rechecks the generator
surface after the model loads. The aircraft starts above that surface by
the distance from its origin to its base, including the suspension. The
Leviathan and Seasparrow use the supplied water height when present. The
[generator test](../../tests/browser/aircraft-parking.spec.ts) checks the
Rustler and Hydra under a roof, a Maverick deliberately on the roof, and
a Seasparrow over water.

An independent campaign check loaded an unchanged copy of a 79-pass
save inside the airstrip trailer. Walking out and a few metres east
reproduced the misplaced planes. With the placement and
[startup scheduling](VERTICAL_BIRD.md) fixes, both aircraft were already
standing inside their hangars when the exterior appeared. The values
below are native vertical coordinates after settling.

| Aircraft | Floor | Roof | Centre before | Centre after |
|---|---:|---:|---:|---:|
| Rustler | 15.804 | 24.508 | 26.015 | 17.469 |
| Hydra | 15.819 | 24.370 | 26.074 | 17.611 |
