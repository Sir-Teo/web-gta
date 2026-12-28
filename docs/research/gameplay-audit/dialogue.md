# Speech and facial animation in the opening missions

Later checks cover [street conversations and CJ’s replies](../CONVERSATION_SPEECH.md), [passenger dialogue on long jumps](../PASSENGER_SPEECH.md) and [drugged buyers](../DRUGGED_UP.md). Their speech uses the same assigned voices and jaw animation as ordinary group replies.

December 15 recheck of O07, O13 and O17. [Measurements](dialogue.json) include two sampled models and three points in the return home. The early [checkpoint recheck](crash-checkpoints.md) covers a separate cause of lost story progress.

## O07 · Standing and cycling

The script sent start and stop requests. The browser dropped the player requests and stored an unread timer on foot. In Chrome, the jaw matrix stayed fixed for all 96 standing frames on both characters and all 108 cycling frames on the companion. The first four missions contain 26 starts and 41 stops across their branches. A stop can also be part of cleanup.

The [mission](../../../src/simulation/ScmMission.ts) tracks start, stop and expiry by character handle in game time. [Rendering](../../../src/main.ts) resolves the current character or [vehicle occupant](../../../src/render/VehicleOccupants.ts) after the body pose. [The jaw layer](../../../src/render/NativeCharacter.ts) samples the installed FACTALK track on bone 8, saves the underlying local transform and restores it before the next pose. This keeps the mouth independent of the pedalling, steering and seated gesture clips.

[The regression](../../../tests/browser/script-facial-talk.spec.ts) measures a jaw-weighted vertex relative to the parent bone. Movement is the greatest displacement from the first sample in that interval. This excludes camera motion, travelling and head turns.

| Sample | Frames | Player | Companion |
|---|---:|---:|---:|
| At rest | 29 | <0.01 mm | <0.01 mm |
| Both standing and speaking | 96 | 14.06 mm | 16.79 mm |
| Player stopped, companion now on a BMX | 108 | <0.01 mm | 15.00 mm |
| Player started again, companion stopped | 58 | 8.57 mm | <0.01 mm |
| After expiry | 54 | <0.01 mm | <0.01 mm |

