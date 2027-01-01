# G01 · Resuming at Angel Pine

[Audit index](README.md) · [Recorded states](angel-pine.json) · [Previous Los Santos checks](territory-checkpoints.md)

## Opening checks

The [BMX replay](../../../tests/browser/intro-handoff.spec.ts) failed the first rendezvous, verified that no pass was awarded, and staged the retry. After saving at the first house and reloading, the attempt count still included both attempts, INTRO_1 was the last pass, the tutorial remained at step 2 and Ryder started through the original contact. Deliberately skipping PROLOG1 or PROLOG3 reached the tutorial. Separate input checks covered dragging, short Space taps, reconnecting a controller and tapping outside Skip.

Two [assisted Ryder runs](../../../tests/browser/mission-sweep.spec.ts) returned control at Grove Street after paying $50 for the haircut and $2 for food. Both went from $350 to $298, one pass to two and 3 respect to 6. The cars stopped near (2228, −1669) at samples 420 and 440 on the return route. Both were moving east at over 18 m/s by sample 480. There was no forced player relocation during either drive. The [junction test](hood-rechecks.md) isolated a traffic light on the outbound route. These samples alone cannot establish the cause of the return delay.

One run saved at the house and reloaded. The last pass, attempts, shop ledger, equipped clothing keys, cash, respect and contact survived. The other run entered Tagging Up Turf directly. After 572 samples the mission returned control with no wanted level, $498, 9 respect and 3 total passes. The saved tags, pickup, last mission, attempt count and shop data survived reload. The original Sweet contact started Cleaning the Hood at offset 62297. The game reported no skipped instructions, abandoned scripts, terrain warnings or page errors in either assisted route.

The [production check](../../../scripts/verify-pages.mjs) also tested the two branch labels alongside a legacy slot, then saved to slot eight without changing the source slot.

## Two failures at one disc

