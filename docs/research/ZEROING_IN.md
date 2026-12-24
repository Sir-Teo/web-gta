# Zeroing In and garage access

## What failed

A campaign reload reset the garage list to its map defaults. A purchased
safehouse could lose its garage while Wheel Arch Angels and the airfield
hangar opened early. The short Angel Pine checkpoint replayed INTRO only
up to its first garage instruction. It also had no field for Wang Cars
progress. Saving after a direct STEAL1 launch could therefore lose the
completion record.

The previous assisted attempts at mission 67 had a separate problem. The
phone marker trails the driver. Steering straight to its old coordinates
put CJ on a roof around z=50 while the chase was on the street around z=35.
The new [test driver](../../tests/browser/missionVehicles.ts) stages CJ's
approach relative to the moving car. No change was needed to the mission's
chase timer, speed test, physics or reward.

## Script comparison

Offsets are decimal bytes in the project's PC script and the supplied
modified Android 2.11.311 script. The target is 435@ on PC and 443@ on
Android. The driver is 443@ and 451@ respectively.

| Instruction or condition | PC | Android |
| --- | ---: | ---: |
| Load STEAL_1 | 1724077 | 1782872 |
| CJ within 7 on each axis | 1727073 | 1785864 |
| Target speed above 10 | 1727154 | 1785945 |
| Read velocity | 1727171 | 1785962 |
| Lateral speed divided by forward speed above 2.2 | 1727365 | 1786156 |
| Apply temporary action 6 for 2 seconds | 1727382 | 1786173 |
| Driver leaves and flees after the stop | 1727535 | 1786326 |
| Play parking recording 171 | 1728883 | 1787674 |
| Activate Wheel Arch Angels (MDS1SFS) | 1729603 | 1788399 |
| Register STEAL_1 | 1730045 | 1788841 |
| Pay $5,000 and award 5 respect | 1730083, 1730091 | 1788879, 1788887 |

The [replay](../../tests/browser/steal1-pursuit.spec.ts) launches the block
directly. The test sets CJ's vehicle position, heading, approach speed and
camera, boards the vacated Uranus and stages delivery. It leaves the target,
driver, collision response, timers and mission locals under game control.
The collision must damage the target and trigger the script's own spin
threshold. The driver must be alive and out of the stopped car. The test
waits for recording 171, the JAP_MOD and WANG_C messages, a closed HBGDSFS
door, returned control and a single payout and progress increment. It then
uses the Angel Pine save disc and reloads the page.

Three recorded runs finished the 48-second opening. They reached ratios of
2.415, 2.611 and 2.491. The first used a free-roam start. The other two
started from a locked Angel Pine checkpoint and verified the reward and
access on reload. The last also removed the garage table from a copy of
the slot and checked migration. This leaves the normal Wang Cars mission
entry, manual driving and on-device Android behavior to verify.

## Save and restore

The PC reference is gta-reversed at `7beed6d04d`. Addresses here are hex.

| Routine | PC | Android arm64 |
| --- | ---: | ---: |
| CSaveGarage::CopyGarageIntoSaveGarage | 5D3020 | 569AF0 |
| CSaveGarage::CopyGarageOutOfSaveGarage | 5D30C0 | 569BC0 |
| CGarages::Save | 5D3160 | 569C94 |
| CGarages::Load | 5D3270 | 56A060 |

The [checkpoint code](../../src/simulation/garageCheckpoint.ts) saves mutable
garage state in map order. It checks every row and the name sequence before
applying changes. Static geometry comes from the loaded map. The browser
clock restarts, so a pending door timer stores the remaining delay. A
target vehicle handle cannot survive a pool reset. Android clears this
pointer at 569C6C. Hideouts save closed, and stored vehicles leave the
live world only once the slot write succeeds.

Older short saves replay INTRO's six locks at 283927–283982 (Android
352058–352131), followed by the relevant story unlocks. Older full saves
can recover shop and property access from story globals and matching
map markers. The marker generation and sprite must both match. A reused
slot cannot confer ownership. When an old slot has an explicit property
record, reapply its garage access after the story locks, even without a
marker. Otherwise the INTRO lock overrides a purchased Verdant Meadows
hangar. An old save cannot recover discarded
temporary respray flags or mission progress it never recorded.

The [garage tests](../../tests/garage-checkpoint.test.ts) check timers,
one-shot flags, invalid rows, map changes and reused marker slots.
The [browser tests](../../tests/browser/angel-pine-checkpoint.spec.ts)
run the CESAFE1 purchase effects from BUYPRO1 at 3077297–3077353, then
reload both slot formats. The purchase fixture omits the purchase menu
and payment.

A separate door test places a Uranus at the east side of Wheel Arch
Angels using the same model and position on both visits. It executes
STEAL1's unlock at 1729603–1729647 between visits and uses a real save
disc. The first visit must leave the shutter fully closed. After reload
it must open completely. The south edge borders the building interior.
For a street approach use x=-2711.36, y=217.4, five metres east of the box.

The [Verdant Meadows test](../../tests/browser/safehouse-save-flow.spec.ts)
stages the prerequisites and launches DESERT4. It checks both CN2GAR2
and DHANGAR after the $80,000 purchase, on the first reload and after
using the underground save disc. The migration test also reloads old
short and full slots with the property record and no garage table.
