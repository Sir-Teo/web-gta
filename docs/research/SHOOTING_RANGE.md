# Shooting range

The [browser test](../../tests/browser/shooting-range.spec.ts) uses block
113 of the supplied `main.scm` with the project's
[mobile adjustments](../../src/engine/androidMissionOrders.ts). Run it
from the project root with Chrome installed.

```sh
npx playwright test tests/browser/shooting-range.spec.ts --workers=2 --retries=0
RANGE_COURSE=pistol npx playwright test tests/browser/shooting-range.spec.ts -g AMMUN1 --workers=1 --retries=0
RANGE_COURSE=early npx playwright test tests/browser/shooting-range.spec.ts -g AMMUN1 --workers=1 --retries=0
RANGE_COURSE=full npx playwright test tests/browser/shooting-range.spec.ts -g AMMUN1 --workers=1 --retries=0
npx playwright test tests/browser/attached-weapon-choice.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/shooting-range.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/{ammu-quick-resume,title-quick-resume}.spec.ts --workers=1 --retries=0
npx vitest run tests/camera-collision-filter.test.ts tests/android-mission-orders.test.ts tests/world-bytes-worker.test.ts tests/world-binary-recovery.test.ts tests/static-world-archives.test.ts
```

## What the browser plays

The test starts a new campaign at 844 × 390 with touch enabled, ends the
intro, supplies four personal weapons and places the player at a shop
entrance. After the shop loads it moves the player to the challenge marker.
Drawing pauses and time runs at three times normal speed during setup.
Shooting runs at normal speed with drawing enabled. Chrome uses touch
contacts. The WebKit check uses taps and mouse drags on the same HUD.

The test projects each intact piece using the same local offsets that the
script uses for the other shooters at +12365 through +12546. It drags the
view and taps Fire. The game handles spread, hits, weapon timing, scoring
and the other two shooters. The test reads the damage counters at globals
8035 through 8037. The middle lane belongs to the player.

| Entrance | Heading in degrees | Expected result |
| --- | ---: | --- |
| AMMUN1 | 0 | Break seven pieces at each of three distances. Reach phase 4, gain 50 pistol skill points and advance stat 174 to 1. |
| AMMUN2 | 270 | Break seven pieces, then see the next target rise with its counter reset. |
| AMMUN5 | 90 | Break seven pieces, then see the next target rise with its counter reset. |

All three default runs tap Quit and check that control returns, the collision
capsule is enabled again, the player is unarmed and the Aim toggle is
clear. In AMMUN1 the check compares the entrance checkpoint byte for
byte after the challenge. It then places the player at the exit, waits
for the street and simulates a document visibility change. A real page
reload followed by Resume must restore the new suspension checkpoint
with the earned skill, range progress and personal inventory intact.

The longer AMMUN1 checks also play the three moving targets and the
shared target competition. It speeds up the demonstrations and restores
normal speed at the countdown. In the shared round the script credits hits
to a shooter using the firing flags at +15932 through +16147. A broken
piece alone cannot establish which shooter earned the point. The check
reads the player's counter at 8126 and requires at least 20 points.
Finishing the pistol course brings stat 174 to 3 and total pistol skill
gain to 200. The script then issues the Micro SMG. The `pistol` check
quits at this handoff. The `early` check plays the three Micro SMG rounds
and waits for the script to end the challenge at the fresh campaign's
unlock limit. Stat 174 reaches 6 and both weapon skills gain 200 points.
Resume must preserve both skills, money, progress and ammunition.

The `full` check sets city progress (stat 181) to 2 before entering the
shop. This opens the shotgun and rifle courses at +744 through +870.
It plays all twelve rounds from zero range progress. The last round
raises pistol skill to 1,000, leaves the other three skills at 200 each
and awards $10,000. The script exits the challenge automatically. The
first Chrome run through all twelve rounds and Resume took 8.3 minutes.
The repeat with the corrected stance and camera pan took 8.4 minutes.

## Camera and weapon poses

The three shared scores previously straddled the sight on a short phone.
On touch screens they now sit beside the status panel while the range
offers Quit. The [HUD checks](../../tests/browser/touch-pointer-ownership.spec.ts)
cover 568 × 320, 667 × 375 and 844 × 390 with two-digit scores.

The shop entrance camera previously faced north in all three locations.
The stand itself has no rotation. The script sets the player's heading at
+3713 or +4564. The shoulder camera takes that facing on attachment.
Turning the sight rotates the player while their feet stay fixed.

The mount skips the normal foot movement update. Its two-handed fire
clips only animate the upper body. Without the pelvis rotation from
`Gun_stand`, the shotgun and rifle pointed about 45 degrees left of the
lane. The mounted pose now blends in that stance with the upper body.
The pistol and Micro SMG still use arm aiming.

The [attachment check](../../tests/browser/attached-weapon-choice.spec.ts)
replays the script's grants, detachments and reattachments. It compares
the horizontal vector from the right hand to the weapon's flash frame
with the direction of the camera. Both weapons must give a dot product
above 0.96. Suppressing the stance in a separate diagnostic run produced
0.724 for the shotgun.

At AMMUN1 a 0.55 m shoulder offset put the camera collision volume into
the divider and shortened the 2.4 m view to 0.45 m. The sideways sweep
leaves about 0.37 m of offset. Turning toward the left arm of the target
can still swing the camera into the divider. The renderer checks the
center, then bisects the shoulder offset six times to find a clear view
along the same heading. It leaves the smoothed target alone.

In AMMUN1 a drag from x = 430 to 392 at y = 175 in one-pixel steps,
waiting four animation frames per step, exposed a jump near eight degrees.
Reducing the offset in quarters moved the camera 8.2 cm on step 30.
The largest horizontal movement over the same 38 steps with bisection
was 1.17 cm. The default test checks steps 26 through 35 with a 3.5 cm
limit and verifies the camera actually turned.

