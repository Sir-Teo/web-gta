# Door angle queries and the fire ladder

Native research, October 22, 2026. GET_DOOR_ANGLE_RATIO (095F) now returns the original raw door angle. FINALEC's
only call uses index 6, the fire ladder's swinging chassis, while adjusting its attachment heading.

Evidence uses the hash-verified ARM64 executable described in [remote control](REMOTE_CONTROL.md#evidence), plus
pinned gta-reversed `4281f82d8af83e14935ac84a69dfd1ceebb9f256`, `Door.cpp`, `Automobile.cpp` and `tHandlingData.h`.

The command's name is misleading. The 2300-range table at 0x100202a5c, entry 99, reaches handler 0x1002026c0.
After the vehicle-pool lookup, 0x1002028e8 computes vehicle + 0x77c + door*0x18 for indices below 6, or vehicle +
0x934 otherwise, and copies that float to the output. These are the CDoor::m_angle fields of the six doors and
m_swingingChassis, respectively. There is no division by m_openAngle and no virtual GetDooorAngleOpenRatio call.
Regular door angles retain their sign; every valid index >= 6 chooses the seventh door. Invalid negative indices
are not meaningful native input and do not read arbitrary memory in the browser.

CAutomobile initializes the seventh door when handling flag 0x10000000 (SWINGING_CHASSIS, in handlingFlags, not
modelFlags) is set, or for the ladder fire truck, model 544. Handling takes precedence. Ordinary limits are
+/-0.02*pi, with 598/419 using 0.03*pi and 409 using 0.01*pi. The fire ladder uses +/-0.1*pi. Both mechanisms keep
a fixed active door state and hinge about native Z.

CDoor::Process (iOS 0x10045ee04) derives acceleration from the current versus previous point velocity, adds native
gravity, converts into vehicle axes and forms torque against the rotated direction. For chassis suspension,
input is scaled by 0.025, or zero in widescreen/airborne reduced mode; damping is pow(0.98,timeStep), or
pow(0.95,timeStep), with spring -timeStep*angle*0.06 and speed cap 0.02. The fire ladder uses its native 0.001
threshold, damping 0.92, spring -timeStep*angle*0.01 and cap 0.05. Angle increments by angular velocity once per
render frame, without another timestep multiplication. Stops bounce at -0.8 and -0.4.

The ARM64 rotation at 0x10045efa8 uses the ordinary sin/cos rotation, consistent with the existing native-door
helper; the pinned reversed source negates one rotated component. The new mechanism uses that helper's direction
and the executable's constants. In PreRender (0x100449c80 onward), the active chassis uses frame `chassis`, while
544 uses `misc_b`. After yaw, 0x100449d20 applies the moving-part pitch, angle * float32(-0.0001), about native X.
The resulting Rx(pitch)*Rz(yaw) basis preserves the original frame position.

The car host now owns this seventh-door state, samples motion at the existing 30-fps component cadence and draws
its original frame. GET reads its float32 angle, independently of the open-ratio helper used elsewhere. Disabled
bodies retain their drawing and do not advance the spring. Exact variable-render-rate and visibility gating,
native contact forces, and CONTROL_CAR_DOOR's additional seventh-door state overrides remain separate work.
This is not a complete FINALEC mission pass.

Unit checks cover model/handling initialization, springs, damping, caps, reduced mode, stop bounces and SCM index
forwarding. The live check uses actual 095F bytecode on a model-544 body and original DFF, tests signed ordinary
doors versus raw seventh-door output, applies a lateral velocity change, and verifies composed ladder yaw/pitch.
Existing loader, touch-loader and ordinary door/component browser regressions are also exercised.

## Positioning the two people on the ladder

The [PC PositionAttachedPed capture](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/reversing/CPed/PositionAttachedPed.asm.txt)
branches at 0x5DFE3D for model 544 and a valid CAR_MISC_B frame. The local iOS reference at
0x10032c59c confirms the strict height test and the constants at 0x1005945d0 and 0x10058c8c8.
For a local Z below −900, add 1,000 and transform the point through the current ladder frame.
Keep the encoded offset for the next frame. Ordinary attachments continue to use the cab.

The [short browser check](../../tests/browser/script-door-angle.spec.ts) runs the original commands at
2676882, 2680305 and 2690300. With the cab transform alone, Sweet's reported position was 1,002.8
units from the ladder point. At both 0.7 and 0.2 lift, the script position now agrees with the moving
frame to 0.01 units and the drawn position to 0.05. The roof guard remains on the cab. The test also
checks his temporary Micro SMG and its removal when he detaches.

## From the rescue to passenger control

At 2690516 and 2690559 FINALEC starts FIN_SWITCH_S and FIN_SWITCH_P. The script freezes both
animations at their first positive fraction and waits five seconds before resuming them. Seated
actors used to ignore the speed change. Sweet's clip disappeared during the camera cut, leaving the
script at stage 11 waiting for both clips. Now the renderer, progress query and end check read the
same clip time. Changing speed, pausing and seeking keep the original start time for a task with
an explicit deadline.

At 2691584 and 2707988 the script issues TASK_DRIVE_BY for CJ with style 8 and both targets set
to −1. The passenger can use the camera crosshair and Fire while Sweet drives. This path uses
the existing camera-directed weapon ray. It does not reproduce the original passenger's exact
lean and hand placement. [Short checks](../../tests/browser/script-player-passenger.spec.ts) verify
the two animations, control lock and task clearing. The [touch check](../../tests/browser/touch-passenger.spec.ts)
runs the first drive-by instruction from the packaged script and checks ammunition and exit.

The [long check](../../tests/browser/finalec-ladder.spec.ts) lets the mission run its opening, car
recordings, grip counter and driver change. It assists the Feltzer's approach and checks for a burst
from CJ's passenger seat. The [six-car check](../../tests/browser/finalec-vehicles.spec.ts) covers
the first pursuers and the [Tornado flag conversion](HANDLING.md#oversized-raw-hexadecimal-flags).
Without it the mission lost its first Tornado handle at SET_CAR_HEALTH.

The extended check assists aim by directing CJ's camera ray at the nearest car whose occupants
are attacking the Feltzer. It presses Fire during both passenger legs. The script controls all
spawns, the car recordings and ammunition. Range, occlusion and damage remain active.
On the first run CJ fired only the opening burst. The Feltzer entered the second leg with 2%
health and the mission failed. Returning fire left 73% after the first leg and 70% after the
second. RIOT4E1, RIOT4E2 and EPILOG played in sequence, then the credits began.

After 386 seconds of credits, the mission returned control on Grove Street, registered RIOT_4,
incremented the pass and progress counters by one, unlocked city level 4 and awarded 150 mission
respect. The run used no cutscene skip and logged no skipped script commands. Direct launch
leaves ordinary campaign entry and post-credits save restoration untested.

```sh
SWEEP_VERIFY_FINALEC_CATCH=1 npx playwright test tests/browser/finalec-ladder.spec.ts --workers=1 --retries=0
SWEEP_VERIFY_FINALEC_END=1 npx playwright test tests/browser/finalec-ladder.spec.ts --workers=1 --retries=0
```
