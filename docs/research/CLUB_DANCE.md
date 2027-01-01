# Club dancing

The [club fixture](../../tests/browser/danceClub.ts) ends the intro,
opens BAR1, places CJ at the door and moves him onto the dance floor.
The club chooses the partner and round. The [touch replay](../../tests/browser/touch-dance.spec.ts)
reads the nearest cue and taps the corresponding on-screen button.
The game handles timing, animation selection, grading and unlocks.

## Script behavior

Offsets refer to the supplied PC scripts in `script.img`. BAR is the
thread name of BAR_AMBIENCE.

| Script location | Behavior |
| --- | --- |
| DANCE +2932 to +3425 | A direction counts once until the stick returns to neutral. |
| DANCE +3432 to +3608 | Hold Triangle for 800 ms. The solo branch waits until local 22 leaves state 5. |
| DANCE +2475 to +2755 | Pause playback and the named animations. After release, Triangle resumes and Cross clears the score and quits. |
| DANCE +3662 to +4114 | The three timing windows extend 42, 72 and 132 ms on either side of the cue. |
| DANCE +5507 and +7684 | The partner starts another move when the current clip is within one script tick of finishing. |
| DANCE +8087 and +16933 | The end marker closes the round. The script writes the score into stat 156, including zero on quit. |
| BAR +1286 to +1407 | Ordinary club visits start rounds 2, 3 and 4 in order. After the last unlock the script picks a random round from 1 through 4. |
| BAR +1520 to +1870 | Step away to rearm entry. Each completed round can advance the local difficulty once, at 3,500, 6,000 and 7,500 points respectively. |

Stat 156 stores the last result. On a fresh BAR thread, +113 to +154
selects the random tier only for a score of at least 7,500. Earlier
tiers belong to the current visit. The separate date branch at +1114
uses different checks.

## Touch presentation and animation

The [touch controls](../../src/input/danceControls.ts) expose the hold
and the two confirmation actions. The fill follows the script timer.
The [display](../../src/ui/touchBeatDisplay.ts) maps the PC timeline at
MAIN 118426 to the Android 2.11.311 layout at MAIN 127167. The target
sits at (232, 376) in the 640 by 448 design space. The display keeps
the PC cue order, fades and scoring clock. It tints the supplied PC
arrows to match the buttons and uses a translucent rectangle in place
of Android's DANCE_BG. On wide phones the arrows and ring retain their design proportions.
Their horizontal spacing still follows the cue times. Keyboard play
retains the PC layout.

The partner could return to idle after one move. A clip lasting
1,266.67 ms can still have 33.33 ms left when the script predicts
33 ms of movement. The next physics update used to delete the clip
before the next script read. Untimed, non-interruptible one-shot
pedestrian animations now use the existing finish fade unless the
script requests a held final frame. The pause test checks both bodies
stay still and start moving again. The longer replay counts changes
of named animations actually playing on each body.

## Score and mission checks

The [boundary tests](../../tests/club-dance.test.ts) execute the original
BAR branches at, below and above each threshold. They check the progress
message, the latch against repeated awards and the result on a fresh visit.

The [beach replay](../../tests/browser/music1-beach.spec.ts) runs MUSIC1
from its opening scene. It stages travel to the beach, DJ and garage,
and entry into the sound van. On touch it taps Yes during dialogue
and uses the same arrow controls as the club. On keyboard it sends
Y and direction keys. The script checks the performance, boards the DJ
and controls the final drive into the garage. Both paths require the
pass flag, progress and respect changes, and return of control.

## Connected replay

A Chromium visit on December 31, 2026 passed all three thresholds.
Re-entry after each round started with zero points and retained the
previous score in stat 156. After the third success, BAR selected from
all four rounds. The clip columns count changes to animations observed
on the bodies during play.

| Difficulty | Taps | CJ clips | Partner clips | Score | Threshold |
| --- | ---: | ---: | ---: | ---: | ---: |
| First | 143 | 93 | 93 | 13,900 | 3,500 |
| Second | 173 | 221 | 221 | 16,900 | 6,000 |
| Third | 143 | 102 | 102 | 13,900 | 7,500 |

An earlier pass tapped up to 55 ms early and scored 6,780 in the last
round. Stat 156 updated, but the script correctly kept difficulty 2
on its zero-based scale. The passing run used the keyboard replay's
38 ms lead for touch input. Both runs used the same scoring script.

## Lowrider contest

The [hydraulics replay](../../tests/browser/touch-lowrider.spec.ts)
stages two Blades and runs the original display and contest threads
from SWEET6 at 632397 and 632405. It checks all eight right-stick
sectors through one sustained drag, release to neutral, scoring on live
cues and Triangle to quit. MAIN 113914 clears the score on quit.
The car remains occupied. The contest uses the phone cue lane and
puts both scores to the right of the timing feedback.

MAIN 117201 selects upper right (11) when the horizontal value is
positive and upper left (15) otherwise. The keyboard sweep had these
reversed. The [shared direction table](../../tests/browser/lowriderInputs.ts)
now drives both fixtures. The thumb travels 65% of a button width on
each active axis. The script threshold is half a width. Each test
checks that the full gesture fits inside the screen.

### Wager and payout

SWEET6 removes the cinema borders at 627294 and cuts to the organizer
at 627298. The browser keeps the height of that 4:3 close-up on wider
screens. The [wager check](../../tests/browser/touch-lowrider-wager.spec.ts)
projects the organizer's head at 568 × 320 and 844 × 390 and checks
clearance from the help panel. The shot uses the script's camera and
a staged organizer. This is a framing check without a matched PC capture.

