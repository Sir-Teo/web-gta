# Monster and four-wheel steering

## What changed

Holding the handbrake on the Monster turns the rear wheels opposite the front wheels. They used to move 90% of the way to the target angle in one game frame. That made them snap into a turn and straighten much more slowly. The [steering input](../../src/simulation/nativeSteeringInput.ts) now keeps 90% of the previous rear angle and takes 10% of the new target each frame. Releasing the handbrake sets the target to zero.

The [matched PC code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L6378-L6416) gives both coefficients. The other [PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Automobile.cpp#L2043-L2049) passes 0.9 to [lerp](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/common.h#L196-L200), which weights the new target by 0.9. That disagrees with the matched source.

In the supplied modified Android 2.11.311 arm64 libGame.so, CAutomobile::ProcessControlInputs checks handling bit 6 at 0x6B0A48. At 0x6B0A4C–0x6B0A7C it multiplies the front angle by about −0.1 and the previous rear angle by 0.9. The handbrake selects their sum or the rear term alone. Both handling.cfg files give MONSTER a 35-degree lock and flags 0x1300045. RHINO also uses this bit. Other vehicles keep their existing behavior.

The web game keeps its existing 30 Hz convention. For a step lasting a fraction of a frame it raises 0.9 to that fraction. With the front wheels held at 35 degrees for a third of a second, the rear angle should reach about −22.8 degrees. It previously reached −35. The [unit test](../../tests/native-steering-input.test.ts) checks turning and release at 30, 60 and 120 steps per second.

## Course and timer

The [browser replay](../../tests/browser/monster-trial.spec.ts) loads the ranch save and starts mission 75. It uses touch steering, H-brake and Gas to check both axles and cross the start. The test assists entry, alignment and stopping. It uses Exit and Enter to check the recovery window. The race clock keeps running while CJ is outside.

Both scripts subtract time outside from 10,000 ms, divide by 1,000 with integer truncation and require a positive result. This explains the nine-second warning and failure just after 9,000 ms. The timeout test checks the one-second warning, no reward or progress on failure and a fresh launch at the same marker.

| TORENO1 event | PC | Android |
| --- | ---: | ---: |
| Set final marker index to 33 | 342 | 342 |
| Set rank thresholds in seconds | 2215–2247 | 2208–2240 |
| Create truck model 444 | 2398 | 2391 |
| Check start and record time | 5831, 5907 | 5643, 5719 |
| Remove marker and start absence timer | 6629, 6654 | 6142, 6167 |
| Check remaining whole seconds | 6694–6722 | 6207–6235 |
| Restore current ring on re-entry | 6904, 6965 | 6417, 6478 |
| Add 200 vehicle health, capped at 1,000 | 7485–7528 | 6998–7041 |
| Check finish and record time | 7547, 7811 | 7060, 7324 |
| Compare whole seconds to rank thresholds | 8342 | 7855 |
| Set first prize, add cash and register DESERT1 | 13316, 14476, 14500 | 8627, 9714, 9738 |

Offsets are decimal bytes relative to the mission. The script compares whole seconds strictly against 260, 300, 330, 360 and 390. Prizes fall from $5,000 to $1,000 in $1,000 steps. At 390 seconds or more the run fails. Only first place and the outside-truck failure have been played in this connected test. Assisted travel between markers makes the elapsed time unsuitable for judging course difficulty.

## Connected replay

Start with the [ranch save from call 41](DA_NANG_THANG.md#connected-replay). The success path follows each game checkpoint and checks that its arrow points to the next marker. Staging damage at 650 health produces 850 and then 1,000 at the first two intermediate points. The final marker gives CJ first place in the assisted run. The ranch save reloads with 57 passes, 55 progress units, 564 mission respect, $167,492 and stat 320 set.

The [next phone test](../../tests/browser/desert-call.spec.ts) answers call 42 via Action. The original DESERT thread survives and the contact reappears. The test saves at the ranch again, reloads and enters Hijack. In MAIN the call and marker are at PC 184593–184669 and Android 196477–196553. The mission 76 launch is at PC 71164 and Android 78375. These are absolute decimal offsets.

```sh
SWEEP_MONSTER_FROM=/path/to/desert.json npx playwright test monster-trial.spec.ts --workers=1
SWEEP_HIJACK_FROM=/path/to/monster.json npx playwright test desert-call.spec.ts --grep 'call 42' --workers=1
```

The [Highjack replay](HIGHJACK.md#connected-replay) loads hijack.json. A real-time drive over the entire course, the lower prize bands, truck suspension on rough ground and play on a physical Android device remain open.