The [PC facial task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleFacial.cpp#L36-L88) blends at four per second and varies playback speed. The browser uses the clip's normal speed. This is gesture animation without phoneme timing.

At 844 × 390, the [opening handoff](../../../tests/browser/intro-handoff.spec.ts) was staged to the last rendezvous after skipping PROLOG1. A temporary probe captured the conversation 850 game milliseconds after reaching each offset. At relative offsets 16279, 16442 and 16783 the active jaw layers were respectively riders 77 and 78, the player and rider 77, and rider 76. The final speaker also had the seated left-turn gesture. These are script locals for the bikes. Overlapping layers reflect active commands and fades. This replay checks the conversation after the ride, without testing the full chase route.

## O13 and O17 · Speech playback

The global switch was never read. A muted player and a muted pedestrian still produced two cries in the [browser test](../../../tests/browser/script-speech-gates.spec.ts). The regular and scripted switches shared a single pedestrian field. Releasing one could allow interruptions while the other was held. Ryder uses the scripted switch for the player at bytes 494302 and 494354, with releases at 494545 and 494594.

The three switches now independently gate ordinary character speech. The [PC speech checks](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Audio/Entities/AEPedSpeechAudioEntity.cpp#L1229-L1259) separate the switches and [disable](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Audio/Entities/AEPedSpeechAudioEntity.cpp#L782-L800) can also stop the current line. The [audio engine](../../../src/audio/native/NativeAudioEngine.ts) tracks voice ownership separately from movement sounds. Android sets the talking flag before loading a line (arm64 0x381c34 and 0x382bac). IS_CHAR_TALKING now observes both the pending request and playback. Cancellation clears it immediately. Facial gestures and the separate recorded mission audio stream do not count.

* Both muted cases now produce zero new cries. After release, the pedestrian and player each speak once. [Reverse-order loads](../../../tests/pain-speech.test.ts) verify that a cancelled line cannot reclaim a reused slot.
* [Normal termination and a forced script error](../../../tests/browser/mission-interruption.spec.ts) both release the simulated mission's mute and facial animation without a pass.
* [Partner chat](../../../tests/browser/script-chat.spec.ts) checks alternating gestures and the player's turn with controls disabled, following the [PC chat association](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFacial.cpp#L78-L87). The [recorded speech test](../../../tests/browser/script-speech.spec.ts) still recovers after a failed manifest fetch. Generic script voice contexts and spoken partner conversations remain incomplete.

## Retail and casino speech

The supplied Android 2.11.311 APK and web scripts use the same retail speech contexts in AMMU, TATTOO, BARBER, CLOTHES and JUNKFUD. Before this change, the scripted clerks returned −1 even when their models had lines. The [packager](../../../scripts/content/package-shop-speech.py) reads `peds.ide`, the Android context table at 0x873d62 and the GFD voice and range tables at 0x871430, 0x871598 and 0x8715bc. The ten clerk models have 76 supported model and context pairs across contexts 190, 191 and 322–333. Aliases share recordings. The browser loads the resulting 368 SPC_FA clips by bank on demand (4.94 MB across all ten banks).

[Touch visits](../../../tests/browser/retail-clerks.spec.ts) stage the entrance and counter approach. They check the actual streamed script, the selected recording at Chrome’s decoder, and the phrase offset returned to the script. At checkout the tests also check the wallet. For example, the pizza clerk has no refusal line and the sportswear clerk has no purchase line. The menu still handles the transaction when speech returns −1.

At 24/7 the shopper requests 188 and 189 (0x677974 and 0x677a30). [Explicit script requests](../../../tests/browser/script-shopper-speech.spec.ts) and the browsing task now use the same voice, phrase history and repeat timers. The attendant receives a checkout flag and plays the cashier animation (0x677158). Neither of the two 24/7 cashier models has lines for 190 or 191.

The 179 explicit speech calls in BLACKJ, ROULETTE and WHEELO matched the APK’s samples and switches. All 187 referenced recordings were already in the [SCRIPT banks](../../../tests/dealer-speech.test.ts). SET_CHAR_SAY_SCRIPT now queues the selected line on its speaker. [Browser visits](../../../tests/browser/dealer-speech.spec.ts) cover joining and leaving each game and the first greeting. Ordinary silence can be overridden. The scripted silence flag suppresses ambient interruptions while still allowing explicit lines. Global silence and widescreen block the explicit lines.

The [speech queue](../../../src/audio/native/NativeAudioEngine.ts) reserves slot 25 for CJ and rotates other speakers through slots 20–24. Context selection [remembers](../../../src/audio/native/phraseMemory.ts) the last 150 bank and sample pairs and checks up to 20 choices from a random starting point (0x3822ec). Pain can interrupt ordinary speech. Positional lines follow the speaker’s transform during loading and playback, as in UpdateParameters at 0x382de0. Front-end lines stay fixed. A [passenger deletion check](../../../tests/browser/script-speech-gates.spec.ts) verifies removal cancels only that speaker when two lines share a bank download.

The three casino scripts also contain five requests for CJ’s responses to a win or loss. The [player banks](../../../tests/casino-speech-banks.test.ts) supply 34 lines for context 100 and 35 for 101. [Voice selection](../../../src/audio/native/casinoMood.ts) tries the current mood and follows the APK fallback order until it reaches a recorded pair. Group membership and clothing in Los Santos can select the gang pair. The web game's existing mood override includes its final millisecond. Android’s comparison at 0x384048 excludes it.

In the [roulette test](../../../tests/browser/casino-reaction.spec.ts), a $2 bet on 1 returned $72 on 1 and $0 on 0. The fixture chose the numbers and selected the branches that ask CJ to speak. The script issued each request on Continue. Both responses used slot 25 and the decoded recording matched the phrase returned to the script. The test does not estimate how often the reactions occur in normal play. The web script engine uses the PC random range helper.

## When speech animates a face

In a staged Chrome check, a playing SCRIPT line left the standing speaker’s jaw still for all 25 frames. The Android `PlayLoadedSound` routine requests facial task 7 after the sound manager accepts playback (0x384e10–0x384e60). A pending voice can satisfy IS_CHAR_TALKING before this happens. Completion (0x382f6c) and cancellation (0x381d40) stop the task.

[SpeechFaces](../../../src/ped/speechFaces.ts) applies the existing FACTALK jaw track to the current model, including seated riders. The task blends at four units per second. The running association has a 40% chance each game frame of changing speed to a value between 0.5 and 3 (0x6943b4). The active talk branch bypasses the ordinary facial timeout. Scripted facial gestures and the IDLE_CHAT association keep their own timing. This moves the jaw without deriving phonemes from the recording.

[The browser check](../../../tests/browser/spoken-faces.spec.ts) holds a bank request, samples the jaw relative to the head, then plays a line while standing and another on a BMX. It checks both speakers, cancellation of one line and natural completion of the other. [Casino checks](../../../tests/browser/dealer-speech.spec.ts) also observe the dealer’s jaw during each table’s greeting.

## Gang reactions to CJ

During a gang stare, Android requests context 4 on each active task update (0x66385c and 0x65f6dc). The [stare test](../../../tests/browser/native-gang-stare.spec.ts) checks the speaker and position. The [playback test](../../../tests/browser/gang-abuse-speech.spec.ts) starts a BALLAS1 stare before adding BALLAS3. The first character has no sample for that context and stays silent without setting the shared timer. The second downloads bank 642 once. The bytes passed to the browser decoder match one of the 11 recordings in that bank.

The [recording check](../../../tests/gang-speech-banks.test.ts) covers 112 clips in 11 banks for seven models. Android starts with the first voice in the model’s range (0x553744), assigns it to a new character (0x384438) and advances to the next voice, wrapping after the last one (0x533078). [Voice assignments](../../../src/audio/native/pedVoices.ts) follow the script handle when an occupant gets out. General threats, greetings and other gang exchanges still need separate context mappings.

## Armed pursuit and police challenges

The [armed task](../COMBAT_AND_POPULATION.md#armed-pursuit-on-foot) can request contexts 43, 65, 85, 144, 199 and 207. A scripted officer pursuing CJ requests 199 with fewer than two active pursuit officers and 43 otherwise. If the audio engine accepts that challenge, the task requests CJ’s reply in context 44 after 3,500 ms (Android 0x61d314–350 and 0x61d420–4f4). A group member can use 43 without triggering CJ’s reply.

The [carrier test](../../../tests/browser/armed-speech.spec.ts) observes a police challenge, the reply in CJ’s slot and another challenge from the same voice after the cooldown. The [bank checks](../../../tests/armed-speech-banks.test.ts) cover all 2,017 clips and their native sample indices. The actor keeps one voice across contexts. BALLAS1 has combat lines and remains silent for a stare. Two Los Santos Vagos voices have stare lines and remain silent for these combat requests.

## Recruiting and ordering a group

The supplied Android 2.11.311 arm64 build checks for an active kill task and existing membership before CJ asks a Families member to join (0x5bcbac and 0x5bcc68). Recruitment sets the gang mood flag for ten game seconds and requests context 127 before the capacity check. The recruit answers with 126 on success or 125 on refusal. The [speech queue](../../../src/audio/native/NativeAudioEngine.ts) reserves the slot immediately. Playback waits for both the bank and 2,500 game milliseconds. [Queue tests](../../../tests/recruit-speech.test.ts) cover pausing, late loads, interruption, cancellation and reuse of a slot.

| Action | One follower | Multiple followers |
|---|---:|---:|
| Disband | 150 | 149 |
| Follow with everyone closer than 3 units | 156 | 155 |
| Follow with the farthest member at least 3 but under 10 units away | 154 | 153 |
| Follow with a member at least 10 units away | 152 | 151 |
| Keep up | 158 | 157 |
| Stay | 160 | 159 |

[Follow](../../../src/ped/groupSpeech.ts) uses the farthest member in three dimensions (0x5b67b4). Every 128 game frames outdoors, while CJ is on foot and the group is following, the keep-up check uses the nearest member (0x5b7704–0x5b7960). That member must be more than 20 and less than 100 units away. Each occupied slot then has a 50% chance to request reply 92 after 3,000–4,499 ms. Normal speech timers and voice availability still apply. The [browser check](../../../tests/browser/group-keep-up.spec.ts) holds a recruit 32 units away, checks CJ’s line at the next boundary, then orders the recruit to stay and checks for silence.

The [bank checks](../../../tests/group-speech-banks.test.ts) verify the selected 172 CJ and 97 Families recordings. FAM1 uses banks 650–651, FAM2 uses 652–653 and FAM3 uses 654. CJ’s attack contexts 147 and 148 remain available to explicit requests. The on-foot path at 0x689344 passes zero in the input argument that gates the attack event (0x49e1a0–0x49e1b0). The browser does not infer a spoken attack order from pressing Fire.

Android protects an active recruitment line against ordinary pain requests (0x381974–0x38197c). A full hit reaction to a blow by the player explicitly stops the Families speaker, enables regular speech and requests context 16 with a one-second delay (0x6197a0–0x6197e8). The [unarmed strike test](../../../tests/browser/families-hit-speech.spec.ts) checks that FAM1 plays this replacement in the same voice. FAM3 has no matching line and uses pain context 345 immediately. The test checks the bytes supplied to the decoder and excludes a late recruitment reply in both cases.

The [street test](../../../tests/browser/group-speech.spec.ts) uses the aim and group buttons for recruitment, refusal, stay, follow and disband. It stages the driver’s seat during a pending reply and checks the decoded recording, speaker coordinates and jaw motion. The [mission test](../../../tests/browser/script-group-speech.spec.ts) uses script warps to board before loading finishes and get out mid-reply. The same voice and jaw track follow the person across both changes of body.

[Passenger tests](../../../tests/browser/group-riding-recruit.spec.ts) check group limits, slot order and commands issued while a passenger waits to get out. A [script reference](../../../tests/browser/group-references.spec.ts) to an ambient recruit leaves him in the street roster. Size queries count him once, and the mission can still release his place.

[`GET_GROUP_MEMBER` follows the same recruit](../STREET_PASSENGER_COMBAT.md#script-references-and-group-slots) on foot, in a seat and while getting out. Each recruit keeps his original slot and script handle. A camera order issued during an exit waits for that recruit to finish getting out. The population manager still owns his body and speech.

## Context priority

The [browser check](../../../tests/browser/speech-priority.spec.ts) exercises startup, the camera cutoff, widescreen and dry-land rejection of the drowning cry. The [unit checks](../../../tests/speech-priority.test.ts) cover boundaries and the order of interruption. These are rules for the supported PAIN_A, shopping and gang contexts in Android AddSayEvent (0x38179c).

* Android seeds each global deadline independently at startup (0x558060) and reset (0x3830c0). A clerk greeting previously succeeded after 933 game milliseconds. It now waits for its 3,000–7,000 ms delay. The same speaker can cry out immediately because pain uses separate timers (0x381ef0). Explicit SCRIPT samples also bypass the startup delay. Staged visits wait seven game seconds before moving CJ to shop entrances where a greeting runs only once.

* Reject distances above 40 game units, including forced lines. Ordinary NPCs stay silent during widescreen scenes. CJ and the GFD voice family from column 12 of `peds.ide` can speak. Busted state suppresses these contexts.
* Drowning requires camera underwaterness of at least 0.5. The widescreen and water checks precede interruption. An eligible cry can then stop a comment or high-fall cry even if pressure or distance prevents the replacement playing.
* Ordinary comments defer above five pending models. CJ, GFD, recruitment, force-audible and front-end requests defer at 16 or more while a driver is attached for radio. Three staged BMX checks blocked CJ and a clerk at 16, admitted a player line at 15, and allowed both at 16 after dismount. The last station survived the bike ride.

The browser counts its pending character and vehicle models. The APK also observes renderer loading priority and a wider model queue. Conversation arbitration still needs coverage. These checks use static APK evidence and browser play. They do not measure timing on an Android device.

## Physical reactions

The [PAIN_A table](../../../src/audio/native/painSpeech.ts) now covers every voiced context from 340 through 358. Context 341 has no recording. Eight additional contexts expose 144 previously unreachable clips across CJ and the two pedestrian voices. All 401 packaged recordings matched the APK. Mapping a context alone does not establish all the gameplay events that request it.

* [Swimming](../../../tests/browser/swim-gasp.spec.ts) requests 356 after the initial tread blend, outside underwater sprinting, while recovered breath is strictly below half capacity (0x68c228). The simulation integrates the initial blend at eight units per second. The browser check detects one gasp in bank 144 during recovery.
* [Climbing](../../../tests/native-climb.test.ts) requests 354 on a pull from a hang and 355 on standing. The immediate jump handoff bypasses the pull request (0x67dac4). The gym and climb share the gain adjustment from fat and muscle stats 21 and 23 (0x382720).
* [NPC choking](../../../tests/npc-bullet-effects.test.ts) requests 340 while the task runs (0x6192f0). A spray or gas hit starts GAS_CWR, then IDLE_TIRED and a quarter-second fade. Repeated hits carry remaining recovery into the next cycle. The browser renderer changes clips directly and holds the last pose during the fade. Android’s crossfade between clips remains a visual difference.
* [Fleeing](../../../tests/browser/flee-panic.spec.ts) requests 347 on eligible direct hops and smart-flee wander steps with a 10% chance each game frame (0x65b708 and 0x65c2c4). A male runner played one of bank 145 samples 103–119. [Tests](../../../tests/scripted-flee.test.ts) also cover quiet tasks and recovery. The generic fallback remains for scares outside those native tasks.
