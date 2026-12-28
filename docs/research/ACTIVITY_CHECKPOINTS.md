# Resuming an activity

In campaign mode **Resume** opens the newer usable record from the activity checkpoint and the [mission autosave](MISSION_AUTOSAVE.md). **Start Game → Load Game** lists Autosave above the eight manual slots. New Game keeps all saves. Without either automatic save the title opens the only occupied manual slot or offers a choice. The development Explore launch keeps its existing progress behavior.

## Android evidence

The reference is the supplied Android 2.11.311 APK. Addresses below are virtual addresses in the arm64-v8a library. This comparison uses static disassembly and the two script banks. The gameplay tests run the web build.

* At `0x449d34`, `0A77` records an odd-job kind and requests `SaveGameForPause(4)`. CRANE2 checks the declared player mission flag. The other two cranes omit that check. At `0x368c74` this save requires active play and refuses an already running mission script.
* `SaveSlot(9, true)` bypasses the manual-save changes at `0x606c0c`. A type 4 request shows `CKP_SAV` before attempting the write. A type 3 request is silent. Android uses a failure dialog. The browser displays the short `FES_SVF` message and keeps the prior checkpoint.
* The player fields at `0x56408c`, `0x564eb0` and `0x56d604` include pose, health, armour, selected weapon, ammunition, wanted level, chaos, crime multiplier and the low byte of the hours since food. On reload the browser rebuilds sprint capacity from stats. It restores pursuit intensity without crediting the stars a second time.
* The native title at `0x710a78` can compare modification times for autosave 8 and checkpoint 9. Load Game can also offer 8. Delete Game lists manual slots 0 through 7. Browser manual slots remain numbered 1 through 8. Its separate activity checkpoint uses `web-gta.progress.v1.slot9`.

## Backgrounding the game

On [Android 2.11.311](../../artifacts/apk-checks/suspend-pause/native/README.md), activity pause and loss of window focus reach `implOnPause`. The native latch at `0x7d27f8` accepts one pause until `implOnResume`. OS event 8 at `0x36b8a4` checks the door phase, then requests a silent type 3 save before the user pause. A running mission blocks that save. The declared player mission flag alone does not.

The browser uses the first hidden visibility event of an active campaign and tags the record `SUSPEND`. A foreground return permits a new attempt. The player still chooses **Resume game** to continue live play. The browser treats blur alone as an input pause because a visible window can lose focus to browser controls. A reload or title selection in [the tested Chromium version](../../artifacts/apk-checks/suspend-pause/host/events.md) sends `pagehide` before hiding, so the departing page leaves the existing record alone. The handler writes synchronously because a phone can freeze a hidden page before another timer runs. Other engines can order these events differently.

The web loader omits external script threads. When a shop preview, active minigame or pool match owns control, suspension preserves the earlier playable checkpoint. After Back at a food counter, the script restores movement in phase 2 before clearing its minigame flag. This specific state can save the completed meal. Resume restarts the cashier, pool opponent and table scripts in their rooms and releases the stale basketball flag so one ball can spawn. An occupied street car, motorcycle or supported train engine can restore its driver.

During startup, a failed restore, pending transfer, active door phase, save confirmation or unsupported passenger, train or attachment state, the browser skips the generic save. It also skips if either automatic slot changed in another tab or cannot be checked. Failed writes and refusals have no retry until the next foreground and background cycle. Manual slots stay independent.

The [browser checks](../../artifacts/apk-checks/suspend-pause/README.md) include trusted tab switches, a Chromium lifecycle freeze, restored vitals and money, a staged quota error, menu and wager interruptions and two driver cases. A local production build resumed a saved walk after a freeze. The Android event path was examined statically. Device termination during a browser storage write remains unverified.

## Boarding a train

The [Android pad update](../../artifacts/apk-checks/train-pause/native/README.md) at `0x49bd88` sets a single latch before a visible type 4 request for 537 (Freight), 538 (Streak) or 570 (Streak coach). It runs before MAIN can offer the Freight job. Leaving this set clears the latch. A running mission consumes the request without writing. A declared mission flag alone does not block it. Boarding leaves any prior odd-job mode unchanged.

On the main line CJ can board a Freight or Streak engine or a [Streak passenger coach](../../artifacts/apk-checks/train-passenger/README.md). The coach uses its own driver reference while the locomotive follows the timetable. [Ambient riders](../../artifacts/apk-checks/train-turnover/README.md) can board and leave the other Streak coaches during the same stop. When the train moves, the original TRAINS script offers a station skip. Press W, use the controller’s accelerate button or release Next Station on touch. The script automatically skips locked destinations.

Fresh Freight and Streak locomotives start with one driver. [Manual entry](../../src/simulation/nativeTrainCab.ts) from the left pulls the driver out. On the right, CJ climbs in and slides across as the driver leaves on the left. A protected driver blocks manual entry. [Scripted replacement](../../tests/browser/train-script-driver.spec.ts) and a script warp have their own seat handoff. Restoring CJ in an engine does not spawn another driver.

