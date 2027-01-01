# Food dates with Denise

## The restaurant door

After a successful meal at Cluckin' Bell the game put the street
radar and controls over empty sky. The script asked CJ to take
Denise home. Both actors had been transported to restaurant
coordinates, far above the street.

In the local PC source, CEntryExit::TransitionFinished at 0x440718
returns early for bFoodDateFlag. After the fade, it sets the area and
records the door on the player and entrance stack. It never reaches
the general teleport, population, shop or camera setup. The
[door manager](../../src/world/nativeEntryExits.ts) now distinguishes
this arrival from a normal teleport. The [host](../../src/main.ts)
commits the area and entrance and leaves the actors outside.
[Door tests](../../tests/native-entry-exits.test.ts) remove the flag and
verify the same entrance offers a regular transfer on the next visit.

## Getting to dinner

The [browser replay](../../tests/browser/food-date.spec.ts) stages the
Burning Desire unlock, cash, venue access, location and clock. At 08:00
GFAGNT shows GF_0048. At 18:00 it starts stream 25. The script supplies
the initial rating of 15 and chooses food. The test watches for GF_0036
at +4689 independently of the travel step. While the pair are close
together GF_0021 can replace it at +24047.

MAIN +148897 gives Denise an indefinite TASK_STAND_STILL. GFDATE +4285
adds her to the player's group and +4300 forces the group to follow.
The old stand-still left her on the pavement even though the group
showed her as following. On joining, the [mission](../../src/simulation/ScmMission.ts)
now lets the [pedestrian](../../src/simulation/WorldPedestrians.ts)
finish that single indefinite wait. A finite wait, a recorded sequence or
a later order survives. This handoff is inferred from the scripts.
The exact native task replacement timing still needs a comparison.

The skip route stages a Greenwood at pickup. CJ walks around it and
the test taps Enter. Denise boards through group behaviour. The test
uses the game's driving task to reach the road by Cluckin' Bell.
It checks both handles throughout the trip, brakes, taps Exit and
sends CJ on foot to the entrance. The walk target extends slightly
past the middle of the 0.38 m wide entrance to account for the walk
task's half-metre stopping radius. Denise follows.

After Skip, the pair walk back to the same car, cross the bridge
again, get out and walk to the marker. The replay routes CJ around
the car to give Denise room to follow. It checks the final date
stage and the rating change. After pickup this replay never places
a character or vehicle by coordinates. The other seven replays
stage travel both ways to isolate each door and dinner scene.

## Action at pickup

The two extra Cluckin' Bell routes stage the facing direction and, for
the gift, equip flowers. They wait for GF_0021 or GF_H013, then tap
Action once just after a poll. GFDATE +503 distributes up to 17 checks
over successive script passes. Only case zero reads Action at +725,
after +23696 tests the pair's position and the selected weapon. The
pickup trace commonly returns to zero after 11 passes.

A short press previously expired before that read. The [pad](../../src/engine/ScmPads.ts)
keeps one touch for that thread for up to 17 passes. Other pad readers
still see the physical state. Changing weapon, losing control, starting
vehicle entry, pausing or ending the thread discards the pending tap.
The script still checks eligibility and chooses the interaction.

### Starting both clips

A second failure showed up under load. GFDATE +8635 and +8679 started
the two kiss clips. The host waited for an asynchronous callback even
when the animation block was already decoded. Two script passes in one
redraw could reach +10404 before the callback. That took the cleanup
branch at +10798, despite the script already awarding a point. Three
of nine WebKit runs returned to stage one in 117–134 ms of game time.

The [archive cache](../../src/assets/worldPedAnimations.ts) now exposes
the decoded block synchronously. Player and pedestrian tasks install
available clips on assignment and start them on the next task update.
Pending downloads still use the asynchronous path. The same nine-run
check then spent 5083–5100 ms in the kiss stage. The two kiss clips
last different lengths, so the replay compares elapsed seconds on
both clocks within one 30 Hz tick, two seconds into the scene.

