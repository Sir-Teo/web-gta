# San Fierro street pickups and campaign saves

The [Doherty replay](DOHERTY.md#connected-replay) ends at the garage
with 39 passes. Its next mission tests the difference between two stars
and one. A single police bribe must remove exactly one star.

## Street pickup repairs

At the Los Santos bribe at (2296, −1696, 14), one visit took the player
from two stars to zero and counted two bribes. The static scan and the
running INITIAL script had created separate pickups for one location.
A one-star test concealed the duplicate because the second copy had
nothing left to remove. The [browser regression](../../tests/browser/script-pickups.spec.ts)
now checks a two-star approach at that location, one stat increment
and one report for the live handle.

[WorldPickups](../../src/simulation/WorldPickups.ts) links the script handle
to an existing street placement when the model, category, pickup type and
position match. A late handle keeps any running cooldown. Temporary drops
keep their own slots. PC initialization contains 351 slow street locations
in the bundled data, including 256 weapons, 46 armour pickups and 49
police bribes. All 49 bribe types and coordinates match in the supplied
Android package.

| Type | Previous delay | Corrected delay |
|---|---:|---:|
| 2, regular street | 30 s | 30 s |
| 15, police bribe | 30 s | 300 s |
| 15, other | 36 s | 360 s |

The delay must have expired and the player must be **more than ten
horizontal units** away. Changing floors at the same coordinates used
to be enough. The [timing tests](../../tests/pickup-collect.test.ts)
cover the exact deadline, a vertical separation, a 6–8–10 triangle,
a late handle, a six-hour save time advance and a second collection.
The [rendered pickup test](../../tests/browser/pickups.spec.ts) checks
the brief interval when the bribe has returned but the gun and armour
are still unavailable.

### How the references differ

* The [matching PC timer](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L807-L818)
  uses 30,000, 300,000 and 360,000 milliseconds. Its [distance test](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L948-L964)
  compares squared X/Y distance with 100. The [reward](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L1684-L1690)
  subtracts one star and increments the bribe count. The [clock advance](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gamelogic.cpp#L908-L915)
  moves [pickup timers](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L1718-L1732)
  by one second per game minute.
* The other [PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pickup.cpp#L480-L490)
  has 30,000 and 36,000 for the slow case and uses [3D distance](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pickup.cpp#L229-L240).
  Those values explain the previous web behavior.
* The supplied modified Android 2.11.311 ARM64 code corroborates the
  matching source. At 0x404C14–0x404C74, the type 2 branch adds 0x7530.
  Type 15 selects 0x493E0 or 0x57E40 using MI_PICKUP_BRIBE at 0x838EC8.
  At 0x40388C–0x403900 the disabled pickup compares just the first two
  coordinate components with a squared threshold of 100.
  These are static checks.

## The garage route

The two contacts initially share a marker. Garage stage 1 and crash stage
0 select [555 We Tip](555_WE_TIP.md). Finishing that job increments crash
stage, so returning to the marker starts [Deconstruction](DECONSTRUCTION.md).
The next table lists decimal byte offsets in the PC and Android scripts.

| Event | PC | Android |
|---|---:|---:|
| Two-star regression bribe | 251493 | 319610 |
| Bribe near the San Fierro hotel | 251829 | 319946 |
| Launch block 51 | 67999 | 75210 |
| Check wanted level | 1403869 | 1462408 |
| Warn outside, VAL_B3 | 1406257 | 1464796 |
| Fail inside, VAL_B4 | 1406378 | 1464917 |
| Set wanted multiplier to −1 | 1406628 | 1465167 |
| Increment crash stage | 1421444 | 1480065 |
| Register SCRA_1 | 1421458 | 1480079 |
| Launch block 50 | 67812 | 75023 |
| Register GAR_2 | 1402968 | 1461483 |
| Start SYND | 1402979 | 1461494 |
| Set stat 324 | 1403013 | 1461528 |
| Select call 29 | 183470 | 195361 |
| Start BUY2 | 183541 | 195432 |
| Select call 31 | 183785 | 195676 |
| Start TRACE | 183856 | 195747 |
| Start BSCHOO | 183887 | 195778 |
| Start BIKES | 183923 | 195814 |
| Launch block 58 | 68767 | 75978 |

The [valet replay](../../tests/browser/scrash3-valet.spec.ts) supplies a
wanted star outside the hotel and visits the nearby street bribe.
The saved shotgun supplies the shot. The original mission handles the valet,
uniform, car arrival, timed garage visit, parking and arrest. A second run
damages a door to exercise the repair trip. An independent failure test
enters the underground car park still wanted, observes VAL_B4 and M_FAIL,
checks the unearned rewards remain unset and restarts at the same contact
after collecting the bribe.

The [construction replay](../../tests/browser/decon-demolition.spec.ts)
checks all six damaged cabins and the falling load before the mixer
pours. The filled pit survives the disc save and reload. The saved
building replacement is row 420 of sfse.ipl, from hubhole1_sfse to
hubhole4_sfse. The new contact uses sprite 43.

Both tests use browser touch mode with keyboard input, assisted aim,
travel and vehicle positioning. They skip the opening cutscenes.
The construction test stages the same settled object for a second
physical push when needed. A continuous push through the pipes, ordinary
driving and physical phone behavior remain unverified.

## Interrupted phone call

The [phone replay](../../tests/browser/san-fierro-calls.spec.ts) waits for
the mobile Action button. It answers Zero's call 29 and reloads during
the conversation while the dialogue index is 1. The saved flag is still
clear, so Zero rings again. After this call finishes, BUY2 runs once
and the property marker is sprite 47. No purchase was made. Call 30
requires the property flag, so the next call is 31. It creates one
TRACE, one BSCHOO and one BIKES thread and three school markers using
sprite 36. Saving and reloading preserves those markers and the contact
at the garage opens Photo Opportunity. The [rooftop camera replay](PHOTO_OPPORTUNITY.md)
continues from this disc save through all four subjects and the next reload.

| Saved milestone | Passes | Progress | Money |
|---|---:|---:|---:|
| Wear Flowers in Your Hair | 39 | 37 | $23,592 |
| 555 We Tip | 40 | 38 | $23,592 |
| Deconstruction | 41 | 39 | $23,592 |
| Calls 29 and 31 | 41 | 39 | $23,592 |

A browser reload restores the last disc save. This covers an interrupted
conversation followed by a retry. Android suspension, saving during
a mission and retrying on a physical phone remain separate checks.

## Connected replay

Use the same shell as the [Doherty commands](DOHERTY.md#connected-replay)
and the [countryside helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save).
The first command runs both the pass and the wanted-level failure.
The optional final command adds damage to the return drive.

```sh
SWEEP_VALET_FROM="$(countryside_slot garage garage)" replay_countryside valet scrash3-valet
SWEEP_DECON_FROM="$(countryside_slot valet valet)" replay_countryside site decon-demolition
SWEEP_FIERRO_FROM="$(countryside_slot site site)" replay_countryside calls san-fierro-calls
SWEEP_VALET_FROM="$(countryside_slot garage garage)" SWEEP_VERIFY_SCRASH3=repair replay_countryside repair scrash3-valet
```

Run the pickup checks separately with the following commands.

```sh
npx vitest run tests/pickup-collect.test.ts tests/pickup-slices.test.ts tests/property.test.ts
npx playwright test tests/browser/pickups.spec.ts tests/browser/script-pickups.spec.ts tests/browser/pickups-busy.spec.ts --workers=1
```
