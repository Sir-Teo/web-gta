# Script subtitles during camera fades

`DRAW_SUBTITLES_BEFORE_FADE` (0A2C) selects the draw pass for the current small script message. The default is **on**, so the camera fade covers the subtitle. Switching it off keeps the line readable over a black screen. Changing the switch during a line leaves its expiry and Briefs history alone.

## STEAL5

Both copies of the mission switch subtitles to the later pass immediately before a 700 ms fade to black, then restore the early pass. Each switch follows a matching `SET_MUSIC_DOES_FADE`. These are decimal byte offsets in the named files.

| Command | Android `assets/data/script/mainv1.scm` | Web `main.scm` |
| --- | ---: | ---: |
| 0A2C 0 | 1861273 | 1802785 |
| 0A2C 1 | 1861537 | 1803049 |

## Android evidence

Static checks used the supplied v2.11.311 ARM64 `libGame.so`, SHA-256 `4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`. Addresses below are virtual addresses in that library.

- `CRunningScript` at 0x44a300–324 reads one parameter and stores its low byte to `CTheScripts::bDrawSubtitlesBeforeFade`. Both `CTheScripts::Init` at 0x41176c and `CMissionCleanup::Process` at 0x40e4f8 set it to 1.
- `Idle` calls `Render2dStuff`, `DoFade` and `CHud::DrawAfterFade` at 0x4991a0, 0x4991e0 and 0x4991e4. The first pass calls `CHud::DrawSubtitles` when the flag is set, after script text and before odd-job messages (0x514130–14c). The later pass calls it when the flag is clear, before the mission title (0x5142d0–2e4). `CMessages::Display` checks the same flag against the current pass before sending the front brief to `CHud::SetMessage` (0x69de34–78).
- Both passes skip subtitle drawing during user pause or a photo capture. The early pass also skips mobile menu states and a frame processed by the cinematic camera (0x513f1c–60, 0x5140e0–f0, 0x514198–1c0).
- `DrawSubtitles` skips an empty message and, in single-player, a nonempty white-middle big message such as Busted or Wasted (0x512940–5c). In widescreen it also reads the subtitle preference at `MobileSettings::settings + 0x3d0` (0x512a30–58), the same field read by `ARE_SUBTITLES_SWITCHED_ON` at 0x448360. Outside widescreen, unmarked instructions still display with spoken subtitles off.

## Browser coverage and limits

The shared prompt changes layers only when displaying a script brief. Loading and terrain notices keep their existing position above the fade. The host samples the switch and the widescreen and shutter conditions each frame. The existing pause and white-middle styles hide the line without discarding it. The separate filter for spoken `~z~` messages still runs at print time.

The browser renders the current brief directly. It does not reproduce the Android font buffer's one-frame staging or the transient clearing of the HUD copy on leaving widescreen (0x512b98–ba8). There are no separate browser equivalents of Android's mobile menu fields, cinematic frame counter or cooperative-mode exception.

`tests/browser/subtitle-fade.spec.ts` runs both published STEAL5 commands while a single instruction remains active. It checks its layer against the opaque fade, its unchanged deadline, the widescreen and white-middle gates, loading notice priority and the mission cleanup reset. The test runs these commands in isolation.
