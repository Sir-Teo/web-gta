# Jizzy, mission clocks and rescue counters

## Two visits to the same mission

After [Photo Opportunity](PHOTO_OPPORTUNITY.md), visiting the Doherty
garage launches block 59 at stage one. The first cutscene is SYND_2A.
The script moves the contact to the club and sets the visit flag. It
leaves the previous pass key, money and respect intact. Saving here
and reopening the game must keep the new marker. A direct launch of
block 59 twice would miss a broken marker or a lost visit flag.

The [browser replay](../../tests/browser/jizzy-club.spec.ts) checks
that the club uses sprite 23, that the garage contact is gone and that
the save reloads with 42 passes, 40 progress points, 194 respect and
$23,592. Visiting the club starts the same block with SYND_2B.
Only the second visit can award SYND_2.

The table gives decimal byte offsets within the PC and supplied Android
2.11.311 scripts. PC global 2180 holds the stage. Android uses 2176.

| Event | PC | Android |
|---|---:|---:|
| Launch at the garage | 68819 | 76030 |
| Load the introduction | 1570246 | 1629078 |
| Add the club contact | 1598552 | 1657377 |
| Move to stage two | 1598569 | 1657394 |
| Print SYN2_60 | 1598583 | 1657408 |
| Launch at the club | 69357 | 76568 |
| Load the second scene | 1570534 | 1629366 |
| Give the Broadway 3,000 health | 1570961 | 1629793 |
| Ensure 250 rounds for a drive-by | 1572926 | 1631754 |
| Set the countdown to 120,000 ms | 1575908 | 1634732 |
| Display the clock | 1575961 | 1634785 |
| Fail on timeout with SYN_F_6 | 1577808 | 1636645 |
| Set the rescue subject's health to 120 | 1581545 | 1640378 |
| Display the first health bar | 1581670 | 1640503 |
| Clear the health bar | 1583017 | 1641850 |
| Give the rescued driver a wander task | 1583277 | 1642110 |
| Start the death task at one health | 1584946 | 1643775 |
| Fail the rescue with SYN_F_5 | 1596140 | 1654965 |
| Give the limousine 1,850 health | 1589788 | 1648617 |
| Give its driver the two wander orders | 1590447, 1590868 | 1649276, 1649697 |
| Assign rear escort mission 31 | 1591783 | 1650612 |
| Advance to stage three | 1598606 | 1657431 |
| Register SYND_2 | 1598613 | 1657438 |
| Award $3,000 and 20 respect | 1598643, 1598651 | 1657468, 1657476 |
| Set stat 313 and add one progress point | 1598659, 1598666 | 1657484, 1657491 |
| Next launch at the club, block 65 | 69409 | 76620 |

