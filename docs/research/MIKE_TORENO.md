# DRIV3 · Mike Toreno

The direct [airport replay](../../tests/browser/driv3-rescue.spec.ts) launches block 66
directly with San Fierro unlocked, $100 and 600 rifle rounds. It places CJ in
the mission car, advances travel, frames the convoy and aims at the guards and
the empty van. It uses normal gunfire, boarding AI, wanted levels and the
Pay ’n’ Spray garage. The test leaves health, wanted stars and mission
objectives under game control.

The recorded path plays both scenes. It checks that both allies have boarded
alive before leaving the airport. The garage removes three stars and charges
$100. The club scene then awards $7,000, 25 respect points and one unit each
of mission progress, missions passed and story variable `$545`. The test
also checks `FAR_3` and restored player control. This path leaves unassisted driving and alternate convoy spawns open.

## Connected replay

The [connected commands](T_BONE_MENDEZ.md#connected-replay) load the
T-Bone disc save and enter the club at stage four. This variant uses the
existing Micro SMG, 250 rounds and $31,592. The replay assists boarding,
travel, camera placement and aim. It lets the scripts manage allies,
enemies, the van, wanted stars and payouts. The garage charges $100.
FAR_3 brings the balance to $38,492 with 45 passes, 43 progress points
and 259 mission respect.

The marker changes twice. DRIV3 places a club icon at Doherty
(PC 1722010, Android 1780798). MAIN replaces that icon with the garage
contact, sprite 43, and sets its one-time flag (PC 96035–96062, Android
103848–103875). Comparing the intermediate state to a reload would
mistake the second step for lost progress. Wait for the garage contact
before saving. The test compares the whole campaign snapshot after reload.
A fresh browser then enters block 60 through that marker (PC 68871,
Android 76082), plays the phone call and checks the model 421 car and
SYN3_18 prompt (PC 1600738 and 1600802, Android 1659570 and 1659634).

One approach ended with DRI2_5 before CJ fired. The van still had 1,000
health. One of its three passengers had already died. Both scripts fail
the rescue if a passenger is dead as the guards are ordered out (PC
1712928 and 1713086, Android 1771712 and 1771870). The trace does not
identify the fatal hit. Check passenger exposure and the shooter before
changing damage rules. This is an unresolved combat question.

The failed approach lost local 43, the second of the three passengers,
between 16.92 and 17.75 seconds. T-Bone (local 53) still had 100 health
at 21.62 seconds. His death would have printed DRI2_31 (PC 1721537).
Five instrumented approaches tracked T-Bone through 32 seconds. Four
kept him at 100 health. In the fifth, CJ's assisted shots hit him on foot
and left 7.6 health. That sequence happened after the guards got out.
It cannot explain the earlier loss of local 43 inside the van.

## Script comparison

Offsets are decimal byte positions in the web PC script and the supplied
modified Android 2.11.311 script. The Android comparison is static.

| Instruction | Web main.scm | Android mainv1.scm |
| --- | ---: | ---: |
| Load FARL_3A | 1706150 | 1764934 |
| Disable T-Bone’s overturned car exit | 1708188 | 1766972 |
| Disable Toreno’s overturned car exit | 1715001 | 1773785 |
| Load FARL_3B | 1715527 | 1774311 |
| Show DRI2_33 after the rescue | 1715970 | 1774754 |
| Dock blip at (−1772, 152, 152) | 1721306, 1721777 | 1780094, 1780565 |
| Award $7,000 and 25 respect | 1721971, 1721979 | 1780759, 1780767 |
| Register FAR_3 and progress | 1721990, 1722001 | 1780778, 1780789 |

The generic [mission driver](../../tests/browser/missionBot.ts) used the dock
blip’s height when ground collision had yet to load. The car could fall about
140 metres. The driver now requests deferred ground placement for this clue
and follows the kidnappers without shooting the van until the script releases
the hostage. Earlier traces ended with T-Bone dead. They do not identify
the fatal hit.

## Overturned cars

- The PC reference at `CUpsideDownCarCheck::IsCarUpsideDown` (0x463830)
  reverses the motion gate. Android arm64 at 0x40F078 checks the up axis
  and wheel contacts, then requires `CanPedStepOutCar(false)` to succeed.
  The call uses virtual slot +0x1D0, resolved at 0x831ED0. The web car
  follows that gate. A moving roll resets the timer.
- Android `CTaskSimpleCarDrive::ProcessPed` at 0x63BF08 counts whole
  milliseconds beyond 2,000 and skips group followers. PC
  `CEventCarUpsideDown::AffectsPed` at 0x4B1DB0 and Android 0x4ED2C4
  exclude the player, dead characters, disabled exits, bikes, quads and
  mission boats. The PC ped flag defaults to enabled.
- The response at PC 0x4BBC30 and Android 0x4FBD44 checks the same
  vehicle and schedules a 100–399 ms leave delay. Scripted car occupants
  keep their exit flag through boarding. The web response handles actual
  script seats. Population controllers have separate behavior.
- PC `CTaskSimpleCarGetOut::ComputeAnimID` at 0x647330 selects the
  accessible door. The crawl plays with the animation root one metre
  above the ground. Set-out uses the foot position.

The [browser test](../../tests/browser/overturned-occupants.spec.ts) holds a
car on its roof with damage disabled to isolate the exit. It checks both
moving skeletons, a follower, a passenger protected before boarding and
re-enabling that passenger’s exit. The [unit tests](../../tests/native-car-upside-down.test.ts)
exercise speed, wheel contact, door angle and timing boundaries.

## Airport passenger recheck

Six more approaches tracked health changes for locals 41–44 and 53
through the first 26.5 game seconds. They recorded no damage to those
occupants while seated and did not reproduce the failure. These runs
stopped during the rescue. They do not establish the original source of
damage. Both scripts use a separate message for T-Bone's death (PC
1721537, Android 1780325). The evidence supports keeping the existing
passenger damage rules until a failing replay captures the shot.
