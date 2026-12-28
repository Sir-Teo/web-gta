# Scripted rear tyre marks

`SET_CAR_ALWAYS_CREATE_SKIDS` (07EE) lets an ordinary rolling rear tyre leave a mark above 2 m/s. The script changes the trail without locking the brakes or changing tyre grip. Clearing the flag stops extending the forced trail. Existing strips fade through the usual skidmark renderer.

## Mission uses

Decoding the supplied Android 2.11.311 and packaged browser scripts finds four calls in each build. Offsets below are absolute byte offsets in `mainv1.scm` and `main.scm`.

| Mission | Vehicle | Android | Browser | Value |
| --- | --- | ---: | ---: | --- |
| 27, OG Loc (SMOKE1 / TWAR7) | Freddy's PCJ-600, 461 | 916815 | 857755 | On |
| 27 | Same bike | 928283 | 869216 | Off |
| 27 | Same bike | 930260 | 871193 | Off |
| 101, HEIST9 | Securicar, 428 | 2435200 | 2383382 | Off |

Mission 27 uses local 43 on Android and 35 in the browser. Freddy rides recordings 30 through 40. On Android the command writes bit 40 at vehicle offset `+0x568` (0x43e94c–998, 0x43f320–334, 0x43f600–604). Vehicle construction clears it (0x6d8c70–94). The mission cleanup mask at 0x423f1c–34 preserves it. [ScmMission](../../src/simulation/ScmMission.ts) resolves the live entity for each call, so a new vehicle using the same script handle starts with its own flag.

## Android wheel effects

* `CRenderer::ScanSectorList` expands the offscreen pre-render candidate window from 30 to 200 along each horizontal axis (0x4b5dcc, 0x4b5f40–5fc4). `CVehicle::AddSingleWheelParticles` still rejects entities marked offscreen. For visible vehicles, bit 40 bypasses the normal 25 m camera cutoff (0x6e32c8–3344).
* A suspension ratio below one is required. A water contact, submerged wheel or burst tyre suppresses registration (0x6e3394–33fc, 0x6e3b94–98, 0x6e3c1c–20). For a normal wheel the additional branch checks an odd wheel number, the vehicle flag and a float32 horizontal speed strictly greater than 0.04 in native 50 Hz units (0x6e3554–3570, 0x6e3b54–84). The two rear car indices are 1 and 3. The bike's rear index is 1.
* `CBike::PreRender` uses the trailing rear suspension line 3 when grounded, otherwise line 2. It offsets the contact along the vehicle's right axis by `0.8 × bounds.minZ × sin(lean)` (0x6ba570–650). A quad shifts each rear mark 0.15 m inwards (0x6e3ba8–3c18).
* The vehicle and wheel identify the strip. Registration receives the vehicle forward vector and wheel width (0x6e3c24–60). Motorcycles use 0.15 m and bicycles 0.07 m (0x6bdef8, 0x6c0634). Automobiles use the axle's IDE diameter divided by 0.7, multiplied by 0.25 and the handling width factor, with an extra 1.5 for the Kart (0x6b4870–4938).

## Browser coverage

[Skidmarks](../../src/render/Skidmarks.ts) uses the existing vehicle visibility test, the installed road materials and the shared strip pool. Rapier handles and wheel indices are stored separately so adding an index to a tiny floating-point handle cannot merge two vehicles' trails. Direct playback skips suspension forces. [The contact probe](../../src/simulation/skidmarkContact.ts) reads the suspension lines at the current pose and leaves velocity and contact timers alone.

The [Chromium regression](../../tests/browser/always-skid-marks.spec.ts) stages the actual bike and recording 30 near the house. It executes the packaged enable and first clear instructions and checks the indexed strip on the moving bike's route. The [contact tests](../../tests/always-skid-marks.test.ts) cover grounded and airborne playback, lean, line fallback and stale car contacts. [Skidmark tests](../../tests/skidmarks.test.ts) check the speed boundary, distance, wheel selection, separate vehicles and fading.

This check covers a section of the chase. The browser uses its streamed collision geometry and visibility rules. The native offscreen queue, extra axle effects and ordinary unflagged bike wheel particles remain outside this work.
