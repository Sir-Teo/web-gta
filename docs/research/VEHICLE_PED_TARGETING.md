# Vehicle occupants as automatic weapon targets

`SET_VEHICLE_CAN_BE_TARGETTED` (084E) sets the vehicle flag. Android touch targeting can
acquire a seated pedestrian even when the flag is clear. The PC eligibility query still
uses the flag, and the bullet code has a separate use for it.

## Android touch controls

Static inspection of the supplied 2.11.311 APK, `lib/arm64-v8a/libGame.so`
(SHA-256 `4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`),
shows the 084E handler at `0x4405c4` setting bit 42 at vehicle +0x568
(`0x440fb8–0x440fcc`) or clearing it (`0x4413b8`). The player weapon task calls
`PedCanBeTargettedVehicleWise` at `0x68a670`. The entire Android helper at
`0x5b8fe0` returns true. The initial pedestrian scan also skips the flag.

- `FindWeaponLockOnTarget` (`0x5b95c8–0x5b9714`) skips self, dying/dead,
  never-targeted and same-group pedestrians. `DoesTargetHaveToBeBroken`
  (`0x5bb994–0x5bbb10`) checks visibility, target range and the downward angle.
  Without arm aiming, a drop greater than horizontal distance breaks the lock.
- `TargetWeaponRangeMultiplier` (`0x6fddc0–0x6fddd4`) triples the weapon's
  target range for occupants except vehicle class 9. In ordinary on-foot aim
  motorcycles and BMX use base range. The quad is an automobile for this check.
  Range uses actor origins, while the camera tracks the rendered head.
- `SET_CHAR_IS_TARGET_PRIORITY` (0770, `0x43bad0` to `0x43c470–0x43c488`)
  writes bit 61 at ped +0x584. `FindTargetPriority` tests it at +0x58b bit 5
  (`0x5ba574–0x5ba580`). This raises the ordinary helicopter occupant weight
  from 0.03 to 1.0. The host retains this flag across script seat changes.

In Toreno's Last Flight (mission 62, SYN6), Android `mainv1.scm` enables the
Maverick at +5288 (local 157) and marks its pilot at +5327 (local 158).
The web `main.scm` equivalents are +5320 (absolute 1637887, local 149) and
+5359 (local 150). Both versions then create two rear gunners.

The [touch picker](TOUCH_AIM.md) scores the pilot, other occupants, pedestrians
on foot and targetable props together. A centred unmarked pilot can lose to a
nearby pedestrian. The SYN6 priority instruction raises his score before the
visibility check. A swipe can select a neighbour even when the pilot has priority.

## PC and iOS evidence

The pinned executable is identified in [AIRCRAFT_WEAPONS.md](AIRCRAFT_WEAPONS.md#source-observations).
Its handler at `0x1001fe2b0` collects two operands and updates bit 42 of vehicle flags at +0x568.
Any nonzero second operand sets the bit. This is distinct from the heat-seeker targeting flag.

In gta-reversed revision `4281f82d8af83e14935ac84a69dfd1ceebb9f256`,
CVehicle::CVehicle (`0x6D5F10`) clears both vehicle flag words and does not enable
bVehicleCanBeTargetted; it separately enables bVehicleCanBeTargettedByHS.
CPlayerPed::PedCanBeTargettedVehicleWise (`0x609D90`) accepts an on-foot ped. An occupant
requires a vehicle and either a bike or bVehicleCanBeTargetted. TaskSimplePlayerOnFoot uses
the helper when deciding whether to release an existing target. The native target-scanning
functions remain retail calls in this reference.

The flag does not give general bullet immunity. The iOS instant-hit code does read it at
`0x1004956cc`/`0x1004956ec` and `0x100495f0c`/`0x100495f2c` when choosing a vehicle to
ignore for the firing pedestrian. The ordinary player firing path now applies that carrier
exception ([integration and limits](ATTACHED_PLAYER_GUNFIRE.md)); complete NPC/path coverage
remains incomplete. A free-aim ray into somebody else's unflagged vehicle can still hit its occupant.

## Integration and checks

WeaponSystem.automaticAimTargets with an active weapon supplies the touch camera picker with on-foot candidates
and eligible seated candidates from the live occupant provider. It gives each vehicle/seat pair a
stable negative key, independent of list order and on-foot Rapier collider handles. It uses drawn
head nodes when ready and the existing seated head offset otherwise. Script bike riders and
pillions now enter that provider as well as car, boat and aircraft occupants.

The provider keeps automatic targeting and bullet eligibility separate: never-targeted peds are
excluded from lock-on; can-be-shot-in-vehicle affects head intersection. Known crew membership,
dead drivers, occupied player vehicles, disposed vehicles and wrecks are excluded or marked for
the existing picker. Pedestrian targeting, shot and scorched flags survive the body's rebuild
when it gets into or out of a vehicle. Heat-seeker selection continues using hsTargetable.

Police, gang and emergency drivers can remain in a coasting vehicle for two seconds
after a fatal shot. The seat still exists for scripts and corpse placement. The
bullet and lock-on lists drop the driver at zero health, so a second head shot
cannot award practice for that driver again. The [patrol test](../../tests/browser/touch-seat-flags.spec.ts)
checks that the passenger stays selectable and the driver keeps his script identity.

### Trains and attachments

CTrain writes class and subclass 6 at `0x6d3530–40`. It sets capacity to five
passengers after the model loads (`0x6d3640–4c`). Both passenger assignment
paths read this limit at `0x6dbbb4` and `0x6dbcd8`. The [train host](../../src/simulation/WorldTrain.ts)
uses the same local frame for a scripted rider's pose, head collision and aim origin.
The driver mirrors the front dummy across local X. Passengers 0, 3 and 4 use the
front dummy. Slots 1 and 2 use the rear point, mirrored for 1. The six supplied train
models lack rear dummies, so the base rear point is zero. Multiple seats can share
a position. Group 13 on the tram shifts slot 1 forward 0.6 metres and turns the two
rear passengers in opposite directions (`0x590610–730`, `0x590828–98c`).

The [mission train tests](../../tests/browser/script-mission-train.spec.ts) check
the tram's five slots, a rejected sixth request, and the SCRASH2 reporter on
Streak carriage two. The reporter has a live head pose and one candidate before
his exit. Both clear when he walks to his platform marker. Ambient station boarding
and complete mission playthroughs remain unverified.

An actor attached to a roof uses the attachment transform and pedestrian weight.
The vehicle at +0x150 can still extend the target range (`0x6fddd8–f4`).
The [attachment test](../../tests/browser/touch-foot-targeting.spec.ts) checks a
single candidate at 27 metres, then disables targeting through the script.

### Other checks

Units cover both eligibility paths, range boundaries, priority, cover and seat identity.
`tests/browser/touch-vehicle-targeting.spec.ts` stages a stationary Maverick on Grove
Street, executes SYN6's original crew and priority instructions (+5347 through +5394,
end exclusive), then uses the touch Aim button. It checks pilot selection before and
after the original 084E command and transfer to a gunner when the pilot becomes
never-targeted. `tests/browser/vehicle-targeting.spec.ts` separately checks the PC
flag query, head intersection, bikes and flag retention through a seat change.
Full SYN6 completion remains unverified.
