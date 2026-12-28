# Scripted camera transitions and collision

The supplied Android 2.11.311 build and the web package have the same 25 uses of
`SET_INTERPOLATION_PARAMETERS` (0460) when paired by script and instruction order.
There are 24 calls in 11 missions and one in the streamed wheel script. Stop percentages
and durations match at every pair. Some sites prepare a later change or lead into a cut.
The comparison used the packaged scripts and static ARM64 code. Playback checks ran in
Chromium. No Android game process or device capture was used.

## Switching views

[ScmCamera](../../src/engine/ScmCamera.ts) stages a fixed position and its up offset
until the next switch. The renderer consumes each switch once on the game clock.
A jump cut drops the prior transition immediately. Ordinary control changes use
[ScriptCameraTransition](../../src/render/scriptCameraTransition.ts).

* Android 0x425ecc and 0x475658 take the first operand as the percentage of time
  spent slowing down. The rest of the time moves the camera to its destination.
  The second operand is the whole duration in milliseconds. A cut preserves those
  settings for later scripted switches. A restore clears them.
* StartTransition at 0x46f354 and Process at 0x4713bc interpolate the source,
  look point and up separately. At positive stop percentages the first sample
  predicts one update of motion. That contribution decays along a half cosine.
  The second phase uses the last sampled position and moves toward each frame's
  live destination along another half cosine. A zero stop starts directly from
  the prior view. Interrupting a move uses the cached intermediate pose.
* The default transition lasts 1,350 ms. Leaving fixed mode uses 5% for stopping.
  On a normal return from fixed mode, the look point reaches CJ in 600 ms while
  the source continues moving. Returning to an already active follow mode leaves
  its current clock alone (0x46b9c0). A vehicle look to the side or rear cancels
  an active chase transition. A stationary fixed shot ignores that input.
* A fixed view uses the targeted entity's origin. NPCs keep their own seat
  positions. Targeting CJ while he is riding selects his vehicle. Linear moves
  override the collision-adjusted source. A track changes the rendered direction
  and levels the view, while the original target remains available to the blend.
* GET_CAMERA_FOV (0801 at 0x43e7d8) reads the active camera's lens. The draw path
  holds the last stop-phase value through the exact transition deadline. Screen
  aspect and cinematic borders are applied separately for display.

## Obstructions

The three `ALLOW_FIXED_CAMERA_COLLISION` (09EC) commands are in DSKOOL.
[Fixed camera collision](../../src/simulation/fixedCameraCollision.ts) sweeps a
two-metre-radius sphere from the focus to the requested source. On obstruction it
bisects the range from 0.1 to 1, scaling the radius and distance together.
The last fraction tested gives the adjusted source. Moving the source leaves the
script's requested position intact. Mission cleanup clears 09EC, including early
exits. Neither camera restore command changes the flag.

The host excludes CJ's vehicle and pedestrians from this cast. At vehicle speeds
up to 10 m/s, relative speeds of 5 m/s and above pass through. Above 10 m/s,
the threshold rises to 50 m/s and props drop out. This applies to drivers and
passengers. During an ordinary return to CJ, a separate line from his origin
clips the camera to blocking scenery and reduces the near plane to 0.05 m for
that frame. The line skips stairs zones, traffic and pedestrians.

## Checks

| Check | What it measures |
| --- | --- |
| [Packaged script excerpts](../../tests/browser/script-camera-transition.spec.ts) | Just Business (DRUGS1 in the web package, SMOKE4 on Android) changes pitch over three seconds. DOC2 runs two timed moves. Driving school holds a side shot for one second before swinging in front. |
| [Wall and switch](../../tests/browser/fixed-camera-collision.spec.ts) | With CJ in a Greenwood, the same wall moves a requested 15 m horizontal offset to about 7.05 m. Disabling 09EC returns it to 15 m. |
| [Return path](../../tests/browser/camera-restore-wall.spec.ts) | A wall 6 m from CJ blocks both early and intermediate return poses. The normal near plane returns when clear. |
| [Camera state](../../tests/browser/script-camera-state.spec.ts) | Staged frames, tilt, vector order and a script reading 32° while the projection still shows 54°. |
| [Occupants](../../tests/browser/fixed-camera-seat.spec.ts) and [speed gates](../../tests/browser/camera-collision-speed.spec.ts) | On-foot and seated origins, vehicle-relative speed thresholds, buildings and props. |
| [Transition math](../../tests/script-camera-transition.test.ts) and [mission cleanup](../../tests/scm-runtime.test.ts) | Frame history, interruptions, cut and restore behavior, cancellation, timing boundaries and flag lifetime. |

The [local verification folder](../../artifacts/apk-checks/script-camera-transition/README.md)
contains the paired script offsets, static checks, failure traces and browser logs.
The web port uses Rapier geometry and its shared vehicle filters. Native per-model
exclusions, remembered contacts and some follow-camera behavior are approximate.
Script excerpts isolate particular shots. They do not establish visual parity
for every frame or completion of the whole campaign.
