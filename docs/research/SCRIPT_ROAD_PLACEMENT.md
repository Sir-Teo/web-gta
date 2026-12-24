# Scripted vehicle placement

The Home Coming replay moved an occupied car to the police station and
back to Ganton. Both transfers put the wheels inside the road. At Ganton
the first physics step sent the car upward at 2.38 m/s and it drifted
about 20 cm sideways within 15 render frames.

## What the references say

* [PC SetCoordsOfScriptCar](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1644-L1696)
  resolves the low ground sentinel, conditionally adds the base offset,
  teleports, places cars, trailers and bikes on the road, clears space and
  rejoins the route. The no-offset command still does the wheel probes.
  Boats take another path.
* In the supplied modified Android 2.11.311 arm64 library, the function
  starts at `0x3ccd2c`. Ground and base calls are at `0x3ccdbc` and
  `0x3ccdd0`. The automobile and bike calls are at `0x3cce5c` and
  `0x3cce68`, before clearance and road rejoin at `0x3cce7c` and
  `0x3cce84`. This is a static comparison.
* [Automobile placement](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L8179-L8316)
  samples up to five metres above and below each axle. It adds the
  suspension heights and interpolates to the car origin by wheelbase.
  The [abandoned vehicle logic](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Automobile.cpp#L458-L527)
  tracks rest over successive frames. The browser carried ten idle frames
  through a kinematic attachment, so a released car could immediately
  sleep in midair. Relocation and release now reset that history.

## Browser checks

The [occupied-car test](../../tests/browser/script-player-vehicle-teleport.spec.ts)
uses model 540 and both Home Coming destinations. It independently samples
the road at each axle, checks height at release and again 15 frames later,
and checks the seat, physics, vertical speed and terrain override count.
One instrumented run measured the following heights in metres.

| Destination | Old release | New release | After 15 frames | New overrides |
|---|---:|---:|---:|---:|
| Police station | 13.1500 | 13.4066 | 13.4080 | 0 |
| Ganton | 13.2500 | 13.5720 | 13.5732 | 0 |

An occupied transfer across streaming windows waits for the destination
collision before sampling the road, even if a cached sector is visible.
An offscreen car can rejoin its route without waiting for a window that
may never load. A newer position cancels a pending placement.

The browser keeps the authored height when both probes miss, preserving
airborne placements. This deliberately differs from the PC fallback,
which adds suspension height to the input in that case. Frozen and recorded
vehicles keep their scripted pose. The [road tests](../../tests/native-automobile-road-placement.test.ts)
cover a slope, a nearer overhead surface and the airborne case.
The [pool test](../../tests/scm-vehicle-pool.test.ts) covers a heading
change and a superseding move while the model loads.
