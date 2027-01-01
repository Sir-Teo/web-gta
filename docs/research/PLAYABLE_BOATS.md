# Playable boats

## Source audit

- Ten `boat` definitions resolve with models and textures (`static-world-vehicle-audit` scope): Predator 430, Squalo 446, Speeder 452, Reefer 453, Tropic 454, Coastguard 472, Dinghy 473, Marquis 484, Jetmax 493, Launch 595. Each has a `handling.cfg` row.
- `CAEVehicleAudioEntity` carries `BOAT` audio rows locally (`vehicleAudioSettings.ts`).
- Engine audio was first blocked on data: the throttle→pitch/volume constants (`FrqEngineBase`, `VolBase`, …) and the prop-speed ramp live at static addresses upstream. Both are ported now: the `m_EngineSpeed` ramp in `WorldBoat.stepPropeller` (`src/simulation/WorldBoat.ts`, with the four exe-only constants two gta-reversed forks record) and `ProcessBoatEngine` on the `s_Config` defaults in `src/audio/native/NativeVehicleAudio.ts`.
- gta-reversed `CBoat.cpp` (ProcessControl, wake trail) and `Buoyancy.cpp` (`ProcessBuoyancyBoat`, `PreCalcSetup` boat bounds, `CalcBuoyancyForce`, `SimpleCalcBuoyancy`, `AddSplashParticles`) are fully reversed with no plugin calls at the pinned revision. The 3x3 hull volume tables were subsequently read from the selected iOS executable and replace the initial authored uniform tables (see the water audit in FIDELITY_AUDIT.md).
- The boat task uses `CAR_SIT` and `DRIVE_BOAT` from the shared pedestrian animation archive. See [taking the helm](#taking-the-helm).
- Model IDs follow the local vehicle definitions; the reversed comments name JETMAX 498 while the local JETMAX/CUPBOAT is 493.

## Slices

1. Boat buoyancy (`applyNativeBoatBuoyancy`): nine-point footprint sampling with class bounds, per-point wave power from point velocity and suspension damping, force up plus turn torque. Covered by `tests/native-boat-buoyancy.test.ts`.
2. Wake trail (`createWakeTrail`/`pruneWakeTrail`/`addWakePoint`): newest-first stern points with speed intensity, 2-unit spacing, 150-frame life and caller caps. Covered by the same suite.
3. Drifting hull (`WorldBoat`): COL rigid body over flat water with native float, browser gravity, stern wake points and bow spray edges. Covered by `tests/native-boat-float.test.ts` (Predator settles mid-immersion and trails a wake). The fleet, entry, FX/audio drains and damage were wired in slice 5.
4. Drive forces (`nativeBoatDrive` wired into `WorldBoat.beforeStep`): thrust from the submerged prop, aquaplane lift, traction/handbrake, water resistance, turn damping and wave hits. Covered by the same suite (makes way, yaws, checks). Throttle/steer mapping is authored; the engine-speed ramp (since ported in `WorldBoat.stepPropeller`), Skimmer branches and `AE_BOAT_HIT_WAVE` audio were omitted at this step.
5. Playable runabouts: the fleet moors one boat on open water near the shore, F starts the walk to the wheel and releases the helm when driving, W/S/A/D/Space drive it, spray drains through the shared `prt_watersplash` path with the collision-bank splash pair, immersion jumps play the wave-hit splash end (event 99, 1500 ms per-hull throttle), fast hulls throw the reversed DoBoatSplashes stern spray through `prt_boatsplash`, the wake trail uses four textured strips per segment, and [depth masks keep water out of boat interiors](WATER.md#boat-interior-depth). Hulls take collision and weapon damage with the CBoat player/non-player divisors, burning below 250 and blowing up after 5 s with [boat fire at the PC per-model offsets](BOAT_FIRE_LIFECYCLE.md). Covered by `tests/native-boat-float.test.ts` (direct boarding, overboard fallback, ramming damage, burn-out), `tests/native-audio.test.ts` (wave-hit volume/throttle), `tests/native-fx.test.ts` (stern pair, slow/distant silence), `tests/boat-wakes.test.ts` (width/alpha, ribbon counts, burn smoke/fire routing) and `tests/browser/boats.spec.ts` (fleet mooring, boarding, driving and release in the live world). Driver poses (the `DRIVE_BOAT` clips, `BOAT_RIDE` in `src/main.ts`), engine audio and [swimming](PLAYABLE_SWIMMING.md) have since been added.

## Taking the helm

PC 1.0 `TaskCar.cpp` lines 1928–1984 require CJ to stand on or touch the
hull. [BoatApproach](../../src/simulation/BoatApproach.ts) follows
`TaskCarAccessories.cpp` lines 3163–3285. The target is the transformed
`ped_frontseat` dummy. The task refreshes it after 20 cm of movement
in three dimensions. Within half a metre horizontally, CJ plays
`CAR_SIT` on a seated hull (model flag 0x400) or `DRIVE_BOAT` on a
standing one. Player control starts when the clip finishes. F cancels
the approach. Scripted placement can still take control immediately.

The browser abandons a stalled walk after three seconds and breaks off
if contact is lost or the wheel moves more than 1.5 m away during the
clip. The Squalo has a gap between the aft tread and cockpit. A centre
ray through it hits the keel. A second check requires a tread on each
side within 19 cm, with a step no higher than 36 cm. When the central
probe loses the deck, those contacts supply the velocity of the
supporting point. Without that correction the coasting Squalo moved
back under CJ each time he reached the gap.

PC `TaskCar.cpp` lines 2609–2636 and `TaskCarAccessories.cpp` lines
2130–2168 place the driver on the hull when leaving. [WorldBoat](../../src/simulation/WorldBoat.ts)
lifts a seated driver half a metre along the hull's up axis, checks for
standing room and retries 30 cm astern. A clear deck gives CJ the boat's
heading and 90% of its linear velocity with 5 m/s subtracted vertically.
The browser uses a floor probe and a standing capsule. A capsized
boat with the drowning flag set (`Vehicle.cpp` lines 3764–3799)
tries straight down by 30 cm when the first position is blocked.
That branch returns before the transfer of speed.

If both positions are blocked, `TaskCar.cpp` passes door zero. The
[clearance search](../../src/simulation/nativeCarExit.ts) follows
`Ped.cpp` lines 625–835. It tries the port side at the driver's height,
four points from stern to bow, the two ends and the far corners.
There is no roof candidate for a boat. The search compares nearby
pedestrian and vehicle nodes if all points fail. Finding clear space
stops rotation and gives the boat a vertical speed of −2.5 m/s,
or +1 m/s on the node fallback. The browser also checks the landing
surface to keep a deep seabed from becoming a place to stand.

[Unit tests](../../tests/boat-deck.test.ts) check all ten level hulls,
the Speeder's astern step, a quay, the fallback node, a capsized
Squalo and the tread gap. The
[approach tests](../../tests/boat-approach.test.ts) cover target movement,
cancellation and clip timing. The [live check](../../tests/browser/boat-helm.spec.ts)
places CJ two metres aft on a floating Reefer and Squalo. It presses F
to start and cancel. The second approach starts at 6 m/s. The test checks
that the hull moved over two metres, then releases the helm with F and
checks support after another 1.2 seconds. The simulation tests repeat the
approach at 6 and 12 m/s. Rough water and sustained turns remain open.

## Script-driven engine lifecycle (October 26, 2026)

Physics-controlled script boats now update their propeller and pass their
actual engine flag to native audio without requiring CJ aboard. Live native
SCM navigation, stop and restart verify the bank and engine loop; the player
engine/skimming regression passes. Full native physics and engine ownership
remain separate work. [Source, transitions and checks](BOAT_PILOT_ENGINE_AUDIO.md).

## Moving render components (October 26, 2026)

Native propeller, steering-flap and scan transforms now reach each supplied
component frame. Captured native alpha combines with vehicle fading, and all
ten boat models have asset/material/lifetime coverage. The independent
executable fixture contains 132 cases. The [Marquis boom hinge](BOAT_MARQUIS_FLAP.md)
and propeller water systems have since been integrated. A complete
render-pipeline comparison remains open.
[Source, captures, actual inventory and checks](BOAT_RENDER_COMPONENTS.md).

## Physics anchor release and propeller water effects (October 26, 2026)

Known physics-controlled boats now release the constructor anchor and retain
their scripted horizontal movement, including the engine-off physics branch.
Real Speeder navigation travels about 21 metres in three simulated seconds.
Two owned boat_prop systems follow the supplied static propeller origins,
using the native submersion and movement-speed gates, local particles and copied
parent matrices. Dry/wet, engine-stop and removal states pass live checks.
[Source, movement and effect lifecycle evidence](BOAT_PROP_WATER_FX.md).

## Marquis boom (October 26, 2026)

The Marquis's supplied boat_flap_left frame now uses the native boat-specific
CDoor acceleration, damping, limit rebounds and render cadence. The selected
executable initializes native Z, contrary to the transcription's Y. Exact
integration captures and the actual painted model verify small motion, both
stops, coordinate conversion and cleanup. [Sources and limits](BOAT_MARQUIS_FLAP.md).

## Native boat fire ownership (October 26, 2026)

Boat fire now uses the actual camera's native distance square, explicit PC
model offsets, the 460-health recovery boundary and whole millisecond increments.
It survives partial repairs and camera movement without gaining car overheat
smoke or engine particle velocity. Independent branch captures and real-model
lifecycle renders verify the adapters. [Live ignition tests](../../tests/browser/boat-fire.spec.ts)
cover the warning and occupant response. [Sources and checks](BOAT_FIRE_LIFECYCLE.md).

## Predator fixed twin guns (October 26, 2026)

The Predator's player-controlled fixed guns now use their own captured native
origins, spread, aiming, 150 ms interval and 20-volley reload state. They fire
independently of inventory and drive-by permission and retain camera/control
gates. The shared anonymous round backend also serves FIRE_SINGLE_BULLET.
[Captured instructions, live input and remaining limits](PREDATOR_FIXED_GUNS.md).

## Anonymous round contact sounds (October 26, 2026)

Predator and SCM anonymous rounds now report native facing-surface and water
contact sounds, including rejected wounds. The real collision backend plays
flesh/water/metal samples; the original endpoint height gates the water probe.
[Source, resource safety and live sample checks](INSTANT_ROUND_AUDIO.md).

## Anonymous attacker history (October 26, 2026)

Anonymous rounds now preserve the vehicle's prior damager reference while
storing the new weapon and applying normal non-player gates. The live SCM
damaged-by-player query stays true after an earlier CJ hit followed by an
anonymous hull round. [Native storage and cross-vehicle checks](ANONYMOUS_VEHICLE_SOURCE.md).

## Boat AI heading precision (October 26, 2026)

Script boats now retain the native angle range and float arithmetic for
heading and throttle. Exactly astern destinations choose the captured turn
direction, and reverse throttle reverses that steering. All 149 independent
selected-executable cases pass, alongside live SCM heading and engine checks.
[Captured instructions, primitive boundary and checks](BOAT_AI_HEADING.md).

## Idle hulls and script control handoff

The iOS status branch at `0x10045c1d0` sets zero gas and steering, half brake and no handbrake for abandoned and wrecked boats. Above 150 units in three dimensions from the player focus, it clears movement and angular velocity and skips boat physics. Player and physics-controlled hulls clear the anchor and stored heading before processing controls. `BOAT_STOP` at `0x1001d5f80` leaves a stopped hull in physics status. [iOS executable](https://github.com/Google61/gta3sa.app/blob/67f70cb72eb207aeca650ea9e8c10b0e7dda166a/gta3sa).

The browser parks distant idle hulls without removing their nearby colliders. A jump outside the streaming range clears the momentum that would otherwise resume as the focus returns. Script physics keeps running after a stop, and a mission camera can render its nearby scripted hull beyond the player's vehicle streaming range. The Coastguard demonstration covers this handoff after its recording releases the hull.

The iOS player input routine at `0x10045beb8` scales the smoothed pad axis linearly by the steering lock. The browser samples the pad's integer axis and pedal values. It applies the reverse pedal's tenth-step smoothing and 0.05 threshold together at 30 Hz, while steering continues to use the physics timestep. This lets a partial reverse press cross the original threshold at the browser's 60 Hz physics rate. The tested outputs matched 1,620 captured input updates and 64 captured status branches. [iOS executable](https://github.com/Google61/gta3sa.app/blob/67f70cb72eb207aeca650ea9e8c10b0e7dda166a/gta3sa).
