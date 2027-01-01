# Casino credit and collection calls

The supplied table scripts already allow a negative balance. The dealer's
maximum wager, CJ's current credit line and the amount already wagered
are separate values.

## Borrowing and Resume

The [blackjack replay](../../tests/browser/casino-credit.spec.ts) stages
travel, a staffed $100 table, an empty wallet and gambling skill 0.95.
The fixture deals two known hands. The script handles the wagers,
settlement, credit checks and stats.

1. Increase the wager to $100 and stand on 17 against 19. The wallet
   shows a red $-100. The loss still earns 0.10 skill at BLACKJ +9354
   and adds $100 to stat 35. Credit rises to $1,000.
2. Continue reserves another $100. Exit returns the uncommitted stake
   and leaves a $100 debt.
3. Rejoin and reload. The two slot 9 writes at +1701 and +5033 use the
   balance before the next bet. Resume keeps the debt, skill, wager
   total and $100 dealer cap. Rejoining reserves the $1 minimum.
4. Bet $100 and stand on 19 against 17. The $200 payout clears the debt.
   After exit the cash display reaches $0, skill is 1.15 and stat 35 is
   $200.

The [script tests](../../tests/casino-credit.test.ts) run the credit
calculations in BLACKJ +33768, WHEELO +11541 and ROULETTE +8143.
Blackjack and the wheel read floating-point stat 81. Roulette truncates
the skill and compares it against 1, 10, 100 and 999 with strict greater
than tests. It subtracts the allowance from the price of one chip.

| Credit | Minimum skill for blackjack and wheel | Minimum skill for roulette |
| ---: | ---: | ---: |
| $100 | 0 | No such tier |
| $1,000 | 1 | 2 |
| $10,000 | 10 | 11 |
| $100,000 | 100 | 101 |
| $1,000,000 | 1,000 | 1,000 |

## Collection calls

The [phone replay](../../tests/browser/casino-collectors.spec.ts) starts
the random call loop at MAIN 188242 in Las Venturas with a staged debt of
$500,001. It advances the time since the last call to bypass the one-minute
cooldown. MOB_RAN checks the city and balance at 189655 and 189673. The
balance test includes exactly $499 of debt. Other call conditions still
apply.

Tap Action for each warning. The replay checks both lines of each call
against the supplied SHRK_1 and SHRK_9 messages. After both calls, MAIN
190467 streams DEBT. The driver gains one passenger above $5,000, another
above $50,000 and a third above $500,000. The replay checks the four
riders, their weapons, vehicle model 540, pursuit order and movement.
Setting the staged balance back to zero triggers cleanup at DEBT +3621.
The game releases its mission ownership of the car and all four riders,
ends the thread and resets the first warning flag.

The replay does not cover an uninterrupted buildup of that debt, later
warning variants, combat outcomes or a matched PC recording.

```sh
npx vitest run tests/casino-credit.test.ts
npx playwright test tests/browser/{casino-credit,casino-collectors}.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/{casino-credit,casino-collectors}.spec.ts --workers=1 --retries=0
```
