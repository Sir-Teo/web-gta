# Player motorcycle and quad passengers

The player bridge for WARP_CHAR_INTO_CAR_AS_PASSENGER now accepts WorldBike,
including the quad, alongside cars and aircraft. The scripted walk and mount use the
same boarding function at the end of the jump. Bikes expose one passenger seat
only when their model has `ped_backseat`. Without that dummy, a scripted
walk to the passenger seat ends before CJ leaves his current ride.
A direct warp has its own fallback that can attach CJ with seat −1
without assigning him a passenger slot.

CPed::GetSeatPositionInVehicle (the reference helper used by SetPedPositionInCar) selects the backseat for a bike's
first passenger and for an automobile with the quad model flag. The quad runs
through WorldBike in this port, so both paths use its backseat dummy directly.
CJ holds the final pose of the model's native ride-group passenger clip, such
as bikes_passenger or quad_passenger, through the existing vehicle render frame.
The script driver's seat remains independent.

Source: [Ped.cpp at the pinned PC reference](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Entity/Ped/Ped.cpp).

Passenger occupancy disables CJ's foot collider and follows the real bike body
without setting occupied or replacing the driver, autopilot or recording.
Warp-out and deletion restore his collider. Destruction kills the passenger;
collision, water and explosion ejections clear passenger occupancy while keeping
the existing fall response. The host clears the render seat after such an
ejection without resetting the fall's momentum.

CVehicle::CanPedJumpOutCar (PC 0x6D2030) permits a bike pillion to jump when
planar velocity squared reaches 0.07 native units per frame squared. The quad
uses the automobile window, 0.1 through 0.5, with the existing tilted/recent-hit
exception and slowdown. Source: [Vehicle.cpp](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Entity/Vehicle/Vehicle.cpp).

`tests/bike-passenger.test.ts` covers physics following, driver/playback ownership,
warp-out, missing rear dummy, destruction and the distinct jump thresholds.
The live quad and PCJ-600 checks measure CJ's rendered root against the original
backseat dummy, verify the native clip, NPC driver and script passenger queries,
hold W without taking control, move the real body, warp out, trigger an explosion
ejection and delete the ride. Both bike/quad cases pass, alongside seven combined
car, bike and helicopter transport regressions. The production build passes.
Evidence is under `artifacts/bike-passenger-*`.

## Scripted entry on foot

On Android ARM64, `TASK_ENTER_CAR_AS_PASSENGER` (05CA) resolves the side
before assigning the actual seat. For motorcycles and the quad, seat −1
selects the nearest usable side, with left winning a tie. Seats 0 and 1
select door 11 on the left. Seat 2 selects door 9 on the right. Both doors
lead to passenger slot 0 and reserve the same two rear door bits (0x0a).
The driver keeps a separate reservation. These decisions are visible at
0x64e318, 0x64c750 and 0x635ce4 in the supplied APK's libGame.so.

The walk can take a route around the vehicle to a named door. CJ stays
on foot until the jump begins. During pickup and jump-on, the animation
controls his position and collision is disabled. Only the last frame of
the rear jump-on clip hands off to the seated passenger. The PCJ-600
and NRG-500 take 54 frames at 60 Hz. The quad takes 44. The order of the
left and right names varies by animation group, so the mount selects
slots 361 and 362 as in 0x6455e8.

### Deadlines and interruption

* Entering the current vehicle leaves the actor in the same seat. A
  [transfer](../../tests/browser/player-pillion-transfer.spec.ts) runs
  LeaveCar (704) first. The original clock continues throughout the exit.
* During the approach a deadline can place CJ in a free seat. At
  0x637b94 the driver timer stays armed if the seat is occupied. CJ
  keeps walking. If the driver leaves before CJ reaches the door, the
  next check can seat him immediately. See the [Greenwood](../../tests/browser/player-car-entry-deadline.spec.ts)
  and [bike](../../tests/browser/player-bike-entry-deadline.spec.ts) replays.
  The outer door wait (810), pickup (804), pullout (820) and jump-on (807) resist
  an ordinary clear or timeout. An immediate clear restores collision.
  A replacement command for CJ waits for the jump to finish. See the
  [passenger](../../tests/browser/player-pillion-interrupt.spec.ts),
  [driver](../../tests/browser/player-bike-entry-deadline.spec.ts) and
  [NPC](../../tests/browser/companion-bike-interrupt.spec.ts) checks.
* With control enabled, steering away during the walk or wait can abandon
  the attempt after 500 ms. Stick magnitude must exceed 0.75 and heading
  deviation must exceed 45 degrees (0x64e5b4). This check ends once the
  jump starts. See the [task tests](../../tests/player-bike-script-entry.test.ts).

## Occupied rear seats

A named door can lead to an occupied seat. The first check at 0x642bf8
reads the passenger's 039E protection. The driver can be protected or
absent. Automatic selection still requires an empty seat. Expiry cannot
warp an entrant through an occupied seat, so the walk can continue.
An entrant reaching the rear door during a normal exit waits for it to
clear and then mounts without striking the departing passenger.

The [player](../../tests/browser/player-pillion-takeover.spec.ts) and
[NPC](../../tests/browser/companion-bike-takeover-rear.spec.ts) tests
follow the two actors separately.

1. At the door the entrant checks the current rider, reserves both rear
   sides and plays BIKE_elbowL or BIKE_elbowR (820) for 58 frames at 60 Hz.
   The rear dummy and 600 ms alignment carry through to the jump.
