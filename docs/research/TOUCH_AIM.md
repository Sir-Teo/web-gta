# Touch aim with handheld firearms

With touch assist enabled, holding Aim scores eligible pedestrians and script
objects. The camera turns toward the selected body point. Dragging across another
target can change the lock. Releasing Aim clears it. Mouse aim and the touch
free-aim setting keep the crosshair under player control.

This comparison uses static inspection of the supplied Android 2.11.311
`lib/arm64-v8a/libGame.so`, SHA-256
`4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`.
All addresses below refer to that library. The execution checks use the browser.

## Acquisition

1. `FindWeaponLockOnTarget` reads the camera's horizontal forward direction and
   CJ's forward direction at `0x5b9548–84`. It scans pedestrian pool slots from
   high to low before script objects. The [host](../../src/weapons/WeaponSystem.ts)
   gets those slots from [PedScanIndex](../../src/simulation/PedScanIndex.ts).
   A pedestrian keeps the same slot when a script puts them into a car or takes
   them out. Dying and dead actors, CJ, his group and never-targeted actors are
   excluded. Living actors can still qualify while falling or getting up.
2. The [range check](../../src/input/aimAssist.ts) uses the skill-specific
   `targetRange` and the 3D distance between entity origins. Without arm aiming,
   a vertical drop greater than the horizontal distance breaks the lock
   (`0x5bb994–0x5bbb10`). A vehicle seat or attachment normally triples the range.
   Class 9 keeps the base range (`0x6fdd8c–0x6fddf4`). See
   [seats and attachments](VEHICLE_PED_TARGETING.md).
3. `EvaluateTarget` at `0x5b9a7c–0x5b9c00` runs for both headings. The camera
   pass requires depth above near clip plus one metre and below far clip.
   `CalcScreenCoors` at `0x5f44ec` does not clip the horizontal or vertical
   projection. The facing pass can select an actor outside that depth interval.
4. [Scoring](../../src/input/nativeTargetPriority.ts) multiplies priority by
   `max(0, 1 − π/4 × angular difference)` and divides by the fourth root of
   distance in metres, clamped to a minimum distance of one. The headings are
   normalized separately to [−π, π). The absolute difference is taken directly.
   A new candidate must strictly improve the score and pass the sight check.
   For equal scores, the first eligible slot wins.

`FindTargetPriority` at `0x5ba43c–0x5ba590` applies overrides in order. The
last applicable pedestrian row wins for candidates that passed the group gate.

| Candidate | Weight |
| --- | ---: |
| Ambient pedestrian | 0.10 |
| Mission-created pedestrian | 0.25 |
| Families, type 8 | 0.06 |
| Seated occupant | 0.03 |
| Seated train occupant | 0.01 |
| Active kill-on-foot or arrest task | 0.80 |
| Script priority, opcode 0770 | 1.00 |
| Object type 2 or 6 | 0.10 |
| Other eligible object | 0.03 |

## Cover and switching

`LOSBlockedBetweenPeds` at `0x5b8fe8–0x5b9130` checks the two neck positions,
bone 4. Ducking adds 0.35 metres to the observer's point. An object contributes
its origin. Buildings and objects obstruct this ray. Vehicles, pedestrians,
dummies and shoot-through materials are excluded. A first hit on the target
itself is allowed. The [web sight check](../../src/input/aimVisibility.ts)
also keeps a camera-to-aim-point check that can block intervening vehicles.
It uses the aim point when a neck pose is unavailable.

`FindNextWeaponLockOnTarget` at `0x5ba5a0` and `EvaluateNeighbouringTarget` at
`0x5bab5c` use bearings from the camera. Here the signed difference wraps across
±π. The closest eligible neighbour on the requested side must be strictly
within 50 degrees (`0x3f5f66f3`). The browser requests the switch when the drag
crosses the midpoint. A held lock can survive a higher-scoring arrival.
[Weapon practice](VITAL_STATS.md) uses the live lock for eligibility while
damage still follows the actual impact.

## Verification and limits

- [Aim tests](../../tests/aim-assist.test.ts) cover heading, range, equal
  scores, downward aim, cover and directional switching. [Priority tests](../../tests/native-target-priority.test.ts)
  check weights and float-rounded scores. Platform math libraries may differ
  in the last bit of the arctangent.
- [Touch controls](../../tests/browser/touch-aim-assist.spec.ts) exercise
  assisted aim, free aim, a mouse and a swipe. [Wide aim](../../tests/browser/touch-wide-aim.spec.ts)
  checks that an initially off-screen priority actor reaches the crosshair.
- [On-foot checks](../../tests/browser/touch-foot-targeting.spec.ts) cover a
  27-metre target across the 25-to-30-metre skill change, an attached actor
  and a shot that strikes an ATM while a pedestrian is selected.
- The browser maps its own task state onto the attack and arrest checks and uses
  the existing prop registry for object order. The zoom and co-op camera
  exceptions, exact aim bone and switching timing on physical phones remain
  unverified.
