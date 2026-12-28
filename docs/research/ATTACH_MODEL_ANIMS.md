# Script animation dependencies for character models

## Shipped scripts

The Android 2.11.311 MAIN at byte offsets 64901, 64914, 64927 and 64940 and the packaged web MAIN at 59394, 59407, 59420 and 59433 run the same four 08E8 `ATTACH_ANIMS_TO_MODEL` instructions. They associate `DEALER` with 28 BMYDRUG, 29 WMYDRUG, 30 HMYDRUG and 254 BIKDRUG. These are the only calls across MAIN, 151 Android or 135 web missions and their respective 78 streamed scripts.

The model association matters before the actor spawns. For example, SYND4 requests 28 and 30 together. The population streamer also brings dealers into a zone independently of a story mission. MAIN assigns `dealer.scm` to these models. Its five `TASK_PLAY_ANIM` commands use `DEALER_IDLE` twice, `SHOP_PAY`, `DRUGS_BUY` and `DEALER_DEAL` at offsets 1418, 1688, 2243, 2358 and 2443. The script issues no `REQUEST_ANIMATION` of its own.

## Android ARM64

* 0x441aa0–0x441b00 reads the model and eight-character label, resolves negative used-object indices and calls `ScriptAttachAnimGroupToCharModel` and `AddToListOfSpecialAnimGroupsAttachedToCharModels`.
* 0x441744–0x441784 compares the current index with `GetAnimationBlockIndex`. A change calls the model's virtual `SetAnimFile` and `ConvertAnimFileIndex`. The ped vtable at 0x822848 dispatches to the clump implementation at 0x530d00–0x530d70.
* 0x3b0fa0–0x3b0fc0 requests the animation as streaming ID 0x63e7 plus the clump's index when the index differs from −1. At 0x3b15d8–0x3b1604 model conversion requires the animation's loaded status and adds a block reference. Requested models also participate in `AreAnimsUsedByRequestedModels` at 0x3b1cb4.
* Android keeps eight entries for saved attachments. 0x56ac98–0x56acac writes the table. 0x56ba68–0x56bb64 reads it and applies each entry.

## Web implementation and checks

[ScmMission](../../src/simulation/ScmMission.ts) now looks up the attachment when requesting, checking and releasing a model. Ordinary IDE animation dependencies still apply to other models. [WorldPedestrians](../../src/simulation/WorldPedestrians.ts) holds an independent dependency while a dealer model is requested or resident in the population catalog and skips candidates whose IFP is pending. Both paths use [ScmAnimBlocks](../../src/engine/ScmAnimBlocks.ts), so one archive read serves multiple models and owners. The 08E8 call itself remains lazy.

The scope is the four stock character associations. The existing campaign restore path retains all four through MAIN initialization. An Angel Pine save after the CAT_2 reward and a page reload retained the exact model table and allowed a fresh request for 28 to load `DEALER`. Arbitrary replacement of a live model's block and persistence of custom script bindings are outside this check.

[Unit tests](../../tests/model-anims.test.ts) run the four packaged commands, exercise shared ownership, eviction during a pending read and an unrelated IDE dependency. [Chromium tests](../../tests/browser/model-anims.spec.ts) delay the actual block load for both SYND4's two request instructions and a population request. They check the decoded model while it waits, then verify the street dealer runs its script and plays `dealer_idle`. This stages the model requests independently of the rest of SYND4.
