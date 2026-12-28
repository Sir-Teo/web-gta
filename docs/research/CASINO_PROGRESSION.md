# From the chip factory to The Meat Business

Entering Caligula’s after Intensive Care could stop the campaign before
Rosenberg's next mission began. The ranch checkpoint held 37 distinct
scripts. Inside, the runtime ran out of all 96 slots. The last 53 starts
hadn't even executed their first instruction. Two sampled owners were a
KB_BANDIT_U nearly 30 units away and a CJ_SLOT_BANK about 46 units away.
Directly launching mission 90 bypassed that room.

## Why so many scripts started

The PC [population manager](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Population.cpp#L487-L522)
visits [32 batches](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/population.h#L89-L89).
An ordinary [visible placement in the current area](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Population.cpp#L339-L352)
can become an object within 80 units. A [resident object script](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/ScriptsForBrains.cpp#L152-L205)
can get its initial start even outside the smaller activation radius.
The distance test for waiting objects is strictly three-dimensional.
The [PC limit](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/TheScripts.h#L311-L314)
is 96 scripts.

In the supplied 2.11.311 APK, arm64 ManagePopulation masks the frame
with 31 at 0x5bf7ec and shifts the placement bounds by five at 0x5bf8a8
and 0x5bf8ac. ManageDummy starts at 0x5c1648. The loaded path branches to
StartNewStreamedScriptBrain at 0x437cec. The waiting pass compares the
3D distance at 0x4385ac.

The browser scans a whole map window every half second and loads an
available script synchronously. That allowed one machine to load the file
and every subsequent machine in the same scan to start it at once.
The browser now schedules those initial out-of-range starts over up to
32 simulation ticks. In-range interactions keep priority. Removed objects
are discarded before the next batch. This approximates native scheduling
using the browser's placement list. It does not reproduce native pool order.

The [regression](../../tests/script-object-brain-batches.test.ts) reserves
37 story slots and supplies 65 placements. It checks immediate use,
eventual service and departure, simulating distant scripts ending. The
[connected browser test](../../tests/browser/casino6-escort.spec.ts) runs
the original casino scripts from the saved campaign.

## Script comparison

Offsets are absolute decimal bytes in the decoded PC and APK scripts.

| Event | PC | APK |
| --- | --- | --- |
| Chip factory pass and rewards | 2124631–2124669 | 2176374–2176412 |
| Don Peyote pass and respect | 2171311–2171344 | 2223072–2223105 |
| MOB_VEG selects call 47 | 185612–185737 | 197496–197621 |
| Intensive Care hospital conversation starts | 2173303 | 2225057 |
| Intensive Care damage handling | 2177879–2178015 | 2229674–2229771 |
| Intensive Care pass and rewards | 2184537–2184579 | 2236293–2236335 |
| Start The Meat Business | 72477 | 79688 |
| Freezer switch, open and close | 2208598, 2209311 · pad 15 | 2260394, 2261105 · widget 69 |
| Pass, rewards, DOC script and Four Dragons contact | 2216186–2216305 | 2267940–2268059 |
| Fish in a Barrel removes the marker, advances and sets stat 306 | 2125360–2125395 | 2177103–2177138 |
| Call 48 and the next Caligula’s marker | 185775–185900 | 197659–197784 |

[Don Peyote](../../tests/browser/casino4-factory.spec.ts) starts at the
exterior contact. At stage four the marker disappears until call 47.
The test uses a touch on the view after keyboard input so that the mobile
controls return. Both an uninterrupted answer and a ranch reload before
the call lead to the MAFCAS interior marker. [Intensive Care](../../tests/browser/casino5-ambulances.spec.ts)
uses the saved Uzi against the decoys and moving ambulance. Vehicle
placement, aiming and pursuit distance are assisted. The escort replay
stages enemy deaths and travel. The script controls Rosenberg, the fires
and door logic. The browser maps the PC button to Enter on touch.

### Intensive Care hospital dialogue

Only the PC script wraps the hospital conversation and return to the car in
`0707` and `0701` at 2173296 and 2173523. The Android block starts the dialogue
directly. The [touch rule](../../src/engine/androidMissionOrders.ts) passes a
zero skip label at the original web instruction. This leaves the opening
movie skippable and preserves the desktop shortcut.

In a mobile Chromium replay the old Skip button jumped from the first
line to the fallback that put CJ back behind the wheel. With the change,
all seven lines played, CJ reboarded the same car and the three ambulance
crews drove away. The script still runs its final positioning commands.
The [connected replay](../../tests/browser/casino5-ambulances.spec.ts)
checks the button during the dialogue and the vehicle handoff afterward.

### The Meat Business escort

With the first guards down early, the phase 2 route sends Rosenberg to
(946.19568, 2112.37158). Phase 4 then tests a box centred on a different
point, (945.13092, 2112.71094), with a half-width of 1.5 m. Both scripts
use this box at mission-relative offsets +16811 on PC and +16815 on Android.
Two assisted saves stalled with Rosenberg at X 946.63147. He was within the
walk's 0.5 m tolerance but 0.55 mm outside the box. The script never issued
another walk, so the fires stayed lit.

The route normally blends into idle over 125 ms. Sequences that can use a
vehicle dispatch individual orders through the mission runner. Two changes
of order each discarded the last 108 ms of movement, first on a turn and
then on a crouch. The runner now preserves the remaining stride through
stance toggles and turns within the same sequence. New commands and timed
ducks still cancel it. The walk radius and both arrival checks are unchanged.

The [escort replay](../../tests/browser/casino6-escort.spec.ts) stages the
approach and enemy deaths. Rosenberg follows the mission route, puts out
the six fires and passes through the freezer after CJ uses the switch.

### Fish in a Barrel

[Fish in a Barrel](../../tests/browser/casino7-partners.spec.ts) runs as
block 87 after block 90. The signing plays through in area 11. Call 48
returns the marker to Caligula’s. The ranch reload retained 72 passes,
71 progress, $185,492 and 649 mission respect. The last mission advances
progress without paying cash or adding respect.
