# Verdant Meadows and the airstrip purchase

Walking onto the sale marker used to spend $80,000 immediately. A regression
test started CJ with $175,492, waited for a previous input to expire and
walked onto the offer. The old build left $95,492 before he pressed anything.

[WorldPickups](../../src/simulation/WorldPickups.ts) now shows the sale
prompt and price, keeps Action available across the six-frame pickup cycle
and waits for a collect press. The existing keyboard control is Tab.
Mission and cash checks run on confirmation. An unsuccessful attempt consumes
the input. The [property tests](../../tests/property.test.ts) cover waiting,
an expired input, refusal, payment, ownership and revenue.

## Reference checks

The [PC matching source](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L886-L917)
checks the collect buffer before authorizing payment. The
[buffer update](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L174-L183)
sets it to six and clears it when targeting.
[gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pickup.cpp#L576-L595)
shows the prompt and the two refusal cases. The supplied modified APK's
arm64 libGame.so updates the buffer at 0x403010–0x40303C. At
0x404684–0x4046A8 a nonzero buffer or a touch press on widget 0x1C
allows the mission and cash checks. The call at 0x4046A4 resolves to
CTouchInterface::IsJustPressed through 0x7F4CC0. The balance write is
at 0x4049B8. This is a static check of build 2.11.311.

Both scripts register DESERT4 after the ranch scene. Buying the airstrip
adds another progress unit without adding a mission pass. The table uses
absolute decimal offsets in PC main.scm and Android mainv1.scm.

| Event | PC | Android |
| --- | ---: | ---: |
| Start block 78 at stage three | 71286 | 78497 |
| Register DESERT4 and start BUY3 | 1970585, 1970615 | 2022730, 2022760 |
| Set stat 325 and maximum wanted level | 1970680, 1970687 | 2022825, 2022832 |
| Set price and create the sale pickup | 83265, 83280 | 88949, 88964 |
| Launch purchase block 134 | 83382 | 89066 |
| Record spending and start flight school contact | 3075972, 3075984 | 3117502, 3117514 |
| Activate CN2GAR2 and DHANGAR | 3076054, 3076065 | 3117584, 3117595 |
| Launch school block 83 | 71881 | 79092 |

## Connected replay

The [touch replay](../../tests/browser/verdant-meadows.spec.ts) continues
from the [Interdiction slot](INTERDICTION.md#connected-replay). It skips the
opening scene and assists travel. The marker changed from sprite 32 to 31.
After 600 ms on the sale marker the balance was still $175,492. One Action
tap bought the airstrip. The ranch save restored 60 passes, 59 progress
units, $95,492, $80,000 spent on property, both garages, the entrance and
one school contact. Loading the airstrip outside before moving upstairs
avoided a terrain warning seen on a direct move from the ranch. The test
entered DESERT5. The [next replay](FLIGHT_SCHOOL.md#connected-replay) completes takeoff and landing. Unassisted travel remains open.

The [keyboard test](../../tests/browser/safehouse-save-flow.spec.ts)
starts from a staged offer, checks the balance before Tab and verifies
the underground save and ownership after reload.

```sh
SWEEP_VERDANT_FROM=/path/to/des3.json npx playwright test verdant-meadows.spec.ts --workers=1
npx playwright test safehouse-save-flow.spec.ts -g 'DESERT4 opens' --workers=1
```