The gift route checks GIFT_GIVE and GIFT_GET at +15948 and +15988.
At +16052 the script waits for 3966 ms before moving weapon 14 from
CJ to Denise. Both actors must be empty-handed when control returns.
Both routes check 15 → 16 at pickup and 21 after dinner, including
the saved rating, stat 252 and date counters after Resume.

## Who appears and where

The script's cast list used to be correct while the diner seat stayed
empty. The [player](../../src/render/CutscenePlayer.ts) now takes the
extra models after the file's cast, as in CCutsceneMgr::LoadCutsceneData_postload.
Retry keeps the additions, and a new scene starts fresh. GFDATE +20414
chooses GANGRL3 and the GFRIEND clip. DATE1 also takes a pair of food props.

The burger models have no frames named GFPIZ1 or GFPIZ2. In the local
PC source CAnimBlendStaticAssociation skips unmatched tracks, while
SetupCutsceneToStart still places the object at the first translation
of sequence zero. Applying the pizza rotation to the trays tilted them
out of view. Only those two model and clip pairs use static placement.

GFDATE +5347 sets the offset between the load check and START_CUTSCENE.
DATE5B's file places the camera at an offset of (441.871, −60.839,
1000.67). The script selects (445.381, −14.147, 1001.731). Using the
file value showed sky in place of the restaurant. The spline and the
cast now use the same final offset, with the cast raised one unit at
setup. The browser check inspects the rendered models and camera as
well as the script's request.

| Entrance | Area | Scene | Rating after return |
| --- | ---: | --- | ---: |
| FDPIZA | 5 | DATE1A | 20 |
| FDBURG | 10 | DATE1A | 20 |
| FDCHICK | 9 | DATE2A | 20 |
| DINER1 | 4 | DATE3B | 10 |
| DINER2 | 5 | DATE4B | 10 |
| FDREST1 | 1 | DATE5B | 10 |
| BAR1 | 17 | DATE6A | 20 |

## Outcome and save

After +5461 the game returns to area zero with the door stack empty.
Both street actors must stay within five metres of the entrance during
and after the scene. The home trigger at +20084 checks Denise's stopped
position. MAIN +149819 and +149837 add five points and increment stat
188 for success. At +149928 and +149946 it deducts five and increments
185 for a disliked venue. The other counter must stay unchanged.

The full-scene venue matrix uses New Game. The replay suspends and resumes the game
and checks outdoor position, both counters, rating, stat 252, cash, door
state and control. The separate Explore replay taps Skip.

## Burning Desire and the first save

The [contact replay](../../tests/browser/mission-sweep.spec.ts) starts
in Explore from a branched 12-pass save. It places CJ three units from
the donut shop and crosses the active marker with the stick. MAIN
launches block 22. The replay skips the opening scene, supplies weapons
and stages travel to the molotov pickup and the house. It checks all
five windows, the actual rescue through the two floors, escape at
+698559, arrival at +699415 and the wave at +700365. The driver waits
up to 15 seconds for Denise to board even when only the destination
marker is active. CRASH_1 advances stat 147 to 13 and enables Denise
at +727171. Cash stays at $500.

The [save replay](../../tests/browser/crashDate.ts) waits for GFAGNT
to register Denise. The initial grant sets stats 184 and 186 to one,
adds 200 to girlfriend respect (stat 65) and creates the home marker. A compact opening
checkpoint could temporarily lose all four on reload until the agent
visited Denise again. The [checkpoint selection](../../src/simulation/introCheckpoint.ts)
now keeps the full campaign snapshot as soon as the relationship is
registered. Older compact saves and a save before the grant still load.
The [script tests](../../tests/android-social-checkpoint.test.ts)
also check that the next visit cannot repeat the grant.

The first Johnson house save advances the clock six hours. The test
reloads inside CARLS, places CJ at the exit trigger and visits
Denise during her evening hours. It stages travel between doors and
uses the [same dinner checks](../../tests/browser/denise.ts) as the
venue tests. The second save reloads the date result. These are two
disc saves with the normal Explore menu. Neither uses Suspend.

