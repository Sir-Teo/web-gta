# Showing blips on other floors

`SHOW_BLIPS_ON_ALL_LEVELS` (09A6) controls height triangles on the script-zoomed radar while CJ is on foot. With the flag off, a target more than 2 metres above the player or more than 4 metres below disappears from this pass. With the flag on, an up or down triangle marks it. Both boundaries belong to the current floor, where the game draws a coloured heading arrow.

## Shipped uses

The supplied Android 2.11.311 `mainv1.scm` and the browser's `main.scm` each contain four calls. Neither script archive adds another. Offsets below are bytes within each mission. The final parameter bytes are `04 01` for enable and `04 00` for disable.

| Mission | Web | Android | Related zoom values |
| --- | ---: | ---: | --- |
| 22 CRASH1 | 38799 | 38866 | Enables immediately after zoom 50. Later resets zoom to zero. |
| 81 MAF4 | 1958, 30369 | 1958, 30521 | Enables after zoom 75. Uses zoom 100 later and disables the flag after returning to zero zoom. |
| 103 MANSIO2 | 8986 | 9019 | Enables immediately after zoom 90. Later resets zoom to zero. |

## Android ARM64 evidence

* `CRunningScript` reads one integer at `0x4462b8–e0`. The common tail at `0x4465a0–a4` writes the nonzero test to `CTheScripts::RadarShowBlipOnAllLevels`. Initialization and mission cleanup clear it at `0x4116bc` and `0x40e438`. `SET_RADAR_ZOOM` writes a separate byte at `0x439568`.
* `CRadar::DrawEntityBlip` takes this branch at `0x51ac58–b4` for nonzero zoom, no vehicle from `FindPlayerVehicle(-1,false)`, and a type other than object (3) or pickup (7). The browser applies it to vehicle, character and searchlight targets. A seated character uses the vehicle transform (`0x51a8c4–c8`, `0x51b064`). Coordinate and contact traces use a separate draw routine. The 3D marker pass and the stored trace remain intact.
* The sprite pass returns at `0x51ae64–6c`. The trace pass checks distance at `0x51ae70–88` unless `SET_BLIP_ALWAYS_DISPLAY_ON_ZOOMED_RADAR` set bit 4 at trace offset `0x29`. The HUD already clamped the point to the rim at `0x51ac24–3c`, with a separate short-range test using the original distance at `0x51ad5c–68`. The full map calls the same blip routine at `0x71d3a0`, after setting the origin to zero and range to 2990 at `0x518ce4–d10`. Its unclamped points can exceed that radius. Forced range still respects the height test.
* `0x51b20c–2a0` compares the height from `FindPlayerCentreOfWorldForMap(0)` against the target's height minus 2 and plus 4, using single-precision arithmetic. Only the two outside branches read the script flag. They call `ShowRadarTraceWithHeight` with 0 for above and 1 for below. The in-band branch at `0x51b2a0–354` rotates the same centre raster as the player arrow, with opaque target RGB.

## Verification and limits

The [unit cases](../../tests/radar-levels.test.ts) cover byte storage, exact boundaries, ordinary and vehicle modes, object and coordinate exemptions, and retained 3D markers. The [Chromium check](../../tests/browser/radar-levels.spec.ts) executes the packaged CRASH1 zoom and 09A6 instructions and MAF4's disable. It counts target and control colours on the real radar and full-map canvases while moving a frozen Greenwood between heights.

These checks stage individual instructions and actors. They do not play the missions through or compare a handset capture. The renderer uses the browser's existing arrow scale, view heading and interior transforms. Android's special camera-mode-1 angle branch, camera-centred population override and automatic airstrip blips remain outside this check.
