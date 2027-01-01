# Playable bikes

## Source audit

- Fourteen `bike`/`bmx`/`quad` definitions resolve with models, textures, collision and car-like handling rows (`static-world-vehicle-audit` scope): Pizzaboy 448, PCJ-600 461, Faggio 462, Freeway 463, Sanchez 468, Quad 471, BMX 481, Chopper 509, Mountain Bike 510, FCR-900 521, NRG-500 522, HPV-1000 523, BF-400 581, Wayfarer 586. Handling-table IDs are the handling.cfg row indices (bike interval 162–174).
- The thirteen `!` BIKEH rows parse in `tBikeHandlingData::InitFromData` column order (COM/force pairs, MaxLean/FullAnimLean/DesLean caps, SpeedSteer/SlipSteer, wheelie/stoppie angles and multipliers).
- Rider animations live per class in the archive IFPs (`bmx_ride/pedal/still/left/right/fwd/back/jumponl/r/getofflhs/rhs/back/pushes/bunnyhop/driveby…`, same shape for `bikes/bikev/bikeh/biked/wayfarer/mtb/choppa/quad`), not in ped.ifp; entry/exit names match `aStdBikeAnimations…aQuadBikeAnimations` in the reversed assoc definitions, which supply the vehicle anim group tables 3–12 (align/kick/getoff fall back to the shared ped block `stdbike`, whose clips are in ped.ifp).
- gta-reversed `CBike::CalculateLeanMatrix` (roll about the forward axis, dropping `(1-cos) × bbox min`) and `CBike::DamageKnockOffRider` (mass-scaled force, player/NPC skill resistance, per-axis weights, Sanchez/quad weighting, upside-down branch, 75 threshold) are fully reversed. Lean-angle dynamics (`ProcessRiderAnims`), wheelie/stoppie, drive acceleration and `CBike::BlowUpCar` are not, so those stay authored.

## Slices

