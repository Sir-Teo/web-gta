# Street conversations and CJ's replies

The supplied APK and the packaged web game each have eight conversation nodes with ordinary speech and seventeen nodes with scripted speech. The ordinary nodes previously updated prompts and conversation state silently. They now play the selected actor's voice through the same [speech engine](../../src/audio/native/NativeAudioEngine.ts) that controls mutes, voice assignment, distance, cooldowns and facial animation.

## Which lines play

| Script | Web offsets | Android offsets | Speech contexts |
| --- | --- | --- | --- |
| dealer.scm | 176 | 176 | Dealer asks 192. CJ answers 77 for yes or 78 for no. |
| dealer.scm | 238, 251, 271, 284 | 238, 251, 271, 284 | The selected DEAL2 and DEAL3 nodes use 79 and 75, or 80 and 76. |
| gf_meeting.scm | 3572 | 3574 | The girlfriend asks 318. CJ answers 249 for yes or 250 for no. |
| gf_meeting.scm | 3592, 3600 | 3594, 3602 | The yes node uses 320 and the no node uses 319. |

The Android ARM64 `CConversationForPed::Update` calls `CPed::Say` at `0x3e3550`, `0x3e3730` and `0x3e383c` for the actor and CJ's two replies. The [mission adapter](../../src/simulation/ScmMission.ts) uses the ordinary speech path for positive IDs. Zero stays silent. Negative IDs continue to select mission audio slot 1 for scripted conversations, including STRAP1 and HEIST1. Hiding subtitles leaves speech enabled.

## Voice data

The [packager](../../scripts/content/package-conversation-speech.py) reads the supplied Android 2.11.311 data. It checks the ARM64 library, model assignments and source speech archives before copying MP3s. The table at `0x873d62` supplies the context rows and a 7000 ms repeat interval before the normal random delay.

| Archive | Native lookup | Banks used | Recordings |
| --- | --- | ---: | ---: |
| SPC_GA | GEN at `0x85cbbe` | 4 | 167 |
| SPC_FA | GFD at `0x8715bc` | 5 | 19 |
| SPC_PA | PLY at `0x869208` | 16 | 163 |

Only the four models assigned dealer.scm by MAIN receive the dealer lines. The girlfriend lookup follows the named outfits in the special-ped table. Denise has a greeting but no terminal line here. Millie has no samples for these three contexts. CJ uses his current mood and the game's fallback sequence. A missing line never borrows a different actor's voice.

[Decoder tests](../../tests/conversation-speech.test.ts) compare all 349 MP3s in bank and sound order against SHA-256 values derived directly from the APK. They also check missing responses, repeat timing and mood variants. This verifies the compressed audio sent to the browser decoder. It does not measure a phone's playback volume.

## Browser checks

The [eligibility checks](CONVERSATION_POSITION.md) cover movement, combat and recent damage separately from voice selection.

The [dealer test](../../tests/browser/dealer-conversation-speech.spec.ts) stages a street dealer, waits for his own script to ask and answers through the keyboard. Both choices produced three lines on the expected physical channels. The test compares each MP3 at decode time to the file selected by its native bank and phrase.

The [girlfriend test](../../tests/browser/gf-meeting-speech.spec.ts) stages Helena and runs the packaged node setup, leaving the location-specific eligibility sequence outside this fixture. Both choices produce a greeting on bank 417, a CJ response and Helena's matching terminal line. The test checks speech starts and bank requests.
