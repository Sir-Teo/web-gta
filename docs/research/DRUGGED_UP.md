# The dealer's buyer

`SET_CHAR_DRUGGED_UP` (09A7) has one site in each of the supplied Android 2.11.311 and packaged web script sets. The bytes at `dealer.scm` offset 2599 are `a7 09 03 0b 00 04 01`. Local 11 is the buyer selected by 089E at 536. Local 0 is the dealer. After the exchange animations and the dealer's task status check at 2570, 09A7 sets the buyer's flag. The following `GOSUB` calls `MARK_CHAR_AS_NO_LONGER_NEEDED` at 641. The two `SET_CHAR_WANTED_BY_POLICE` calls at 2397 and 2484 control a separate flag.

## What changes on Android

The ARM64 command handler at `0x445a98–0x445ae4` resolves the ped handle. At `0x446c2c–0x446c48` it inserts the nonzero test of the second argument into bit 42 of the word at `CPed + 0x58c`, equivalent to byte `+0x591` bit 2. The constructor at `0x586e84` and `0x586fb8–0x586ff4` initializes this bit to zero. The per-frame flag mask at `0x58ab34–0x58ab60` preserves it. The live ped keeps it on release. A later zero argument clears it. The checked paths showed two gameplay effects.

* **Recruitment.** `CPlayerPed::ProcessGroupBehaviour` calls `MakeThisPedJoinOurGroup` at `0x5b8894`. The candidate's flag at `0x5bcb9c–0x5bcba0` branches straight to CJ's `Say(82)` and returns at `0x5bcc34`. This skips the invitation, mood reset, group capacity check, weapon grant and follower addition. The player column of the speech table at `0x873d62` is −1 for this context, so the request stays silent.
* **Buyer speech.** `CPed::ProcessControl` keeps the flag base at `+0x584` in x23 and loads byte 13 from it. On both foot and seated paths, `0x58aff0–0x58b028` requests `Say(81)` when `((frameCounter + pedSeed) & 0x3fff) === 0`. The seed is the halfword at `+0x30`. This gives one opportunity every 16,384 game frames with an individual phase. The ordinary speech checks still apply, including the 20,000 ms repeat setting. There is no immediate comment on purchase.

Context 81 has recordings for gang voices FAM1 through FAM5. The three Families model rows 105–107 have the buyer flag in `peds.ide` and use these five voices. The gang lookup at `0x86b930` gives 25 samples across banks 650–654. Other models without a matching voice remain silent.

## Web behavior and verification

The [mission bridge](../../src/simulation/ScmMission.ts) stores the NPC flag on the actor. [Pedestrian control](../../src/simulation/WorldPedestrians.ts) checks the selected recruit before inviting him, so the player cannot recruit another person behind him by mistake. The flag and comment phase travel with a marked walker through [vehicle transfers](../../src/main.ts). A rider created directly in a seat receives a seed on first use. These checks affect manual recruitment and speech. Scripted group assignment and buyer selection keep their existing rules.

[Unit checks](../../tests/group-speech-actions.test.ts) cover the frame boundary, a vehicle round trip, disabled recruitment, a second eligible target and a full crew. The [Chromium fixture](../../tests/browser/dealer-drugged.spec.ts) selects a real FAM1 buyer through 089E, runs the packaged 09A7 and its release subroutine, and verifies refusal followed by normal recruitment after clearing. It stops the script immediately after releasing the buyer. Separate checks place the seed boundary a few frames ahead, verify the buyer owns a playing sound from the matching speech bank, and follow the same schedule into a passenger seat. These are focused checks of the sale's outcome. They do not play through a complete random street sale.