The script debits $50 at 627372. **Bet +** and **Bet −** send Square
and Circle to the script pad. Holding for over 500 ms engages the
script's repeat logic. With $53 available, the test raises the wager
to $53 and lowers it back to $50. After supplying more cash it reaches
the $1,000 cap and returns to the minimum. **Place bet** sends Cross
at 628290. The buttons never press weapon or driving keys.

The [mission replay](../../tests/browser/mission-sweep.spec.ts)
directly launches block 19 with $450, assists the approach and garage,
then [taps the wager and drags Hydraulics](../../tests/browser/lowriderContest.ts)
using the active script's cue and time. It checks CJ in the original
car and the passenger attached to it. The buttons move the stake from
$50 to $51, back to $50 and finally to $51. Cash falls to $399.
Both runs registered `SWEET_6`, paid $102 for $501 total, incremented
the pass count and story stage, unlocked lowriders and restored
outdoor control with zero wanted stars.

| Travel after the garage | Gestures | Score | Opponent |
| --- | ---: | ---: | ---: |
| Assisted road route via north driveway | 75 | 31,800 | 1,090 |
| Placed at Unity Station | 75 | 33,900 | 1,070 |

Both covered all eight directions. The road run preceded the shorter
drag and close-up corrections. The second run verifies the bounded
gestures and checks that the animated cash display settles at $501.
The optional connected run below checks the unlock in the same session.
Natural entry from the preceding campaign and unassisted driving remain open.

## Repeat challenge at Unity Station

With the story unlock at global byte 780, MAIN streams LOWRCON near
the taco stand. Approach on foot and tap **Yes**. MAIN launches block
9 when the contact sets global 2832 to 6. At the marker LOWR checks
the handling flag, hydraulic upgrade and $50 minimum at 434446–434494.
A failed check prints LOW_36 or LOW_38 once until the driver leaves
the marker. The [browser replay](../../tests/browser/lowrider-challenge.spec.ts)
starts from a staged unlock and $501. It moves the driver and vehicles
into place. The contact, checks, wager and result run in the game.

* Chromium and WebKit rejected a hydraulic SUV, a Blade without
  hydraulics and a fitted Blade with $49. Each retained control and
  cash. Returning with enough cash opened the wager.
* LOWR takes $50 and shows permanent LOW_37 at 436230–436238. Raising
  to $51 left $450. **Forfeit** sends Triangle at 437231. It leaves
  the stake with the organizer. That branch bypasses CLEAR_HELP at
  437187. Mission cleanup clears a matching permanent wager prompt
  and preserves newer or unrelated instructions.
* With a Savanna the Chromium replay checked the attached passenger
  and made 135 assisted drags across four directions, scoring 52,010
  to 2,080. The award at 444970–445011 returned $102 for $552 total.
  Both outcomes released the mission flag, kept the unlock and
  returned control to the driver.

The WebKit rematch scored 63,900 to 2,060 with 135 drags and the
same payout. The sustained drags use a mouse pointer on WebKit.

### Returning in the story car

With `SWEEP_REMATCH=1`, the [sweep](../../tests/browser/mission-sweep.spec.ts)
keeps the car object from the garage tutorial. It checks that a story
win streams the organizer while CJ is still at his post-cutscene
position. After 75 drags and a 33,900 to 1,010 win, the organizer
offered another round. The test stages the walks between the car and
the taco stand, taps Yes, taps Enter by the Savanna and moves it into
the contest marker. It verifies the same car is occupied and still has
hydraulics. The game takes $50 from the $501 balance and forfeiting
leaves $451. No writes to cash, the unlock or the car's equipment
occur between rounds. The sweep skips the two story cinematics.
The report flags their playback for separate verification.

## Reproduction

```sh
npx vitest run tests/{club-dance,dance-controls,native-scripted-ped-tasks,camera-projection,touch-gxt-text}.test.ts
npx playwright test tests/browser/{club-pause,touch-dance,touch-rhythm,touch-lowrider,touch-lowrider-wager}.spec.ts --workers=1 --retries=0
LOWRIDER_FULL=1 npx playwright test tests/browser/lowrider-challenge.spec.ts --workers=1 --retries=0
SWEEP_VERIFY_SWEET6=1 SWEEP_TOUCH=1 npx playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/touch-lowrider{,-wager}.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/touch-dance.spec.ts -g 'club arrows' --workers=1 --retries=0
DANCE_FULL=all npx playwright test tests/browser/touch-dance.spec.ts -g 'full club' --workers=1 --retries=0
SWEEP_VERIFY_MUSIC1=1 MUSIC1_TOUCH=1 npx playwright test tests/browser/music1-beach.spec.ts --workers=1 --retries=0
```

Add `SWEEP_REMATCH=1` to the SWEET6 touch command for the return visit.
Set `SWEEP_STAGE_LATE_SWEET_TRAVEL=1` to place the car after the garage.
Omit `MUSIC1_TOUCH` for keyboard play. Set `DANCE_FULL=1` for just the first unlock and re-entry. Chromium
uses continuous touch contacts. WebKit uses touch taps and a mouse
pointer for a sustained hold. The tests stage travel and automate
timing. Physical-device latency and matched PC 1.0 captures remain open.
