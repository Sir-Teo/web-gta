# Captured vehicle damage gates and attacker storage

Script damage flags were assigned to bikes, boats and aircraft, but their weapon
damage methods did not read those flags or keep the last weapon and attacker.
The common script queries consequently could not identify CJ's hit on an aircraft,
including SYN6's later HAS_CAR_BEEN_DAMAGED_BY_CHAR check.

The weapon paths now honor bCanBeDamaged, the player-only gate and the five physical
proofs, retaining their aircraft scaling and
destruction timers. Accepted damage records its weapon and attacker before scaling.
Cars also retain the previous attacker when a subsequent hit has no source: the
native routine updates the reference only for a non-null attacker. A known other
attacker replaces it; a host that knows only that the hit was non-player clears
the old player attribution without inventing an entity identity.

The iOS physical proof helper also rejects Molotov damage for explosion proof,
in addition to fire proof. The shared physical helper now applies that rule to
its other consumers. The pinned PC reversal checks only fire proof for Molotovs;
this difference is established by executable capture.

`scripts/research/native-vehicle-damage-gates.py` runs in Unicorn 2.1.4 against
executable SHA-256
`9bc5884cc0f671ad426b2d8143ec3db3a88c78ab756685ed4352af7a08471e78`.

- All of CanVehicleBeDamaged at `0x1004780a8` and its CPhysical helper at
  `0x100252b84` execute. Only player and player-vehicle lookups are supplied.
  The 418 cases cover weapons 0–60 against each individual proof, player-only
  sources, occupied health around 249/250 (including float32 rounding), disabled damage
  and the attached-player gate. Three newly captured boundary cases failed until
  the health comparison read the native float32 value.
- Twelve cases execute InflictDamage's storage fragment from `0x10047853c` to
  `0x100478574`, including native health subtraction. Reference registration is
  intercepted. A null source retains the previous reference. These captures do
  not execute later events, component damage or destruction.
- Unit tests compare every captured gate and storage result and exercise all
  four live-class damage methods for rejection, acceptance, source replacement
  and zero-health metadata preservation. All 4,258 unit tests pass (51 skipped),
  and the build passes. Both browser regressions pass: the existing car-ram
  attribution check and live M4 hits against a Landstalker, BMX, Tropic, Maverick
  and Beagle. The latter checks script immunity and bullet proof, then verifies
  health loss, weapon 31 and CJ attribution after those gates clear. Its isolated
  arena stays within the bike's ground-loading probe, and each collision body
  must be enabled before firing. This is controlled damage coverage.

The generic host still has incomplete attacker identities for some NPC weapon
and blast paths. The gate can represent an attached player's refused shot, but
this change does not add general player attachment. Collision responses, visible
damage and script-directed destruction retain their existing separate paths;
these checks cover weapon damage. The controlled [SYN6 result and reward
regression](SYN6_VALIDATION.md) passes; an uninterrupted play-through remains unverified.
Subsequent [blast-creator captures](VEHICLE_BLAST_CREATOR.md) cover delayed
explosion attribution and timer rounding separately.

## Automobile collision records

