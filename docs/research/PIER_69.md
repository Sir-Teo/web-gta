# Pier 69 and Toreno’s Last Flight

These replays start from the [Ice Cold Killa save](SYND4_VALIDATION.md#connected-replay).
The browser runs PC 1.0 scripts. Android offsets refer to mainv1.scm
in the supplied modified 2.11.311 APK. They are absolute byte offsets.
Android checks were static. The runs used a mobile viewport and touch
controls with assisted travel, weapon selection and aim. The game
controlled ammunition, damage, NPCs, vehicles, timers and rewards.

## Pier 69

The [pier replay](../../tests/browser/syn5-pier.spec.ts) meets Cesar
on the roof with 32 rounds in the sniper rifle. The script gives 24
rounds only when the existing count is below 24. The check verifies
that the ammo is unchanged before firing on the six rooftop guards.
It also counts each accepted shot and verifies each grant against
the threshold. For example, spending ten rounds on the roof leaves 22.
The next check adds 24, so CJ can finish with more ammo than he started
with. The saved and reloaded balances must match.

| Action | PC | Android |
| --- | ---: | ---: |
| Start block 64 at Pier 69 | 69231 | 76442 |
| Check that CJ is near Cesar in all three axes | 1661197 | 1719952 |
| Compare ammunition to 24 | 1662833, 1665041, 1669336 | 1721588, 1723796, 1728077 |
| Order the partners to greet | 1671665 | 1730406 |
| Check CJ after T-Bone goes down | 1676593 → 99445 | 1735334 → 107258 |
| Create the two Speeders | 1678300, 1678348 | 1737041, 1737089 |
| Send Ryder to the boat and set swim speed to 2.3 | 1680255, 1680269 | 1738996, 1739010 |
| Seat Ryder in the boat | 1681329 | 1740074 |
| First two drive orders | 1686610, 1686643 | 1745355, 1745388 |
| Adjust pursuit speed to 40, 30, 20 or 10 | 1687907–1688020 | 1746652–1746765 |
| Advance the syndicate and award $15,000 and 40 respect | 1682147–1682181 | 1740892–1740926 |
| Register SYND_5 and restore the garage marker | 1682199–1682219 | 1740944–1740964 |

After the waterfront shot, the script calls MAIN to decide when it
can take control. In one replay the scope stayed up, the next scene
waited and CJ died under fire. The replay now releases aim after the
shot. A player who keeps aiming a gun can still delay that scene.

The earlier campaign-independent recording ended during the swim.
This run waits for the script to put Ryder in the first boat and for
the moving boat to change targets. In the diagnostic replay it passed
the first two waypoints and the commanded speed fell from 40 to 10 as
the gap grew. CJ fired from the pier. The second boat stayed at the
dock. A sustained boat-to-boat chase and the escape failure still need
a connected check.

## Toreno’s Last Flight

The [flight replay](../../tests/browser/syn6-rpg.spec.ts) uses the
Doherty marker at stage 8. CJ approaches the stairs and collects the
60 rockets at the helipad. The test moves CJ to clear firing positions
and leads the helicopter. It checks for a player rocket in flight,
player-attributed blast damage, the crash stage and removal of the
launcher. The earlier direct test supplies a rifle, restores health
and clears wanted levels. The campaign path leaves those to the game.

| Action | PC | Android |
| --- | ---: | ---: |
| Check stage 8 and launch block 62 | 68996, 69040 | 76207, 76251 |
| Create launcher pickup and test collection | 1633257, 1637037 | 1692090, 1695838 |
| Set helicopter health to 1,500 on this route | 1637906 | 1696707 |
| Start recording 110 | 1638530 | 1697331 |
| Read helicopter health and issue the crash command | 1640275, 1640382 | 1699048, 1699155 |
| Crash after destruction | 1641025 | 1699798 |
| Advance to stage 9 and award $18,000 and 50 respect | 1641741–1641775 | 1700514–1700548 |
| Register SYND_6 and remove weapon 35 | 1641788, 1641842 | 1700561, 1700615 |

## Saving after the launcher disappears

A held right mouse button or latched touch Aim could keep a door or
save disc closed after the game removed the gun. The browser previously
tested the aim input at these two sites. The [mission check](OUTRIDER.md#mission-entry-while-aiming)
already distinguished an aimed gun from empty hands.

* The PC [save pickup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/pickups.cpp#L614-L619)
  and [doorway](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/entryexits.cpp#L674-L682)
  both ask CanPlayerStartMission. The second PC tree has the same
  [pickup check](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pickup.cpp#L629-L632)
  and [doorway check](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/EntryExit.cpp#L263-L268).
  Android arm64 calls the function at 0x403C20 and 0x3E9060 and checks
  secondary slot zero at 0x5B6964–0x5B6970.
* A [melee action](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskPlayer.cpp#L319-L379)
  or [throw](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskPlayer.cpp#L478-L488)
  uses that secondary slot. The second PC source identifies the
  [fight task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimplePlayerOnFoot.cpp#L310-L321)
  and [throw task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimplePlayerOnFoot.cpp#L403-L416).

The [shared check](../../src/main.ts) now uses the live gun mode,
fire input, fight stance and throw state. The [disc test](../../tests/browser/mission-aim.spec.ts)
keeps touch Aim on. The [door test](../../tests/browser/native-entry-exit.spec.ts)
holds the right mouse button. Both wait while the weapon is raised and
proceed when the script removes it. A separate test checks that an active
swing or throw outlasts the button press.

## Connected replay

Starting at 48 passes leaves Woozie's Chinatown contact unopened in
this particular mission order. The campaign has deferred his call
since the syndicate passed stage 2. Completing Toreno’s Last Flight
alone does not unlock the next garage job. MAIN also needs Woozie
stage 5 (PC 69048–69055, Android 76259–76266).

| Contact check | PC | Android |
| --- | ---: | ---: |
| Check syndicate progress and request call 34 | 183287–183319 | 195178–195210 |
| Mark the call complete, start WUZI and add its blip | 183383–183403 | 195274–195294 |
| Start Mountain Cloud Boys at Woozie stage 0 | 68201–68245 | 75412–75456 |

The [phone test](../../tests/browser/san-fierro-calls.spec.ts) waits
for the call, taps Action and waits for one contact and sprite 46.
It saves and reloads before visiting Chinatown. The next marker starts
WUZI1. The phone conversation earns no additional mission pass.

| Reloaded checkpoint | Passes | Progress | Mission respect | Cash |
| --- | ---: | ---: | ---: | ---: |
| Ice Cold Killa | 48 | 46 | 314 | $59,492 |
| Pier 69 | 49 | 47 | 354 | $74,492 |
| Toreno’s Last Flight | 50 | 48 | 404 | $92,492 |
| Woozie contact | 50 | 48 | 404 | $92,492 |

Use the [campaign helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save)
and the Ice Cold Killa disc save. The launcher removal regression
also uses the earlier Mike Toreno save with rockets in the inventory.

```sh
SWEEP_PIER_FROM="$(countryside_slot ice ice)" replay_countryside pier syn5-pier
SWEEP_FLIGHT_FROM="$(countryside_slot pier pier)" npx playwright test tests/browser/syn6-rpg.spec.ts -g 'from the Pier 69 save' --workers=1 --retries=0 --output="$out/flight"
SWEEP_WOOZIE_FROM="$(countryside_slot flight flight)" replay_countryside woozie san-fierro-calls
SWEEP_ESCORT_FROM="$(countryside_slot rescue toreno)" replay_countryside aim mission-aim
npx playwright test tests/browser/native-entry-exit.spec.ts -g 'doorway waits'
```
