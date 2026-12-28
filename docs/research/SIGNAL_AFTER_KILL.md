# Signalling after an on-foot kill

`SET_CHAR_SIGNAL_AFTER_KILL` (09B5) controls the attacker's response when the target of an active `KillPedOnFoot` task dies. The actor starts with this flag enabled. All 14 uses in the supplied Android 2.11.311 scripts and packaged web scripts clear it. Both sets have the same mission-relative instruction offsets.

| Mission | Sites | First Android / web offset |
| --- | ---: | ---: |
| SWEET1B | 1 | 571738 / 512637 |
| SMOKE4 (web DRUGS1) | 1 | 977082 / 917991 |
| HEIST9 | 1 | 2435471 / 2383653 |
| MANSIO1 | 11 | 2485891 / 2434136 |

## What the Android code checks

The CPed constructor sets bit 44 at `+0x58c` (0x586fb8–ff4). The command resolves the ped pool handle and writes whether the second argument is nonzero (0x445214–260, 0x446a20–40). `KillPedOnFoot::ControlSubTask` reads the corresponding byte at `+0x591`, bit 4. A missing target and an expired timer have earlier branches. With a target at zero health or below, a successful urgent abort marks the transition handled. The code never compares the attacker with the source of the lethal hit (0x61ab94–ac84, 0x61ad78–ae14).

* A type 6 cop requests speech context 14 for a nonplayer victim before checking the flag.
* With the flag clear the next task is 200, `SimpleNone`. With it set the next task is 1210, `SignalAtPed`. The actor requests 259 for CJ or 258 for another victim, skipping 258 for a member of a group led by CJ (0x61a548–594, 0x61a664–680). Playback depends on the model's voice bank and ordinary speech limits.
* The constructor ignores the caller's random delay and stores zero (0x61a684–6bc, 0x663c90). The first subtask requires a target, available streaming capacity and a player vehicle speed no greater than 0.2 native units per step, or a player on foot. A five-second head look accompanies a turn at half the heading rate with 0.2 radian tolerance (0x663e8c–f90).
* A zero-duration stand leads to `DoHandSignal`. An on-screen actor of type 7, 8, 9, 11 or 14 can start a secondary hand signal. Its own random wait is 0–1499 ms. The animation is one of `gsign1` through `gsign5` in GHANDS, with the LH form for a weapon in the right hand (0x663b88–c10, 0x60fab0–ad8, 0x60f928–988, 0x60f494–5c4).
* After that task, even if no hand sign played, a loaded GANGS block permits one of `prtial_gngtlkA` through `prtial_gngtlkH` (group 52, IDs 279–286, 0x663e0c–54). The turn keeps tracking the target and the animation block can be released or requested as speed and streaming change (0x664030–134).

## Browser scope and checks

[ScmMission](../../src/simulation/ScmMission.ts) writes the flag on the actor. The seat handoff carries it with the occupant. [WorldPedestrians](../../src/simulation/WorldPedestrians.ts) keeps an explicit kill order active through the response. For decision-maker attacks it tracks the response owner and selected target so an unrelated retaliation timer cannot initiate the gesture. A party with another assigned threat continues fighting.

The browser uses its existing population loading and speed checks, head IK, partial clips and reaction channel. It does not reproduce Android's full secondary-task arbitration, separate hand objects or all interrupted-animation blends. The additional `SignalAtPed` branch for an unhealthy target vehicle (0x61afcc–fd0) is separate from the 09B5 death check.

[Unit cases](../../tests/signal-after-kill.test.ts) cover speech, delays, interruption, group membership and target changes. The [Chromium regression](../../tests/browser/signal-after-kill.spec.ts) gives two actors the same target and clears only one actor's flag through the interpreter. It checks the live task status, head-look target, speech requests and rendered reaction names through completion.

The [dialogue packer](../../scripts/content/package-armed-speech.py) includes 483 additional gang clips and 103 police clips from the supplied Android speech archives. Contexts 258 and 259 use the gang voice ranges and 14 uses the police ranges. The [bank tests](../../tests/armed-speech-banks.test.ts) check native bank and sample order, complete recording hashes and voice assignments. An assigned voice without a recording for that context stays silent.

The [audio regression](../../tests/browser/armed-speech.spec.ts) calls the installed `onAfterKillSpeech` callback on LVPD1, BALLAS1 and BALLAS2 for contexts 14, 258 and 259 respectively. It follows each actor through voice selection, the emergency or gang bank download, MP3 decoding and the physical speech slot. It checks the native phrase index and verifies a non-silent Web Audio buffer with positive channel gain. These staged checks do not replay the four missions or measure speaker output.
