# Casino machines

The offsets below refer to the supplied `VIDPOK` and `SLOT_MACHINE`
entries in `script.img`. The second script names its running thread
`BANDIT`. The [setup](../../tests/browser/casinoMachine.ts) ends the
intro, unlocks the city, supplies cash and moves CJ to the TRICAS entrance,
then one metre in front of the nearest machine. The script checks the
interaction point. The tests use the regular entry control.

```sh
npx vitest run tests/touch-poker.test.ts
npx playwright test tests/browser/{video-poker-quick-resume,slot-pause}.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/{video-poker-quick-resume,slot-pause}.spec.ts --workers=1 --retries=0
```

## Video poker

The previous touch layout covered the cards with arrows and gave the
player no way to select the highlighted key or leave the machine. The
[controls](../../src/input/TouchPoker.ts) now map a tap on a card, its
Hold strip or either console key to pad input. The script still moves
the cursor, chooses the stake, deals and evaluates the hand.

| Script location | Action |
| --- | --- |
| +4798 and +5072 | The cursor at 35376 toggles between Add Coin and Deal. Wait for the direction and Cross latches at 35484 and 35476 to clear before repeating each action. |
| +5273 and +5676 | Credits at 35304 cycle from one through five. Deal charges the stake at 35488. |
| +6503 and +6938 | The five cards wrap horizontally. Down selects Deal. Each Hold changes one of the five flags at 35328. |
| +11943 through +12140 | Continue or the four-second timer settles the result. A win adds the gross payout to cash and records the net gain in stats 37 and 38. A loss updates stat 39. |
| +12183 | Triangle requests exit while a hand or betting screen is active. |

The [phone replay](../../tests/browser/video-poker-quick-resume.spec.ts)
starts with $100,000. It pins the denomination sample at +309 to select
the $10,000 coin and supplies two deck orders at shuffle. Dragging off Deal
cancels the press. Cycling the stake leaves the wallet unchanged. The
player buys five coins, toggles the fifth card twice, holds the other four
and draws one ace for a royal flush. Continue collects $40,000,000, leaving
$40,050,000. The second hand costs $10,000 and replaces all five cards.
The timer settles the loss. Exit restores the on-foot controls.

At 844 × 390 and 568 × 320 the hit areas follow the original sprites.
The cash line inherits centring at +33677 and asks for right alignment at
+27171. The renderer uses the right anchor at x = 565 for VP16 and VP18.
The test measures both ends of the eight-digit balance on the script
canvas and checks clearance from Continue on the smaller screen.

## Slot machine

The [slot replay](../../tests/browser/slot-pause.spec.ts) keeps the
random denomination and spin. Only Pause remains visible among the
touch controls during the spin. At +2549 the three final angles in
locals 7–9 select one stop each from the 18-entry strips at 13652.
A matching triple pays the symbol value times the stake. The test
checks the resulting wallet, amount wagered, gross winnings and
record win or loss. A single random spin covers only one outcome.

## Checkpoints and limits of the evidence

The keyboard replays reload and choose Resume. Video poker saves before
the wager at +1297 and +1898. Slots charge at +1153 before the silent
save at +1195. Both machines accept a fresh input after reload.
The phone runs use browser emulation. WebKit uses a mouse for the
drag-off gesture. Story unlocks, physical devices, manual play and
matched PC 1.0 captures remain open.

## Inside Track

```sh
npx playwright test tests/browser/{betting-pause,script-sprites-otb}.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/betting-pause.spec.ts --workers=1 --retries=0
```

Inside Track runs as mission 7 in `main.scm`. It has no casino minigame
owner. The [touch controls](../../src/input/TouchBetting.ts) follow the
active OTB mission thread. The old generic prompts gave the horse list
two sets of arrows but no Select button. The status display also obscured
the machine’s balance. While the machine is open, Pause stays available
and the rows and keys drawn by the script receive taps.

* At +4323 and +4514 Up and Down move through locals 65–69. A tap
  moves to that horse and sends Cross at +4698.
* At +6040 Cross adds the selected amount or clears the wager. The
  script checks affordability at +6315. The eight keys occupy four
  rows, with navigation at +13636 through +14472. Local 86 remembers
  which column the player used to reach Place Bet. Releasing Cross
  clears the pressed state before the next selection.
* Back at +5649 returns the stake at +5987. Exit at +5018 leaves the
  console. The machine script `OTB_MSC` moves the player to the
  two-metre offset at +382, one metre back from the interaction point.
* Place Bet starts the race at +6146. No direction or stake inputs
  carry into the race. Continue appears when local 579 changes at
  +13142. The script records the wager on Continue and returns the
  stake plus profit only for a winning ticket.

The [phone replay](../../tests/browser/betting-pause.spec.ts) stages
travel through GENOTB with $5,000 and positions CJ at the terminal.
It selects the fifth horse, adds two amounts, tries an unaffordable
$10,000, clears the bet, then gets the full $5,000 back on Back.
After Exit the fixture moves CJ to the console again. It changes to
568 × 320, chooses the third horse and places $255. Horse names, odds,
race timing and finish order come from the script. The test checks
the wallet and stats against the resulting profit and checks that
the race textures unload. The separate keyboard replay verifies
the machine checkpoint before mission 7 launches.
