# Vehicle camera modes, the train chase and RC helicopters

The camera button and the script VM now use one live zoom. Previously Driving School read 1 when the player had either the medium or the bumper view. A command could also report a new value immediately without moving the camera. The [browser regression](../../tests/browser/script-vehicle-camera.spec.ts) runs the shipped instructions against a mounted Sanchez and checks the lens, position control, angle and saved choice.

## Command evidence

The supplied Android 2.11.311 ARM64 library and the two script sets were inspected as data. Offsets below are decimal positions in the packaged main.scm and Android mainv1.scm. Each scan also included all 78 streamed scripts.

| Operation | Packaged web script | Android script |
| --- | --- | --- |
| Set vehicle zoom | RYDER2 at 828749 and 850850, SMOKE3 at 906309 and 916129, ZERO4 at 1891160 | SWEET3 at 600777 and ZERO4 at 1948720 |
| Read vehicle zoom | DSKOOL at 1842488 | DSKOOL at 1900617 |
| Disable first person | CASINO1 at 2072570 and 2075766 | CASINO1 at 2124513 and 2127705 |
| Allow first person | CASINO1 at 2075909 and 2089940 | CASINO1 at 2127848 and 2141875 |
| Set and reset model adjustment | SMOKE3 at 906132 and 916717 | SMOKE3 at 965231 and 975808 |

The commands that set, read and disable first person share a single 32-bit value at TheCamera +0xb8. The setter at 0x446770 rejects 4 and the getter at 0x44a208 copies the value to the script result. Turning first person off at 0x43f514 sets +0x4b and changes the zoom to 2. Turning it back on at 0x43d87c only clears that flag. Both DSKOOL scripts test for 1, 2 or 3 to choose between an interpolated shot and a cut.

| Value | Live view | Car distance offset | Motorcycle distance offset |
| ---: | --- | ---: | ---: |
| 0 | Bumper | — | — |
| 1 | Near | −1 | −0.2 |
| 2 | Medium | 1 | 1.4 |
| 3 | Far | 6 | 6 |

[Camera settings](../../src/render/cameraSettings.ts) seed the VM from the player's saved choice. A key or touch change persists just that axis. For example, cycling on foot after a mission changed the car view preserves the earlier saved vehicle preference. The button reads the active seat and permission during its simulation step, so a scripted warp need not wait for a redraw.

## Follow distance and angle

The [road camera](../../src/vehicle/nativeVehicleCamera.ts) uses the first two CARCAM_SET rows at 0x8794f8 and the distance and angle tables at 0x8792d0–0x879347. CamControl at 0x46d8f0–0x46d958 maps zoom levels 1–3 to those distance rows. SET_CAMERA_ZOOM uses zero-based rows. The ordering by vehicle appearance comes from 0x263e70.

CCam::Process_FollowCar_SA at 0x45420c–0x454498 adds the class offset and one unit to the scaled vehicle length. The length is twice the absolute rear collision bound, plus the blended trailer extension. The angle field at +0xd84 is added to the class angle before the camera aims down at the vehicle (0x45457c–0x454594 and 0x45481c–0x454824). The browser expresses this as a change from the medium angle so the player's vertical input stays intact.

## Model adjustments

Android checks the four built-in slots before the script slot. Only the RC Goblin has a built-in adjustment. `InitCameraVehicleTweaks` at 0x468694 and the first-use path at 0x468740 load the following values from the immediate constants and the float pairs at 0x23da90 and 0x23d728.

| Slot | Camera offset | Model | Distance scale | Altitude scale | Added angle in radians |
| --- | --- | --- | ---: | ---: | ---: |
| 0 | +0xd28 | 501, RC Goblin | 1 | 1 | 0.178997 |
| 1–3 | +0xd38, +0xd48, +0xd58 | −1, disabled | 1 | 1 | 0 |
| 4 | +0xd68 | −1 on reset | 1 | 1 | 0 |

`ApplyVehicleCameraTweaks` at 0x468734–0x46882c skips negative IDs and copies the first exact match to +0xd7c, +0xd80 and +0xd84. That means a script cannot override model 501. Both SMOKE3 scripts assign model 468 a distance scale and altitude scale of one and an angle adjustment of 0.12 radians. Set and reset at 0x447b48 and 0x4482dc write only slot 4. The browser checks the live slot on each update, so resetting the Sanchez adjustment takes effect on the next frame. Android can reuse a cached match at +0xd88 for the same model (0x468704–0x468710). The browser does not emulate that cache or the first-use rewrite of the script slot.

## Remote helicopter follow

GIVE and TAKE set remote status 8, request camera mode 18 and ask for zoom row 1 (0x40ab44–0x40ac28 and 0x40ade8–0x40aec4). The mode table at 0x265c6c sends entry 18 to 0x453a48, which calls `Process_FollowCar_SA`. Both the RC Raider (465) and Goblin (501) select CARCAM_SET row 6. Remote status selects the medium helicopter angle of 0.3 radians independently of the player's saved car view (0x454174–0x454290). The Goblin's adjustment brings that to 0.478997. Both published models have a rear bound of −0.702641 m, giving a resting distance of 1 + 0.65 + 2 × 0.702641 = 3.055282 m. Their roof height needs no extra correction at 0x4544c0–0x4544d8.

The [mission camera](../../src/simulation/ScmMission.ts) applies that resting geometry to a remote helicopter once its collision model is available. The [Chromium test](../../tests/browser/rc-helicopter-camera.spec.ts) takes control of each helicopter in turn, leaves car zoom on far, sets a competing script entry for 501 and checks rendered pitch, distance and visible mesh extents. Other remote vehicles retain the existing chase view. Flight inertia, camera obstruction and the native zoom ramp are outside this resting comparison.

## Screen fit and verification

A 70-degree lens on an 844 × 390 phone has a vertical field of about 35.86 degrees. At the raw BMX distance the rear tyre projected below the screen. [Renderer](../../src/render/Renderer.ts) now eases back during automatic mounting, before the script starts restoring the follow camera. It retains the [wheel clearance](../../src/render/cameraLook.ts) for medium and far views, using the gameplay lens even during a narrow fixed shot. Explicit script distances and a deliberately selected close view retain precedence. On desktop the camera also projects the lower rear corner at the bike's resting height into the lens. This leaves a margin around the rear tyre even when the bike's collision hull stops above the bottom of the wheel. The existing wall tests can still shorten the available distance.

The driver and rear passenger share the same minimum wheel clearance during normal follow. The [rear seat test](../../tests/browser/pillion-camera-framing.spec.ts) boards CJ behind a script driver with command 05CA. Before the fix, the PCJ-600 lost its rear wheel after the temporary mounting view ended. On an 844 × 390 viewport the corrected view leaves about 40 pixels below the wheel. Passenger drive-by aiming retains control of the camera.

[Unit tests](../../tests/vehicle-camera-modes.test.ts) cover all four modes, preference isolation, class offsets, trailer length, model filtering and reset. Chromium checks cover the 20-degree shot followed by restoration, keyboard cycling, the shipped CASINO1 switch, the 468 and 461 models, and the [opening BMX](../../tests/browser/opening-input.spec.ts) on both phone layouts. These are browser checks. The controls and display were not measured on a physical phone.
