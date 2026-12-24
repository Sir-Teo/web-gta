# Driving from The Truth's farm to Doherty

## What changed

The mission tracked the effects of the burning field, but the stored
values never reached vehicle steering or the camera. The first
[Camper regression](../../tests/browser/truth2-steering.spec.ts)
saw steering 16 ms after the handbrake, even at the maximum mission
delay. Both effects now use the [game clock](../../src/core/FixedClock.ts)
at 30 game frames per second. The simulation runs two physics ticks
per game frame.

### Steering

On PC, [CPad::Update](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Pad.cpp#L1959-L1975)
moves older samples toward the higher slots. The second
[PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pad.cpp#L202-L210)
says to shift right, but its rotate operation moves the first element
to the end. The web implementation uses the matching source's explicit
backward loop as the reference. [GetSteeringLeftRight](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Pad.cpp#L498-L522)
writes the current stick to slot zero and returns the requested slot.
The [automobile controller](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L6257-L6275)
then smooths that input.

In the supplied modified Android 2.11.311 ARM64 library, SetDrunkInputDelay
stores the delay at pad offset 0x78 at `0x49B5FC`. The steering routine
at `0x49C7EC–0x49CA48` has no equivalent delay read. We follow the PC
gameplay target here. This comparison is static.

[ScmPads](../../src/engine/ScmPads.ts) holds ten samples per controller.
The [driving loop](../../src/main.ts) advances the history once per game
frame. Reading it again during the same frame updates slot zero without
shifting the older samples. The delay applies to lateral vehicle steering.
The raw stick reported to scripts, walking input, pedals and handbrake
remain current. [Tests using TRUTH2's own instructions](../../tests/scm-pads.test.ts)
check both sides of every threshold, repeated reads, separate pads and
the reset.

| Plants remaining | Steering delay | Approximate time at 30 fps |
|---|---:|---:|
| 44–40 | 0 frames | 0 ms |
| 39–30 | 1 frame | 33 ms |
| 29–20 | 2 frames | 67 ms |
| 19–10 | 3 frames | 100 ms |
| 9–1 | 4 frames | 133 ms |

The launcher handoff restores the stored values after its conversation.
The drive can reduce the delay. Mission cleanup clears it.

### Camera

The [player update](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L330-L344)
divides the intensity by 255. The [PC blur state](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/MBlur.cpp#L45-L53)
clamps the factor between zero and one. [CCamera::Process](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Camera.cpp#L15588-L15642)
moves the source in native X/Z and the up and front vectors in native
X/Y. It rebuilds the camera basis and advances five degrees per active
game frame. The APK matches the three coefficients and increment at
`0x471930–0x471A48`, with the clamp at `0x5DB094–0x5DB0B0`.

The [renderer](../../src/render/Renderer.ts) applies the
[camera motion](../../src/render/nativeDrunkCamera.ts) after normal
view selection and before shake. It leaves the underlying control
angles alone. [Camera tests](../../tests/native-drunk-camera.test.ts)
check direction, roll, phase, repeated draws and zero intensity. This
change covers camera motion. It adds no separate screen blur filter.

## Script comparison

All offsets below are decimal bytes in PC main.scm and Android mainv1.scm.

| Event | PC | Android |
|---|---:|---:|
| Set 331,000 ms and grant 3,000 units of fuel | 1335584 / 1336486 | 1394053 / 1394955 |
| Increase steering delay below 40, 30, 20 and 10 | 1350106–1350284 | 1408594–1408772 |
| Give ten rockets and restore the delay | 1343817 / 1344179 | 1402286 / 1402648 |
| Clear timer and put The Truth in the Camper | 1344647 / 1344737 | 1403131 / 1403221 |
| Set stat 338, award 15 respect and register TRUTH_2 | 1347361–1347399 | 1405849–1405887 |
| Start garage contact, create save point 16 and enable MDSSFSE | 1347473–1347532 | 1405961–1406020 |
| Clear input delay and camera intensity | 1347588–1347595 | 1406076–1406083 |
| Start Wear Flowers in Your Hair | 67742 | 74953 |
| Check the four-metre and 2.5-metre pickup boxes and read the horn | 1377041–1377185 | 1435555–1435699 |
| Check garage approach and open HBGDSFS | 1377631–1377706 | 1436145–1436220 |
| Register GAR_1, increment progress and set stat 321 | 1381331–1381346 | 1439845–1439860 |

## Connected replay

Start with the [ten countryside checkpoints](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save).
The campaign version of the [TRUTH2 test](../../tests/browser/truth2-rocket-walk.spec.ts)
loads the save made after call 16. The [field helper](../../tests/browser/truthField.ts)
takes CJ to the remaining markers and aims the mission weapon. The script
owns the fire damage, countdown, crop count, removal of each marker and
the walk to the launcher. The test checks all 44 damage flags and checks
that fuel and time have decreased. On the recorded run 256,486 ms and
2,125 units of fuel remained. The handoff restored delay 4 and intensity 86.

The test taps Aim, assists the launcher shot and lets the helicopter follow
its mission route. It waits for The Truth in the front seat, puts CJ behind
the wheel and stages the last part of the drive. The pass brings respect
from 164 to 179, clears both effects and enables the garage recorded as
`mdsSFSe` in the map. The lookup uses the game's case-insensitive
name index. The save disc, the garage contact, the phone script and
stat 338 survive a reload. The contact starts block 49.

Without a save path, the short desktop test still sets the remaining
crop counter to zero and restarts the helicopter approach. That fixture
isolates the launcher handoff. Only the campaign run verifies the field.

The [garage test](../../tests/browser/doherty.spec.ts) waits for The Truth in
seat zero before leaving Doherty. It stages travel to the six successive
destinations and uses the horn at the three pickups. At the first pickup
a test press 3.3 metres away must leave CJ in control. Moving inside the
inner box and pressing again allows the sequence to advance. The route
also checks Jethro in seat two and Zero in seat one. The final approach
uses the garage trigger east of the marker, with the car facing west.

Both garage runs passed and reloaded with 39 passes, 37 progress points,
179 respect and $23,592. Decoding the saved globals and thread lists
confirmed the four Catalina flags, 16 save discs, a single increment
of garage stage and stat 321, and one new SCRASH thread. The [next two jobs](SAN_FIERRO_CALLS.md)
continue from this save through the school unlocks. The checks used
assisted travel and browser controls. Physical phone input and
interruptions during calls remain open.

Continue in the same shell with the functions defined in the
[countryside replay](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save).

```sh
SWEEP_TRUTH_FROM="$(countryside_slot races truth2)" replay_countryside farm truth2-rocket-walk
SWEEP_DOHERTY_FROM="$(countryside_slot farm doherty)" replay_countryside garage doherty
npx vitest run tests/scm-pads.test.ts tests/native-drunk-camera.test.ts
npx playwright test tests/browser/truth2-steering.spec.ts --workers=1 --repeat-each=3
```