On two runs the player stood on the unlocked Angel Pine disc for 15 seconds without a save menu. The script had created pickup 581, the player was grounded and free to move, and the script kept checking the discs. The [collection handler](../../../src/main.ts#L2332-L2348) returned before notifying PSAVE1 because it knew only the 13 startup locations.

The [save point reader](../../../src/assets/scmSavePoints.ts) now resolves all 18 rows from INITIAL's seven arrays. The [world loader](../../../src/assets/staticWorldSource.ts) supplies those locations to the handler. Pickup creation and availability still belong to the game script. With just this fix the menu worked, but the first reload fell from 27 passes and 33 attempts to zero, lost the next mission and returned to 13 discs.

The [checkpoint reader and loader](../../../src/simulation/introCheckpoint.ts) now track The Green Sabre and Badlands separately from Sweet's finished mission chain. They read the permanent changes from the installed script and rebuild the open contacts. They leave the original pass awards, pickup creation and pending calls to the game. The [territory loader](../../../src/simulation/territoryCheckpoint.ts) keeps district strengths, disables territory battles and retires Grove Street income even if the player saved before the income script's next 20-second update. A separate business pickup survives.

## Tests on touch screens

The [844 × 390 replay](../../../tests/browser/angel-pine-checkpoint.spec.ts) stages the prerequisites, runs the installed pass instructions, places the player on the disc, taps Save and reloads the page. It moves the player to each restored contact and checks the mission script that actually starts. All addresses below are byte offsets in the installed main.scm or its global space.

| Step | Result |
| --- | --- |
| The Green Sabre, 1188215–1188222 and 1188574–1190493 | After reload, 27 passes, 33 attempts, 27 progress, 14 discs, one BCRASH contact and no old finale or TCASH thread. Badlands started once. |
| Badlands, 1204380–1204449 | After reload, 28 passes and no premature Catalina marker. The phone rang after about 16 seconds of game time. |
| Tap Action and wait for the call to finish | One Catalina marker at 681.595, −478.791. A second save and reload kept that contact. CATALIN started once with the total still at 28. |
| Retry before passing Badlands | [The original branch at 1194866–1194906](../../../tests/story-territory.test.ts) offered a drive skip only when global 8832 was already set. Neither case advanced the mission. |

The [667 × 375 tests](../../../tests/browser/story-save-discs.spec.ts) start each later disc in a separate location-only profile with 13 active discs. Each test runs its own CREATE_PICKUP and count update. The disc was absent beforehand and saved the exact expected position and heading afterward. The player saw the story limitation before tapping Save. These isolated unlocks do not test a continuous campaign.

| Disc number | Unlock offset | Respawn X, Y, Z |
| --- | ---: | --- |
| 14 | 1188701 | −2039.78, −2529.10, 29.63 |
| 15 | 1318539 | 877.04, −30.16, 62.19 |
| 16 | 1347507 | −2021.04, 156.07, 27.65 |
| 17 | 184474 | −700.37, 966.09, 11.36 |
| 18 | 184981 | 2027.04, 996.06, 9.92 |

## Full campaign autosaves at Angel Pine

The full campaign format preserves the sleeping scripts. In an
isolated run of the closing sequence from 1188210, TCASH had
11,133 ms left on its 20-second wait. Resume initially restored
the old income pickup and shutdown flag. MAIN 86607–86637 removed
the pickup, reset global 3264 and ended TCASH on its next update.
The compact checkpoint above retires the pickup while rebuilding
the story.

The [Resume test](../../../tests/browser/angel-pine-checkpoint.spec.ts)
allows that final update to run and checks all 58 district records,
53 active districts, zero owned, disabled gang wars, 14 save discs
and one BCRASH thread. LA1FIN2 removes the old weapons at 1188303
and gives the camera 30,000 shots at 1188552. After verifying the
saved location and loadout the test moves CJ to the contact.
BCRASH1 adds another 30,000 at 1194192. A separate touch walk
from the disc reached the same count.

## The cabin doorway in Badlands

From the staged Angel Pine slot, CJ walked to the contact and picked
up 60 Micro SMG rounds behind the trailers. He rode the parked Sanchez
through the opening at x = −2045 and followed the mountain road from
the marker at (−2346.7, −2240.18) through both switchbacks. Control
returned after the cabin introduction at (−2779, −1689). The replay
used the touch HUD, reading live actor positions to aim. After the
four guards died, CJ ran into the south wall. The witness independently
stalled at the west door. In 588 samples over 76 seconds his x position
stayed between −2821.059 and −2821.026.

BCRASH1 sends the witness through two waypoints at 1196198 and 1196221,
then orders him into the car at 1196244. At the first doorway the floor
continues through a vertical triangle at x = −2821.3828125. Near the
middle of the opening, its edge reaches about 35 cm above the floor.
The standing capsule can collide head-on with that face. One shorter
replay happened to clear it after more than 90 contact frames.

The supplied PC CTempColModels::Initialise (Collision/TempColModels.cpp)
puts the lowest sphere 0.20 below the origin with radius 0.35. Its bottom
is 0.45 above the end of the one-metre leg line. The
[controller](../../../src/simulation/characterMovement.ts) uses this
clearance to check a stalled standing stride at a low mesh seam.
It requires support across the face, checks for obstructions above it
and sweeps the capsule up for headroom before retrying the same stride.
This approximation keeps the original collision mesh in place.

The [geometry tests](../../../tests/character-movement.test.ts) include
a straight and angled approach, a taller face, crouching, a low ceiling
and two gaps. The [browser test](../../../tests/browser/badlands-escape.spec.ts)
stages the approach and the guards' deaths. It checks that the original
orders carry the witness across the doorway and into the driver's seat.

## Badlands from the Green Sabre disc save

The [touch replay](../../../scripts/research/badlands-touch.mjs) loaded the
27-pass disc save on a fresh Chrome profile at 667 × 375. It reads the
mission's actors, sight lines, inventory and vehicle positions. It uses
the HUD to walk, steer, aim, fire, operate the camera and answer the phone.
There are no player placements, inventory edits, script jumps or health
overrides on this route. It is an automated playthrough. A player without
access to those readings still needs to try it on a phone.

| Game time from load | Observed result |
| --- | --- |
| 0–33 s | BCRASH1 supplied another 30,000 shots for the camera. CJ collected 60 Micro SMG rounds and boarded the parked Sanchez. |
| 253–264 s | The cabin scene ran after both switchbacks. Control returned with CJ still on the bike. |
| 303 s | The witness was down on the porch at (−2822.43, −1517.66). A single shutter press opened the proof marker and displayed BCR1_17. |
| 317–511 s | CJ took the second Sanchez from beside the cabin back down to the trailhead. |
| 560 s | On foot at the trailer, the script registered BCRASH1. The autosave kept 125 health, $1,326, 159 mission respect, 41 SMG rounds, one photo and 36 shots in reserve. No stars remained. |
| 575 s | The call appeared. Tapping Action led to one Catalina marker at (681.595, −478.791). |

The manual save in that attempt hit a second call after CJ walked into
the porch rail. A separate Resume from the unedited mission autosave
answered the first call again, walked down the porch steps and used
the Angel Pine disc. Slot 2 reloaded with 28 passes and the same marker,
money, health, respect, film and photo count. The
[Resume regression](../../../tests/browser/angel-pine-checkpoint.spec.ts)
also checks the exact clip and reserve counts, the call delay and the
absence of a second BCRASH contact. See the [cleanup sequence](../CAMERA_AND_BADLANDS.md)
for why the camera still has film.

A second full run started from the other 27-pass slot. It reached
the cabin scene at 253 seconds, got proof at 301 seconds and turned
it in with 111.8 health. The call arrived at 580 seconds. This time
CJ walked down the steps and used the disc without a Resume. Slot 2
reloaded with 125 health, BCRASH1, 28 passes, $1,326, 159 respect,
one photo, 36 spare shots and the same Catalina contact.

Another approach needed the stairs at the cabin. CJ photographed the
witness inside and the game accepted that shot. That run lost the bike
on the descent. For the separate escape case, use the staged test above.

With a local development server on port 5173 and the
[previous replay](crash-checkpoints.md#the-green-sabre-from-the-rescue-save)
output in `$SABRE_OUT`, use a fresh output directory for each run.

```sh
root=artifacts/port/badlands-touch
node scripts/research/badlands-touch.mjs 5173 "$SABRE_OUT/after-sabre.json" "$root"
node scripts/research/badlands-touch.mjs 5173 "$root/badlands-autosave.json" "$root/resume" --resume
SWEEP_BADLANDS_AUTOSAVE="$root/badlands-autosave.json" npx playwright test tests/browser/angel-pine-checkpoint.spec.ts -g 'Resume after Badlands' --workers=1 --retries=0
```

## From Angel Pine to First Date

The [touch replay](../../../scripts/research/first-date-touch.mjs) starts
from the disc save after the first call. CJ walks to the driveway, takes
the parked car and follows the road through Flint County to Dillimore.
A second phone call can already be ringing when he reaches the bar. The
unanswered call occupies the mission slot. Walking onto the marker and
waiting there left the slot occupied for over 26 seconds.

The [bar test](../../../tests/browser/angel-pine-checkpoint.spec.ts)
shortens travel by placing CJ on the contact during call 24. Chromium
and WebKit both kept the marker and held CATALIN until Action answered
Sweet. After MSWE11 the game played cat_1 with nine cast members and
track 655. Control returned with 28 passes and no skipped commands.

On a continuous touch run the phone rang about 15 seconds after loading.
CJ answered it in Dillimore at 523 seconds, reached the contact and
watched the scene. He returned to the same Camper on the shoulder.
Catalina boarded with 100 health at 584 seconds and began naming the
robberies. Keep the development server running through the dialogue.
Traffic and the driveway vehicle vary between attempts.

A second drive from the same save reached the bar at 509 seconds. The
scene ran for 23.061 seconds. Both occupants shared vehicle 1199 at
572 seconds. The script set locals 238–241 to one and the four blips
in 242–245 resolved to Blueberry, Palomino Creek, Dillimore and
Montgomery. CJ walked with Catalina to the third marker and
[started Tanker Commander](../TANKER_COMMANDER.md#touch-replay-from-angel-pine)
at 617 seconds. This handoff keeps the pass count at 28.

A second replay used the disc made at the end of the uninterrupted Badlands
run. The car reached the shoulder at 531.250 seconds. First Date started
at 555.716 seconds, CAT3 at 639.900 seconds. The touch maneuver reached
the linked cab and trailer at 681.416 seconds. The game returned control
at 691.916 seconds with Catalina aboard at 100 health. This replay used
the published `--tanker` option and stopped at the pursuit.

A [longer replay](../TANKER_COMMANDER.md#from-the-badlands-save-to-flint)
from that disc used `--deliver --defend`. It finished the robbery, earned
$5,000 and resumed at Flint with 29 passes.

```sh
node scripts/research/first-date-touch.mjs 5173 "$root/after-badlands.json" "$root/first-date"
SWEEP_BADLANDS_SLOT="$root/after-badlands.json" npx playwright test tests/browser/angel-pine-checkpoint.spec.ts -g 'Sweet can call' --workers=1 --retries=0
```

## Which mission did the player finish?

Two routes finishing with identical branch counters previously displayed Running Dog in both slots. [The regression test](../../../tests/progression.test.ts) executes the actual pass commands at 592400 and 895444, then records another attempt. The slots now show Drive-By and Running Dog respectively. Both reload with 11 attempts and 9 passes. The [slot list](../../../src/simulation/Progression.ts) uses the latest recognized mission key. Legacy saves without that key keep their previous labels. Unsupported story data now leaves a location-only warning on load.

The [PC stats save and load](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Stats.cpp#L713-L738) persist the stats tables, last mission name and attempts by mission. The [mobile arm64 executable](https://github.com/Google61/gta3sa.app/tree/67f70cb72eb207aeca650ea9e8c10b0e7dda166a) reads and copies an eight-byte pass label at 0x1001d6834–0x1001d6864 before incrementing stat 147. The web checkpoint keeps the aggregate attempt count. The [PC per-mission table](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Stats.cpp#L759-L775) uses −1 for completed entries. The port has no verified mapping from script mission numbers to this separate table.

## Limits

Campaign resume on this route is verified through the first Catalina robbery. Later story states can still save location and supported stats only. Older slots that lost the story cannot reconstruct it. A ringing call restarts its wait on reload. No test restored a conversation mid-sentence. These runs used Chromium touch emulation and staged mission completions. Full playthroughs and physical phones still need testing.

## Verification on December 15

Vitest reported 20,012 passed and 51 skipped. The 33 safehouse tests and 21 other save and startup cases all passed. Five input and BMX cases, both intentional prologue skip paths, the separate first-house save run and both assisted sweeps passed. TypeScript and the production browser checks passed. Build warnings remain for large chunks and modules imported both statically and dynamically.

## Reproduction

Run in the project checkout with the installed game files. The two mission sweeps use assisted driving and interaction. The opening test deliberately fails the first attempt and stages the rendezvous on the retry.

```sh
npx vitest run tests/{progression,save-points,story-territory}.test.ts
npx playwright test tests/browser/{angel-pine-checkpoint,story-save-discs,safehouse-save-flow,los-santos-contacts}.spec.ts --workers=1 --retries=0
SWEEP_STAGED_INTRO1=1 SWEEP_SAVE_INTRO1=1 npx playwright test tests/browser/intro-handoff.spec.ts --grep PROLOG1 --workers=1 --retries=0
SWEEP_VERIFY_INTRO2=1 SWEEP_SAVE_INTRO2=1 npx playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
SWEEP_VERIFY_EARLY_SWEET_CHAIN=1 SWEEP_SAVE_SWEET1=1 npx playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
npm run test:production
```
