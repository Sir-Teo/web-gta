# Ryder and the first meal

[Later checks](food-menus.md) follow the meal through the exit, the return drive, a checkpoint and the next contact.

December 15, 2026 · [Audit index](README.md) · [Before and after measurements](counter-rechecks.json) · [Original report](opening.md#ryder--intro2)

## O10 and A06 · Paid for the meal and lost control

**Reproduced with no movement keys held.** A pedestrian walking past the player could move the player several metres while the restaurant menu owned the controls. In free roam the shop could give control back elsewhere. In Ryder the mission continued waiting at the counter. That distinction explains why a purchase alone is a weak test of mission progression.

The shop script computes the counter position from the clerk at byte 1381. It takes control, starts a minigame and places the player at that position at 2052–2063. After the meal and menu exit, global 88 reaches 3. INTRO2 also requires the player to be stopped on foot within one unit on each horizontal axis and three vertically. In two failing runs the main mission stayed at relative instruction 6774. Both captures were stopped manually after confirming the wait.

| Assisted run | Maximum horizontal displacement during the gate | Result |
|---|---:|---|
| Before, initial replay | 0.00 | Passed |
| Before, repeat | 10.38 | Still waiting 37.17 game seconds after payment |
| Before, with nearby bodies recorded | 5.48 | Still waiting 13.37 game seconds after payment |
| After, $350 | 0.00 | Passed with $298 |
| After, $51 | 0.00 | Passed with $1 |

All three baseline attempts started at $350. Both verification runs finished with control outside, a pass, three additional respect points, stage 2 and the Sweet contact. Each replay starts mission 12 directly with staged progress. The existing sweep drives, moves the player toward markers and operates the shop menus. It can help the player reach a counter. While control is disabled the monitor verifies the position, requested movement, script state, payment and nearby contacts. The displacement window ends when the mission passes the position check. Later movement in the scene is intentional.

### Why the player moved

In the second capture, two consecutive physics steps requested zero horizontal velocity, reported zero horizontal animation and collision impulse, and still applied about 1.7 cm of lateral motion each. The next capture recorded a moving kinematic body about 0.66 units from the player. A separate visit identified a civilian, distinct from the clerk, walking alongside the player. The [Rapier controller](https://github.com/dimforge/rapier/blob/master/src/control/character_controller.rs) can incorporate another kinematic body's velocity while computing a grounded step. The [isolated test](../../../tests/character-movement.test.ts#L226) reproduced 0.483 units of drift in half a second.

The [game loop](../../../src/main.ts#L5841) passes the existing set of pedestrian bodies to the [player movement query](../../../src/simulation/Simulation.ts#L735-L744) while the pad is disabled in a minigame. Only the grounded, stationary sweep excludes those bodies. Walkers still query the player. Floors, moving supports, scripted walks, impulses and jumps retain their collision handling. No mission name, coordinates, timer, completion flag or forced repositioning enters the fix.

Two free-roam visits with the counter position staged showed 6.90 and 6.42 units of drift before the change. All four staged repeats held the player at the counter and returned control at $298 after a $2 purchase from $300. One repeat sampled a walker 0.62 units away. The other three measured 0.91 units at closest approach. These are sampled distances, so they do not establish four independent collisions.

Two more visits used keyboard input from the interior entrance. Both meals cost $2 and returned control, with final offsets of 0.095 and less than 0.001 units. A separate slow diagonal walk met a chair at about (372.5, −122.6) before the menu opened. The collision sample identified the chair. That approach failure is distinct from losing control after a purchase.

## A07 · Valid low-cash passes reported as failures

The recorded $51 visit above used the original PC shop amounts. The sweep had missed the separate meal allowance and expected negative cash. Both [the sweep](../../../tests/browser/missionBot.ts#L1-L5) and [boundary tests](../../../tests/mission-sweep-balance.test.ts) now follow the two Android balance checks.

### Android tutorial allowances

The 2.11.311 BARB script at +3134 and +3149 adds $150 when cash is below $150 and the first haircut is still available. JFUD at +1751 and +1765 checks cash again after the haircut and adds $10 below $10 during the tutorial. Each award is added in full. Both retain the original story gates. The [streamed script adapter](../../../src/engine/androidMissionOrders.ts) recognizes the two published scripts by size and fingerprint and changes the comparison and award operands. [Tests](../../../tests/android-junk-food.test.ts) also exercise inactive flags and unrelated script revisions. Item prices and spending stats are unchanged.

| Starting cash | $0 | $49 | $50 | $51 | $52 | $149 | $150 | $350 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| After a $50 haircut and $2 meal | $98 | $147 | $148 | $149 | $150 | $247 | $98 | $298 |

The [Chromium shop checks](../../../tests/browser/shop-aid.spec.ts) stage the tutorial gates in a fresh campaign and verify the actual order of the checkpoint, award and purchase. At Reece's, $149 is saved before the grant, so Resume returns to the menu with $299. An Afro costs $150. At Cluckin’ Bell, $9 becomes $19 before the checkpoint and stays $19 on Resume. The $2 meal leaves $17. Starting with $10 leaves $8 after the meal.

## Reproduction

Serve the workspace with the game data available. Each command opens a fresh browser profile and writes its own timeline under `artifacts/gameplay-audit`. Traffic and pedestrians vary. A passing visit may have no pedestrian contact.

~~~sh
node scripts/research/ryder-walk.mjs 5331 recheck
SWEEP_CASH=51 node scripts/research/ryder-walk.mjs 5331 recheck51
node scripts/research/shop-walk.mjs 5331 still counter
node scripts/research/shop-walk.mjs 5331 run keyboard
node node_modules/.bin/vitest run tests/character-movement.test.ts tests/mission-sweep-balance.test.ts
~~~
