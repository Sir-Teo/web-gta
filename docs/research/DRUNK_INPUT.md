# Delayed steering in TRUTH2

`SET_DRUNK_INPUT_DELAY` (`03FD`) sets the number of game frames between reading the steering stick and steering the vehicle. TRUTH2 raises the delay as the field burns. The [camera sway](DRUNKENNESS.md) has its own intensity, timing and reset.

## Platform evidence

The supplied Android 2.11.311 ARM64 library and the PC reference differ at the point where steering is read.

* Android's command handler at `0x424BD4–0x424BF4` collects a pad index and an integer delay. `CPad::SetDrunkInputDelay` at `0x49B5FC` writes the delay to pad offset `+0x78`. `CPad::Update` at `0x49BB54–0x49BB64` shifts ten 16-bit entries by one. `CPad::Clear` zeroes the history and delay at `0x49AC8C–0x49AC94`, and mission cleanup sets pad zero's delay to zero at `0x40E574–0x40E580`. The mobile steering getter at `0x49C7EC–0x49CA48` does not read the delay or index that history.
* The local PC matching source at revision `7703484ad4faf6b1ecccce98122eec8ce0a95c26` uses the delay. In `src/Game/Core/Pad.cpp`, lines 498–520 return zero when controls are disabled. Otherwise each read writes the current left-stick X to slot zero and returns the requested slot. Lines 1972–1973 shift once per update. A separate optional `GTA_FIXES` branch uses a 40 ms timer. The web game follows the default PC frame count. `Vehicles/Automobile.cpp` lines 6251–6288 apply the steering axis before smoothing and read the pedals separately.

## Mission and browser timing

Both shipped script sets have four calls, all in mission 47. Web TRUTH2 uses local 145 at offsets 1344179, 1350284 and 1350369, then explicitly clears the delay at 1347588. Android uses local 153 at 1402648, 1408772 and 1408857, with the clear at 1406076. Each threshold crossed below 40, 30, 20 and 10 plants adds one frame. At the browser's 30 game frames per simulated second, four frames take about 133 ms.

The [fixed clock](../../src/core/FixedClock.ts) runs two physics steps per game frame. Previously both steps wrote one value before the history shifted. A short turn could disappear or be played twice. [ScmPads](../../src/engine/ScmPads.ts) now keeps each physics sample in its own half of the same logical slot. [Vehicle controls](../../src/main.ts) read the corresponding half from the requested frame. This preserves the duration of the browser's inputs across different render rates and time scales. The two samples are a browser adaptation. PC uses one steering slot per frame.

The [Camper test](../../tests/browser/drunk-input.spec.ts) executes the packaged field checks with nine plants remaining, then the packaged reset. At both normal and half game speed, two short virtual steering taps and two distinct controller values reach the vehicle eight physics steps later. The first tap after the reset reaches it immediately. This check uses the actual steering controller with staged script state and inputs. The [pad tests](../../tests/scm-pads.test.ts) cover the thresholds, repeated reads, controller isolation and clearing. [Held keyboard and brake coverage](../../tests/browser/truth2-steering.spec.ts) checks that braking stays immediate.