The [PC damage record](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Entity/Physical.cpp#L783-L799)
keeps the greatest individual accepted impact, replacing the source, contact
point, normal and vehicle component together. The port keeps the highest
eligible contact intensity with its corresponding source, so a wall impact
outranks a weaker car contact. Vehicle alarms use the colliding pair
independently of the damage record.

[`CAutomobile::VehicleDamage`](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Entity/Vehicle/Automobile.cpp#L3389-L3425)
records any qualifying vehicle striker as `WEAPON_RAMMEDBYCAR`, not just another
automobile. The browser now resolves a train body to the exact carriage that
struck the car. In a staged `SMOKE3` check, the shipped parked-car predicate
returns false before contact; the on-rail engine then hits the car, and the
original SCM explodes and releases it. The change does not add train damage
or change the collision response.

The on-rail [wake-up scan](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Entity/Vehicle/Train.cpp#L604-L643)
lets loaded automobiles in the predicted end carriages' sectors join the
physics step beyond the player's normal range. The staged engine hit still
works with CJ about 123 units from the crossing, where the car body was
previously disabled. Ground and water support checks still apply; activation
does not manufacture a collision or set a damage record.

Fixed automobile contacts use the incoming point speed and effective mass from
iOS `CPhysical::ApplyCollisionAlt` at `0x10024e7e4`. The calculation uses the
pre-step linear and angular velocities, the contact normal and the lever arm
from the center of mass. Stationary and separating contacts contribute zero.
This prevents separation corrections at a blocked spawn from becoming damage
events. Rapier solves the body motion, and moving-body records use its
individual contact impulses divided by 50.

Sleeping bodies retain cached impulses, which cannot produce new damage. When
a static prop is destroyed by the
[native pushback branch](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Entity/Physical.cpp#L3077-L3112),
its temporary solver impact does not enter the record. When a prop uproots,
the existing two-body response supplies the intensity in place of its static
solver impulse. The thresholds and health multipliers are unchanged.

## Automobile contacts

The pedestrian controller resolves contact outside Rapier's solver.
It already pushed the car and reported the pedestrian's injury, but
the automobile never received the corresponding damage record.
The car now retains the struck collision piece, contact point, normal
and signed displacement from the pedestrian's forward animation.
The record competes with solid contacts once and cannot carry over
to an empty step.

[CAutomobile::VehicleDamage](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L1815-L1867)
applies two adjustments after the strongest contact is known.

- For a standing pedestrian it adds the negative component of the
  walking displacement along the vehicle contact normal times the
  pedestrian's mass. In the [regression](../../tests/car-last-damage.test.ts)
  a raw 30 wins over a wall hit of 29. Subtracting 7 leaves 23,
  below the 1,500 kg car's damage threshold of 25.
- In an interior, another vehicle's impact is scaled by 0.333 when
  the absolute forward dot product exceeds 0.4. The test's impulse
  of 100 still appears in the damage record. The resulting health
  loss drops from 11.25 to 1.245. Walls, side impacts and the exact
  boundary retain 11.25.

The [street test](../../tests/browser/native-car-ped.spec.ts) samples
the winning record during the physics step and checks car speed and
the pedestrian's state. It uses a staged pedestrian in front of the
moving starter car. Capsule contact geometry, the mobile player
multiplier and timing against PC 1.0 remain comparison gaps.

## PC completion reward

The supplied PC 1.0 routines check STATUS_PLAYER and progress of at least 100%.
Vehicle.cpp:1771 halves weapon damage. Automobile.cpp:1858 halves collision intensity
before the threshold. Bike.cpp:538 keeps the original impact for ejection, while
Boat.cpp:499 tests the threshold before halving power. A phone running the web game
uses the same PC rules. The mobile 0.95 and 0.42 factors and the iOS strap3
exception belong to separate builds.

The [browser test](../../tests/browser/vehicle-damage-flags.spec.ts) applies three
20-point hits to one Greenwood. Fully completed but empty, it falls from 1,000
to 980. With CJ driving at 186 progress points it falls to 960, then to 950
at 187. The [rotor test](../../tests/browser/heli-moving-impact.spec.ts)
separately measures the collision threshold on a piloted Maverick.

## Active police vehicles

PC `Vehicle.cpp` line 1944 reads the active law flag after processing a hit.
Direct player damage raises wanted to at least one star. The flag can survive
a fire and clears on destruction. The nominal model alone cannot identify an
officer's current vehicle. The [patrol test](../../tests/browser/police.spec.ts)
checks the flag across exit and re-entry. The [bike test](../../tests/browser/police-bike-crash.spec.ts)
checks wanted before and after the rider leaves. [Boat coverage](../../tests/bike-boat-weapon-damage.test.ts)
checks the weapon path directly. A [live marine patrol](NATIVE_POLICE.md#marine-pursuit)
now acquires the same flag at dispatch.

PC `Automobile.cpp` line 1869 uses the body occupied by the player, including
when riding as a passenger. The patrol car must be active, above the impulse
threshold, neither abandoned nor wrecked. At 50 native units of time per second
the player's speed must exceed 5 m/s and reach or exceed the patrol car's speed.
[Car, bike and passenger tests](../../tests/car-last-damage.test.ts) cover the
boundaries. [Aircraft tests](../../tests/aircraft-impact-counterpart.test.ts)
also check remote control and the speed after collision response.
