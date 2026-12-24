# Mountain Cloud Boys

A mission pass alone missed a combat bug. In a replay from the [call 34 save](PIER_69.md#connected-replay), both pursuing drivers died even though Woozie never had an active shooting task in 31 samples of the chase. The connected test now checks his firing task, both driver flags, the reward and the next contact after reload.

## Group shooting

The PC [player constructor](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L123-L128) and [script group creation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script8.cpp#L1788-L1798) mark these groups as mission groups.
The [group decision routine](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PedIntelligence.cpp#L1894-L1927) selects the default mission table for index `-1`. The second PC tree [identifies the function at 0x606F80](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/DecisionMakers/DecisionMakerTypes.cpp#L8-L13) but leaves its body unreversed.
In the supplied modified Android APK, arm64 `libGame.so` at `0x5ae6c4–0x5ae6fc` branches on the same sentinel, then tests the group creator byte to select between two defaults.

The APK's `assets/data/decision/allowed/mission.grp` row 36 confirms the two responses in the [local table](../../src/ped/missionDecisions.ts). A threat selects 1502 on foot and 1516 while riding. This group decision is separate from the 1022 response assigned to an individual passenger by the mission.

The web rider scan previously resolved the sentinel as an invalid script handle. [ScmMission](../../src/simulation/ScmMission.ts) now supplies the mission default to [the rider scan](../../src/main.ts). An explicit script table keeps its edits, including a cleared response. An expired script handle remains invalid. A driver can report danger to the group but cannot be assigned to shoot from the wheel.

[The isolated tests](../../tests/browser/rider-threat-drive-by.spec.ts) exercise the default, CAT2's group response, TWAR7's delegation to a member and a driver's warning. [The attack test](../../tests/browser/group-drive-by.spec.ts) turns off the passenger's independent scanner so it can check for retaliation only after the attacker acts. The former fixture assigned the two gang types backwards and the passenger could shoot before the attack.

## Police response

[ProcessGroupBehaviour](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L2496-L2515) scans the ped pool when the low five frame bits equal six. Android `0x5b8a08–0x5b8aa4` checks the same cadence, type 8, police type 6 and relationship 4. The web pass was counting 60 Hz physics steps, checking model types and skipping riders.

[WorldPedestrians](../../src/simulation/WorldPedestrians.ts) uses the 30 Hz game tick, respects the script's assigned type and includes script riders and the player's seated recruits. Recruits retain their relationship table across seat changes. The [regression](../../tests/browser/gang-shootout.spec.ts) checks before and on frames 6 and 38 with opposite model overrides and a seated member. Ambient traffic crews outside those collections still need separate coverage.

## Connected replay

Absolute decimal offsets below refer to PC `main.scm` and APK `mainv1.scm`. Woozie is local 35 on PC and 43 on Android. The stage variable is at byte 2172 on PC and 2168 on Android.

| Event | PC | Android |
| --- | --- | --- |
| Launch mission 53 | 68245 | 75456 |
| Street blip and meeting checks for CJ and Woozie | 1445859, 1447218, 1447266 | 1504503, 1505862, 1505910 |
| Hate MISSION1 and assign passenger task 1022 for event 36 | 1461368, 1461660 | 1520008, 1520300 |
| Dispatch both cars | 1462810, 1462867 | 1521450, 1521507 |
| Check CJ and Woozie at the drop-off | 1463452, 1463516 | 1522092, 1522156 |
| Pay $5,000 and award 10 respect | 1471716, 1471724 | 1530356, 1530364 |
| Register WUZI_1 and increment stage | 1471741, 1471752 | 1530381, 1530392 |
| Launch mission 54, FARLIE4 | 68297 | 75508 |

The PC and APK command sequences contain 3,435 and 3,436 instructions for block 53 and 1,138 and 1,139 for block 54. Each Android block replaces two button checks with skip controls and adds `0A6F 99` (1515548 and 1531616). The APK skips the checkpoint write in mode 99. In block 53 Android checks audio slot 3 before the stage or skip condition at 1525631. PC tests the condition first at 1466991. These command counts do not measure parameter or timing parity.

Run [the campaign test](../../tests/browser/wuzi1-mountain.spec.ts) with the save from [the phone test](../../tests/browser/san-fierro-calls.spec.ts).

```sh
SWEEP_MOUNTAIN_FROM=/path/to/woozie.json npx playwright test wuzi1-mountain.spec.ts --workers=1 --retries=0
```

The mobile browser replay assists CJ's travel, weapon selection and aim. It skips the opening movie outside recordings. It leaves the escort, AI, damage, enemy cars, mission counters and rewards to the game. It checks actual shots because the 99,999-round scripted weapon has unlimited ammo. The pass restores $97,492, 414 respect, 51 passes and 49 progress units at Doherty. Two approaches reached Ran Fa Li after reload, with the group firing task recording 34 and 47 shots respectively. A separate attempt lost Woozie in the second ambush and ended with WZ1_40. The test depends on surviving live combat. Unassisted driving, the full intro and physical Android play remain open.
