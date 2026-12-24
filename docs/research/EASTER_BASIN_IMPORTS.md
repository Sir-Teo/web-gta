# Easter Basin imports after a campaign save

## What broke

After Customs Fast Track, the import manager creates a blackboard once.
The manager keeps the object handle in a local variable. A campaign save
preserved that variable and the flag that skips initial setup on later visits.
On load, only the startup objects existed. In the failing browser run,
IMPEXPM tried to position the list relative to object 81 at PC offset 121431.
The lookup threw, ending the thread. The earlier purchase still counted.

## Evidence

Offsets below are file offsets in the two MAIN scripts. The supplied Android
2.11.311 APK is modified. This comparison uses its script and arm64 library
statically. The browser runs the PC script.

| Operation | PC | Android |
| --- | --- | --- |
| STEAL4 starts IMPEXPM | 1789839 | 1848329 |
| Make NF_BLACKBOARD, turn 180°, freeze, keep | 120586–120632, local 27 | 132722–132768, local 28 |
| Set initial price factor to 0.8 | 120861 | 132997 |
| Offer the board | 124595 | 136753 |
| Reject insufficient funds | 126354 | 138218 |
| Read value and debit | 126456–126507 | 138320–138371 |
| Create car on ship | 126640 | 138504 |
| Announce delivery and increment stat 214 | 126958–126974 | 138822–138838 |

The [PC command handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script13.cpp#L673-L683)
reads monetary value from handling data. Wednesday initially offers a Club
(model 589), worth $35,000. The script quotes $28,000. Android offers distinct
controller and touch help at 136963–136976 and 137587–137600. The browser
uses the PC menus with its own touch controls.

Android CPools::SaveObjectPool tests type 2 at 0x567214–0x56721c and calls
GetObjectRef at 0x567224. LoadObjectPool reads the reference at 0x567470
and uses the indexed allocator at 0x5674e0. The PC
[object save structure](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/ObjectSaveStructure.cpp)
describes the transform, entity flags, damage effect and physical proofs.

## Web checkpoints

[ScmObjects](../../src/engine/ScmObjects.ts) records type 2 objects with their
handles and the allocation cursor. It leaves out fading objects, temporary
objects, external script objects and interior decorations. The browser
retains its own transform precision, health, area, pending model lifts and
script flags. It rebuilds model defaults and drops old physics attachments
and transient motion. The web table uses JSON and cannot load native saves.

[Campaign restore](../../src/simulation/campaignCheckpoint.ts) prepares the
table before replacing live scripts. A legacy slot with an active, initialized
IMPEXPM gets a new fixed board and a corrected local reference. Running setup
again would erase the unlocked entries. This migration cannot recover an
already terminated thread or infer other lost objects in legacy saves.

## Checks and limits

The [browser test](../../tests/browser/import-board.spec.ts) stages an Angel
Pine checkpoint, city access, the day, money and the relevant STEAL4 instructions.
It moves CJ between sites. The game handles menus, pricing, spawning, camera
release, the save disc and reload. Touch ordering fails at $27,999 without a
debit, succeeds once from $100,000 and leaves $72,000 and one import. The test
reopens and cancels the menu after both a fresh reload and a reload with the
object table removed. [Unit tests](../../tests/campaign-checkpoint.test.ts)
cover legacy handle reuse, a nondefault unlock, malformed data and deletion.

A [separate touch run](CRANE_VEHICLE_DAMAGE.md) retrieves the Club with
the dock crane and drives away. [Export and delivery checks](EASTER_BASIN_EXPORTS.md)
cover all three lists and the distinction between a script-owned car and
a released car on a campaign reload. An uninterrupted run from the mission
contact and live Android play remain unverified.