1. Bike handling (`readBikeHandling`): ID plus 15 floats per `!` row. Covered by `tests/bike-handling.test.ts` (all 13 rows, BMX values, malformed/duplicate rejection).
2. Entry groups (`vehicleAnimGroups` 3–12): jumpon/geton/getoff/kick names per class with ped-block align/elbow/fall fallback through the real `^` flag rows. Covered by `tests/bike-anim-groups.test.ts`. The jumpon/getoff sequence itself is now wired by `src/simulation/BikeMount.ts` (jump-on, get-off and the get-off-back tumble at speed); boarding stays immediate only until the bike's clips have loaded.
3. Fixed loader (`loadFixedWorldBike`): bike/bmx/quad validation, handling-table ID, per-axle wheel frames (single pair, car-style quad set), first-variant paint, prepared handling plus the BIKEH row. Covered by `tests/browser/bike-assets.spec.ts` (BMX/Faggio/Sanchez/Quad models, handling, seats, wheels).
4. Lean and knock-off use the BIKEH MaxLean cap, an authored DesLean rate, the lean-matrix drop, rider blend toward FullAnimLean and the [collision thresholds](#collision-knock-offs). Stairs and occupant script flags are checked in `WorldBike`.
5. Rideable bikes (`WorldBike`): COL rigid body with minimal contact friction under an arcade velocity controller (prepared per-step magnitudes at 50 Hz, authored variable-ratio steering from SpeedSteer, manual gravity, upright body with visual-only lean roll), immediate F boarding, slow-only exit, rider poses from the class IFP (ride/pedal/still idle, left/right lean overlay at ped_frontseat), knock-off and tip-over ejection, collision-aware knock-off via contact Δv, 1000-health damage with burn-out and explosion hook. Covered by `tests/browser/bike-ride.spec.ts` (pedal away, steer with lean and rider overlay, wall-stop knock-off).
6. Fleet and HUD: one bike parked on flat ground near the player (BMX first), F enter/exit beside cars/boats/planes, W/S/A/D/Space drive, rider pose through the shared vehicle-pose path, knock-off messages, explosion hook. Covered by `tests/browser/bike-fleet.spec.ts`. Since then the jumpon/getoff sequence (`src/simulation/BikeMount.ts`), bike drive-bys (`fireDrivebyBike`), pillion passengers on the rear seat, engine audio (the bike and BMX branches of `src/audio/native/NativeVehicleAudio.ts`) and STAT_BIKE_SKILL (`WorldBike.ridingSkill`) have landed. Wheel spin now follows travel and rear braking ([source and scope](BIKE_WHEEL_ROLL.md)); bicycle cranks follow the rider clip with level pedal treads ([source and scope](BICYCLE_PEDALS.md)). Wheelie/stoppie control is still absent from `WorldBike` (`src/simulation/nativeWheelStats.ts` only records wheelie and stoppie stats).

Script commands can send CJ to a motorcycle or quad's rear seat on foot
or warp him directly into it. The driver keeps control. Models without a rear
dummy reject the seat. In [scripted passenger shooting](PLAYER_BIKE_PASSENGERS.md#scripted-passenger-fire), CJ uses the rear seat's motorcycle or quad gestures and aims from the camera while the driver follows the route.

The thirteen motorcycle and bicycle front forks also follow their native rake
axes with interpolated steering ([source and live model checks](BIKE_STEERING.md)).
Handlebar hand tasks and complete suspension articulation remain separate work.

All three bicycles now layer their original bunny-hop clip over the rider while
charging and releasing, with crank ownership and a fade back to the riding pose
([timing, descriptor evidence and limits](BICYCLE_HOP_POSES.md)).

Script motorcycle/bicycle drivers and pillions also take direct bullets against
their twelve native bone-bound spheres, independently of a vehicle-body hit
([collision evidence and remaining scope](BIKER_BULLET_COLLISION.md)).

Stationary quad riders use QUAD_ride in both native ride/still association slots;
there is no QUAD_still in the shipped block. Scripted quad drivers now remain
drawn at rest. Seated script offset commands also use the real lean/seat matrix,
while coordinate and heading commands retain the native vehicle shortcut
([source and verification](SEATED_PED_MATRICES.md)).

## Collision knock-offs

The Android 2.11.311 ARM64 build separates bike damage, the rider's fall
injury and subsequent ground contact. The [pedestrian comparison](COMBAT_AND_POPULATION.md#bikes-and-boats-striking-pedestrians)
identifies the library used.

- `CBike::VehicleDamage` at `0x6b5f5c` takes the strongest collision record.
  The reduced intensity folds a side stand above 20 and costs health
  above 25. A pedestrian can damage the bike without replacing its prior
  weapon or vehicle credit. Collision proof protects bike health. A quad
  checks proof before ejection and ends its car damage path on ejection.
- `DamageKnockOffRider` at `0x6b59b0–0x6b5d34` starts from raw intensity
  times 800 divided by mass. A player driver gets the 0.42 factor and the
  skill adjustment. The [float32 calculation](../../src/simulation/nativeBikeKnockOff.ts)
  weights the signed impact normal in the bike's frame. A score over 75
  throws the riders, or over 20 in easy mode. Either occupant's never
  flag can keep them both seated.
- Event 8 at `0x4f83bc–0x4f8454` attempts a torso FALL injury on each
  rider before looking for a safe exit. The base damage is 5% of the
  score. Normal defence scaling applies, armour points stay intact, and
  the first fall leaves at least 5 HP (`0x4e5f34–0x4e5f70`). The bike is
  the source of positive damage. A later landing can still kill.
- Both seats use the driver's direction. Horizontal launch starts at bike
  velocity and subtracts the signed normal times raw intensity over mass
  times 50 and a factor of 0.3 for a motorcycle or 0.2 for a BMX. Each rider
  gets an independent upward kick. Spin falls take a separate path.

[Driver modes](../../tests/browser/bike-driver-crash.spec.ts),
[pillion recovery](../../tests/browser/bike-pillion-crash.spec.ts) and
[interrupted drives](../../tests/browser/bike-drive-recovery.spec.ts)
exercise live seats. The wall tests constrain rotation to isolate the
impact from a spin fall. [Unit checks](../../tests/bike-crash-damage.test.ts)
also cover blocked exits and the five-point floor.

The browser resolves a pending crash before a concurrent spin. A spin
still throws the same rider if the impact falls below the knock-off
threshold. The [timing tests](../../tests/bike-impact-spin.test.ts) check
both physics substeps and driver changes. The browser dispatches the two
seat responses directly. The original event queue can choose a different
order when a rider processes an earlier spin before the bike's next turn.

Traffic uses the same rider vitals and scan reference across dismounts.
The [PCJ-600 replay](../../tests/browser/ambient-bike-crash.spec.ts)
checks both seats with and without script handles. The
[Highway Patrol replay](../../tests/browser/police-bike-crash.spec.ts)
checks the officer, the vacated seat, and the damage source after transfer.

## Motorcycle suspension

Motorcycles with front and rear wheel dummies use four suspension lines from
the model and handling data. Each line samples the collision surface and the
ground velocity at the contact. The existing COL body primitives handle solid
impacts. The iOS `CBike::ProcessControl` spring pass at `0x10045238c` applies all
four springs, takes a snapshot of relative contact speeds, then applies the
dampers in wheel order. The browser reuses the body pose for all four queries
and commits the resulting linear and angular velocities once per step.

The calculation matched 1,680 frames executed from the original iOS binary,
including moving ground, tilted bikes and timestep limits. The capture used
`gta3sa.app` at `67f70cb72eb207aeca650ea9e8c10b0e7dda166a`, ARM64 executable
SHA-256 `4b7891fffee7380f2f892348f1cea5c201e316945dae4e80b727c49ab4435e9b`,
and stepped the spring pass through `0x100452780`. The browser test
holds the accelerator from the TWAR7 motorcycle spawn on the real map and
checks that the bike clears the ground seam with its rider aboard. Additional
browser checks cover the wall collision, pillion knock-off and reboarding, and
the normal pickup animation, which preserves the motorcycle's heading.

Both rider and pillion [ignore the crashed bike](JUMP_OUT_COLLISION.md) through
the fall. Leaving its bounds or starting a [get-up](STUCK_UNDER_CAR_QUERY.md#which-vehicle-counts)
can clear the ordinary ignored entity. A second check keeps the original ride
excluded until the rider slows down, finds support on the ground or enters
water, and clears the bike's collision model. The bike itself cannot block
GetUp. Reboarding ends the previous fall and clears the old contact filters.

The comparison covers the spring and damper forces. The browser uses Rapier
for contact queries, the iOS motorcycle transmission and
[steering limit](BIKE_STEERING.md#motorcycle-steering-under-load) for player
controls, and authored chassis yaw and rider balance. Bicycles and quads use
their own controllers.

The same four ray hits now provide instantaneous compression and the remembered
contact count. The iOS pass at `0x1004528e0` refreshes a hit line to four native
time steps and decrements a missed line until it reaches zero. All 1,200 captured
timer frames matched, including the rear contact flag and the total line count.
The motorcycle reuses these results for wheel control, audio and riding skill,
and uses the raw compression for airborne checks and wheelie/stoppie statistics.
The browser checks separate a one-line hit from an airborne bike with a
remaining contact timer and drive out of TWAR7's yard using the gamepad input
path.

An isolated 120-step ride on flat ground made 494 ray queries after sharing
the contact state, down from 1,574 on the previous implementation. The same
bike, input sequence, terrain and query instrumentation produced identical
final positions and speeds in both runs.

A longer TWAR7 replay completed both opening drives with the normal traffic
signals. A separate staged replay used gamepad driving through recordings
31–34 and reached the fifth segment. An isolated replay identified the ramp
crash near `(1718, -1081)` as contact with the oncoming PCJ-600 running
recording 52. The same ramp run cleared with ambient traffic alone. It also
cleared at two tested entry times with the four recorded vehicles on that stretch.

The [assisted OG Loc replay](../../tests/browser/twar7-pursuit.spec.ts)
follows Freddy's trail. On the ramp it checks the current lanes of the
oncoming vehicles in mission locals 42–51 and can steer up to three metres
to either side. Freddy's recording 35 and the oncoming recordings 50–58
and 60 match the supplied APK byte for byte. The test completed the ramp
at 1,000 bike health and delivered Loc to Burger Shot. It uses staged
travel, remounts and assisted aim. Ordinary game damage still applies.

## Getting on a bike

The Android entry task selects a door, walks to it and checks horizontal
speed. CJ can board at 10 m/s and an NPC at 5 m/s.
Driver and pillion reserve separate seats. Each seat can be reached from
either side. The approach uses the front jump-on offset for clearance
at both dummies. The actual jump uses the selected row's animation.
The Android reference points are 0x6368e4 for speed, 0x64d130 for
clearance and 0x6455e8 for the animation slots. The [rear seat
tests](../../tests/browser/companion-bike-pillion.spec.ts) check both
sides, a walk around the bike and competing claims by CJ and an NPC.
The [player entry tests](../../tests/browser/player-pillion-entry.spec.ts)
cover the PCJ-600 and quad, including the different doors selected by
automatic and named seats. The [transfer tests](../../tests/browser/player-pillion-transfer.spec.ts)
cover changing vehicles, remaining in the current seat and a second
boarding command arriving mid-jump. A named rear door can also
[displace an unprotected passenger](PLAYER_BIKE_PASSENGERS.md#occupied-rear-seats).
The driver keeps the front saddle. The
[door wait tests](../../tests/browser/companion-bike-takeover-wait.spec.ts)
cover a passenger already dismounting when the entrant arrives.

- Task 804 picks up an abandoned fallen bike. After 0.4667 seconds it
  enables roll damping and a restoring torque. The pickup finishes before
  the jump starts. A bicycle balanced on its front or rear wheel still
  needs the browser's separate vertical recovery.
- Task 807 keeps the walker visible and owns the side through the final
  jump-on frame. A BMX, Bike or Mountain Bike gets a forward impulse
  after frame 10 at 30 Hz. The parked rear brake still acts through tyre
  grip. The speed check belongs before the jump, since the push itself
  can accelerate the bike.
- A [script warp during a driver's jump](../../tests/browser/companion-bike-takeover.spec.ts)
  takes the seat immediately. The incoming driver finishes the jump and
  replaces the seated rider at task 812. The rear seat has its own
  assignment after a pullout. A downed NPC abandons the clip and walks
  to the bike again after recovering. If the first physics
  step ejects an already seated driver, the mission runner preserves the
  pending route exactly as it would on a later crash.

The on-foot renderer keeps the last sampled pose for the first pickup
blend. The seated renderer can reuse a decoded character immediately.
The [mounting tests](../../tests/browser/companion-bike-mount.spec.ts)
check the animation order and onward travel. The [crash tests](../../tests/scm-bike-boarding-crash.test.ts)
exercise the first physics step after registration.

### Scripted drivers and release

On Android, creating a driver (0129 at 0x415cfc) and warping one into
the seat (036A at 0x41cb40) both reach `SetPedInAsDriver`. At
0x646dc0–e0 it starts an intact engine. The browser applies this to
motorcycles and the quad when the seat is assigned. A later engine-off
command survives model loading. [Unit checks](../../tests/bike-script-engine.test.ts)
also cover failed assignments, broken engines and pedal cycles.

The [PCJ-600 replay](../../tests/browser/bike-driver-release.spec.ts)
checks both orders of releasing the driver (01C2) and vehicle (01C3).
The rider stays seated. Without `SET_CHAR_KEEP_TASK`, the driver joins
the road network and cruises (0x423e7c–ac). With it, an idle rider stays
put. Removing a rider is a separate operation. An immediate 0362 warp
preserves the running motor, while deleting the quad driver stops it
(0x646808–14 and 0x6dc04c–68).

## Taking a ridden bike

For a side entry, Android 2.11.311 checks the driver's group and 039E
protection at 0x64d710. That explains the row of BMXs in INTRO1.
Both mission banks protect Smoke, Ryder and Sweet before their first
05CB orders. [Manual selection](../../tests/browser/bike-beside-ridden.spec.ts)
leaves their bikes alone. A [script driver without either guard](../../tests/browser/manual-bike-driver.spec.ts)
can lose the seat. The [same checks protect CJ](../../tests/browser/bike-driver-guards.spec.ts)
when a named order sends an NPC to his bike.

| Approach | Action | Result for the riders |
| --- | --- | --- |
| Side | Task 820 plays a 58/60 s elbow before 807 | The driver falls backwards. A pillion falls right and stays down 200 ms longer. |
| Front, solo rider | Door 18 goes straight into 807 with a kick | The driver falls right without additional down time. |
| Front, two riders | The kick starts both reactions | The driver and pillion use the same falls as a side entry. |

At 0x64d42c Android tries the front before the side guards. A motorcycle or
quad needs a clear front point, less than 30° of horizontal deviation and
an absolute vertical component of the right vector below 0.1. The
[player](../../tests/browser/player-bike-front.spec.ts) needs movement
blend above 1.5. A [running NPC](../../tests/browser/npc-bike-front.spec.ts)
needs temper above 65 and a non-cop type. Pedal bikes use the sides.
The kick animation's last root key gives the approach position. Its
lateral and vertical offsets change sign for the animated line-up.

A direct walk to the door asks for a fresh choice each tick (0x643530).
The [keyboard replays](../../tests/browser/bike-front-close.spec.ts)
start with CJ sprinting at a protected PCJ-600. Pressing F near the
start of the kick plays it immediately. Inside 1.6 m CJ first turns
toward that point. If his stride carries him outside the cone, the
protected driver keeps the seat. Exact turn distance depends on the
browser's movement and collision simulation.

Each rider has an independent 826 task. The hit starts after the opener
passes 0.3 s, or immediately if that association disappears (0x64a254).
The [two-rider test](../../tests/browser/driver-bike-pair.spec.ts) checks
that both riders leave on the same tick, even with a protected pillion.
The fall preserves health and armour. A [traffic rider](../../tests/browser/player-bike-front.spec.ts)
keeps the original script handle and starts the fall at full opacity.
When the model is resident, the browser can render it on foot that same
frame. An unloaded model still needs an asynchronous load.

The [driver handoff](../../tests/browser/player-driver-bike-handoff.spec.ts)
checks the seat again at 812 (0x646b60). A replacement gets out without
inheriting the earlier hit. A rider already leaving keeps the exit animation.
An ordinary task clear lets the elbow finish. An immediate clear releases
the entrant while the struck rider keeps their separate task.

### Entry near a fire

An attached fire blocks a new entry for CJ and NPCs at 0x634b20. A fire
that starts during the walk stops CJ even with his controls disabled
(0x64e5a4). A walking NPC can continue. During an elbow CJ can finish
the strike and give up the seat. A protected replacement blocks that
cancellation at 0x6366ac. A jump already in progress finishes normally.
The [NRG-500 tests](../../tests/browser/bike-entry-fire.spec.ts) use both
script and ordinary fires. The [Greenwood tests](../../tests/browser/car-entry-fire.spec.ts)
also distinguish an attached fire from engine flames at 249 health.
The latter still allow entry. A [seated NPC](../../tests/browser/npc-transfer-fire.spec.ts)
checks the destination before leaving the original vehicle, for both
driver and passenger orders.

### Leaving a burning bike

A WebKit run at Grove Street showed a script driver under the burning
Quadbike. The driver had a flee task but could not move two metres from
the vehicle. The fire response had used the left door position directly,
which can be inside the quad when the entry clip has yet to load.

Drivers on the NRG-500 and Quadbike now use the same [scripted dismount](../../src/simulation/BikeMount.ts)
as a normal exit. It loads the clip, checks both sides and looks for
clear ground if neither side works. [Browser tests](../../tests/browser/boat-fire.spec.ts)
start the fire at 249 health, observe the exit task and verify that
the driver flees the vehicle while the group follower stays seated.
A zero-health bike still knocks the rider off.

## Bicycle grip placement

After sampling the seated pose, Android maps the right palm adjustment
through the current wrist rotation into the leaned chassis frame, adds
it to the authored bargrip and reflects the result for the left hand.
The browser translates each arm in parent space so the wrist and fingers
receive the full displacement. The two forearms receive different
fractions. The [placement code](../../src/render/bikeHandlebars.ts)
uses the weights from CBike::FixHandsToBars at 0x6bd86c. The
[grip tests](../../tests/browser/bike-handlebar-grip.spec.ts) measure
both wrists against the authored dummy on all three bicycles.

A bunny hop keeps both hands on the bars. The drive-by associations free
the right hand while they exist. The ordinary rider fallback also checks
the push animation. Police motorcycle attacks in group 74 request the
left hand alone. Regular motorcycle riding and pillion poses retain their
authored hand tracks.

### Steering on the rear wheel

The [first touch ride from Unity Station](gameplay-audit/crash-checkpoints.md#wrong-side-of-the-tracks)
showed a Sanchez retaining right yaw during left input as its nose rose.
The motorcycle branch held its previous yaw when the front contact ended.
It already tilted the displayed bike, but only pedal bikes applied the
corresponding steering impulse.

[CBike::ProcessControl](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L2038-L2087)
tests the wheel timers and the forward vector. For the player with rear
support only and a raised nose, a right-axis force one unit ahead of
the centre of mass turns about the bike's up axis. A separate lateral
force includes speed twice. Balance correction also applies without
forward or back lean input.

The [Sanchez regression](../../tests/browser/bike-steering.spec.ts)
uses the packaged model 468 and four suspension rays over flat ground.
At 14 m/s and 0.45 radians of pitch, steering either way used to give
the same angular velocity as neutral. After one 60 Hz step with both
rear contacts, the turn relative to neutral is ±0.02121 radians/s.
The sideways velocity changes by ∓0.00003313 m/s. With all four rays
clear, neither changes. This isolates a single step. Full cornering
and landing behaviour still depend on the browser's tyre and collision
solver.

The same test pitches the Sanchez down by 0.45 radians and applies
lateral speed with only the front tyre in contact. In the [stoppie
branch](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L2074-L2094),
the lateral velocity changes angular velocity through an arm one unit
behind the origin along the horizontal forward direction. [ApplyTurnForce](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Physical.cpp#L346-L363)
subtracts the rotated centre of mass before taking the cross product.
The previous motorcycle branch gave identical yaw for left and right
slip. The regression now tests the measured velocity after tyre forces
against the signed change for each direction and repeats it airborne.
Neutral runs with and without the stock stability multipliers isolate
the pitch contribution at zero skill. In radians/s it is +0.02902 on
the rear and −0.14439 on the front.
