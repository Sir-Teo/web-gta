# Stuck-under-car script query

`IS_CHAR_STUCK_UNDER_CAR` (095D) reads bit 35 at ped +0x58c. The Android 2.11.311 ARM64 handler at
`0x444d88` and the [verified iOS build](AIRCRAFT_WEAPONS.md#source-observations) at `0x100202678`
read the flag set by the get-up task. Neither handler runs a fresh collision check. The packaged
`valet.scm` and SYND4 scripts use this query.

The player host exposes `playerStuckUnderCar` and the NPC adapter exposes `stuckUnderCar`. A fall,
a blocked horizontal push (`Simulation.playerStuck`) or contact during a dive leaves the query false
until the actor actually attempts to get up. The adapter uses normal live-handle resolution, pending
entity handling and conditional negation. A second live player is still unsupported.

## Which vehicle counts

On Android, `CTaskSimpleGetUp::StartAnim` at `0x6796f8` calls the pedestrian overload of
`CPedPlacement::IsPositionClearOfCars` at `0x5b4394`. The world tests a 0.25 m sphere at the entity
origin, one metre above the browser's foot position. It traverses the vehicle lists in native Y then X
order and stops at the first live hull hit. An exempt first hit can hide a second car. Big cars and
other vehicle subtypes require a second contact against the base collision model using the upright
pedestrian's three 0.35 m spheres. An ordinary car only needs the initial contact.

Bikes, bicycles and quads are exempt. The attached vehicle and the one supporting the pedestrian
are exempt from the primary test. The browser approximates the supporting entity (+0x6d8) with a
short query at the resolved feet. This prevents a car's underside 20 cm overhead from counting as
the surface CJ stands on. The native engine retains the first qualifying support from collision processing.

The ignored vehicle at +0x180 is separate from the last ride at +0x708. It can block recovery even
when the primary search was clear. Except for bikes and quads, it postpones the start until the
phase where `(frame + seed) & 7` equals 3 and the base models can be retested, or until the reference
clears. A successful start clears +0x180 at `0x679838`, including inside the old vehicle's bounds.
The primary result supplies the damage source even if the ignored vehicle was the reason for the wait.

After a [jump or bike ejection](JUMP_OUT_COLLISION.md), clearing +0x180 can leave the
original ride excluded from physical contact. The ride at +0x708 has a separate release
test. GetUp can start before that test passes.

## Damage and task lifetime

A blocked get-up holds the fall pose. A dive completes its movement and pause and turns a quarter
turn once before the same check. Each blocked 30 Hz game frame sends weapon 50 to the torso, with
raw damage of 50/30 for CJ or 1,000 for an NPC when player controls are disabled. The normal damage
factor, armour, proof and attribution rules apply. With a 0.33 player factor, twelve unprotected frames
cost 6.6 points. Drawing a paused scene costs nothing.

The matching GETUP or GETUP_FRONT clears the flag. Immediate task cancellation also clears it,
including when no get-up animation has started. An ordinary clear or replacement can wait behind
the recovery. A fatal damage reaction leaves the actor down and clears the flag.

## Checks

- `tests/script-stuck-under-car.test.ts` covers handle resolution, transitions and negation.
- `tests/get-up-clearance.test.ts` and `tests/ped-get-up-vehicles.test.ts` exercise collision order,
  the ignored vehicle, damage filters, interrupted tasks and recovery using real vehicle assets.
- `tests/browser/get-up-under-car.spec.ts` tests a moving car, a civilian and CJ, including a pause.
- `tests/browser/player-get-up-vehicles.spec.ts` covers cars, bikes, a quad, boats, aircraft and a train,
  plus task replacement, death and immediate clearance. These checks do not run entire missions.
