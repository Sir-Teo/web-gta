# Mission subtitles, clocks and counters

The supplied Android 2.11.311 build and the packaged web scripts contain the same six `SET_MESSAGE_FORMATTING` calls, eight `FORCE_BIG_MESSAGE_AND_COUNTER` calls and two [subtitle fade switches](SUBTITLE_FADE.md). The command bytes and arguments match across both editions. The offsets below are absolute within the script file. The streamed dance offsets are relative to its own script.

## Positioning a race brief

| Mission | Android on / off | Web on / off |
| --- | --- | --- |
| CPRACE | 1103885 / 1152889 | 1044673 / 1094377 |
| TRIA | 3060039 / 3082604 | 3017515 / 3040527 |
| MTBIKER | 3099079 / 3113477 | 3057097 / 3071947 |

All three enable formatting with `1, 355, 370` and later disable it with `0, 380, 464`. The second argument gives the centre of the line. Treating it as a left margin would put part of the text outside the screen.

The ARM64 handler at 0x443fbc–dc tests the full first argument and stores the remaining two as unsigned halfwords. In `CHud::DrawSubtitles`, 0x512a30–40 separates widescreen dialogue from ordinary instructions. At 0x512be0–c68 and 0x512de8 the horizontal centre and wrapping width scale with screen width divided by 640. The print origin is 105 + 2 units above the bottom of a 448-unit screen. This puts the race brief at 55.46875% of the screen width, with a wrapping width of 57.8125% and a top edge at 341/448 of the height.

[Hud.ts](../../src/ui/Hud.ts) applies the box to the active script brief only. A script can enable or disable it while the same instruction is visible. Entering widescreen, loading terrain and showing a photo confirmation release the box. The photo confirmation expires after three game seconds without restarting the instruction. A new instruction supersedes the old one. Mission cleanup clears the flag and both fields at 0x40e4c0–e8.

## Sharing the screen with a title

The paramedic and police scripts set 09EE immediately before large level announcements. AMBULAN does it three times and COPCAR twice. MAIN also enables it. DANCE sets it at offset 26 and clears it at 16907. The handler at 0x447ae8–f0 stores the low byte. Mission cleanup clears it at 0x40e404–14.

`CHud::SetBigMessage` uses 256 bytes per style at 0x510c68. `DrawMissionTimers` at 0x512670–c4 tests the first character at offset 0x400, the odd-job title in slot 4. The test still applies when another title covers that text. A garage message inhibits the timer request regardless of 09EE.

| Odd-job title | Force flag | Garage message | Clock or counter requested |
| --- | --- | --- | --- |
| Empty | Either | No | Yes |
| Present | Off | No | No |
| Present | On | No | Yes |
| Either | Either | Yes | No |

The table assumes a clock or counter is registered. The HUD skips this pass during widescreen and vital stats at 0x513ffc–51402c. The browser also hides it for the pause, map and arsenal overlays and the photo capture. Presentation has no effect on the clock variable or on script ownership of counter slots.

On phones, the [timer widget](../../src/ui/nativeMissionTimerWidget.ts) follows the Android order of operations. The input pass decrements the frame count and updates opacity before the HUD requests another two frames for widget 0xb0. This leaves one enabled update after the last request. Vital stats disable it on the update itself. The constructor loads a rate of 768 at 0x503a54–80 from 0x25c920. The widget truncates opacity to a byte after changing it by 768 per real second at 0x505128–88. Clearing the underlying timer removes its row immediately. Desktop visibility changes immediately.

Double counters read the signed denominator from the second script offset at 0x3f8af4–b08. The first value is clamped at zero. The ordinary registration path stores zero in the offset field. The delivered scripts use only number and bar counters. The [gym display](GYM_COUNTERS.md) uses the selected weight on touch devices.

## Verification and limits

- The [browser tests](../../tests/browser/hud-display.spec.ts) dispatch the published CPRACE and AMBULAN instructions against live messages. They measure desktop and phone geometry, rotate the viewport, interrupt a brief, and watch a hidden countdown advance before it reappears.
- The [photo test](../../tests/browser/photo-brief.spec.ts) checks the download and the original brief deadline. The [widget tests](../../tests/native-mission-timer-widget.test.ts) check the two-frame refresh, byte rounding, saturation and vital stats. The [big message tests](../../tests/native-hud-big-messages.test.ts) cover overlapping title slots and the garage gate.
- The browser retains its fonts, counter row layout and touch controls. The checks establish placement and timing rules from static ARM64 analysis and Chromium. They do not establish pixel-identical glyphs, all native menu and camera states, or behavior on a physical handset.
