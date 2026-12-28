# Player drunkenness (052C)

`SET_PLAYER_DRUNKENNESS` holds its intensity until another command, mission cleanup or a player reset. Interrupting a mission now starts the gradual fade even if the script never reached its own reset. The separate [TRUTH2 steering delay](DOHERTY.md) has its own command and lifetime.

## Android 2.11.311

Static inspection of the supplied ARM64 `libGame.so` found these steps.

* `0x428D38–78` writes the low byte of the second operand at `CWorld::Players[player] + 0x5C`, clears the fade flag at `+0x5D` and calls `CMBlur::ClearDrunkBlur` when the stored byte is zero. That function at `0x5DB0B4–D0` restores time scale 1 and clears the camera strength.
* `CMissionCleanup::Process` loads player zero at `0x40E0F0`, sets W19 to 1 at `0x40E320` and stores it as a halfword at `+0x5D` at `0x40E564`. The first byte arms fading. Player resurrection clears both intensity and fade immediately at `0x3EB3E0–F4`.
* `CPlayerPed::ProcessControl` at `0x5B6A7C–C8` subtracts one when fading. Previous values zero and one both clear the effect, restore time and disarm fading. A nonzero result supplies intensity divided by 255 to `SetDrunkBlur` at `0x5DB094`.
* `CMBlur::MotionBlurRender` returns immediately at `0x5DB088`. The visible effect comes from `CCamera::Process` at `0x471930–1A48`. The [existing camera](../../src/render/nativeDrunkCamera.ts) moves the source in native X/Z and the up and forward vectors in X/Y with coefficients −0.02, +0.05 and −0.1, respectively. It advances by five degrees per active game frame. No screen blur pass is needed.

The [script runtime](../../src/engine/ScmRuntime.ts) arms fading on mission retirement. [Player control](../../src/engine/ScmPlayerInfo.ts) advances once per 30 Hz game frame before the camera samples the intensity. Multiple draws and 60 Hz physics substeps leave that cadence unchanged.

## Shipped scripts

Both script sets have twelve sites, all in three missions. Offsets below are absolute bytes in the corresponding main script.

| Mission | Packaged web | Android | Operand |
|---|---|---|---|
| SWEET1B | 516726, 518363, 526902 | 575823, 577460, 586036 | 100, then either reset to 0 |
| TRUTH2 | 1344187, 1350292, 1350377 | 1402656, 1408780, 1408865 | Local 146 on web, 154 on Android. The script adjusts it during play. |
| TRUTH2 | 1343434, 1345861, 1346550, 1346784, 1347595 | 1401903, 1404349, 1405038, 1405272, 1406083 | 0 |
| SYN5 | 1676819 | 1735560 | 0 |

The [Chromium test](../../tests/browser/drunkenness.spec.ts) runs the packaged SWEET1B command in an isolated mission thread and interrupts it during a staged wait. It measures a fixed shot after reapplying the camera that cleanup restores. The source radius falls from 0.007843 m at 100 to 0.004314 m at 55 and reaches zero on the hundredth frame. The staged time scale of 0.75 returns to 1 on completion. [Unit tests](../../tests/drunkenness.test.ts) cover ordinary thread termination, restarting the effect and the zero and one boundaries. This verifies the command and cleanup path without playing a complete mission or running the APK.
