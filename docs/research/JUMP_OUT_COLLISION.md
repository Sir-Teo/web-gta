# Leaving a moving vehicle

The Android 2.11.311 ARM64 code keeps two reasons for ignoring the same vehicle.
They can end on different frames. A useful test is to jump from a car high above
the road, move outside its bounds and let the car cross the falling ped again.

## Contact and recovery

`CarJumpOut::ProcessPed` at `0x647a04` and a successful
`CEventKnockOffBike::SetPedSafePosition` at `0x4eb404` establish the exclusion.
A normal door exit does not. Both collision orders check the retained ride
at `0x58fd24` and `0x6d9b40`.

| State | What clears it |
| --- | --- |
| Ordinary ignored entity, +0x180 | Bounds separation or a successful [GetUp](STUCK_UNDER_CAR_QUERY.md). A subsequent impact can replace it. |
| Contact exclusion, +0x584 bit 63 | The release check below. It follows the retained ride at +0x708 even if +0x180 changes. |
| Retained ride, +0x708 | The next ride replaces it. Removing the vehicle invalidates its reference. |

`CPed::ProcessControl` at `0x58aa30` checks the previous step. The ped must
be standing or in water, with no trapped head, supporting physical entity or
recorded overhead hit. Squared 3D speed in native units must be strictly below
float32 0.01. An axial 5 m/s is still too fast. The original vehicle's base COL
must have zero contacts with the upright ped model. Passing all checks clears
both bit 63 and +0x180, leaving the retained ride intact.

The web implementation tracks both exclusions independently. Its contact
filter leaves other vehicles eligible to hit the ped. A player seat warp
also clears the old launch speed and fall timer, so standing up after a later
exit cannot resume an interrupted knock-off.

## Velocity and animation

- At task creation, record the vehicle's 3D speed for the animation. At
  detachment, take the vehicle's current velocity **after** exit placement.
  These samples can differ, especially if placement corrected a collision.
- In flight, apply gravity and then air resistance to the full velocity.
  A rollout can keep playing as the ped falls. Its root motion starts
  steering only after the ped finds the ground.
- The car's carry decays by `0.96 ^ (50 × seconds)` from clip start, through
  0.45 seconds. Add the carry along the heading to the clip's root X/Y
  displacement. On level ground, limit the velocity change toward this
  target to 25 m/s² across both horizontal axes. The root motion continues
  after the carry ends. See `0x647754`, `0x589a14` and `0x589e34`.
- A short hop can land before the rollout ends. Preserve the slide on
  landing. An obstruction consumes blocked speed, and sliding over a ledge
  transfers the remaining motion into the fall. Wait for landing before
  getting up and apply fall damage once.
- Bike and quad rollouts have a later release marker at 0.35 seconds and
  a carry through 0.733 seconds. Their standing animation uses the full
  correction. A forced knock-off follows the fall task instead.

## Script observations

`0818 IS_CHAR_IN_AIR` at `0x43ed08` accepts the ordinary in-air flag. It
also accepts an ungrounded SimpleFall with the knocked-up or retained-ride
flag. A forced bike ejection can therefore read true immediately above the
pavement. A voluntary rollout only a few centimetres above it can read false.
The [on-foot arrest check](NATIVE_POLICE.md) separately requires the fall
phase of FallAndGetUp. Neither the collision flag nor a timer alone suffices.

## Bounds of the comparison

The reference is a static reading of the supplied Android library. The road
and flight measurements come from Chromium. The browser uses Rapier sweeps,
a short probe at the resolved feet for dynamic support, a player overhead
probe and a 1.54 m ground probe for the in-air event. Android retains contact
and task state between frames. The flat-road acceleration check does not
establish identical behavior on every slope, rotating surface or waterline.

## Reproduction

- `tests/player-jump-out-pairs.test.ts` exercises release boundaries, water,
  support, recontact, a second ignored body and filter cleanup.
- `tests/ped-get-up-vehicles.test.ts` uses actual door clips, collision models,
  road and wall geometry. It also checks short hops, ledges and fatal landings.
- `tests/bike-passenger.test.ts` integrates a pillion launch over 20 steps.
- `tests/scm-passenger-creation.test.ts` separates initial speed, exit placement
  and asynchronous model loading.
- `tests/browser/jump-out-collision.spec.ts` covers driver and passenger exits,
  both seats after reboarding, near-ground knock-offs and ordinary exit controls.
- `tests/browser/npc-airborne-jump.spec.ts` runs a scripted 0622 exit from
  each seat of a police car and follows the same handle through recovery.
