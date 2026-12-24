# Motorcycle tyre hits

A shot aimed at a motorcycle wheel could pass through it. The browser
checked car wheels only. Including motorcycles in the final bullet test
still missed the front tyre of a PCJ-600. The camera had aimed beyond the
wheel, so the line from CJ's gun passed below it.

## Reference behavior

The PC [line of sight routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L1818-L1865)
tests a vehicle's wheel model against the closest contact. The
[motorcycle implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L2946-L3028)
transforms each wheel frame through its parents and uses half the model's
wheel size. A puncture changes one intact wheel, signals a burst and can
apply a lateral impulse. The supplied modified Android 2.11.311 arm64
library loads 0.5 at 0x6bbe14 and multiplies both wheel sizes at 0x6bbe38
and 0x6bbea0. CBike::BurstTyre writes the status at 0x6bbf8c.
CBmx::SetUpWheelColModel returns false at 0x6c0624.

## Browser behavior

[WorldBike](../../src/simulation/WorldBike.ts) reuses the existing model
[wheel positions and radii](../../src/vehicle/nativeBikeWheels.ts).
[WeaponSystem](../../src/weapons/WeaponSystem.ts) lets the camera select a
wheel and tests the actual line from the muzzle separately. Either line
can hit cover. The [shared check](../../src/weapons/bulletVehicle.ts)
compares car and motorcycle wheels, skips the shooter's vehicle and rejects
protected or already punctured tyres. The same check runs for shots by
pedestrians and vehicle occupants. A physical quad wheel can register
slightly sooner in the physics engine than in the sphere calculation.
Only the collider for that specific wheel counts as a match.

The [shooting test](../../tests/browser/motorcycle-tyres.spec.ts) fires an
M4 at stationary vehicles. The front tyre stays intact under protection
and behind a wall. With a clear shot the front and rear puncture separately.
Both left wheels on a quad can burst while its right wheels stay intact.
A BMX stays unpunctured. The [garage tests](GARAGE_SERVICE.md) cover repairs.

The [strip test](../../tests/browser/motorcycle-stinger.spec.ts) runs the
player branch of STEAL5 from PC main.scm, offsets 1806343 through 1806575.
The equivalent Android area check is at 1864941. The script checks wheels
2, 0, 1 and 3. Two numbers refer to each motorcycle axle, so crossing on
a PCJ-600 emits exactly two bursts. The rider accelerates through the strip
using W. The test stages the bike and strip in Ganton. The separate
[Puncture Wounds scenario](PUNCTURE_WOUNDS.md) covers the original car chase.

## Remaining handling checks

Measure cornering and stopping after a front or rear puncture at speed on
the same road in both builds. The [quad controller](QUAD_HANDLING.md)
now applies the tyre forces independently. The PC [automobile wheel code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L8875-L8946)
applies the burst modifier separately at the left and right contacts.
The crossing test establishes continued movement and rider occupancy only.
