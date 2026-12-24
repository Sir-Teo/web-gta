# When a bike or quad throws its riders

The Local Liquor Store replay caught CJ stepping off a moving quad when it
pitched just past vertical. The web game asked for a normal exit whenever
it could find ground beside the quad. In one trace the quad was moving at
16.6 m/s, with a rotation rate of 5.53 radians per second. Neither rate
warranted a fall in that frame. A different run registered a genuine crash.

## Airborne and reverse motion

The PC [rider controller](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L3395-L3488)
and the supplied Android 2.11.311 arm64 code at 0x6bcdd8–0x6bce54 and
0x6bcf78–0x6bd114 agree on these tests.

- Rotation faster than 0.3 × (1 + riding skill) radians per native step
  triggers a fall in any orientation. That is 15 rad/s at zero skill and
  30 rad/s at full skill. The calculation includes all three axes.
- Riding backwards faster than 3.5 × (1 + skill) times the reverse limit
  triggers a fall with wheel contact. Quads double that threshold. Without
  wheel contact the up vector must point down past −0.5 and the last
  collision must be less than 100 ms old.
- Each seat receives a separate fall event. Android passes type 54 and
  direction 2. The [event response](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventKnockOffBike.cpp#L247-L271)
  keeps horizontal momentum, adds an upward impulse and selects BIKE_FALLR.
  In this case the damage impulse is zero. The APK starts its type 54
  calculation at 0x4eab48.

[WorldBike](../../src/simulation/WorldBike.ts) checks for a collision first.
The separate BMX pivot check still handles a bicycle stranded on end.
The [rollover test](../../tests/browser/quad-rollover.spec.ts) rotates the
actual quad body just above a floor. A slow rotation can continue while
a faster spin throws the unprotected occupants. The [boundary tests](../../tests/native-bike-lean.test.ts)
cover the reverse limit, contact, collision age and riding skill.

## Scripted riders

The PC [08C6 handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script12.cpp#L570-L574)
writes a [two-bit setting](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.h#L273-L280).
Android dispatches to 0x442340 and inserts two bits at 0x442f64.
All four values occur in both scripts. Treating every nonzero value as
true incorrectly protected riders in CAT2, FARLIE4, DRIV6, DRIV2, DRUGS4,
SYND4 and HEIST4, using the web script names.

| Value | Effect on a collision |
| --- | --- |
| 0 | Apply normal skill scaling and require force above 75. |
| 1 | Either occupant can prevent the shared crash ejection. |
| 2 | Skip the NPC driver's initial skill reduction. Keep the threshold at 75. |
| 3 | Apply normal skill scaling and lower the driver's threshold to 20. |

The [PC impact calculation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L673-L747)
exempts a non-police driver performing a gang drive-by. An armed passenger
does not grant that exemption. Android checks the driver at 0x6b5a18,
the easy threshold at 0x6b5cd8 and both seats at 0x6b5cf8–0x6b5d34.
The web version keeps the PC player multiplier of 0.75. This APK uses 0.42
at 0x6b59e8–0x6b59f8. Both use [full riding skill for mission characters](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L3533-L3541).

The [driver test](../../tests/browser/bike-driver-crash.spec.ts) uses
identical PCJ-600s at 12 m/s. All four reach the wall. Modes 0 and 1 stay
aboard, while 2 and 3 fall and retain their health. The [passenger test](../../tests/browser/bike-pillion-crash.spec.ts)
checks protection, ejection, recovery and reboarding through the same
script handle. The cases cover the player and scripted riders. Ambient
traffic, collisions during recorded playback and unassisted campaign
driving still need separate comparisons.

[Motorcycle crash damage](RAN_FA_LI_AND_LURE.md#motorcycle-crash-damage)
covers health loss, collision proof and the mission setting for stronger bikes.
An ejection still costs the motorcycle health. Quads stop on ejection.

## What scripts see after a crash

The [knock-off event](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventKnockOffBike.h#L37-L43)
has priority 70. The [event group](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventGroup.cpp#L57-L77)
records it for scripts. [Ped intelligence](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedIntelligence.cpp#L3612-L3622)
keeps the highest priority received. Android returns event 8 at 0x4f0448
and priority 70 at 0x4f0450. RecordEventForScript compares priorities at
0x5b2cd4 before storing the type and priority.

The [browser check](../../tests/browser/bike-drive-recovery.spec.ts) runs
GET_CHAR_HIGHEST_PRIORITY_EVENT once per script frame. The script sees
8 for one frame while the rider changes from seated to on foot. The
[drive request](DRIVE_MODEL.md#resuming-a-drive-after-a-crash) survives
the fall unless replaced or cleared.
