# Forced civilian traffic models

Native research, October 22, 2026. SET_FORCE_RANDOM_CAR_MODEL (09BF) now affects new civilian traffic and resets
during mission cleanup. ZERO5 supplies model 459, Berkley's RC Van, at main.scm offset 453979.

Evidence uses the hash-verified ARM64 executable described in [remote control](REMOTE_CONTROL.md#evidence) and
pinned gta-reversed `4281f82d8af83e14935ac84a69dfd1ceebb9f256` (`CarCtrl.cpp`, `Scripts/TheScripts.*`).

- The 2400-range dispatcher uses relative table 0x100204b0c. Entry 95 reaches handler 0x100202df4: collect one
  parameter, then copy the raw signed integer to CTheScripts::ForceRandomCarModel at 0x10079d21c. Negative values
  are not resolved through the SCM used-object table. In particular, -1 is the reset sentinel.
- CCarCtrl::ChooseModel (0x1001901a8) first chooses its traffic population category. The civilian branch at
  0x100190410 sets the output type to civilian, reads ForceRandomCarModel, and returns it directly unless it is -1.
  The ordinary resident-car draw is reached only for -1. Gang, police and other earlier category branches do not
  read the override. The override itself does not check suppression or residency.
- CTheScripts initialization stores -1 at 0x1001cd044. CMissionCleanup::Process stores -1 at 0x1001ca3c4
  (w21 receives -1 at 0x1001ca198). An ordinary thread ending is not mission cleanup.

ScmGameState now owns the signed value; the command writes it directly and ScmRuntime clears it with the other
mission cleanup state. The live fleet reads it only after the existing gang draw has fallen through to civilian
traffic. Car-park/resident model draws use the existing pool selection without this override. Existing cars keep
their models, and the normal asset-loading/spawn path still applies to new cars.

The surrounding traffic population distribution, resident model pool, streaming and browser spawn limits retain
their existing implementations. This change does not establish complete native ChooseModel parity or a complete
ZERO5 mission pass. Unsupported forced models retain existing vehicle-loader limitations.

Checks cover the raw -1 sentinel without a used-object table, persistence after ordinary thread termination,
cleanup after mission termination, suppression bypass and unforced resident draws. Browser checks exercise actual
SCM dispatch through the main fleet callback and observe a new model-459 traffic car, plus the gang branch and
car-park regression.

## Gang traffic

The [PC category draw](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1697-L1783)
checks gang suppression before choosing a gang. It draws an integer below the sum of the zone strengths
and advances only while the remaining number exceeds the current strength. For strengths [0, 40, 60],
zero therefore selects slot 0 and 40 still selects slot 1. If the gang lacks a resident car, the draw fails.
The browser checks residency again after loading geometry and when publishing the car. A lost resident
cannot turn that draw into a police car or the forced civilian model.

An ambient drive-by used to roll once per second against turf strength alone, take a civilian car if
necessary and guarantee a shooter. The browser now shares the traffic category, gang, vehicle limits and
[passenger draw](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1470-L1518).
Each available seat has a one-in-eight chance. An empty result releases the candidate without starting
a cooldown. The [gang war branch](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L924-L946)
explicitly requests a passenger and keeps its own spawn path.

The browser still schedules ambient attacks separately, checks the dominant hostile turf, keeps one
resident model per gang and seats one shooter on success. The attack interval,
cooldown and resulting encounter rate are browser approximations. The two PC branches establish the
selection and seat rules only. [Spawn tests](../../tests/ambient-spawn-guards.test.ts) cover cancellations,
crew and capacity. [Traffic tests](../../tests/police-dispatch.test.ts) change residency while the model loads.

## Passenger weapons

[AddPedInCar](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Population.cpp#L1980-L2011)
uses [AddPed](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Population.cpp#L1194-L1244).
Outside the GANG7 ninja override, the first integer from 0 through 99 must be below 33.
A second integer picks a slot even with a single choice. A populated third slot uses
boundaries at 33 and 66. Otherwise a populated second slot splits at 50. A zero in the
chosen slot means unarmed. This differs from filtering zeros in CGangInfo::GetRandomWeapon.
The [weapon tests](../../tests/native-gang-weapons.test.ts) include sparse script overrides.

The browser resolves the prospective shooter's gun before creating the attack car so a late
asset cannot leave a visible empty car. Only an instant-hit choice qualifies. Standard skill
weapon data supplies the clip, reload, muzzle, damage, accuracy and range. The seat and shot
retain that choice if the table changes later. The [browser test](../../tests/browser/driveby-attack.spec.ts)
checks a 17-round pistol in the seat, snapshot and firing callback. Scripted gang war
attacks still carry 1,500 Micro SMG rounds. Ordinary traffic passengers outside these
attack cars do not yet share the full combat and inventory lifecycle.
