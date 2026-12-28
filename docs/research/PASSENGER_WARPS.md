# Passenger entry and immediate placement

An ordinary entry order, an automatic warp and an explicit seat warp have different effects. The distinction matters when two commands run before the browser samples a character.

## Entry into the current car

[PC matching source](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L329-L333) and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexEnterCar.cpp#L535-L539) compare the current and target vehicles. In the same car the task selects the timed driving task. In a different car the task selects leave-car. The supplied Android 2.11.311 ARM64 build compares the pointers at 0x634c4c–0x634c60 and selects task 0x2cf at 0x634d04 on equality.

SWEET3 creates Smoke in seat 2 and Sweet in seat 1. The next orders ask them to enter the same car in seats 1 and 2. Each stays where he was created. Ryder keeps seat 0. The PC and Android offsets within the block match for these three pairs.

| Actor | Creation | Entry | Requested | Occupied |
|---|---:|---:|---:|---:|
| Smoke | 5343 | 5385 | 1 | 2 |
| Sweet | 5461 | 5502 | 2 | 1 |
| Ryder | 5578 | 5619 | 0 | 0 |

## Immediate passenger placement

1. The [PC command handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script6.cpp#L462-L477) selects a door only for a nonnegative seat. It flushes the previous task before placing the passenger. Android branches on the sign at 0x42511c, chooses door 0 for negative values at 0x425358 and calls FlushImmediately at 0x425364 before ProcessPed at 0x42538c.
2. [Door lookup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarUtils.cpp#L749-L772) returns -1 for door 0. Android does this at 0x64e380–0x64e3c8. The [passenger task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarAccessories.cpp#L1562-L1594) and [second implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleCarSetPedInAsPassenger.cpp#L65-L84) select the unindexed AddPassenger call for that case. For a specific seat they set a different occupant out, subject to exit-task exceptions. Android calls the exit task at 0x646520 and chooses between the two AddPassenger calls at 0x646590–0x6465a4.
3. [PC vehicle allocation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L1996-L2039), [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L1373-L1388) and the APK at 0x6dbbb4–0x6dbbe8 all search from the first passenger slot. A pending entry request has no priority. The browser also checks reservations made while character models are loading.

During TWAR7 (SMOKE1 on Android), the second pickup scene recreates the car. Smoke requests seat 0, Sweet requests seat 2, then each receives an immediate warp with seat -1. Loc gets a third automatic warp. The first free seats in execution order are 0, 1, 2. The earlier alternative orders at offsets 1889 and 1904 explicitly select 0 and 2. Those are a different branch.

| Actor | PC order → warp | Android order → warp | Seat after automatic placement |
|---|---|---|---:|
| Smoke | 3208 → 3228 | 3186 → 3206 | 0 |
| Sweet | 3296 → 3316 | 3274 → 3294 | 1 |
| Loc | 3396 (warp only) | 3374 (warp only) | 2 |

The [observer](../../tests/missionBehavior.ts) records the previous seat when entry is requested. It separately records a direct warp after the command succeeds. The [comparison](../../scripts/research/android-mission-orders.mjs) marks the outstanding order replaced and keeps the warp details. A reservation alone does not prove boarding. Check the next loaded actor state and the car's occupant list. A sample that already showed an incorrect seat stays flagged. Historical traces missing command-time evidence keep their original classifications.

## Door selection and occupancy on Android 2.11.311

The requested integer selects a door before the game assigns a seat
(`0x64e318–0x64e3c8`, `0x646430`). Vehicle type matters.

| Vehicle | Requests 0, 1 or 2 | Negative or greater than 2 |
|---|---|---|
| Ordinary car | Front right, rear left or rear right, respectively | First vacant seat |
| Bike with a pillion or tandem layout | Sole passenger seat | First vacant seat |
| Bus 431 or Coach 437 | First vacancy among all eight seats | First vacancy among all eight seats |

An [immediate transfer](../../tests/browser/player-passenger-warp.spec.ts)
flushes the previous task first, including an exit already in progress.
An automatic warp back to the same vehicle can choose an earlier vacancy.
The browser resolves a streamed target before releasing the old ride.
An [aircraft re-warp](../../tests/browser/aircraft-bailout-cancel.spec.ts)
also cancels the delayed jump, even when the seat stays the same.

A full bus exposes the difference between a vehicle reference and a seat.
The passenger task sets the vehicle pointer before calling `AddPassenger`
and discards its return value at `0x6465a8`. Even if no seat was allocated,
the character remains aboard with collision disabled. The script can
still query the ride and both sitting conditions. The passenger count and
every seat pointer stay unchanged. A named request for a nonexistent
rear seat in a two-seater gives the [same result](../../tests/browser/script-enter-car.spec.ts).
The browser records the missing slot as `-1` on the passenger. That value
is internal to the ride record. In a seat query, index `-1` still reads
the driver. A normal exit checks membership before choosing a door
(`0x63a21c–0x63a240`), so an unassigned rider skips the door animation.

## Repeating the checks

The [instruction tests](../../tests/browser/mission-passenger-warps.spec.ts) execute the passenger sections from the supplied PC script. They check occupancy by actor and seat, task completion, player displacement and collision. The [TRUTH2 replay](../../tests/browser/truth2-rocket-walk.spec.ts) also checks both occupants before the trip to Doherty.

```sh
root=$(mktemp -d)
echo "$root"
npx playwright test mission-passenger-warps.spec.ts player-passenger-warp.spec.ts player-passenger-clips.spec.ts script-enter-car.spec.ts truth2-rocket-walk.spec.ts --workers=1 --retries=0
SWEEP_VERIFY_TWAR7=1 SWEEP_SCENARIO_DIR="$root/loc" npx playwright test twar7-pursuit.spec.ts --workers=1 --retries=0
SWEEP_VERIFY_TORENO2=1 SWEEP_SCENARIO_DIR="$root/highjack" npx playwright test toreno2-highjack.spec.ts --workers=1 --retries=0
SWEEP_FULL_CUTSCENES=1 SWEEP_VERIFY_SWEET3=1 SWEEP_STAGE_SWEET3_DROPOFFS=1 SWEEP_STAGE_SWEET3_ATTACKERS=1 \
  SWEEP_BEHAVIOR_DIR="$root/scenes" npx playwright test mission-sweep.spec.ts --workers=1 --retries=0
```

Use a fresh artifact directory for `root`. Supply the local APK and that directory to `scripts/research/compare-apk-missions.mjs`. A static comparison can verify instructions and the native selection rules. The exact timing and presentation of these scenes on a phone remain unverified. [Vehicle exit checks](VEHICLE_SCANS.md) cover all eight bus slots, traffic passenger displacement and the timing of the player and NPC door tasks.

## Trailer support during the Highjack transfer

A replay stopped in the suspension step before the passenger transfer. With a leg starting inside a fixed box, a solid Rapier ray reproduced the same exception. That query returned distance zero and a zero vector as the contact normal. A zero vector cannot supply a spring direction.

Both the [PC matching implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Trailer.cpp#L273-L306) and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Trailer.cpp#L232-L256) pass a surface normal to ApplySpringCollisionAlt. The [PC line and box routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Collision/Collision.cpp#L1073-L1186) tests face crossings, then reports the nearest intersection and its normal. The web now queries surfaces along the leg. Inside a thin box the exit face provides the contact. An entirely enclosed segment supplies no support from that shape. The spring's unit-vector check remains active.

Android calls ApplySpringCollisionAlt for the two legs at 0x6d258c and 0x6d2630. Its line and box routine also contains a separate path for a start inside the bounds at 0x3ba118–0x3ba1ec. That path can write distance zero. The browser follows the PC face test. Live Android contact behavior remains unmeasured.

The [controlled browser test](../../tests/browser/trailer-rest.spec.ts) uses the actual tanker model and a fixed collider. It isolates these cases from hitch forces, wheels, traffic and the route. The failed mission log records the spring exception without the original collider's identity, so this reproduction cannot establish its exact geometry.
