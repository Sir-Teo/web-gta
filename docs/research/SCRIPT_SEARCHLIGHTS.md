# Script searchlights on Android

The browser now steps a beam once at the start of each script frame, draws the surviving lights after scripts run and uses the last rendered spot for detection. An interrupted mission releases its lights, including ones attached to vehicles.

## Script coverage

The supplied Android 2.11.311 scripts and the packaged web scripts each contain 110 searchlight instructions in five missions. The scan includes the main script, all mission blocks (151 Android, 135 web) and 78 streamed scripts in each build. These are absolute byte positions in `mainv1.scm` and `main.scm`.

| Command and mission | Android | Web | Values in order |
| --- | --- | --- | --- |
| 0941, mission 37 (LA1FIN1 / DRUGS4) | 1202617, 1202916 | 1144054, 1144353 | 1, 0 |
| 0941, WUZI2 | 1572565, 1572780, 1572995, 1573210 | 1513788, 1514003, 1514218, 1514433 | 0, 0, 0, 0 |
| 0A02, MAF4 | 2071678, 2071821 | 2019385, 2019528 | 0, 1 |

Three further commands in the Android 1700 dispatch table have no callers in either scan. They have [executable tests](../../tests/script-searchlight-lifecycle.test.ts) with short synthetic scripts.

| Command | Android handler in arm64 libGame.so | Action |
| --- | --- | --- |
| 06B5 POINT_SEARCHLIGHT_AT_COORD | 0x434e84–ea4 | Move toward XYZ at the requested speed, then stop |
| 06BF POINT_SEARCHLIGHT_AT_VEHICLE | 0x434224–264, 0x4345d8–5e0 | Follow a vehicle, reading its current position each frame |
| 06C0 IS_VEHICLE_IN_SEARCHLIGHT | 0x434a08–a60 | Test the vehicle origin against the specified light's ellipse |

## Lifetime and movement

* Both creation paths converge at 0x4354a0. A thread using mission cleanup registers the full handle with type 11. Explicit deletion at 0x4347b0 removes the entry. Cleanup at 0x40e978–98c validates the generation before removing a light. A new occupant of the same slot survives a stale handle.
* [The scheduler](../../src/engine/ScmRuntime.ts) follows CTheScripts::Process (0x4124c4, 0x412790). Paths advance before the threads. RenderEffects (0x498968) samples the current slots later. The renderer keeps each corona on ID 534 plus the slot even with holes (0x43116c, 0x431200–214). The web renderer reserves a separate ID range for aircraft.
* [Path stepping](../../src/engine/ScmSearchlights.ts) follows 0x430cd8 and CVector::Normalise at 0x52faf4. The step is a distance per call, with single-precision increments. WUZI2's first tower turns toward its second endpoint on the first update. After 256 moving steps its XY is (−1489.153564453125, 1471.9178466796875). It reaches the endpoint on step 262.
* Following and detection read the entity matrix (0x430eec, 0x430798, 0x4308c4). This distinguishes a passenger from the driver of the same car. The any-light command returns success independently of the high bit on a handle (0x430990–9a4). Only −1 indicates a miss.

## What the two switches do

0941 writes the clip bit at +1 (0x4447bc–804, 0x444fcc). Rendering passes it in w1 (0x4311ac, 0x43129c). CHeli::SearchLightCone overwrites x1 at 0x6c9fdc without reading that argument. Both settings cast the same building ray, three units beyond the target, at 0x6ca010. The browser filters fixed objects and dummies out of this ray. Unclassified static terrain remains eligible.

0A02 stores the low byte at +2 (0x447ffc). The renderer saves it at 0x6c9f54. It writes the spot and both ellipse axes before branching on that byte (0x6ca5d8–610). Disabling the ground pool leaves the beam and detection working.

## Verification and limits

* The [lifecycle tests](../../tests/script-searchlight-lifecycle.test.ts) use WUZI2's packaged creation, sweep and clip instructions. They exercise normal termination, forced termination, ten interrupted restarts, vehicle orientation, occupant seats, signed handles and ground-light switching.
* The [browser test](../../tests/browser/script-searchlight.spec.ts) checks a live beam on CJ and a staged vertical stack of fixed colliders. Both clip settings reach the building below the dummy and object. Changing the upper object to a building moves the spot up eight units.
* The [assisted campaign test](../../tests/browser/wuzi2-assault.spec.ts) uses a trained night save and the moving second tower. It verifies underwater concealment and surface detection, plants the bug by touch, returns to shore, reloads and enters WUZI5. Travel is assisted.
* Android comparisons are static. The browser clears a reused slot's previous ellipse immediately. Android's add/remove routines leave those fields until the next draw. No dependence on an old spot was identified in the tested route.
