# Puncture Wounds

PC mission 70 and the modified Android 2.11.311 package both run
STEAL5. A previous recording ended on the stinger prompt. The browser
can complete the mission with the current input mapping and car logic.

| Check | PC offset | Android offset |
| --- | ---: | ---: |
| Set the daily income and cap in INITIAL | 200540 | 268664 |
| Give CJ three strips | 1800777 | 1859267 |
| Load STEAL_5 | 1801019 | 1859509 |
| Enable deployment after the tutorial | 1801987 | 1860475 |
| Check the five-second timer and button 17 | 1806052, 1806089 | 1864544, 1864581 |
| Create the strip and decrement the counter | 1806168, 1806214 | 1864664, 1864710 |
| Test the driver in the angled rectangle | 1806596 | 1865092 |
| Burst target tyres 2, 0, 1 and 3 | 1806645–1806720 | 1865141–1865216 |
| Check tyre 2 and ask the driver to leave | 1802193, 1802240 | 1860681, 1860728 |
| Seat CJ in the same car and repair all tyres | 1803183–1803219 | 1861671–1861707 |
| Check the delivery coordinates | 1803576 | 1862068 |
| Open HBGDSFS and drive in | 1803890, 1803950 | 1862382, 1862442 |
| Return to area 0 and close the garage | 1804186, 1804324 | 1862678, 1862816 |
| Create the dealership revenue pickup | 1804368 | 1862860 |
| Award $5,000, five mission respect and STEAL_5 | 1805765–1805786 | 1864257–1864278 |

## How the strip works

The script first checks the tutorial timer against 14,000 ms. After the
prompt enables input, the deployment routine checks a separate 5,000 ms
timer and the remaining count. The [pad mapping](../../src/input/nativePadState.ts)
routes left Control to vehicle fire, which sets button 17. The strip spawns
three metres behind CJ's car. The script builds a five-by-one-metre
rectangle from the strip's orientation and checks the other driver's
position. The [PC command](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/CharacterCommands.cpp#L1211-L1217)
also uses the character's position for the 2D test. A successful crossing
triggers four explicit tyre commands. The subsequent mission condition
checks only tyre 2. Checking all four in the replay catches partial damage
or repair that the mission could otherwise accept.

## Reproduction and limits

The [Playwright scenario](../../tests/browser/steal5-stingers.spec.ts)
launches directly with city access and plays the opening scene. It assists
CJ into the chase car, positions that car ahead of the target, uses left
Control to deploy and F to exit, and assists CJ on foot and on the return
trip to the garage. The target drives the script route. The test never
sets the target's tyres, the driver's tasks, mission locals, timers or
the stinger counter. It does not use the script's keyboard debug branches.

The test checks the driver fleeing, the repaired target under CJ's
control, the garage transition and the dealership revenue terms. The
$8,000 daily rate and cap are separate from the immediate mission
payment. A later collection, save and reload, an unaided pursuit, all
strips exhausted and live Android controls remain outside this replay.