The [coach boarding sequence](../../tests/browser/train-passenger.spec.ts) opens the chosen sliding door when CJ starts to climb in. It closes before a right-side shuffle. At a stop, F normally starts a step down and an outside close. The carriage retains CJ’s driver reference until he is out. The [moving exit](../../tests/browser/train-exit.spec.ts) uses a separate speed check and rollout.

[Capture](../../src/simulation/campaignVehicles.ts) can reserve a handle for an ambient carriage in the save without changing the script’s live handles. [Resume](../../src/simulation/WorldFleet.ts) restores one stopped carriage with its direction, paint, health and requested slot where available. A restored engine can move under player control. A coach retains its middle or rear flag and stays still without a locomotive. The trip script restarts with no skip pending. A later background event can update the saved position. Reseating CJ on load consumes the boarding event so it cannot overwrite the checkpoint.

Android saves the vehicle matrix, flags and driver. The ordinary record has no linked trailing cars, speed, track ID or distance along the rails. The browser keeps the last two coordinates to align the restored carriage with a valid track. The first physics update on Android hardware remains unverified. If the track or model is unavailable, CJ can continue on foot. The [Chromium replays](../../artifacts/apk-checks/train-pause/README.md) cover boarding, movement, backgrounding, reloading, leaving the cab, refusal, pending jobs and a failed track download followed by a successful retry.

## Door transitions

The [Android entry manager](../../artifacts/apk-checks/door-pause/native/README.md) requests `SaveGameForPause(3, nullptr)` at `0x3e83a4`. The first inactive update outside **every enabled entry marker** changes state 3 to 4 and requests one save. The next clear update returns to idle. This applies to entering a building and to returning outdoors. An enabled marker can still delay the save when it is closed for the night or controls are disabled.

The [web manager](../../src/world/nativeEntryExits.ts) arms the request only on successful arrival. A failed terrain transfer can also leave state 3. Cancellation, restoring a door stack and assigning an area in script cannot create a checkpoint. A running mission or refused write consumes the request without a retry. The web tags this silent record `ENEX`, keeps any existing odd-job mode, and samples CJ’s current position and heading when he clears the marker. Subsequent activity saves can replace it. Door travel in vehicles remains outside the current on-foot path.

A late save can capture a room whose scripts are already running. The browser restores the return route and shop, clears the omitted pool opponent’s lock and the casino dealer counts, and lets the food script recreate its cashier. It restarts the interior launcher only for the matching room. When the player has just left, the original launcher completes its exit cleanup instead.

In the Willowfield restaurant check, title Resume restored the clerk and the same street door. After a $2 meal and a second Resume outside, the balance was $4,998 and food spending was $2. At Ammu-Nation, AMMUN3 places CJ inside the return marker and AMMUN1 places him clear. The delayed casino and pool tests stage CJ inside real return markers to exercise the case where staff are already present. They verify a playable $100 blackjack table and a single $50 pool wager after reload.

## Streamed sites

### Mode 2

Each number is relative to its own script block. The [order rules](../../src/engine/androidMissionOrders.ts) compare the web block's size and fingerprint before inserting a callback. The saved instruction pointers stay in the original web bank.

| Script | Android `0A77 2` | Web callback | Moment |
| --- | --- | --- | --- |
| CRANE1 | 594 | 590 | Accept a dock cab |
| CRANE2 | 526 | 522 | Accept after the player mission check |
| CRANE3 | 403, 1590 | 399, 1531 | Accept at the quarry and finish a successful exit |
| ROULETE | 1820 | 1822 | Accept the table before the skill check |
| BLACKJ | 1672 | 1701 | Pass the table checks |
| WOF | 1800 | 1802 | Pass the wheel checks |
| VIDPOK | 1316 | 1297 | Accept a machine |
| ARCADE | 275 | 277 | Pass the cabinet checks |
| BBALL | 1864 | 1712 | Pick up the ball |
| POOL | 1486 | 1466 | Accept before the stake comes out |
| AMUNAT | 2808, 2993 | 2679, 2860 | Reach the counter without an active mission |

CRANE1's second copy at Android 2502 follows termination and has no incoming branch. Two failed CRANE3 exit checks share the web destination at 1531. Only local 3 equal to zero records that exit.

### Mode 1 and the betting terminal

Two more reachable `0A77` sites use operand 1. The web hook keeps the Android flag and notification in both cases.

| Script | Android | Web | Moment |
| --- | --- | --- | --- |
| OTB_MSC | 275 | 277 | After the player and date checks. Wait 1,234 ms before disabling input. |
| BAR | 1106 | 1106 | Stop on the BAR1 dance floor, before message cleanup and the new dance. |

The terminal stays interactive after a load. The user can choose a horse again. A later DANCE save replaces BAR on success. If the second write fails the BAR checkpoint remains usable. On either load the browser restores a single BAR launcher and marks the previous round as finished. Walking off the floor releases the original latch so stepping back starts a new dance.

### Silent minigame saves

At `0x446844`–`0x44689c`, each nonzero `09BD` requests `SaveGameForPause(3)` before the game changes minigame ownership and help visibility. This targets slot 9 and leaves the odd-job marker untouched. During the minigame the initiating script can display its help while unrelated prompts are suppressed. Each of the 25 zero sites restores ordinary help and writes nothing. The two script banks have the same 20 entry sites across 18 streams.

