# Player lighting and stealth visibility

`FORCE_INTERIOR_LIGHTING_FOR_PLAYER` (09D7) selects the indoor formula for
CJ’s visibility even in area 0. The practical effects are a dim radar arrow
when CJ is hidden and a shorter distance at which a hostile pedestrian may
spot him. The command alone does not guarantee darkness.

## Command and lifetime

In the supplied Android 2.11.311 arm64 `libGame.so`, the command at
`0x447dec–447e2c` reads two parameters. It resolves the player index and
stores whether the full second integer is nonzero in `CPlayerPedData +0xa2`.
The browser already decoded these operands. The two shipped scripts with
the command each set it on player global 8 and later clear it.

| Mission | Browser main.scm on / off | Android mainv1.scm on / off |
| --- | --- | --- |
| 81 MAF4 | 2006017 / 2034524 | 2058260 / 2086926 |
| 103 MANSIO2 | 2480339 / 2524835 | 2532135 / 2576662 |

Offsets are absolute bytes. Scanning the main thread, all mission blocks
(135 browser, 151 Android) and 78 streamed scripts in each version found
no other calls. The instruction bytes are `d7 09 02 08 00 04 01` and
`d7 09 02 08 00 04 00`.

The flag belongs to the player. Ending a thread leaves it intact. Resurrection
calls `CPlayerPed::SetInitialState` at `0x3eb4ac`, which resets player data
at `0x5b5824–583c`. The store at `0x4b1028` clears this byte. No separate
clear was found in `CMissionCleanup::Process`.

## Light reaching CJ

`CPhysical::GetLightingTotal` (`0x4abe80–4abf80`) takes the indoor branch
when the physical entity has a nonzero area. For CJ, a nonzero game area or
the 09D7 flag also selects it. In [nativePlayerLighting](../../src/world/nativePlayerLighting.ts),
let `base` be smoothed ground brightness (+0x188) plus the sum of the three
timecycle ambient channels before brightness times 0.333333. Let `p1` and
`p2` be the respective post-FX RGB sums divided by 765, ignoring alpha.
`TEST_ADD_AMBIENT_LIGHT_FRAC` at `0x87a1a8` is 0.5.

| Selected branch | Total |
| --- | --- |
| Interior | `base + local` |
| Exterior | `base × (0.5 + 0.5 × p1) + 0.5 × p2 + local` |

`local` (+0x18c) comes from the previous lighting pass. After camera fade,
`CPointLights::GenerateLightsAffectingObject` (`0x5de35c–3a4`) adds each
in-range, non-dark source’s mean RGB times `1 − distance/radius`. This
happens before spotlight cone rejection and shader slot selection.

The shader and the screen filter use a separate function. `CPed::SetupLighting`
calls `GetLightingFromCol(true)` at `0x4b5914`, while `CPostEffects::MobileRender`
uses `GetLightingFromCol(false)` at `0x5e2e68` and `0x5e2e84`. Neither reads
the 09D7 flag. This corrects the older post-effects interpretation.

## Consumers and scope

* `CPlayerPed::IsHidden` (`0x5b8ac8`) requires CJ on foot and total light
  at or below 0.05. `CRadar::DrawBlips` (`0x519580–5ac`) tints the centre
  arrow RGB (50, 50, 80) when hidden, otherwise white.
* `CPedIntelligence::CanSeeEntityWithLights` (`0x5acb20–5acc48`) treats
  non-player targets and light above 0.3 as visible. For CJ at lower light
  the ordinary acquaintance check requires
  `light² + 0.3² × (0.7 − distance) / 30 > 0`, using 3D ped origins.
  This supplements the existing range, facing and obstruction tests for
  on-foot and seated observers (`0x5ac914`, `0x5acca4`). The secondary
  negative score cannot arise within the 40 m scanner cap.

The separate stealth-task damage and targeting branches at `0x4e6c94`,
`0x4e6e20` and `0x61b7e4` are outside these ordinary sight checks. The
hidden speech request uses context 338, which the mobile audio path skips.

## Verification

[Unit tests](../../tests/player-interior-lighting.test.ts) cover the command,
colour weights, local lights and the two threshold rules. The
[Chromium test](../../tests/browser/player-interior-lighting.spec.ts) runs
both original command pairs at noon in weather 17, with area 0, a staged
zero-brightness floor and an actual nearby pedestrian. It samples centre
pixels and the pedestrian’s sight decision at each switch, then checks
resurrection. This is a controlled replay of the four instructions rather
than a full mission run. Android evidence is static disassembly.
