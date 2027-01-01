# BMX and NRG-500 challenges

The [browser tests](../../tests/browser/stunt-challenge.spec.ts) begin in
Explore. After the opening setup, they end the introduction and place
CJ in range of a parked bike. INITIAL creates the BMX generator at
216313 and the NRG-500 generator at 216387. The test stages city access
for San Fierro. It waits for each generator's own bike, positions CJ
beside it and taps Enter.

## Entry and preview

MAIN 82563–82916 checks the bike model and where CJ got on. The BMX
requires cycling skill 200. At 199 the test checks for MTBSKI2 and no
mission or rings. At 200 the same bike activates the course. Both
courses run block 133, with global byte 2904 selecting the variant.

The widescreen overview doesn't use the usual cutscene skip command.
STUNT at +386 tests Cross and requires a prior released sample in
local 80. The HUD offers Skip during that window. A tap sets Cross on
the script pad for one tick. The script restores the camera, starts
the clock and sets local 58. The BMX win checks that skipping clears
local 80. The other runs let the preview expire and check it stays set.

The published build uses the existing [mobile mission timings](../../src/engine/androidMissionOrders.ts).
The [literal tests](../../tests/android-mission-orders.test.ts) cover
both start paths and the bonus message.

| Value | PC script | Mobile adjustment |
| --- | ---: | ---: |
| Preview | 5 s | 1.5 s |
| Initial countdown | 11 s | 16 s |
| Bonus per ring | 10 s | 15 s |

## Collection and payout

The BMX course has 19 rings and the NRG-500 has 18. STUNT checks a
2.5-unit tolerance on each axis at +1021. It removes the marker and
blip, adds time, displays STUNT_3 and increments local 59.

The BMX replay sets a downhill heading and holds Gas through ring
14, counting from zero. The remaining bike positions on both courses
are staged at the live checkpoints, including the high rings. The
tests check each collection, timer credit, marker cleanup and the
scripted $1,000 award. They check the first-clear flag and the new
time in seconds against the corresponding record. The elapsed times
reflect automation. MAIN 161800 can award separate stunt money on
landing after the last placement, so the payout check runs when
STUNT ends. The [save tests](../../tests/side-job-checkpoint.test.ts)
check both records and subsequent attempts.

## Leaving the bike

Both tests tap the vehicle exit button before collecting a ring. The
script removes all rings and displays the time left to return. The
BMX run stays on foot until STUNT_4. On the NRG-500, tapping Enter
again restores all 18 rings on the same bike. The countdown continues
through dismount and re-entry. Staying on the bike until the clock
reaches zero gives STUNT_7. Both failures clear the markers, restore
control and leave the money, first-clear flags and best times unchanged.

## Reproduction

```sh
npx vitest run tests/{scm-runtime,android-mission-orders,side-job-checkpoint}.test.ts
npx playwright test tests/browser/stunt-challenge.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/stunt-challenge.spec.ts --workers=1 --retries=0
```

The viewport is 844 × 390. Chromium uses touch throughout. WebKit
uses taps and a mouse pointer for the sustained pedal press. Full
rides, physical-device checks and a matched PC capture remain open.
