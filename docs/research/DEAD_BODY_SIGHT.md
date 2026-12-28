# Cached dead-body sight

`CAN_CHAR_SEE_DEAD_CHAR` (0480) checks the observer's existing pedestrian
scan. MANSIO2 uses the command at byte offsets 2547237, 2547248 and 2560914
in the APK's `mainv1.scm`. The matching calls in the browser's `main.scm`
are at 2495410, 2495421 and 2509087. Android uses local 60 to index the
observer arrays at locals 139 and 145. The browser uses local 52 and arrays
at 131 and 137. Both scripts pass 25, 24 and 25 as the second operand,
which the Android handler reads without filtering the targets.

## Android observations

These addresses refer to the supplied 2.11.311 ARM64 `libGame.so`. The
[earlier observations](DEAD_BODY_SIGHT_RESEARCH.md) describe the iOS and PC
references separately.

- The handler at `0x426928–70` walks the 16 slots at intelligence +0x228.
  It skips empty slots and living actors, then asks `CanPedTargetPed` to
  check direction. `IsAlive` at `0x58d4dc–ec` excludes states 54 and 55
  (dying and dead).
- `CanPedTargetPed` at `0x59d094–d8` raises the target by 0.75 metres.
  A secondary duck task lowers that rounded point by one metre.
- At `0x59d0dc–13c` the observer's matrix supplies its origin and all three
  forward components. A negative dot product or a squared distance above
  1600 rejects the target. Both calculations multiply the Y components
  first and accumulate the X and Z terms with fused multiply-adds.
- Only the final sight ray raises the observer's origin by 0.75 metres
  (`0x59d148–184`). Buildings and objects can block it. The Android call
  enables see-through checks and disables camera-ignore checks, vehicles,
  pedestrians and dummies.

## Browser integration

The [sector scan](VEHICLE_SCANS.md#which-pedestrian-wins-a-tie) runs on
the first eligible AI tick, then every seventeenth tick at 30 Hz. The
[sense range](VEHICLE_SCANS.md#sense-ranges) applies on refresh. A sight
query reads current positions and death state from those cached references
without refreshing them. A seated observer uses the seat matrix, including
the vehicle's pitch.

Zero health starts the browser's dying phase. The completed death animation
or corpse-hit readiness latches the dead state until revival. An NPC's next
scan drops fully dead pedestrians. CJ's scan retains them. Medical removal
timers and a restarted FLOOR_HIT animation do not reverse that transition.

## Checks and limits

[The on-foot check](../../tests/browser/dead-ped-sight.spec.ts) executes all
three MANSIO2 instructions and a negated query. It covers a living target,
a paused death animation, turning away, a solid wall, a completed death and
a later corpse hit. [The seat check](../../tests/browser/dead-ped-seated-sight.spec.ts)
tilts a car and moves one cached target above and below the observers'
forward plane. At the edge of the 40-metre sphere, the passenger sees the
target and CJ does not. [Unit checks](../../tests/ped-scanner.test.ts)
cover float rounding, tied distances, deletion and the 16-place limit.

For an [ordinary driver](../../tests/browser/ambient-driver-death-scan.spec.ts),
the fatal shot starts state 54 (`DIE`) and a 2,000 ms timer
(`0x626acc–d30`). At 1,999 ms both CJ and a nearby pedestrian still find
the driver on a fresh scan. At 2,001 ms both retain the cached entry, but
only CJ keeps it after another scan. The NPC filter at `0x5aa26c–78`
checks state 55 (`DEAD`). If CJ [pulls the driver out](../../tests/browser/ambient-driver-jack.spec.ts)
during the delay, the exit animation places the body. Expiry of the old
seat timer cannot create a second body or mark a replacement driver dead.

The browser still approximates native death tasks and the secondary duck
task. Some player attachments and train seats lack a complete pedestrian
matrix. These focused checks do not verify the full mission or every
material's visibility flags on device.