| Script | Android entry | Web entry | State at the save |
| --- | --- | --- | --- |
| BANDIT | 1324 | 1195 | The stake has already been deducted |
| ROULETE | 2853 | 2872 | Before the first bet |
| BBALL | 3993 | 3792 | Ball claimed |
| VIDPOK | 1921 | 1898 | Machine claimed |
| BLACKJ | 5010 | 5033 | Table claimed |
| WOF | 2878 | 2849 | Table claimed |
| GFSEX | 11 | 11 | The date launcher owns cleanup |
| DANCE | 18 | 18 | Bit 31 of the dance flag is set |
| AMUNAT | 3140 | 3003 | Before the counter opens |
| TATTO | 2257 | 2004 | Before preview |
| BARB | 2738 | 2464 | Before preview |
| WARROBE | 1524 | 1405 | Owned clothes and current outfit |
| CLOTH | 2937 | 2808 | Before preview |
| JFUD | 2080 | 2059 | Cashier created, meal pending |
| CARMOD | 1957, 2862, 3550 | 1835, 2740, 3428 | Driver inside the street garage before the lock and interior move |
| CRANE1 | 703 | 695 | Before fading and attaching |
| CRANE2 | 779 | 740 | Before changing the dock phase |
| CRANE3 | 497 | 489 | Before fading and attaching |

A running mission suppresses type 3. The declared player flag alone does not. At Easter Basin that flag skips `0A77` but still allows the later `09BD` save. A second eligible request can replace an earlier activity save even in the same frame.

The browser keeps the activity record under the existing key. The new `quick.silent` marker identifies type 3. The saved location separately tracks whether an odd job is pending. A silent visit to a food shop, for example, cannot create a pending job simply because it uses the same storage key as one. Earlier activity records without this marker continue to restore their mode-2 flag.

## Browser behavior and limits

The browser captures the current clock and a full campaign. No safehouse visit, elapsed days, pending kill transfer or live garage removal is committed. A single storage write replaces the record only if its size, slot and previously observed value permit it. A checksum detects changes before inventory and money are applied. Full script validation still needs the loaded archive.

The [campaign snapshot](../../src/simulation/campaignCheckpoint.ts) omits external threads. The original launchers restart them after loading. The browser releases the ball and pool locks, restarts INTMAN for the restored interior and loads the shop named by the saved door. If the inventory is pending, `GET_LOADED_SHOP` waits at the same instruction. Casino dealer counts are reset. For the selected table the web checkpoint retains its placement key, limit and corresponding chip tier so a change in streaming order cannot strand CJ at a different stake. This table detail is a browser adaptation.

When reopening a food counter, the loader resets both the cashier flag and shop phase. The next vendor is created by the original script. The Back action returns movement, and leaving the shop ends the minigame. A tuning garage restores the driver, colours and the saved stereo flag. The ordinary occupied-vehicle record does not carry the full set of garage upgrades, paintjob textures or nitro.

The [mission exit checks](MISSION_AUTOSAVE.md) also cover how the five in-mission `0A77` sites affect later saves. The web adaptation keeps the activity and launch state needed for the tested cases. Android mode 1 can include additional ped, group and task data. Exact continuation with an active date partner and cold-start behavior on hardware remain unverified.

## Two scripts posting help in one frame

Android `08FE` at `0x4441d8` and `0A2A` at `0x44a1b8` inspect messages already queued for the HUD. The import board script can run in the same frame as CRANE2. Checking only the last draw allowed its first tip to replace the new crane prompt. The web queries now consider both the pending script message and the visible box. This covers the same-frame interaction. The browser still renders one help box and does not reproduce the entire ten-entry queue or its fade timings.

## Reproduction

Use the local game assets and an installed Chromium. The browser fixtures stage travel, cash and required unlocks. They exercise the real scripts, title, storage and player controls. They do not play the full story to unlock each activity.

```sh
node_modules/.bin/vitest run tests/android-train-pause.test.ts tests/saved-train-fleet.test.ts
node_modules/.bin/playwright test tests/browser/train-pause.spec.ts tests/browser/train-passenger.spec.ts tests/browser/train-controller.spec.ts tests/browser/train-exit.spec.ts --workers=1 --retries=0
node_modules/.bin/vitest run tests/native-entry-exits.test.ts tests/android-door-pause.test.ts
node_modules/.bin/vitest run tests/quick-resume.test.ts tests/android-crane-orders.test.ts tests/scm-shopping.test.ts
node_modules/.bin/vitest run tests/android-minigame-pause.test.ts tests/android-social-checkpoint.test.ts tests/mission-autosave-vehicles.test.ts
node_modules/.bin/playwright test tests/browser/suspend-*.spec.ts tests/browser/mission-autosave-driver.spec.ts --workers=1 --retries=0
node_modules/.bin/playwright test tests/browser/*-quick-resume.spec.ts tests/browser/{door,pool-door,casino-door,shop,tuning,club,slot,betting}-pause.spec.ts --workers=2 --retries=0
```
