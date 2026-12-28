# Ambient aircraft and mission switches

The supplied Android 2.11.311 package and the web scripts both use `SWITCH_AMBIENT_PLANES` (0923)
ten times. DESERT6, CASINO9, HEIST5, MANSIO1 and MANSIO2 each turn generation off once and
back on once. The comparison used the packaged scripts and static ARM64 code. Gameplay checks
ran in Chromium.

## Mission behavior

The [command](../../src/engine/ScmGameCommands.ts) removes random aircraft immediately on the
transition from enabled to disabled (0x6d0970). The switch preserves the model waiting to load
and the last successful spawn time. Parked aircraft, player and mission vehicles and helicopters
sent by police dispatch remain in the world. Mission cleanup reopens generation (0x40e150).
HEIST5 separately controls dispatch with `SWITCH_POLICE_HELIS`.

[WorldFleet](../../src/simulation/WorldFleet.ts) checks availability on the game clock after scripts.
A completed asset read cannot publish an aircraft until an eligible frame with room in the
vehicle pool. A failed read releases its ownership and can retry. Fleet teardown cancels
publication. The [Vortex](../../tests/browser/ambient-vortex.spec.ts) uses car suspension in
the browser and counts as a plane for this system. Its [water support](CUT_THROAT_BUSINESS.md)
is checked separately as terrain streams in.

## Flight selection

[DoPlaneGenerationAndRemoval](../../src/simulation/ambientAircraft.ts) samples frames where
`frame & 31` equals 30. Interiors, running cutscenes and gang-war traffic suppression pause
the sample. An already selected model takes priority. When idle, restricted camera zones,
cutscene preparation and more than four aircraft reset the timer.

| Priority | Flight | Conditions |
| --- | --- | --- |
| 1 | Hydra 520 | More than 60 seconds since the last flight. At least four stars while aboard an aircraft other than 577 or 592. Limit one interceptor at four stars and two at five or six. |
| 2 | Rustler 476, Cropduster 512 or Beagle 511 | More than 120 seconds in the countryside or desert. The eight-way draw gives these models four, two and two chances respectively. |
| 3 | Police Maverick 497 | Local riots, or more than 350 seconds in gang territory while off mission. |
| 4 | AT-400 577 or Andromada 592 | More than 200 seconds in another weather region, outside gang territory and the two large-aircraft exclusion zones. |

Only interceptors can join an existing aircraft population. The civilian branches exclude
old or new weather 19 and players in helicopters or planes. [Placement](../../src/simulation/ambientAircraftPosition.ts)
tries up to 50 approaches with increasing altitude, a building sight line and a 15 m sphere.
The spawn radius is 140 m for small aircraft and 340 m for the two transports.

The [mobile FOV calculation](../../src/render/cameraProjection.ts) takes the blended lens and
the screen aspect before browser letterboxing. With a level camera and a 70° lens, the small-plane removal distance
is 148.75 m at 4:3 and about 128.55 m at 16:9. The corresponding transport distances are 315 m
and 272.22 m. A new aircraft beyond range immediately disappears if off screen, or starts
fading if visible. Looking steeply down (forward Z below −0.9) replaces the base distance
with 70 m. Running cutscenes with the LOD multiplier disabled use the reference lens.
An active Hydra interceptor is exempt. The browser test uses a fixed 50° view to observe
sustained transport flight.

## Helicopter interaction

The [ambient Maverick](../../src/simulation/ambientAircraftTarget.ts) draws one target pool and
looks for the closest eligible person or vehicle facing the player. A miss leaves it flying
straight. On a hit it tracks the live target and leads its night searchlight. It sends a
danger event to an ungrouped pedestrian target within 200 m horizontally. The first
approach within 25 m can switch a traffic
driver to physics, avoidance and cruise speed 100, or make a pedestrian who has resumed
wandering sprint. A tracking helicopter departs when the reference disappears or once
more than 50 seconds have elapsed since creation.
It does not fire on its target.

## Verification boundaries

[Browser coverage](../../tests/browser/ambient-planes.spec.ts) runs the real DESERT6 switch
instructions with controlled timers or queued models. The road test moves a held Greenwood
by two metres to check tracking. A [separate physics test](../../tests/ambient-aircraft-driver.test.ts)
checks acceleration. Other tests cover scripted aircraft, dispatch, mission flights and trains
that share the population update. The browser uses the available collision scene, game camera
FOV and pedestrian task state. It omits the Android device's per-frame CPU cost gates. Exact
spawn sequences and timings across devices are outside these checks.