### A call during the return home

On one run, the screen stayed black for 25 seconds even though the
rating went from 15 to 20. On another run, the screen returned but
stat 188 stayed at zero. The following offsets use bytes in the
supplied scripts.

1. GFDATE +32978 marks the normal return in bit 21 of global 1560.
   It clears bit 1 at +33037 and finishes.
2. GFAGNT normally starts the fade at MAIN +143073 and scores the
   result at +143472 on the following pass. It clears 1560 at +150106.
3. MOB_LA1 can claim the mission flag at +191606 before either pass.
   That sends GFAGNT to +152230. In stage one the fallback scores the
   date but skips the fade. In stage two it skips the score.

The [runtime](../../src/engine/ScmRuntime.ts) recognises the two
pending states of a live GFAGNT. The [mission host](../../src/simulation/ScmMission.ts)
holds CAN_PLAYER_START_MISSION while the agent consumes the return.
This is an inferred compatibility fix. The actual PC event queue and
timing remain unverified. Both the fade and the award still come
from the original script. In three instrumented runs the end, award
and incoming call occurred on consecutive script updates.

A shorter [browser test](../../tests/browser/food-date.spec.ts)
starts with a compact 13-pass save before the grant. It answers call
18 with Action, uses Enter to skip the conversation and checks the
move of Sweet's marker to Ammu-Nation. The CELSKIP help icon matches
the phone on the button. After the second reload the test approaches
the moved marker from the street and checks that CRASH4 starts.
Chromium sends touch events through CDP. WebKit uses touch pointer
events on the stick. The menu and phone taps use Playwright in both.

### Answering before the first ring

On WebKit the first station visit twice left ANSWER on screen after a
single Action tap. MAIN +191991 offers the control before the ringtone
in slot 3 is ready. Until +192420 increments global 5636, the checks at
+192975, +193289 and +193546 skip L1. Delaying ringtone readiness
reproduced a tap at game time 37100 with no pad reads. By the first
ring at 37400 the button was already up.

The [pad](../../src/engine/ScmPads.ts) keeps one touch for the specific
thread waiting in the shared incoming-call loop. Its first L1 poll
consumes the touch. Other readers and the release check at +192603
see the real pad. Leaving the prompt, changing caller, pausing or
resetting the pad cancels a pending touch. The [station test](../../tests/browser/station-call.spec.ts)
holds just the ringtone readiness check until 250 ms after Action.
It checks all four instructions, the first-ring count, the phone
button and the icon in the help text. The date test uses normal audio.

## Reproduction

```sh
SWEEP_CRASH1_DATE=1 SWEEP_STAGE_CRASH1_PICKUP=1 SWEEP_STAGE_CRASH1_HOUSE=1 SWEEP_ACTIONS=1 npx playwright test tests/browser/mission-sweep.spec.ts --workers=1 --retries=0
npx vitest run tests/{scm-pads,script-mouse-input,ifp,player-script-tasks,script-animation-start}.test.ts
npx vitest run tests/{native-entry-exits,android-social-checkpoint,cutscene-loading,scm-cutscene,scm-passenger-creation}.test.ts
npx playwright test tests/browser/station-call.spec.ts --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/station-call.spec.ts --retries=0
npx playwright test tests/browser/food-date.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/food-date.spec.ts --workers=1 --retries=0
```

With the local server on port 5331, run
`node scripts/research/check-cutscene-cast.mjs 5331`.
The [audit](../../scripts/research/check-cutscene-cast.mjs) checks
805 file entries plus 72 partner and eight extra prop combinations.
Four of the 885 checks use static placement. The rest sample animation
at the start, midpoint and end. The audit excludes 146 outfit-dependent
player slots.

The touch viewport is 844 × 390. Other partners still need live routes.
Continuous play from New Game, manual driving, physical
phones and matched PC captures remain open.
