# Mission autosaves and Resume

In campaign mode **Resume** opens the newer usable automatic save. **Start Game → Load Game → Autosave** opens the last eligible mission exit even if the player has visited an activity more recently. The yellow row shows the mission title or an empty slot. Save and Delete still address only the eight manual slots. New Game keeps all ten records.

## What triggers a write

The reference is the supplied Android 2.11.311 arm64 library and its MAIN and streamed scripts. The browser uses the existing web scripts. These are static comparisons, with gameplay tested in Chromium.

| Android path | Browser rule |
| --- | --- |
| `0417` at `0x4249c8` | Launch a mission with its replay setting cleared. Keep any pending odd-job marker. |
| `03A4` at `0x41de90` | Inspect the declared mission flag when the script names itself. A non-external mission using cleanup can arm here when the flag is 1 and no odd job is pending. Police, ambulance, fire, stunt and five multiplayer names set that marker. |
| `0A6F` at `0x449984` | Operand 1 arms, including after a pending activity. Operand 99 leaves the setting alone. The web rules map 38 in-mission sites. The four MAIN sites precede the launch reset. |
| `0A77` at `0x449d34` | Set the odd-job marker and disarm. A running mission prevents an activity write even though this state changes. Five in-mission sites are mapped in LOWR, BOAT and BSKOOL. CRANE2 checks the player mission flag before changing the state. |
| `00BA` and `00BB` at `0x4142a8` and `0x413f64` | Failure text can enable replay and suppress the save. This includes the MTBIKER race case and a DESERT5 exception. |
| `004E` at `0x413888`–`0x4139a0` | Retire a single-mission thread. Exclude CATALIN, retries, death/arrest restarts and inactive or dead players. For an armed exit request type 2 before clearing the activity flag. |

A pass counter alone does not trigger an autosave. An interruption, an unsupported command and forced thread termination cannot stand in for the final opcode. The [runtime](../../src/engine/ScmRuntime.ts) takes the snapshot before the next script runs. [Order rules](../../src/engine/androidMissionOrders.ts) use the web block fingerprint and instruction boundary, including branch-specific assignments ahead of a merge. They preserve the program counter and control flow.

## Save data

* Android type 2 goes to slot 8 without a checkpoint notification. Browser slot 8 already belongs to a manual save. The web keys are `web-gta.progress.v1.autosave` and `web-gta.progress.v1.slot9` for the [activity checkpoint](ACTIVITY_CHECKPOINTS.md). Type 2 is the native save request. It is separate from operand 2 of the activity command.
* Resume follows the timestamp order at `0x710a78`, with mission autosave winning ties. The web implementation compares valid records using millisecond write times. Older activity records with no time sort first chronologically. The Android path selects by date before checking the chosen file. The browser can fall back to the other intact record when a checksum or basic structure fails. Script and asset compatibility are checked later during world loading.
* Each automatic write checks the last observed value for its key. Failed writes preserve the previous record and show a short failure message. A background save skips the attempt if either automatic record has changed in another tab. The clock, player health, hunger, armour and wanted state stay at the save point. The game does not book a safehouse visit, advance six hours, clear pending kills or remove a parked vehicle from the live world.
* [Android restart and slot allocation](../../artifacts/apk-checks/train-pause/slot-native/README.md) clear old vehicles before loading saved vehicle references. In the browser the starter car and parked vehicles can arrive first. [The slot allocator](../../src/simulation/nativeVehicleSlots.ts) holds the incoming indices before population starts and converts each hold to an ordinary reservation when its model is requested. The driver has priority when the starter needs the last slot. A failed load releases unused holds. [The timing replay](../../artifacts/apk-checks/train-pause/slot-race/README.md) reproduced a parked Picador taking a motorcycle's index and checked the correction with both loading orders.
* Android saves a player-driven vehicle independently of script ownership at `0x566358` and restores its driver at `0x566c60`. The [vehicle table](../../src/simulation/campaignVehicles.ts) keeps a known handle or reserves a new one only inside the save. The browser waits for placement before seating the player. Ambient vehicles return to world ownership. A failed model load or timeout lets the player continue on foot. [Train checkpoints](ACTIVITY_CHECKPOINTS.md#boarding-a-train) restore one stopped engine or Streak coach with CJ aboard. A coach without a locomotive stays stationary. Other carriages and the full mission pool remain outside this path.

## Verification

The browser cases stage prerequisites and use the original mission scripts. INTRO1 fails, retries, completes and loads before the Johnson house tutorial and the Ryder contact. DESERT4 starts at its ranch marker. Afterward the player can resume with the airstrip available, select the older Autosave after a newer quarry visit and buy the property once. A fatal hit before the pass takes the failure path. Driver tests use the host callback directly to isolate an unreferenced street car and a scripted motorcycle.

```sh
node_modules/.bin/vitest run tests/android-mission-autosave.test.ts tests/mission-autosave-vehicles.test.ts tests/quick-resume.test.ts
node_modules/.bin/playwright test tests/browser/mission-autosave*.spec.ts --workers=1 --retries=0
SWEEP_AUTOSAVE_INTRO1=1 node_modules/.bin/playwright test tests/browser/intro-handoff.spec.ts -g 'skipping PROLOG1' --workers=1 --retries=0
```

[Native checks and excerpts](../../artifacts/apk-checks/mission-autosave/native/README.md) include the dispatch targets and script scans. The implementation covers eligible mission exits. The [activity paths](ACTIVITY_CHECKPOINTS.md) cover both `0A77` operands, silent `09BD` entries, [door transitions](ACTIVITY_CHECKPOINTS.md#door-transitions) and [application suspension](ACTIVITY_CHECKPOINTS.md#backgrounding-the-game). In-mission retry snapshots have separate requirements. Cold starts on Android hardware have not been tested.
