# Territory wars in the last Los Santos missions

A browser run of Grove 4 Life took IWD4, then announced a defensive
attack in GAN2 before CJ could provoke a second war. The old countdown
was about −210 seconds. With the corrected timer, a second set of three
kills in IWD1 started its own waves. The script then sent CJ and Sweet
home and registered `GROVE_2`.

## What changed

* The victim's gang must have influence in at least one zone named by the
  script. Count a qualifying kill once, even when several zones match.
  Crossing the threshold still checks CJ's current zone separately.
* The Families no longer count as opponents when picking the strongest
  gang or calculating wave difficulty. A 51–49 lead can still require
  a final wave. Only the training mission forces the easiest waves.
* A victory subtracts four minutes from the next attack, with a 30-second
  minimum. That minimum also applies during a war, mission or at interior
  height. Outside the Los Santos weather region the countdown runs at
  6% of normal speed. Cutscenes pause the update. Time inside a building
  counts as time in the battle area.
* A defensive fight still counts as a war after CJ arrives. Entering a
  mission without a specific zone list ends a free-roam battle. Surviving
  attackers affect influence once. The loss statistic advances only on
  a change of control. Individual strengths are bytes but the sum used
  to decide if enemies remain must hold more than 255.

## References

The comparison uses the project's PC script, [matching PC source](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp),
[PC constants](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.h),
[the second PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/GangWars.cpp)
and the supplied modified Android 2.11.311 build. The second reconstruction
uses a minimum operation for the delay and a 0.6 multiplier outside LA.
The matching PC source and Android arm64 instructions agree on the lower
bound and 0.06 multiplier. The APK checks are static.

| CGangWars behavior | Matching PC lines | Android libGame.so virtual addresses |
| --- | --- | --- |
| Enemy selection and training | 96–164 | 0x3edee0, 0x3ee38c–0x3ee40c |
| Victory and countdown | 225–238, 387–410 | 0x3eee14, 0x3ef7d4, 0x3efd90–0x3efd9c |
| Mission entry and update | 241–260, 350–366 | 0x3ef2b0–0x3ef340 |
| Kill eligibility | 516–537 | 0x3f1af4–0x3f1bac |
| Defensive state and cancellation | 547–560, 1215–1223 | 0x3efddc–0x3efde8, 0x3f1e24–0x3f1e70 |
| Influence and loss accounting | 1225–1280 | 0x3f1104, 0x3f1174, 0x3f19d8–0x3f1a64 |

## Script checkpoints

| Mission | PC checkpoint | Android checkpoint | Pass offsets, PC and Android |
| --- | --- | --- | --- |
| Home Coming | GAN1 and GAN2 reset at 2528752 | 2580575 | 2531896 and 2583703 |
| Beat Down on B Dup | GLN1 selected at 2551200 | 2603011 | 2565696 and 2617515 |
| Grove 4 Life | Four Idlewood zones from 2569129 | 2620948 | 2571458 and 2623281 |

## Browser verification

The [direct launch tests](../../tests/browser/story-territory.spec.ts)
unlock city access, assist CJ's position, equipment, aim and vehicle entry,
and leave mission flags, Sweet's health, the enemy population and territory
changes to the script and simulation. Each successful run kept the opening
and subsequent scenes, increased progress and passes by one and awarded
40 mission respect. The game awarded $10,000 in Grove 4 Life.

Home Coming cleared the six dealers and all three Ganton waves. The
[vehicle placement fix](SCRIPT_ROAD_PLACEMENT.md) resolved the two
car transfer warnings in a targeted test. A drive from a campaign save
remains open.
Grove 4 Life passed twice. The last run restocked CJ's armour between
territories, cleared all six waves and returned home with Sweet at 410
health. It earned $10,000, two territories and 40 mission respect. Other attempts lost Sweet,
stalled during the third wave or took several minutes to find another
patrol. The replay now tries another angle when a shot is blocked.
These runs do not establish a reliable unassisted route.
Beat Down on B Dup took GLN1 and cleared all eight guards before the last scene.

The [unit tests](../../tests/gang-wars.test.ts) exercise the countdown,
mission transitions, zone restrictions, wave strength and control changes
independently of the assisted replays.
