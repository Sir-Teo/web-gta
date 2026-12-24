# Quad braking, grip and steering

A quad with all four tyres punctured used to brake exactly like one with
four intact tyres. The old controller also accelerated the vehicle off the
ground. It calculated a single target speed and turn rate, so individual
wheel contact and damage could not affect the result.

## Reference checks

- The PC [quad controller](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/QuadBike.cpp#L54-L135)
  uses automobile suspension lines. It damps pitch and roll before invoking
  automobile control. The supplied modified Android 2.11.311 arm64 build
  follows the same delegation at 0x6d1090 and 0x6d1328.
- In the APK, the calls at 0x6a8b6c, 0x6a8bc0 and 0x6a8c08 reach the
  wheel-pair routine at 0x6aa600. Both sides invoke ProcessWheel, at
  0x6aaac0 and 0x6aad74. The [PC wheel-pair code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L8875-L8946)
  applies the damage factor on the affected side. The browser uses the same
  0.5 multiplier as other cars. See the [damage manager reset](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/DamageManager.cpp#L38-L57).
- [ProcessAI](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/QuadBike.cpp#L349-L359)
  updates rider lean before the [steering limit](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L3710-L3769)
  affects the front wheels. The rider can lean into a high-speed turn even
  as the front wheels turn less.

## Browser implementation

[WorldBike](../../src/simulation/WorldBike.ts) casts four suspension rays.
The [vehicle solver](../../src/simulation/nativeSuspendedWheelFrame.ts)
computes suspension response before projecting each wheel's speed relative
to the ground. Throttle uses driven contacts. Braking, traction loss and
wheel spin depend on each wheel's load, material and damage. A wheel can
retain contact for four native time units after leaving the ground.
Suspension motion now changes the [rendered wheel height](../../src/render/bikeWheelRoll.ts)
and [bullet target](MOTORCYCLE_TYRES.md). The original solid wheel colliders
still participate in obstacle contacts. Remote scripted travel on a synthetic
road continues to use the existing speed controller.

A separate streaming check used only the ground directly under the chassis.
Over a gap this could deactivate a quad with three supported wheels. If the
central ray misses, a real fixed surface under any wheel can now establish
that the area has loaded.

## What the tests establish

- The [flat-road test](../../tests/browser/quad-traction.spec.ts) starts
  at 16 m/s and holds the brake for half a second. It compares forward
  distance and speed with intact tyres, a front-left or front-right
  puncture, four flats and a repair. Left and right punctures produce
  opposite yaw. Burst wobble and compression use random samples, so a
  single measured braking distance is illustrative.
- The [corner test](../../tests/browser/quad-fire.spec.ts) supplies three
  small supports with a gap in the middle. The unsupported rear right
  wheel has no drive contact. The [ride](../../tests/browser/bike-ride.spec.ts)
  and [wheel motion](../../tests/browser/bike-wheel-motion.spec.ts) tests
  check steering, rider lean, vertical travel, handbrake and interpolation.
- The [Local Liquor Store replay](QUAD_CHASE.md) exposed a premature
  dismount during slow airborne rotation. [Rider tests](BIKE_KNOCK_OFF.md)
  distinguish a recoverable roll from excessive spin and collision damage.
  Unassisted riding and matched device captures remain open.