2. The passenger stays on the saddle until the elbow passes 300 ms and
   the ride group's hit clip finishes. On the NRG-500 and quad the hit
   takes two frames. Because the rear occupant is the primary victim,
   type 55 uses BIKE_fall_off with no added time on the ground. The driver
   receives no hit (0x636bb4–0x636c10). A secondary passenger knocked
   off during a driver's arrest still has a distinct fall.
3. The entrant finishes the elbow even if the rider leaves early. With
   control enabled, a fresh attack or a turn away from the inward door
   direction can [cancel the jump](../../tests/browser/player-pillion-takeover-input.spec.ts).
   An [immediate clear](../../tests/browser/player-pillion-takeover-clear.spec.ts)
   releases the entrant at once. The victim's pending reaction can still run.
4. At the end of the jump, task 811 checks the slot again (0x646430–0x64659c).
   A [late replacement](../../tests/browser/player-pillion-takeover-swap.spec.ts)
   stays unharmed through both clips and is set out at handoff even if
   protected. An existing leave or removal task prevents a second set-out,
   including the [initial scripted delay](../../tests/browser/companion-bike-takeover-delay.spec.ts)
   before the exit animation starts.

Android sets an in-vehicle bit before trying to install a passenger.
In the rare case that a late occupant is already leaving and the slot
is still occupied at handoff, the web entry ends with the entrant on
foot. The transient Android state after that failed seat assignment
has not been verified on a device.

## Scripted passenger fire

In *Just Business*, Smoke drives a BF-400 and CJ shoots from the rear
seat. The [mission check](../../tests/browser/smoke4-passenger-fire.spec.ts)
stages the start of recording 252, runs both weapon grants around a
scripted warp and exercises the first of three passenger orders with
the packaged camera and control commands. The Android mission is named
SMOKE4. The web script calls it DRUGS1. Both use the same target-free
`TASK_DRIVE_BY` (0713) as the passenger stages of
[End of the Line](DOOR_ANGLE_AND_LADDER.md#from-the-rescue-to-passenger-control).

### Controls and ownership

The two fire bindings in the original Just Business help both mapped to
one touch button. On touch, the first prompt now explains how to drag to
aim and hold Fire. The second describes the temporary rear view. Using
the vehicle action keeps the prompt from adding a second Look back
button beside the eye icon. The [browser test](../../tests/browser/smoke4-passenger-fire.spec.ts)
runs both PRINT_HELP commands, taps Fire, holds Look back and checks
that releasing it restores the previous aim. The [text tests](../../tests/touch-gxt-text.test.ts)
also check keyboard and controller wording.

* Drag to aim and use Ctrl or a stationary left click to shoot. On touch,
  drag in the right-hand look area and press Fire separately. Hold Look
  back for a temporary rear view. On desktop, hold Q and E together for
  the same view or double-click the right mouse button to turn aim 180°.
* The driver keeps the vehicle, including its playback or driving task.
  Without a passenger shooting order, Fire remains visible on touch but
  CJ cannot shoot from the passenger seat.
* Android checks the active weapon's instant-hit row. Boarding can select
  an SMG. The shooting task itself keeps the selected weapon. While it
  runs, PlayerTarget disables the ordinary driver's drive-by flag. The
  passenger reads the pad's Fire control independently (0x61f3c8,
  0x61f6cc). Clearing or replacing the task restores the driver flag.
* In the mission, opcode 0858 asks the camera to turn to 95.5 degrees at
  up to 200 degrees per update. The passenger camera applies it after the
  camera-behind request and clears the remaining turn for 0861. The web
  camera's yaw convention gives 185.5 degrees for this shot.
* Repeating the target-free order keeps the current animation. A new
  primary order replaces it even while a delayed leave keeps CJ in his
  seat. The [interruption check](../../tests/browser/player-passenger-interrupt.spec.ts)
  also exercises a warp back to the same seat.

### Animation and shot

The camera's forward vector selects one of four quadrants relative to
the vehicle. The player uses `bike_dbz` group 73 or `quad_dbz` group 75.
Both banks name the gestures `Pass_Driveby_*` but have different tracks.
The [moving vehicle check](../../tests/browser/passenger-fire-muzzle.spec.ts)
switches vehicles with the same skeleton and checks both the loaded tracks
and the live hand transform. In [cars](../../tests/browser/player-car-driveby.spec.ts),
the actual passenger slot selects the left or right bank in group 72, including the cross-roof pose.

The [task](../../src/simulation/passengerDriveBy.ts) blends at 4 per
second and pauses at 0.2667 s. Fire crosses 0.3000 s, then the gesture
rewinds at 0.4333 s. A sector change starts at the aim frame and waits
for a blend greater than 0.9. If the weapon is reloading at loop end, the
[return](../../tests/browser/player-passenger-reload.spec.ts) runs to
50/60 s and fades out before the next gesture. The browser preserves one
short input tap while the animation streams.

The torso turns relative to the selected gesture by up to 3 degrees of yaw
and 5 degrees of pitch per game frame. Motorcycles include shoulder height,
bike lean and slope in the pitch calculation. Cars and quads retain the
gesture's pitch. When changing direction, the blend starts from the previous
pose before torso correction so the spine turns only once.

The [shot](../../src/weapons/WeaponSystem.ts) starts its
visible tracer at the right-hand bone transformed by the weapon offset.
Hearing uses the origin adjusted to the vehicle face. Collision follows
the crosshair from that depth. The rider's own vehicle is excluded.
Point-blank damage uses the distance from the muzzle to the victim's
origin and applies only below one metre.

These comparisons use the supplied Android ARM64 binary and its animation
and mission data, read without executing it. The browser tests exercise
the single-player, target-free commands used by both missions. Explicit
entity or coordinate targets for the player, co-op camera mode 49 and
frame-by-frame comparisons on Android remain outside this verification.
