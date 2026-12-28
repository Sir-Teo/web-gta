# ZERO2: controlled original combat and mission result

The original Supply Lines script (mission 73, ZERO2) reaches its native result
from controlled RC-aircraft checkpoints. Five courier drivers die through the
real RC Baron M4 gun path, the original counter reaches five, and returning the
Baron to the script's roof marker produces Mission Passed and $5,000. The
original script registers `ZERO_2`, removes the remote vehicle and restores CJ's
controls. Delayed hand-back finishes with remote mode off and CJ unfrozen.

This is controlled integration evidence. The fixture freezes and moves the
player-operated Baron to firing checkpoints, selects a clear bullet line and
maintains its original 1100 health. CJ remains in the mission van throughout
combat. NPC positions, health, driving, task changes, script locals, counters and
rewards are not written by the fixture. It does not establish uninterrupted
flight, fuel management, a manual play-through or complete NPC combat parity.

## Restoring collision for a moving courier

The fifth van can approach from either direction. In a failed replay it
was driving east when the RC Baron came within 23 metres. The vehicle
was still using the height of its path link at that moment. Its centre
was at 21.648 m and the street was at 23.734 m. The normal downward
probe started at 23.648 m, missed the road and left the van immune to
ray hits while it waited for terrain that was already present.

Android 2.11.311 ARM64 switches from ghost travel to physics at
0x3d3a2c–78 and calls `PlaceOnRoadProperly`. For a car, 0x6b30cc checks
five metres up and down at each axle and uses the nearer surface. A bike
checks the ten-metre vertical interval at its longitudinal ends
(0x6bc78c). Quads follow the car path. The browser now runs these checks
when the local road loads. The placement keeps horizontal and angular
velocity. A car returning from ordinary inactivity still waits for
support below it.

[Road return tests](../../tests/ghost-road-return.test.ts) use the van's
measured heights and actual vehicle models. They cover a delayed
collision window, an overpass, the Sanchez, Mountain Bike and a quad.
The [combat test](../../tests/browser/zero2-combat.spec.ts) checks collision
availability and real weapon hits. Replays can follow different routes,
so the fixed geometry test separately exercises the exact failed height.

### Steep streets when a driver advances to the next link

A second failure occurred on the hill east of the junction in area 41.
Replaying the route advanced the van from 371→370 to 370→369 while its wheel
lines were still over the incoming road. At native XY (−1664.625, 837.55)
this places model 459's centre at 13.192 m, 7.434 m below the published
`road05_sfe` surface. Both five-metre probes missed. Farther along at
X = −1660, only the front probe hit. The unsupported rear axle left the
centre 1.949 m below the street.

Android arm64 `FindGhostRoadHeight` (0x3d3a7c) weights the two node
heights by opposite planar distances. The steering controller can
advance its node before reaching it (0x3d6020–609c). The browser keeps
these rules. It adds a fallback when switching back to streamed physics.
If the car is still over the preceding segment and the normal placement
lacks one or both contacts, the car retries from the incoming height.
Both axles must then have a surface, and any original contact must
agree within 1 cm. A complete initial result wins even under a bridge.
This extra probe is specific to browser streaming.

The regression uses the published area 41 nodes and the van's actual
wheel positions on a sloped test surface. A separate replay using
the published mesh gave 1.057 m of centre clearance at both positions
with and without an extra deck. The controlled browser test now enters
the area from higher up and targets the same vehicle origin as aircraft
auto-aim. A van's first collision sphere can lie nearly under the street.

## Original sequence exercised

- The original cutscene/setup creates the van, couriers and remote Baron. The
  fixture skips supported cutscenes and waits for actual gameplay help, player
  control and a completed fade-in before firing.
- The Baron uses its real fire key, single nose M4 and weapon-system ray/damage
  path. Original targets are a Sanchez (468), Mountain Bike (510) and three
  Berkley's RC Vans (459). On a vehicle hit, the damage record identifies the Baron and weapon 31.
  The test also accepts a direct M4 hit on the rider.
- Driver handles occupy locals 36–40; vehicles occupy 46–50. Original first-hit
  flags at 103–107 trigger reactions. The bicycle driver leaves its seat, then
  receives ordinary gunfire on foot; its zero-health bicycle does not explode.
- The script owns death checks, dialogue, blip removal and local 121's increments.
  CJ's position and van occupancy remain unchanged through all five couriers.
- Returning the controlled Baron to `(-2237.310, 140.080, 57.230)` satisfies the
  original roof check at SCM 1882409. The script prints `M_PASS`, adds $5,000,
  runs its result dialogue and registers `ZERO_2` at SCM 1883905.
- The native cleanup calls REMOVE_RC_BUGGY again. Its repeat call restarts the
  existing hand-back timer, so mission-thread termination alone does not mean
  remote mode has ended. The fixture waits for the delayed release and return
  fade before checking remote state and CJ's controls.

The permanent `tests/browser/zero2-combat.spec.ts` completes in about 1.4 minutes without page errors,
skipped commands or give-ups. Its inspected screenshot shows the original
Mission Passed $5000 message and updated cash. It checks M4 hits on each
courier or vehicle, all five driver deaths and original counter updates,
CJ's unchanged position/occupancy during combat, the reward and delayed cleanup.
The build and 23,764 unit tests passed for the steep street update (51 skipped).
Trace: `artifacts/zero2-combat.json`; screenshots:
`artifacts/zero2-combat-passed.png` and `artifacts/zero2-combat-result.png`.
The separate historical sweep report is preserved byte-for-byte.

## Limits and remaining work

The [remote focus fix](REMOTE_VEHICLE_FOCUS.md) was necessary for the first
courier's collision to remain active while CJ stayed in the high frozen van.
The existing [remote-control coverage](REMOTE_CONTROL.md) separately checks roof
placement and keyboard throttle/flight handoff.

The later [script vehicle attack integration](SCRIPT_VEHICLE_ATTACK_TARGETS.md)
fixes the missing non-car combat entity, target-body sight check and ordinary
NPC bullet dispatch. A separate live gunman now damages a remote Baron with
non-player pistol fire, and the controlled ZERO2 result still passes afterward.
Existing task and camera approximations remain. The controlled result does not
establish native enemy pressure or complete mission fidelity. The fuel label
previously exposed an unresolved `~1~` placeholder in the DOM HUD; the
[captured numeric-token fix](HUD_NUMERIC_TOKENS.md) now removes it, with a live
fuel-label assertion in this same regression.