The [PC implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script7.cpp#L1099-L1119)
and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/PlayerCommands.cpp#L313-L332)
check the SMG slot while CJ is in a vehicle. An empty slot gets a
Micro Uzi. An existing weapon only needs topping up below the minimum.
The starting save had no SMG. The Broadway ride gave CJ 250 rounds.
The [existing speed adjustments](../../src/engine/androidMissionOrders.ts)
use the mobile wander speeds for these NPCs. The rescued driver uses
30 instead of 40. Both limousine orders use 42 instead of 50.
[Mission 31](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Enums/eCarMission.h#L39-L42)
puts the escort behind the limousine.

## Keeping CJ’s ammunition through the Broadway scenes

The web script stores CJ’s weapon in local 286 at 1596450. The Android script uses local 294 at 1655275. Both attach him to the car unarmed, then request his previous weapon and detach him without a wait.

| Mission 59 instruction | Web | Android |
| --- | ---: | ---: |
| ATTACH_CHAR_TO_CAR | 1597134 | 1655959 |
| SET_CURRENT_CHAR_WEAPON | 1598393 | 1657218 |
| DETACH_CHAR_FROM_CAR | 1598451 | 1657276 |
| WARP_CHAR_INTO_CAR | 1598461 | 1657286 |

In the supplied ARM64 binary, 01B9 writes the chosen slot at 0x41847c–a0 or 0x418528–40. The active slot remains available to `CPed::DettachPedFromEntity` at 0x5912b0–fc. Detaching empties that slot, restores the saved weapon and restores its ammunition. `SetCurrentWeapon` at 0x58dd1c–28 writes both the active and chosen slots.

Switching immediately on 01B9 made the browser empty the SMG during the first transition and the shotgun during the second. The [attached player test](../../tests/browser/script-player-attached.spec.ts) reproduced both losses with 250 rounds and six shells. The [player controller](../../src/main.ts) now holds the requested choice on the attachment until the next control update. A detach or replacement before that update discards the choice. If the player stays attached, the switch goes ahead.

[Object attachment tests](../../tests/browser/attached-weapon-choice.spec.ts) also cover the interrupted dunk in BBALL and the three same-tick weapon handoffs in SHRANGE. The shooting range empties the departing weapon and preserves the next grant through reattachment.

## Why the touch countdown was blank beside the digits

The PC [timer command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script2.cpp#L104-L119)
passes a null label. Seven clock instructions in the PC mission
blocks use this form. All seven Android counterparts supply BB_19.
Both English text tables resolve that key to “Time”. The
[touch HUD](../../src/main.ts) now looks up that key for an unlabelled
clock. Explicit labels and the desktop display are unchanged.

| Block | PC clock offsets | Android clock offsets |
|---|---|---|
| 50, Deconstruction | 1396090 | 1454596 |
| 59, Jizzy | 1575961 | 1634785 |
| 71, driving school | 1841227, 1841287, 1841333 | 1899329, 1899398, 1899453 |
| 120, bike school | 2869579 | 2913757 |
| 128, BLOOD | 2994730 | 3037968 |

The mission blocks contain 70 clock instructions on PC and 71 on
Android. The extra instruction is the [valet reset](555_WE_TIP.md).
One driving school timer counts up. The remaining six clocks above
count down. The touch fallback changes no script bytes or deadlines.
The [short phone check](../../tests/browser/touch-menu.spec.ts) starts
with an unlabelled two-minute countdown and checks the label, remaining
time and clearance from the controls.

## Counter cleanup

Each build uses 36 number displays and 50 bars. All 86 have matching
command, type, slot and label in mission order. The [script handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script7.cpp#L546-L555)
subtracts one from the slot. The first bar is stored at index zero.
[AddCounter and ClearCounter](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/OnscreenTimer.cpp#L72-L119)
preserve an occupied slot and clear by variable. Android arm64
AddCounter at 0x3f8d3c uses a 0x44-byte stride and refuses an occupied
slot at 0x3f8d58. The mobile widget reads the enabled flag at 0x365e78
and branches on bar type at 0x365ecc.

The mission normally clears the bar itself. A script error can bypass
this cleanup. Previously, the web runtime released the failed script's
clock and left its counter displayed, blocking the next job from using
that slot. [Interruption handling](../../src/engine/ScmOnscreenTimer.ts)
now frees only the failed owner's rows. Ordinary CLEAR_ONSCREEN_COUNTER
still clears every row using the variable. The [unit test](../../tests/scm-onscreen-timer.test.ts)
covers two owners sharing a variable, an occupied slot and slot reuse.
The [browser test](../../tests/browser/mission-interruption.spec.ts)
checks ownership during two successive script errors.

## Connected replay

Use the [connected save helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save)
and the disc save from [Photo Opportunity](PHOTO_OPPORTUNITY.md#connected-replay).
Each output directory is distinct so Playwright preserves its input.

```sh
SWEEP_JIZZY_FROM="$(countryside_slot photo photo)" replay_countryside intro jizzy-club
SWEEP_CLUB_FROM="$(countryside_slot intro club)" replay_countryside convoy jizzy-club
SWEEP_TBONE_FROM="$(countryside_slot convoy jizzy)" replay_countryside tbone jizzy-club
```

The first job checks the passenger and the Micro Uzi. The countdown
ends when CJ reaches the rival. The second job follows the health bar
until both attackers are down. The rescued driver left in the van with
117 health in the passing run. Both convoy vehicles were destroyed.
The script restored control and removed the timer and health bar.

| Save | Stage | Passes | Progress | Money | Respect |
|---|---:|---:|---:|---:|---:|
| Photo Opportunity | 1 | 42 | 40 | $23,592 | 194 |
| Club unlocked | 2 | 42 | 40 | $23,592 | 194 |
| Jizzy | 3 | 43 | 41 | $26,592 | 214 |

The latest save has stat 313 set, five photographs, one SYND contact
thread and no active SYN2. The next club visit launches DRIV2,
T-Bone Mendez. The third command stops at that entry. Continue from the convoy save
with the [package and rescue replays](T_BONE_MENDEZ.md#connected-replay).

### Failure paths

```sh
SWEEP_CLUB_FROM="$(countryside_slot intro club)" SWEEP_CLUB_FAIL=timer replay_countryside timeout jizzy-club
SWEEP_CLUB_FROM="$(countryside_slot intro club)" SWEEP_CLUB_FAIL=rescue replay_countryside rescue jizzy-club
```

The first test waits for the two-minute clock to reach zero. The second
stays away until the rescue subject's counter falls to one and the
script issues TASK_DIE. Both paths return control with the previous
pass, money and progress intact. Both restart at the club without
another garage introduction.

### Coverage limits

The tests use the campaign disc and markers, skip cutscenes and
assist travel, vehicle transfers, positioning and aiming. The first
boarding uses keyboard input. The final attack uses touch Aim and
the game weapon system with supplied aim points. The run spent 11
of the saved 12 shotgun rounds and 11 of 25 rockets. No mission
state, rewards, weapon stock or health values were injected.
Unassisted driving, alternate weapons, the physical phone UI and
suspending the game during a timed objective remain unverified.
