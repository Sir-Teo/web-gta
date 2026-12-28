# Movable vehicle parts

Forklift tines, dozer blades, packer ramps, dumper beds and the Andromada ramp share four special
collision models with vehicle hydraulics. This limit affects both driving and script commands.
The evidence below uses static analysis of the supplied Android 2.11.311 ARM64 library. The iOS
addresses refer to the [earlier executable](REMOTE_CONTROL.md#evidence). Vehicle node names also
use gta-reversed `4281f82d8af83e14935ac84a69dfd1ceebb9f256`.

## Four shared collision slots

`CVehicle::GetSpecialColModel` (`0x6e3cbc–0x6e3ddc`) checks the vehicle's signed index at
`+0x5ef` against four owner pointers. A matching owner reuses its geometry and hydraulic settings.
A new owner gets the first free slot in order 0 through 3, a copy of the original collision model
and four zeroed wheel inputs. Two forklifts need two slots. When all four are occupied, a fifth
request fails and every owner keeps its slot. An eligible later update can try again.

The [browser pool](../../src/simulation/specialVehicleCollision.ts) tracks the vehicle's rigid body
in each [simulation world](../../src/simulation/SimulationWorld.ts). Rapier stores the actual shapes
on that body. Lowering the part, leaving the driver's seat and wrecking a vehicle that remains in
the world all preserve ownership. Removing the vehicle releases its slot, as in the Android
destructor at `0x6d8fec–0x6d9004`. Removing an installed hydraulic kit can also release it.

## Moving part controls

Android dispatches `CONTROL_MOVABLE_VEHICLE_PART` (08A4) at `0x442f0c`. The automatic driver
update calls the same routine with −1 at `0x6a7fc8`. For models 406, 443, 486, 524, 530 and 592
the routine first copies the current angle (`+0xa88`) to the previous angle (`+0xa8a`).

| Input | Conditions before requesting a slot |
| --- | --- |
| Automatic driver update | One of the six models above, player driving and game in the playing state |
| Explicit 08A4 on a player-driven vehicle | Player driver and playing state. This branch bypasses the mission model list, so even a car without a moving part can claim a slot. |
| Explicit 08A4 outside player control | Mission-created vehicle, nonnegative fraction and one of the six models above or 544 |

The cement mixer (524) and ladder truck (544) take an angle-only branch. Their parts use no
collision slot and report zero offset. Other eligible vehicles request a slot **before** reading
the stick or writing the angle (`0x6a2d74–0x6a2dd8`). A neutral stick or an explicit zero can
therefore reserve a slot. Failure leaves the current angle and physical geometry unchanged.

- For a nonnegative fraction the game multiplies by 2500 in float32, truncates and saturates at
  65535 (`0x6a2d28–0x6a2d50`, `0x6a2f24–0x6a2f54`). A fraction of 2 stores 5000. A fraction
  of 100 stores 65535.
- With a negative argument, the ordinary branch reads car-gun up/down outside the inclusive
  dead zone of −10 to 10. It adds `trunc(pad * 10 * timeStep / 128)` as a signed increment and
  clamps the result to 0–2500. The forklift doubles the rate for negative input.
- The mixer and ladder branch increases the angle at double rate below −10. Otherwise a positive
  angle decays by `trunc((pad + 100) * 10 * timeStep / 128)`. Android's automatic dispatch
  includes the mixer and skips 544 (`0x6a7ea4–0x6a7eb4`). The browser retains a manual ladder
  control for deliberate stick input beyond the dead zone. A neutral stick preserves a scripted
  ladder pitch. See [ladder drawing](DOOR_ANGLE_AND_LADDER.md).

## Hydraulic settings

[Hydraulics](../../src/vehicle/nativeHydraulics.ts) use the same angle field (`+0xa88`) and
collision slot as the vehicle's moving component. The installed flag (handling bit 17) and the
flag disabling hydraulic motion (bit 18) are independent. A forklift can report a fitted kit
while its hydraulic controls stay inactive.

| Command | Effect |
| --- | --- |
| `SET_CAR_HYDRAULICS` (07FF) | Fits or removes upgrade 1087 in script mod slot 9 (internal upgrade position 16). Fitting clears vertical speed and the rest counter. It leaves collision slot allocation to a later request. |
| `CONTROL_CAR_HYDRAULICS` (07F5) | Claims a slot even before fitting a kit and writes front left, rear left, front right and rear right levels. A full pool drops the request. |
| `RESET_VEHICLE_HYDRAULICS` (09FE) | Zeros the fitted car's angle. The slot and pending wheel levels survive. |

The Android handlers are at `0x43ee98`, `0x43ef60` and `0x449244`. During play, an eligible
player-driven car can claim a slot on an idle hydraulic update. A driven mission car in physics
status needs an existing slot. The mission car uses the pending levels and the player uses
the pad. A successful hydraulic step clears all four corner inputs
(`0x6a1fd8–0x6a2054`, `0x6a2a9c–0x6a2ad8`).

Removing an installed kit with a slot frees it, restores the suspension and sets vertical speed
to 1 m/s upward (`0x6e50c8–0x6e5120`). A raised forklift then uses its original collision shape
while the tines remain visibly raised. A successful 08A4 can restore the physical tines at the
same angle once a slot is available.

## Geometry and bounds

`GET_CAR_MOVING_COMPONENT_OFFSET` (098D, iOS `0x100204708`) returns positive zero at zero angle.
The float32 factors per angle unit are +0.0006 metres for the forklift and, in radians, +0.0002
for the dozer and dumper, −0.0001 for the packer and +0.00015 for the Andromada. The dozer,
dumper and Andromada require the component frame for this read. The dumper's generic CAR_MISC_C
index 22 is MONSTER_MISC_A, named `misc_a` in its DFF.

[Moving collision](../../src/simulation/nativeMovingComponent.ts) transforms original vertices
and spheres marked with material 65 (`SURFACE_CAR_MOVINGCOMPONENT`). Boxes and other primitives
stay unchanged. Rotation uses the native component frame's local position. The forklift translates
upward directly. The host updates existing Rapier shapes and metadata, preserving handles, filters
and the immutable source model.

Android compares each new vertical extreme with the **original** model box. It writes only a side
that extends beyond the original limit (`0x6a3390–0x6a33ac`). The special box can shrink during
partial retraction and retain a previous extension once the moving vertices return inside. For
example, returning the Andromada ramp from 75% through 50% to zero leaves the minimum at about
−1.344 m even though the mesh returns home. The dumper's resting bed still extends just above the
original roof, so lowering it writes a new maximum of 283/128 m.

The same box supplies the vehicle's pickup test at `0x6dce54` and buoyancy calculation at
`0x6c5e80`. At four metres above the dumper's origin the pickup sphere is inside the raised
box and outside both resting boxes. The browser uses the current minimum when placing the
vehicle on the ground, including the Andromada's suspension line allowance.

The relevant drawing branches are iOS 0x10044a1ec (packer), 0x10044a57c (dozer), 0x10044a650 (forklift), and
Android 2.11.311 `CMonsterTruck::PreRender` at `0x6cbcc4–0x6cbcf8` (dumper). The dumper rotates
`misc_a` about local X. The Android factor at `0x884b50` is 0.0002 radians per angle unit.

The [pool tests](../../tests/special-vehicle-collision.test.ts) exercise ownership, reuse, removal
and the timing of wheel inputs. [Angle tests](../../tests/moving-component.test.ts) cover saturation
and signed pad changes. Chromium tests exercise [mixed vehicles and kit removal](../../tests/browser/special-collision.spec.ts),
including the forklift's mod slot changing from 1087 to −1, and check
[script-visible bounds and neutral ladder input](../../tests/browser/special-collision-bounds.spec.ts).
The [driver test](../../tests/browser/special-collision-player.spec.ts) fills all four slots before
CJ enters a lowrider. It checks that a blocked horn press expires, a new press operates the
pump once space opens, and the car keeps its slot when CJ gets out.
The census retains **authored coverage** for the supported vehicle models.

## Android contact velocity

For a vehicle with physical flag bit 26, the collision solver adds component velocity to the
vehicle's speed at a contact on its own material 65. It checks each side independently before
projecting the speeds onto the contact normal (`0x4a6318–0x4a6454`). This can affect impacts
with vehicles, pedestrians and objects. Only the forklift and dumper can attach a load.

`CAutomobile::AddMovingCollisionSpeed` (`0x6a3434–0x6a3668`) accepts vehicle status 0 or 9,
or a mission-created vehicle with either angle nonzero. It subtracts the previous unsigned
angle from the current one as a signed difference. Outside −100 through +100 inclusive, the
extra velocity is zero. For rotating parts, Android multiplies the difference by the angle
factor divided by the native time step. It takes the cross product of that angular velocity
about the vehicle's right axis with the vector from the pivot to the contact.

The Packer (443) uses the fixed local point `PACKER_COL_PIVOT` at native (0, 0, 2) for speed
(`0x6b4fb4–0x6b4fe8`, `0x6a3524–0x6a3544`). Its collision geometry and drawing both use
the component frame (`0x6a2fb0–0x6a2fe4`, `0x6aec64–0x6aec7c`). The dozer (486), dumper
and Andromada (592) use their own component frame positions for speed too.

### Browser response to moving ramps and blades

The Packer, dozer and Andromada now transfer motion to ordinary object contacts.
The browser compares the last two physics poses. The automatic pad poll can overwrite
the previous script angle before the solver step. A hydraulic reset can also reset the
visible angle while leaving the collision pose unchanged. Neither event should add a push.

[Moving contacts](../../src/simulation/movingContact.ts) checks each material on the
vehicle side, the pair's solver groups and the distance between the shapes. A replaced
triangle mesh can have real contact points while reporting zero solver impulses.
For a dynamic prop the strongest incoming impact determines damage. A separate calculation
uses the two post-solver velocities at the contact point to apply the missing surface motion
once per object. A dynamic vehicle recoils. A frozen vehicle stays in place. The ordinary
object damage and uproot checks still apply, including weapon 50. Only the forklift and
dumper have the additional support, attachment and weapon 49 behavior below.

[Loader checks](../../tests/browser/loader-contact-motion.spec.ts) move a beach ball
on real dozer and Packer triangles and check the 101-unit cutoff. The
[Andromada check](../../tests/browser/andromada-contact-motion.spec.ts) closes the
lowered ramp by 100 units under a loose crate. Stowaway opens the ramp in a single
2500-unit command, so a successful mission opening alone cannot demonstrate a push.

### Vehicle pairs

The [shared contact frame](../../src/simulation/AircraftImpactFrame.ts) captures both
vehicles before the solver. It includes active parts on models 406, 443, 486, 530 and 592
even without any aircraft in the fleet. Held vehicles can drive a component. A vehicle
under direct playback or a scripted hold keeps its motion when hit.

[MovingVehicleContacts](../../src/simulation/MovingVehicleContacts.ts) considers the two
sides of a contact independently. It uses the vehicle's own material, mesh face and
local point, including when Rapier reverses the pair. Only authored COL shapes qualify.
An ordinary chassis strike on the same pair can win the damage record. A separating
contact can cancel an apparent hit from the unadjusted solver.

Android writes both damage intensities before scaling the impulse for each side
(`0x4a6c70–0x4a6f34`). Each vehicle uses its own wall flag, heavy and towing factors,
and normal direction. On a vehicle free to recoil, the ordinary branch reduces the
vertical impulse to 30% if the directed normal's native Z is below 0.7. A player
vehicle also uses 80% of the arm measured from its origin, before subtracting the
centre of mass. The browser applies one residual push per vehicle pair. The
[unit cases](../../tests/moving-vehicle-contacts.test.ts) include two moving surfaces,
reversed order, duplicate contacts, heavy bodies and the player lever.

The [Packer check](../../tests/browser/loader-vehicle-contact.spec.ts) puts the Greenwood's
bumper on the rear deck. A 100-unit increase lifts the car. A 101-unit jump leaves
the rigid response alone. Both contacts trigger an armed alarm. AddCollisionRecord
(`0x4a5cd0–0x4a5d20`) precedes the velocity test and starts the 15-second timer on
contact. The [Andromada check](../../tests/browser/andromada-vehicle-contact.spec.ts)
raises the rear ramp under a free Greenwood. The aircraft can also take damage
from the reaction when its own body is dynamic.

### Fixed surfaces

The ordinary fixed path adds signed component speed before testing the normal
(`0x4a79a4–0x4a7a24`). The chassis speed still determines the slow inverted
exception. Vehicle pieces 13 through 16 take the separate soft-contact branch.
For a building, the linear response uses a factor of 1.2 through a squared
chassis speed of 0.1 in native units and 1.0 above that. The angular response
uses 0.8 at all speeds. The game averages successful points for the same
entity (`0x4a7d34–0x4a7eac`, `0x4a3dc4–0x4a3e38`) while retaining the strongest
individual damage record. The [chassis checks](../../tests/moving-fixed-chassis.test.ts)
exercise both sides of the speed threshold, torque, duplicate points and continuous
collision detection.

Rapier still handles rigid motion. The additional response estimates the portion
missing after the solver step. Grouping by fixed rigid body, or by collider for
geometry without a parent, approximates native entity boundaries. The order of
simultaneous hits and friction can differ.

### Upright pedestrians

The browser checks pedestrian contacts with cars and aircraft separately
from the vehicle solver. Both pedestrian passes sample the collision
geometry before the vehicle reads its next pad input.
The [forklift timing tests](../../tests/ped-component-timing.test.ts) cover
script movement, held input, rest and hydraulic changes. Both CJ and nearby
pedestrians can read the same signed change, including the previous pad
movement after the vehicle solver has advanced.

The capsule query returns a point on the vehicle without a face index. For
mixed triangle meshes the [surface check](../../src/simulation/movingPedSurface.ts)
finds the closest triangle in the current local COL within 1 mm. The first
face wins an exact tie, including the dozer's coincident blade faces 10 and
11. This preserves the material order in `ProcessSphereTriangle` at
`0x3b993c–0x3b99c4`. A moving contact adds surface speed to the rigid
velocity before projection at `0x4a6768`. The fixed roof keeps its ordinary
grounding sweep. An advancing part can lift a pedestrian without giving
the chassis any extra forward speed.

The [Packer replay](../../tests/browser/loader-pedestrian-contact.spec.ts)
checks one upward and rearward push at +100, no second push from the
stationary part and no extra speed at +101. NPCs can take damage from a
moving surface even on a stationary chassis. For ordinary rigid contacts,
the browser retains the speed check that prevents a returning driver from
taking damage by running into a parked car. [CJ's separate checks](COMBAT_AND_POPULATION.md#cars-striking-the-player)
still use chassis velocity.

The [Andromada replay](../../tests/browser/andromada-pedestrian-contact.spec.ts)
places CJ and a scripted MALE01 separately above a rear surface-65 triangle
on a frozen mission aircraft. Raising the ramp from 2500 to 2400 gave CJ
about 4.60 m/s upward and 0.86 m/s rearward with health unchanged. The next
sample added no impulse. MALE01's health fell from 100 to 67. Moving from
2500 to 2399 also brought the ramp into contact but produced no strike.
The replay measures CJ's impulse before his movement controller runs.
It does not follow his flight or landing.

The [player](../../tests/aircraft-player-impact.test.ts) and
[NPC](../../tests/aircraft-npc-impact.test.ts) tests cover rigid aircraft
contacts and damage to the aircraft. See
[Aircraft striking pedestrians](COMBAT_AND_POPULATION.md#aircraft-striking-pedestrians)
for the injury checks. Rotor blades use a separate collision test.

## Forklift and dumper loads

The browser supports movable script objects on the forklift (530) and
dumper (406). Android 2.11.311 records the strongest impact and flags
contact with surface 65 (`0x4a104c–0x4a1100`). A loose object can become
cargo only when the carrier is one of these vehicles. Rope-held objects,
the two crane magnets, the harness and the wrecking ball are excluded
(`0x53a0b4–0x53a138`).

[WorldCar](../../src/simulation/WorldCar.ts) checks the original uproot
threshold for a settled object. The tines contribute twice their vertical
travel speed. The dumper contributes the bed's angular velocity crossed
with the vector from its hinge to the contact point. Angle changes above
100 units in either direction move the geometry without adding this
velocity (`0x6a3494–0x6a3668`). For contacts Rapier has already resolved,
the browser adds the component motion to the carrier's velocity at the
contact point after the solver step. A shared descent creates no impact
by itself.

Ordinary vehicle collisions can damage an object above intensity 20
with weapon 50 (`0x4a4840–0x4a48c8`). The separate surface-65 check
uses weapon 49 when the object has a collision damage effect and the
raw intensity exceeds 5. This check precedes the normal and speed tests,
so even a side strike can damage cargo. Each call applies the object's
damage multiplier once. The forklift can reduce health to zero while
suppressing the weapon record and break effect. A dumper can break a
crate before attachment (`0x53a13c–0x53a168`, `0x53a57c–0x53a640`).

An upward contact normal with world Z above 0.3 resets the rest counter.
A [load can attach](../../src/simulation/nativeVehicleLoad.ts) when its
speed relative to the carrier at the object's origin and its angular speed
are both below 0.01 in game units (0.5 m/s and 0.5 rad/s). This comparison
excludes the extra component velocity (`0x53a16c–0x53a248`).

[VehicleLoads](../../src/simulation/VehicleLoads.ts) keeps the body dynamic,
disables gravity and sets restitution to 0.2. It updates the pose before
testing for release (`0x4aab58–0x4aaf6c`, `0x4ab374–0x4ab378`).

| Carrier | Frame used for cargo | Release on angle change | Release on cargo hitting a building |
| --- | --- | --- | --- |
| Forklift 530 | Translating fork frame | Lowering to zero from a nonzero angle | Intensity above 0.1 times cargo mass |
| Dumper 406 | Chassis | Any change ending at a nonzero angle, including partial lowering | Any positive intensity |

A dumper can pick up a load with its bed level and release it on the
first tipping step. Both vehicles can also lose cargo through a collision
while tipped or a sufficiently strong impact on the chassis. Release
restores gravity and normally restores the material's restitution. If
attachment itself triggers release, the final write at `0x53a240`
still sets restitution to 0.2. The load inherits the carrier's linear
and angular velocities, with a single random value from −0.5 to just
under 0.5 m/s added along both local right and forward. An increasing
angle adds 1 m/s along local up (`0x4ab37c–0x4ab5a4`).

The [dumper test](../../tests/browser/dumper-load.spec.ts) places a quarry
rock over the model's bed on a test platform. It checks the rock through
a turn and stop, the first tipping step and ground contact behind the truck.
It selects a rearward kick of 0.375 m/s for each release. A forward kick
can leave the rock on the bed when it stops moving. A new contact at low
relative speed can then attach it again at that angle.

For a vehicle carried on either loader, automatic ejection restores contact
with its carrier immediately. The Android paired store at `0x4ab410` clears
both 64-bit fields at offsets `0x178` and `0x180`, including the ignored
entity. This applies to frozen and moving loads. An explicit `0684` detach
still checks the hulls and can retain an ignored pair until the bounding
spheres separate. The [quarry vehicle tests](../../tests/browser/quarry-vehicle-attachment.spec.ts)
check the state of the pair while the two spheres still overlap.
The [contact tests](../../tests/vehicle-load-contacts.test.ts) isolate the
moving component's contribution, side impacts and breakage before pickup.

The [carry tests](../../tests/browser/fork-carry.spec.ts) cover level
and four-degree sloped ground. They check attachment through a turn,
braking, partial lowering, release and backing away. They also exercise
a one-step scripted descent, removal while raised, a transfer to another
vehicle and `DETACH_OBJECT` with a forward push. The physical parent
is visible to `IS_OBJECT_ATTACHED` without making the load a fixed prop.

The same parent controls two other checks in the supplied Android build.
`CObject::SpecialEntityPreCollisionStuff` compares each object's parent
with the other body, then tests for a common non-null parent
(`0x53b8bc–0x53b8e4`). The physics solver and the world intersection
check skip the truck and objects attached to that truck. The browser
test overlaps a barrel with the load in both directions before, during
and after the attachment.
The quarry crane checks the same parent field at `0x4b8cf4–0x4b8cfc`.
A rock becomes eligible for pickup once the forks let go.

The browser also applies its existing hand pickup and room cleanup rules
to physical attachments. A carried crate can still appear in a script's
closest-object scan. This distinction preserves the browser's ownership
rules. The APK's liftable-object search at `0x4af730–0x4af744` checks
the liftable flag and does not establish how a later hand pickup would
resolve competing owners.

The surface-65 flag and the strongest impact are separate. A stronger
chassis hit on the same carrier supplies the damage and normal. A
stronger hit from another body prevents pickup by that carrier. While
attached, only a winning building impact counts for the building release
test. Fixed props and dummies are excluded. The APK comparison is static.
Rapier approximates impact intensities and the order of simultaneous contacts.

Unit checks cover script storage, gates, signed clamping, dead zones, asymmetric forklift rates, special-truck
state, exact offset factors, marked/unmarked primitives, original-geometry restoration and adapter dispatch.
Browser checks exercise all four supported models, immutable assets, visible frames and direct shape contacts at
old/new forklift tine heights, plus keyboard raising/lowering and disabled controls. A touch check exercises the
contextual Lift stick and release behavior. The frozen-crate fixture stays stationary. The
movable crate uses RYDER2's scripted 1000 mass and 1000 turn mass (817296–817310).
The live check verifies initial surface-65 contact, displacement and height.
While cargo is attached, the solver excludes contacts with its parent.

The original dock crate at `(2780.851, -2392.737, 13.230)` exposed a separate approach issue.
The lowered tine tip topped out around 12.85, above the crate's 12.66 COL base, and stopped
at the crate face. Android `CAutomobile::ProcessEntityCollision` (`0x6b02e8–0x6b0350`)
excludes surface-65 forklift contacts against objects only when both the current and previous
fork angles are zero. The [pinned PC reference](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Entity/Vehicle/Automobile.cpp#L1818-L1826)
uses the same condition. The adapter separates the tine mesh to apply the exception without removing
chassis, ground or building contacts. The streamed dock regression drives in and lifts the crate
without repositioning it. The driver brakes with the lowered tines under the
crate, before the chassis can dislodge it. The check requires the load to
stay attached through a reverse turn and a stop on streamed dock terrain.

The [isolated RYDER2 loading test](../../tests/browser/ryder2-delivery.spec.ts)
stages the empty forklift, stopped van and Ryder at the docks. It uses the
mission's crate setup and loading checks, with a two-trip route and an
optional six-crate route. See [RYDER2 loading](RYDER2_LOADING.md) for
the setup and limits of this mission coverage.

## Cement mixer drawing

The native PreRender branch (0x10044a5a8–0x10044a648) stops for STATUS_WRECKED. It pitches `misc_a` by
float32(-10 degrees), increments the drum phase by float32((angle/2500 + 0.5)*0.02*timeStep), sets `misc_b` about
native Y to that phase, then applies the same X pitch. This Rx(pitch)*Ry(phase) basis keeps both original frame
positions. WorldCar performs that update at its existing 30-fps component cadence. The touch stick is offered as
Drum in the mixer and Ladder in the ladder truck. Exact native rendering/visibility cadence remains a limitation.

The model-524 browser check passes for baseline, half and full input rates, original frame positions, compound
rotation, zero reported collision offset, and stopping after wrecking. The loader and touch-loader checks also pass.

## Andromada cargo ramp and aircraft host

Model 592 now constructs a WorldPlane from its shipped DFF, COL and 40,000-unit handling mass, instead of falling
through to the automobile factory. It uses the existing native fixed-wing flight controller. The map hangar's
seventeen choices are unchanged; scripts can create the cargo aircraft, bringing assembled aircraft support to 21.

Its generic CAR_MISC_E slot 24 is **PLANE_MISC_B**, named `misc_b` in the DFF. Collision setup reads that pointer
at iOS 0x10043e258, multiplying angle by float32(0.00015) at 0x10043e268. The drawing branch at
0x10046b374–0x10046b398 uses the same slot/factor and SetComponentRotation about X with rotation replacement.
The host now applies those transforms to the frame and its two surface-65 COL triangles, preserving original
frame position and shared assets. Vehicle bounds queries use the instance's changed COL bounds. Collider updates
are shared with the car implementation and retain existing handles/filters. Occupied keyboard car-gun input is
wired to the ramp; the new aircraft is not added to the touch hangar selector.

Browser checks pass for actual CREATE_CAR host routing, SCM control/offset calls, full/half/reset ramp poses,
original asset preservation, all 21 aircraft assemblies/disposals, and a ten-second in-air flight using the
original handling (about 679 units traveled, finite pose and velocity, health 1000). This does not verify an
Andromada runway takeoff/landing, passenger behavior or a complete cargo-plane mission. The existing suspension and landing gear approximations remain.
See the moving ramp checks above for the scope of contact velocity support.