## Inventory on exit

The script snapshots four weapon slots at +1913 through +1961. On exit
it removes the loaners by type and grants each saved weapon with a
positive ammunition count. The mobile rules correct the order of the
shotgun and SMG removals at +10547 and +10615. With types 24, 25, 28 and
30, the live test expects the original counts of 19, 31, 57 and 89.

An early exit behaves differently when the player owns alternate weapons.
[ClearWeapon](../../src/weapons/Inventory.ts) leaves a different type in
the slot. The grant adds rounds to a weapon still held. A browser run
with types 24, 26, 29 and 31 reproduced the first row below. The
[instruction tests](../../tests/android-mission-orders.test.ts) exercise
all four rows using the same starting counts.

| Last loaner issued | Pistol | Shotgun | SMG | Rifle |
| --- | ---: | ---: | ---: | ---: |
| Pistol | 19 | 62 | 114 | 178 |
| SMG | 19 | 62 | 57 | 178 |
| Shotgun | 19 | 31 | 57 | 178 |
| Rifle | 19 | 31 | 57 | 89 |

These observations characterize the web runtime. Original PC and Android
captures are still needed for camera motion, ammunition on early exits,
weapon poses and competitor pacing. The replay uses scripted positioning
and assisted targeting. City unlocks are staged in the twelve-round run.

## Shop loading and recovery

In repeated WebKit runs, AMMUN2 sometimes held the game clock at
`SHRANGE +1030` with range models pending. The page had outstanding
worker jobs with no visible network activity. One run was also waiting
for model 179, the clerk. This identifies where the script waited.
It does not establish why WebKit stopped returning those reads.

The browser test looks up `wmyammo.dff` in the published directory and
drops the first worker request for its archive chunk. Before the fix,
the clock read 2,466 ms while waiting for the clerk and the shop
still had not opened at the 35-second timeout. With
[recovery](../../src/assets/staticWorldArchive.ts), the same experiment
reached the ready state in about 27 seconds. Chrome and WebKit checks
require a live clerk, a running clock, no model hold and the script at
`+1302`. Neither the model requirement nor the script wait is skipped.

The page allows the 20-second download inactivity limit plus five seconds
for worker progress reporting. It retries a silent job locally, using
the same cache, size and integrity checks. Other jobs may finish on the
original worker. The [worker tests](../../tests/world-bytes-worker.test.ts)
check cancellation, a late reply, independent reads and a simulated
30-second download that finishes with a single fetch.

On a return to the title, Resume and Load replace the page. The
[title test](../../tests/browser/title-quick-resume.spec.ts) checks that
browsing saves defers the driver catalogue, car and audio downloads.
New Game starts them in the current page. Driver assets must also be
ready after Resume and manual Load.

In a separate WebKit check, a single manual save with $1,088 made
Resume load that slot. The test tapped Resume as soon as it appeared,
waited for player control and the saved balance, then reloaded the
page. Over nine cycles, Playwright reported 24 page errors. Instrumented
reads showed the outgoing document losing access to blob URLs for
files including `effects.fxp`, `hud.txd` and `object.dat`. The archive
already retained the verified bytes. Reading whole files from those
bytes brought the error count to zero in a repeat of the nine cycles.
Navigation still cancelled some network requests. The
[archive test](../../tests/static-world-archives.test.ts) checks that
the files can still be sliced, that text decoding handles a UTF-8 BOM
and that transferring a caller's buffer leaves the cached data intact.

### WebKit shop exit

An [AMMUN3 replay](../../tests/browser/ammu-quick-resume.spec.ts) with
delayed shopping data restored the menu, accepted a purchase and then
stalled on exit. Two samples of the WebKit content process 13 seconds
apart showed the main thread waiting in JavaScriptCore garbage
collection during canvas presentation. A worker was collecting while
releasing a stream reader. A page timer cannot recover while the main
thread is stuck.

For known sizes up to 4 MiB the reader now copies each packet straight
into the result buffer. This covers all 1,943 chunks and 215 resources
in the supplied main manifest. It consumes its private stream through
closure or cancellation. In a Node experiment with 64 packets of 16 KiB
each, a forced collection just before closure left 64 input packets
reachable at `5019656d` and one after the change. Both results matched
all 1,048,576 bytes. This measures packet retention in that experiment.
The [binary tests](../../tests/world-binary-recovery.test.ts) cover
reused packet storage, larger downloads and incorrect lengths.

Both shop exits passed on the next WebKit run. The cause of the
intermittent process stalls remains unconfirmed. Repeated cold starts
have also timed out before Start Game accepted a click.

### Silent downloads at startup

A [loader test](../../tests/scene-pack.test.ts) held the initial terrain
request open after cancellation. Another held the gzip decoder open after
the last byte arrived. Before the fix, the timer fired but neither load
settled. [The deadline](../../src/assets/downloadStall.ts) now lets the
caller retry even when the stream ignores cancellation. A response that
arrives after expiry is discarded. [Manifest tests](../../tests/static-world-archives.test.ts)
also verify that a failed preload leaves the shared cache and the next
caller can start a fresh request.

The [startup test](../../tests/browser/start-download-order.spec.ts)
holds the first terrain request indefinitely. Chromium and WebKit
both reached Start Game on the second request and opened the New Game
menu. This reproduces a download failure with a responsive page. A
process blocked in garbage collection cannot run the timer.

The workshop link test deliberately holds back the game module. In
WebKit the link accepted a pointer click while animation callbacks were
still waiting for the module. The test clicks the centre of the visible
link and verifies the new page, then releases the module and checks focus.
