# T-Bone Mendez and the package controls

The web help told touch players to tap Fire. On a motorcycle that button
sent both gunfire and the alternate fire input. On foot it only sent gunfire,
so following the hint could never grab an attached package. Both versions
of DRIV2 explicitly allow CJ to grab one on foot.

The modified Android 2.11.311 script checks widget 66. Its FARLIE2 text
names `widget_grab` in DRV3_H and DRV3_3. The web [touch controls](../../src/input/TouchControls.ts)
now offer **Grab** during the chase. It sends only the shoulder input the PC
script reads, on a bike and on foot. The Fire button keeps the gun input.
The web uses its existing row of contextual actions. The exact Android
placement and prompt duration still need a device comparison.

[Pad handling](../../src/input/nativePadState.ts) follows the PC
[button test](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L3714-L3721)
and [button order](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script5.cpp#L112-L132).
The [second implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/RunningScript.cpp#L434-L446)
also maps button 4 to LeftShoulder1. On the keyboard that is Left Ctrl
while riding and Tab on foot. On an Xbox pad the same prompts show B
and LB respectively. The button stays available between bikes
because DRIV2 keeps polling to detect release. Range, eligibility and the
one-grab-per-press rule remain in the original mission script.

## Script comparison

Decimal file offsets in the PC 1.0 script and the supplied APK follow.
The Android evidence is static.

| Operation | PC main.scm | Android mainv1.scm |
|---|---:|---:|
| Launch block 65 from stage 3 | 69409 | 76620 |
| Show the chase hint | 1695012 | 1753757 |
| Attach the package behind the rider | 1697047 | 1755792 |
| Check two units on each axis | 1697516 | 1756261 |
| Read the snatch input | 1697577 | 1756329 |
| Count a successful snatch | 1698262 | 1757037 |
| Count boarding the courier bike | 1698535 | 1757308 |
| Count touching a loose package | 1698696 | 1757469 |
| Update the button latch | 1698802 | 1757575 |
| Detach after nearby damage | 1699020 | 1757793 |
| Approach and pick up the package | 1699149, 1699243 | 1757922, 1758016 |
| Remount and reattach | 1700113, 1700472 | 1758886, 1759245 |
| Register FAR_2, pay $5,000 and add 20 respect | 1705584, 1705618, 1705626 | 1764361, 1764395, 1764403 |
| Launch Mike Toreno from stage 4 | 69461 | 76672 |

## Connected replay

Use the [save helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save)
and the [Jizzy convoy save](JIZZY.md#connected-replay). Use a fresh output
folder for each run.

```sh
SWEEP_TBONE_FROM="$(countryside_slot convoy jizzy)" DRIV2_DROP=1 replay_countryside packages driv2-packages
SWEEP_TBONE_FROM="$(countryside_slot convoy jizzy)" DRIV2_FOOT=1 replay_countryside walking driv2-packages
SWEEP_TORENO_FROM="$(countryside_slot packages tbone)" replay_countryside rescue driv3-rescue
SWEEP_OUTRIDER_FROM="$(countryside_slot rescue toreno)" replay_countryside outrider driv3-rescue
```

The [package replay](../../tests/browser/driv2-packages.spec.ts) assists travel
to the ambush, each courier and the delivery. The first variant lowers the
first courier bike’s health from 1,000 to 999 and then to 997 while CJ is
beside it. The first hit leaves the package attached. The second releases
it. The rider leaves the bike, [approaches the object](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script9.cpp#L2908-L2924),
takes it and remounts with the count still zero. The second variant assists
a dismount and remount around the first grab. Both runs count four packages
and keep all 250 Micro SMG rounds. Stealing a courier bike and beating the
rider to a loose package remain separate routes to test.

The replay waits for the stunt script to finish measuring before moving
CJ to the delivery. HJ can sample ten ticks after takeoff, including ticks
on the ground. An early test moved CJ during that window and earned an
extra $489. The mission reward and stunt calculation are unchanged.

| Reloaded save | Passes | Progress | Mission respect | Cash | Syndicate stage |
|---|---:|---:|---:|---:|---:|
| Jizzy | 43 | 41 | 214 | $26,592 | 3 |
| T-Bone Mendez | 44 | 42 | 234 | $31,592 | 4 |
| [Mike Toreno](MIKE_TORENO.md#connected-replay) | 45 | 43 | 259 | $38,492 | 5 |

Each save retained the five photographs and a single syndicate contact.
The final replay checks the start of Outrider through the phone call and
the first car objective. The [full escort](OUTRIDER.md#connected-replay)
continues from the same disc save through all four roadblocks.
