# Basketball

The [court fixture](../../tests/browser/basketball.ts) ends the intro,
runs SWEET1's unlock command from `main.scm` at 509384 and stages the
trip to the loose ball. The original court script checks proximity,
offers pickup and makes the two slot 9 writes at +1712 and +3792.
After pickup the [touch replays](../../tests/browser/touch-basketball.spec.ts)
use the stick and buttons. They read the marker and animation to steer
and time the release. They leave the score, clock and ball to the scripts.

## Controls and scoring

Offsets beginning with + refer to the supplied `BASKETB` in `script.img`,
whose thread name is BBALL. MAIN offsets refer to `main.scm`.

| Script location | Behavior checked |
| --- | --- |
| +18228 to +18560 | The stick selects walking and running dribbles. |
| +19331 to +19418 | Square and Circle start separate tricks when both the requested and playing actions are idle (11). |
| +3800, +9007, +19479, +9513 to +9635 | Cross stays down through the wind-up. The script compares release time with 0.40 of the jump, scales the error by distance up to 15 m, then tests the result against a stamina-dependent threshold. |
| MAIN 103133 to 103293 | A basket from under six metres scores one point. A shot of six metres or more scores two. The English message shows tenths of a metre. In the default test configuration stat 2 records the distance in feet. |
| +18052 and +19876 | While the ball is loose, player movement uses the camera facing the hoop. Moving close enough starts pickup without another button press. |
| +4913 and MAIN 104149 | The two full-court models poll R3 for the challenge. The Grove Street hoop offers free play. |
| MAIN 104608, 104789, 106357 | The first shot from the marker starts the countdown. A basket adds time, advances the marker and updates the score. An early release on the next marker triggers the miss branch at 104924 without changing the score or stat 2. Ending the challenge records a new best in stat 215 and returns to free play. |

The font parser used to read the closing tilde of a colour token and
the following point count as the start of a numeric placeholder.
The [text tests](../../tests/native-font-numeric-tokens.test.ts) check
both supplied messages with the colours preserved and stripped.

## Running dunk

The two-contact replay holds the running dribble and presses Shoot
between 2.4 and 3.5 metres from the post (+18965). A cleared launch pose
used to leave a tick with neither launch nor glide. At +10498 the script
then advanced directly to the dunk, leaving CJ hanging in the air beside
the hoop. [Player tasks](../../src/simulation/playerScriptTasks.ts) now
retain the requested final pose until the following animation takes
over. The test checks that +10407 attaches CJ to the moving object, he
reaches the rim, and +11299 releases him and restores collision after
landing. The hidden attachment is removed and one playable ball remains.

## Reproduction

```sh
npx vitest run tests/{basketball-controls,native-font-numeric-tokens,player-script-tasks}.test.ts
npx playwright test tests/browser/{basketball-quick-resume,touch-basketball}.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/touch-basketball.spec.ts --workers=1 --retries=0
BASKETBALL_CLOCK=1 npx playwright test tests/browser/touch-basketball.spec.ts -g 'marker shot' --workers=1 --retries=0
```

The clock option waits for the game to expire the timer and finish
the five-second result hold at MAIN 105221. Chromium supplies real
multi-contact events through CDP. WebKit uses taps and mouse drags on
the same controls and skips the two-contact dunk. Physical phones, the
unlock during natural story play, and matched PC 1.0 animation and camera
captures remain open.
