# Passenger reactions during a jump

The HJ thread asks one passenger to speak after the car has travelled **more than 20 metres horizontally** from takeoff. HJ sets its own latch even when the selected passenger is silent. A driver alone never gets this line.

## Script and vehicle selection

Static inspection of the supplied Android 2.11.311 APK found one `RANDOM_PASSENGER_SAY` instruction across MAIN, 151 mission blocks and 78 streamed scripts. The published web files have the same single call across MAIN, 135 blocks and 78 streamed scripts.

| Script | Offset | Bytes | Vehicle | Context | Latch |
| --- | --- | --- | --- | --- | --- |
| Android mainv1.scm | 173214 | `ab 09 02 88 14 04 25` | G5256 | 37 | G5456 |
| Web main.scm | 161323 | `ab 09 02 28 14 04 25` | G5160 | 37 | G5360 |

In the APK's ARM64 libGame.so, the 09AB handler at `0x44516c–0x4451b8` resolves the vehicle. At `0x4469f4–0x446a14` it calls `CVehicle::PickRandomPassenger` and, if a passenger exists, `CPed::Say` with the requested unsigned 16-bit context and ordinary speech flags.

At `0x6e223c–0x6e2324` the low 16 bits of a draw select a starting index by multiplying by eight and dividing by 65536, truncating toward zero. The code checks eight pointers from vehicle offset `0x5a8`, wrapping modulo eight. With only slots 0 and 2 occupied, slot 0 wins six of the eight starts. A muted passenger or missing recording ends that attempt.

The [mission bridge](../../src/simulation/ScmMission.ts) uses the project's existing two-draw reconstruction of a 16-bit value from its 15-bit generator. This preserves the slot boundaries. Random streams were not synchronized with a device. Seated recruits keep their speech identity. Population lookups use the read-only seat scan, leaving control with the original owner.

## Voice selection and recordings

The [packager](../../scripts/content/package-passenger-speech.py) verifies the ARM64 library, model assignments and both speech archives. The context table at `0x873d62` gives context 37 the row `(37, -1, -1, -1, 59, 6, 7000, 0)`. The negative entries leave ordinary civilians, emergency personnel and CJ silent. The shared speech queue applies the seven-second repeat interval plus its random delay only after a successful request.

| Voice table | Lookup row | Banks with lines | Recordings |
| --- | --- | ---: | ---: |
| GNG at `0x86b930` | 59 | 18 | 67 |
| GFD at `0x8715bc` | 6 | 7 | 33 |

The 38 model names include alternate outfits. `GetVoiceAndTypeForSpecialPed` at `0x384b54` matches the loaded name against 45 names at `0x8738c6` and records at `0x873c4a`. For example, RYDER and RYDER2 both use bank 664. A Families recruit keeps the same assigned voice for orders, jump reactions and the [dealer buyer's comments](DRUGGED_UP.md). The [gang packager](../../scripts/content/package-gang-speech.py) also extracts those 25 context 81 samples from GNG row 90. The model and sound tables retain the original bank and sample IDs.

## Verification

* [Seat and opcode tests](../../tests/scm-passenger-speech.test.ts) cover sparse seats, wraparound, CJ, silencing, spatial playback outside the player's car and an invalid handle.
* [Recording tests](../../tests/passenger-speech-banks.test.ts) compare hashes of the original clips in bank order, test every offset against the other speech packs and verify independent cooldowns and phrase history through boarding.
* [Browser checks](../../tests/browser/passenger-speech.spec.ts) run the actual HJ branch at 20 and 21 metres for FAM3 and GANGRL3. They verify the bytes reaching Web Audio, the speaking face, the mute gate and HJ's latch. A third case seats Sweet and CJ, stages a launch velocity and lets physics and the active HJ thread perform the jump. It checks for one request while airborne, bank 675, a terrain window change and landing without a support override.

During the live test a terrain window initially required wheel contact while the car was still airborne. The [terrain installer](../../src/main.ts) now checks the vehicle hull during an exterior jump once the car has previously registered contact. A new car still needs a support check and a grounded car resumes wheel checks. The Vortex keeps its existing check for a deck above water.

The Android comparison is static. The browser checks stage actors and initial conditions. They do not measure an original PC or phone recording.
