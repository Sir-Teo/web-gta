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

## The finale phone call

After Los Desperados, PC MAIN checks the RIOT counter and starts call 22
at 187905. The next call requires a territory percentage above 34 at
188078. [The PC command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script12.cpp#L801-L802)
truncates the result. With 53 active gang districts, 18 held gives 33
and 19 gives 35. The [browser test](../../tests/browser/territory-percentage.spec.ts)
checks both sides of this threshold against the live district table.

Home Coming gives the Families both Ganton districts. Beat Down on B Dup
adds Glen Park and Grove 4 Life adds two Idlewood districts. If those
are the only five still held, CJ needs 14 more. The exact number depends
on other captures and defensive losses.

The [campaign checkpoint](../../src/simulation/campaignCheckpoint.ts)
records the Los Santos riot switch alongside gang influence and the next
attack delay. For older saves the RIOT counter (`$629`) recovers the
switch after RIOT1, through the start of FINALEC. A saved switch takes
precedence, including when FINALEC clears it before its counter advances.

During an offensive war [the PC street spawner](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Population.cpp#L795-L800)
stops before choosing a pedestrian type. This prevents ambient gangs
from refilling the streets between waves. Existing occupants, model
streaming, scripted characters and the attack waves remain active.

## Free-roam capture trials

The Green Sabre resets 58 named districts in LA1FIN2 at PC offsets
1188726–1190480. The Families then hold none of the 53 active districts.
The earlier [Angel Pine fixture](../../tests/browser/angelPine.ts) staged
Glen Park alone, leaving nine extra Families districts intact after
Home Coming. That campaign could reach 14 held after Grove 4 Life and
needed just five more. New stage 13 and 14 starts apply the script's
full reset. The [checkpoint tests](../../tests/browser/angel-pine-checkpoint.spec.ts)
compare both starts with the actual pass routine. Existing saves keep
their recorded ownership.

The denominator also changes during the story. MAIN at 182535–182700
gives ELCO1, ELCO2, LMEX1A and LMEX1B to the Vagos, raising the count
to 57. Los Desperados returns all four to the Aztecas at 2610025–2610190,
so they no longer count toward the finale. Holding 19 other districts
gives 33% before that handoff and 35% after it.

Five separate browser starts tested the 14 additional districts before
Riot. Each staged the five story territories, full health and armour,
and a minigun with 2,500 rounds. Drawing was disabled. After spawning,
the test used keyboard and mouse input, game-state reads for aiming,
manual route corrections and ordinary health and armour pickups.
Every district listed below completed all three waves.

| Starting street coordinates | Captures in order | Rounds through last victory |
| --- | --- | ---: |
| (2013, −1064) | CHC1A, CHC1B, CHC2A, JEF1B, CHC2B | 354 |
| (2271, −1185) | JEF1A, JEF2, ELS1A | 168 |
| (2292, −1384) | ELS3B, JEF3B, JEF3C, ELS3A | 217 |
| (2431, −1466) | ELS4 | 37 |
| (2431, −1444) | ELS1B | 93 |

The longest continuous run took five districts. An attack on GAN2 then
interrupted the route, and a pursuing car killed CJ on the way there.
On the eastbound route, staying on the road near y = −1484 avoids
the recessed skate bowl. In ELS1B a detour for armour drew fire from
several directions. Returning to the junction at (2431, −1444) for
the last wave worked on the retry. These trials did not test all 14
districts in a single campaign save.

## Defence

The [PC search for an attack](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L1294-L1354)
tries enemy districts in random order and checks each one's neighbours
in navigation order. An isolated rival district used to cancel the entire
search. A [unit test](../../tests/gang-wars.test.ts) places an isolated
Vagos district first and confirms the Ballas can still attack Jefferson.

The [defending group](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L969-L1100)
forms around a road node. Previously, an extra two units on each axis
shifted everyone to one side. Its members now surround that node, with
5,000 rounds each. The [cars](../../tests/browser/gang-war-live.spec.ts)
leave the gathering point clear, face across the approach and cancel
pending spawns if the war ends during loading.

An isolated browser run set JEF2 as the only held district and made the
next attack due. After assisted travel to (2173, −1200), CJ walked south
to (2173, −1231). Five armed Ballas appeared around the first road node.
Three gang cars appeared on the next three nodes. Mouse aim and fire
ended the fight with CJ at 100 health and 494 of the 500 rounds collected
at the ranch. Families influence in JEF2 rose from 40 to 50.

## Street scripts during a wave

During a free-roam test in Jefferson, a dealer selected two JEF2 attackers
as customers. Both died with orders to walk to that dealer. More than
160 seconds later they still had mission ownership and counted towards
the local gang population. The next war in ELS1A started about 127 seconds
after the JEF2 victory. A sparse street can have several causes, including
seated gang members in cars from a previous fight.

The PC [dealer command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script12.cpp#L257-L285)
can select only a random pedestrian. The PC gang war code reserves both
[offensive](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L840)
and [defensive](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L1017)
wave members until [death or release](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L1114-L1149).
The browser now excludes active wave members from the shared street
script candidate check. Surviving attackers become eligible again on
release. Dead attackers can fade out through normal population cleanup.
The [unit tests](../../tests/gang-wave-cancellation.test.ts) cover both
kinds of wave and the [browser test](../../tests/browser/gang-war-live.spec.ts)
calls the dealer command at the attackers' positions.

## Browser verification

After Vertical Bird, Toreno's ranch supplies the minigun. The PC success
script at offsets 2524040–2524115 creates four weapons. Model 362 at
(−690, 939, 13.5) is the minigun. It provides 500 rounds and can reappear
after 360 seconds once CJ moves more than 10 m away, under the
[street pickup rules](../../src/simulation/WorldPickups.ts).

An isolated run staged those four pickups and the ranch save disc. CJ
walked to the minigun and pressed Tab to swap out the launcher he had
picked up on the way. The north door is at (−688, 944). Turn west just
beyond the door, before the porch rail, and round its end at (−695, 946).
The save disc at (−693.38, 957.75) is far enough away, and saving advances
the clock six hours. Returning on foot after each of two saves brought the
total to 1,500 rounds without a reload or an ammunition grant. The
[ranch regression](../../tests/browser/toreno-ranch-restock.spec.ts)
uses assisted travel and verifies the inventory and pickup after reloading.

An isolated free-roam run staged the five story districts, active riots,
armour and a minigun at the Jefferson junction (2271, −1343). From there
mouse aim and fire triggered a war against the ambient Ballas. Three waves
of six, eight and ten attackers followed. The player finished with 100
health, 85 armour and 319 of 500 rounds. JEF2 changed from 40 Ballas to
40 Families and the held count rose from five to six. A separate
[save-menu test](../../tests/browser/territory-percentage.spec.ts) stages
a district change and verifies the count, percentage, active gang wars
and local riots after a page reload.

An isolated Riot run passed RIOT1 using the script's car (model 492),
starting with Space to skip the available scenes. The keyboard driver
took the curved driveway west, exited north, descended into Jefferson
and entered Grove Street from the west. It used road-node coordinates
and vehicle telemetry for steering. Reversing cleared obstructions
along the way. Sweet had 100 health at the final marker. After he got out,
the script returned control with 964.43 vehicle health, active riots,
one mission pass and `$629 = 1`. The drive used no vehicle placement or
repair commands.

An isolated Los Desperados run passed RIOT2 with one progress point and
60 mission respect. Earlier story state, travel, equipment and combat aim
were assisted. Space skipped the available scenes. Aiming and pressing G
recruited two ambient Families members. Cesar already counted as one of
the three followers needed at Unity Station (1774.9, −1974.9). After the
first battle, the alley marker at (1922.8, −2075) requires CJ to be on
foot. Cesar runs into the line of fire as control returns. In an earlier
attempt an immediate burst killed him. The successful run advanced past
the group before firing. This test left ally health, enemy creation and
mission stages under script control.

The alley battle exposed two problems with friendly rockets.
RIOT2 disables collision for Hazer (local 36)
at PC offset 2600171 and restores it at 2610278. His body stays active.
The [PC explosion loop](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L1999-L2001)
skips entities that have collision disabled. The browser now checks the
ped's collider before applying blast damage or knockback.

The orders for local 35 include two aim points at offsets 2603430
and 2603558. In one run a rocket struck the wall at
(1871.7, −2108.6, 16.5), killing local 34 and leaving Hazer with
4.69 health. The browser had applied random instant-hit dispersion
to the launch. The [PC weapon code](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Weapon.cpp#L1793-L1813)
routes both launchers through FireProjectile. Their browser launch
direction now follows the aim point. The [alley tests](../../tests/browser/riot2-hazer.spec.ts)
exercise both collision instructions and measure the launch direction
for the relative offset of the second aim point.

A second check staged the five story territories, active riots, city
access, respect, full armour and a minigun, then launched RIOT2 directly.
From the opening scene onward a keyboard and mouse pilot used read-only
telemetry. CJ recruited two Families members, drove all three followers
to Unity in a Greenwood, reversed around traffic, jumped the platform
curbs on foot and fought through the courtyards and both alley battles.
The pilot resumed after a wall and an ally blocked the way. Hazer still
had 100 health and 100 armour at the end of the second alley battle.
After the last six Vagos and the closing dialogue, control returned with
`RIOT_2`, `$629 = 2`, one pass, one progress point and 60 extra mission
respect. CJ had 100 health and 66.84 armour, with 145 rounds spent.
There were no script errors or skipped commands. This run did not test
unlocking the mission through the campaign.

The [direct launch tests](../../tests/browser/story-territory.spec.ts)
unlock city access, assist CJ's position, equipment, aim and vehicle entry,
and leave mission flags, Sweet's health, the enemy population and territory
changes to the script and simulation. Each successful run kept the opening
and subsequent scenes, increased progress and passes by one and awarded
40 mission respect. The game awarded $10,000 in Grove 4 Life.

Home Coming cleared the six dealers and all three Ganton waves. The
[vehicle placement fix](SCRIPT_ROAD_PLACEMENT.md) resolved the two
car transfer warnings in a targeted test. A separate isolated replay
started the car 12–17 m outside each destination after the long drives.
Keyboard and mouse input handled vehicle entry, both markers, the six
dealers and the Ganton war. The script grouped Sweet automatically. The
war finished before the last dealers, and control resumed after the
handshake. CJ finished with 74.6 health and Sweet entered the closing
scene with 210.5. The run used a staged minigun and full armour, assisted
aim and scene skips. A [later drive](#home-coming-from-the-mansion-save) started in the connected campaign.

Grove 4 Life passed twice. The last run restocked CJ's armour between
territories, cleared all six waves and returned home with Sweet at 410
health. It earned $10,000, two territories and 40 mission respect. Other attempts lost Sweet,
stalled during the third wave or took several minutes to find another
patrol. The replay now tries another angle when a shot is blocked.
These runs do not establish a reliable unassisted route.
Beat Down on B Dup took GLN1 and cleared all eight guards before the last scene.

Two more direct launches used keyboard and mouse input with assisted
aim, scene skips, a minigun and full armour. Beat Down on B Dup ran in
two parts. CJ drove Sweet to the flat and Glen Park, then died during
the war. A replay staged at Glen Park cleared all three waves and eight
guards, reached the door at (2000.27, −1117.08) and passed `GROVE_1`
with 31.7 health.

Grove 4 Life passed `GROVE_2` in one life. CJ drove Sweet to Idlewood,
took IWD4 and IWD1 without an armour refill, and drove an ambulance
home. Sweet reached the closing scene with 620.5 health. At
(1967, −1573), the second IWD1 wave failed to appear for over a minute.
Walking east towards (1983, −1577) let it start. The
[street search](../../src/simulation/nativeCarCreationCoors.ts) found
no eligible road segment in 1,000 attempts at the first point. The
[PC wave routine](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L785-L806)
also searches at a fixed 50 m distance. The last attacker was behind
the fence near (2030, −1606). Walking around its west end near
(2004, −1604) gave a clear shot from the road.

The [unit tests](../../tests/gang-wars.test.ts) exercise the countdown,
mission transitions, zone restrictions, wave strength and control changes
independently of the assisted replays.


## Home Coming from the mansion save

The 79-pass slot from Verdant Meadows reloaded after Vertical Bird.
CJ rode the PCJ-600 to Toreno’s ranch. The reward pickup, Tab and
five trips between the save disc and the weapon collected 3,000 rounds.
After riding to the mansion and collecting the upstairs armour, CJ
saved again. The mansion slot restored 100 health, 100 armour and all
3,000 rounds. Playwright controlled the keyboard and mouse with position,
aim and script telemetry. This run used ordinary save reloads and scene
skips. No weapons, health or mission state were injected.

The first attempt captured the turf before the last dealer but ended
with CJ dead near the western yard. On the retry, the Vincent took
Sweet from the station to Grove Street. After the third wave CJ had
16.21 health. The armour and heart near (2459, −1658) restored both
meters. The last two dealers were west of the bridge. CJ took a shot
with the sniper rifle down the road, stopped an attacking car and
reached the last yard near (2366, −1654). Sweet survived with 40
health. The game registered both objectives, MAN_3, 80 passes, 80
progress and 804 respect. CJ had 100 health, 90.1 armour and 2,948
minigun rounds left. No skipped commands or subsystem faults were
reported. Approaching the Johnson house started GROVE1.

## Beat Down on B Dup from Jefferson

After Cut Throat Business the Jefferson purchase added a progress point.
The safehouse restored 81 mission passes, 82 progress, 100 health, 100
armour and 2,500 minigun rounds. The replay used keyboard and mouse
inputs with read-only telemetry, including aiming and route guidance.
The game handled combat, territory control and all mission transitions.

CJ drove a Tahoma back to Ganton. Sweet boarded the same car for the
trip to the flat and the return north to Glen Park. The first wave
left CJ with 69.65 health and no armour. A heart near (2060, −1135)
and armour near (2070, −1183) restored both before the last wave.
After the capture the pair moved west along the road to get around
cover. All eight guards fell before CJ approached the door. The
closing scene awarded GROVE_1, 82 passes, 83 progress and 894 respect.
CJ retained 100 health, 80.2 armour and 2,411 rounds. The game reported
no skipped commands, thread errors or subsystem faults.

## The Greenwood on the return to Grove Street

The Jefferson slot restored 82 passes with 80.2 armour and 2,411 rounds.
CJ drove Sweet to Idlewood in the Greenwood, won both districts and
drove home in the same vehicle. Sweet arrived alive with 235.052
health. The game then stopped GROVE2 at TASK_TURN_CHAR_TO_FACE_CHAR
and left the mission count at 82. The earlier ambulance return had
missed the problem.

The PC script takes CJ out of the vehicle at 2572226, deletes the
original Greenwood at 2572289 and turns CJ toward Sweet at 2572304.
Sweet's own placement follows at 2572328 or 2572355. Deleting the
vehicle made its passenger handle invalid between those commands.
The [script adapter](../../src/simulation/ScmMission.ts) now removes
living mission occupants from their seats before the vehicle is
disposed. The [browser regression](../../tests/browser/script-delete-player-car.spec.ts)
reproduced the missing turn target before the change. It checks both
turns, the passenger's position, health and seat release.

With the fix, a copy of the 82-pass Jefferson save reached the Johnson
house disc before Grove 4 Life. Both saves retained the same health,
armour and ammunition. After further deaths and an arrest, the Johnson
slot supplied the successful retry. CJ took Sweet to Idlewood, won IWD4
and IWD1, collected the heart and vest near (2026, −1612), and brought
Sweet home in the same Greenwood. Sweet had 439 health on boarding.
The car reached the marker with 674.37 health. The closing scene
completed with no abandoned thread, skipped opcode or subsystem fault.
GROVE_2 paid $10,000 and 40 respect. The next Johnson house reload
restored 83 passes, 84 progress, 934 respect, $220,629, full health and
armour, and 2,296 rounds. The older campaign had 14 districts at this
point, including the nine inherited from its pre-Freefall fixture.

## From the Johnson house to the riot

The 83-pass slot reloaded with 14 held districts. The first alert
arrived about 30 seconds later. CJ defended IWD1, took ELS3A and
JEF3C, then defended GLN1. The next two captures were JEF3B and JEF2.
The Jefferson safehouse restored all 18 districts and 2,023 rounds.
After the next three waves in JEF1B the same disc restored 19 districts
and 1,974 rounds. These five captures and both defences used the
existing campaign, normal player inputs and read-only guidance.
Use the [fixture history](#free-roam-capture-trials) when comparing
this count to a fresh campaign.

With ELCO1, ELCO2, LMEX1A and LMEX1B still active, the share was
19/57. CJ walked to the mansion, collected the upstairs armour and
saved inside. The mansion restored 100 health, 100 armour and all
19 districts. Approaching the marker outside started RIOT1.

## Riot and Los Desperados from the mansion save

The outside marker started Riot. Both characters were aboard the
Greenwood when control returned. After reversing away from a pole at
(2202, −1132), the drive reached Grove Street with 974.99 vehicle
health. RIOT_1 recorded 84 passes. Saving at the Johnson house and
reloading preserved the riot, 19 territories, 100 health, 100 armour
and all 1,974 minigun rounds.

The next marker started Los Desperados. Aiming and pressing G twice
added two Families members to César's group. CJ drove all three to
Unity Station, crossed the platforms and fought through the streets,
alley and final yard. The explosion and rocket fixes held through
the close-range encounter. RIOT_2 awarded 60 respect, reaching 85
passes, 86 progress and 994 respect with 100 health, 92.08 armour and
1,832 rounds. All 19 held districts remained. The script now counted
53 gang districts and the territory command returned 35.

While CJ was on foot at Grove Street, calls 22 and 23 completed. After
saving inside the Johnson house, reloading kept both flags set, the
riot active and the 19 districts. Contact 38 near (2515, −1674)
started FINALEA. This verifies the unlock and its persistence. Nine of
the 19 came from the old checkpoint, so this run cannot measure how
long it takes to earn 35% starting from the usual five districts.

## Doberman at Glen Park

The [touch replay](../../tests/browser/doberman.spec.ts) enters Sweet's marker
at Ammu-Nation. It waits for the opening sequence and the training flag,
then stages the trip to Glen Park. The test gives CJ armour and a minigun,
repositions him for some shots and aims using live character positions.
Damage stays on. The street kills trigger the war. The test never writes
provocation, wave state, mission progress or gang strength.

| GLN1 at wave entry | Weapons carried | Ballas | Families |
| --- | --- | ---: | ---: |
| First | Bat | 40 | 0 |
| Second | Pistol | 28 | 12 |
| Third | Tec-9 | 19 | 21 |
| Victory | — | 0 | 40 |

The Families take the lead after wave two. The script still requires the
third wave and a separate target after the scene. An earlier M4 run ended
in a third-wave death. Training and gang wars switched off, the district
returned to 40–0, the capture counter stayed at one and no income script
started. The last pass remained `CRASH_1`.

### Messages in Brief

[PC CGangWars](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L130-L131)
queues the provocation for 4.5 seconds and also records it immediately.
The same applies at lines 231–232, 294–295 and 323–324. These notices used
to overwrite the on-screen text directly. They now wait behind mission
lines and remain in Brief even if the queue fills. The incoming attack
at line 182 uses quick help. Retreat at lines 375–382 logs the warning
key separately. The [unit tests](../../tests/gang-wars.test.ts) cover
queue promotion, duplicates, overflow, retreat and quick help.

The replay pauses after the last wave and checks the four localized
notices in order. The original [PC victory speech branch](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/gangwars.cpp#L1481-L1555)
compares the district ID `GLN1` with `GLN`. Its speech contexts also lack
voice mappings. The optional patch changes the lookup and speaker.
The PC 1.0 target leaves that line silent.

### Saving the district

After the final target the script registers `CRASH_2`, advances Sweet's
counter from 7 to 8 and raises mission respect from 46 to 86. The
[checkpoint tests](gameplay-audit/territory-checkpoints.md) also cover the
pass block in isolation. The live fight adds a check that the actual
street respect earned during combat survives separately. On the
14-pass reloads the district was still 0–40. One protection pickup at
Grove Street and one `TCASH` thread remained. The initial placeholder
rate changed to $1,100 per day at 22% territory. This checks the rate
calculation. Collecting a full day's earnings remains untested.

Run the short version from a prepared post-call save with the first
command. The second starts with Denise awaiting registration and
includes the first meal, the incoming call and three safehouse saves.
Use `PW_WEBKIT=1` to select WebKit.

```sh
SWEEP_DOBERMAN=1 npx playwright test tests/browser/doberman.spec.ts --workers=1 --retries=0
SWEEP_DOBERMAN=date npx playwright test tests/browser/doberman.spec.ts --workers=1 --retries=0
```

## Recruiting at Grove Street

The [Los Sepulcros replay](../../tests/browser/los-sepulcros.spec.ts)
starts on a separate 14-pass checkpoint at 11:30. It crosses Sweet's
contact with the stick, skips the opening scene and walks up to
the first man using a script task. Two taps on Aim bracket each tap on Recruit. Scripted walking
takes CJ around the Greenwood to the second man and then to the
driver's door. The player taps Enter. Sweet occupies passenger seat 0
and the two recruits occupy seats 1 and 2. After all four are seated the
touch timer starts counting down from 270 seconds. PC `main.scm` sets
240 seconds at 647205. The [touch override](../../src/engine/androidMissionOrders.ts)
applies the supplied Android value.

The sequence matters. At 656178 the script checks whether Sweet is
seated. If he is, 656193 unlocks the car. Both paths set local 55 to 10
at 656219. A test that jumped straight to the second man beat Sweet to
the car and left the doors locked. Jumping CJ to the door also stranded
a follower against the vehicle in a separate trial. The walking replay
keeps both approaches. The default test stops at departure.

Chromium also repeated recruitment from the save produced during the
longer run. The test left the house, tapped the weapon icon to put away
the test minigun and entered the marker again. That save had 55.5 street
respect, 86 mission respect and one successful date. At departure the
timer read 269,538 ms. WebKit used the separate checkpoint.

To keep the browser test's generated save for this second check, set
`SWEEP_DOBERMAN_SAVE=1` alongside `SWEEP_DOBERMAN=date` above. Copy
`after-doberman.json` from the test output to a temporary directory
before starting Playwright again. Supply its path in
`SWEEP_SWEET7_LOAD` when running
`npx playwright test tests/browser/los-sepulcros.spec.ts --workers=1 --retries=0`.

On touch screens, `TWAR660` now asks the player to tap Aim and then
Recruit. The HUD derives buttons from command tokens. The PC text
previously exposed Follow and Stay alongside Recruit, so the player
saw two different actions for the same input. `TWAR661` still shows
the group commands after recruitment. Keyboard and pad retain the
original prompts.

### Sweet's passenger door

At 647465 the script opens door 3. At 653051 or 656007 it orders
Sweet into passenger seat 0. Previously Sweet sat down instantly at
the door and the Greenwood drove away with it wide open. For a front
passenger approaching an already open right door, the entry task now
reserves that door, plays the right-side alignment and get-in clips
and pulls the door shut before registering the rider. The order follows
`CTaskComplexEnterCar::CreateNextSubTask` in the local PC reference
(`TaskComplexEnterCar.cpp`, 0x63F3AF and 0x63F69A).

The [05CA regression](../../tests/browser/driver-selection.spec.ts)
cancels during get-in, checks the door is free, then retries on the
same Greenwood with lock 3. It samples a partial closing angle, checks
the driver side remains free and verifies the final seat and lock.
The mission test also checks the closed door at departure. Front
passengers in standard and low cars now try a closed door too.
With lock 2 the passenger rattles the handle and stays outside.
After the retry with lock 1, the passenger opens the door and plays
the get-in and close-inside clips. The driver side stays free.

A [busy-door check](../../tests/browser/script-enter-car.spec.ts)
distinguishes starting the entry from taking the seat. If the door
becomes available, the next frame reserves it for the waiting
passenger. The seat remains free until boarding finishes. A script
deadline can still force an immediate seat transfer during the wait.

### Rear passenger seats

In the earlier build, a passenger at a locked rear door appeared in
the seat immediately. The local PC reference selects the door's side
and row separately for opening, getting in and closing from inside.
See `TaskSimpleCarOpenDoorFromOutside.cpp` (72–79),
`TaskSimpleCarGetIn.cpp` (54–61) and
`TaskSimpleCarCloseDoorFromInside.cpp` (67–71) in `Tasks/TaskTypes`.

For standard and low cars and [vans](VAN_PASSENGER_POSES.md#getting-into-the-burrito)
with rear door nodes, the passenger now keeps the selected seat
through the animation. A nearest-seat order
can otherwise switch sides while the character lines up. The
[two-passenger check](../../tests/browser/driver-selection.spec.ts)
tries the locked left rear door of a Greenwood, unlocks it and orders
two passengers in together. One requests seat 1. The other asks for
the nearest seat and takes seat 2. Each door opens fully and moves
through a partial closing angle. The front doors stay free and CJ
keeps the driver's seat.

The same test file also covers two passengers requesting **one** seat.
When the door became available at the end of the clip, the second
passenger could claim it before the first seat assignment ran.
Both kept trying to board. The first passenger now keeps the door
until the pending seat assignment runs after physics. The second
order finishes outside. This timing fixes a browser scheduling race.
Exact PC animation timing, other vehicle groups and blocked doors
still need comparison.

## The cemetery and the return to Grove Street

[The extended replay](../../tests/browser/sepulcros.ts) continues from
the same Doberman save. To reproduce it, set `SWEEP_SWEET7_LOAD` to
the absolute path of `after-doberman.json` as above, then run

```sh
SWEEP_SWEET7=stage npx playwright test tests/browser/los-sepulcros.spec.ts --workers=1 --retries=0
```

Set `PW_WEBKIT=1` to use WebKit. Set `SWEEP_SWEET7_SAVE=1` to retain
`after-sepulcros.json` in the test output. The save fixture seeds an
empty browser profile once so a reload reads the newly written save.

The staged run moves the occupied Greenwood to the cemetery and the
getaway car to Grove Street. The game checks the timer and arrival,
moves the crew over the wall and displays `TWAR635` at 659706. The test
turns CJ and taps Jump. It checks that the climb counter increments
and CJ lands beyond the wall before walking him over to Sweet.
The test equips the minigun from the fixture, adds armour and uses
assisted aiming and repositioning. The game resolves hits and deaths.
The test checks Kane’s health and the remaining defenders, follows
Sweet to the getaway, waits for the passenger and the lock change,
then taps Enter. At home the script dismisses Sweet and registers
`SWEET_7` at 678359. The Johnson house disc advances time by six hours.
The reload and street exit retain 15 passes, 96 mission respect,
Sweet stage 9, Denise’s first date and no new Sweet marker.

### Driving and the respray

Use `SWEEP_SWEET7=streets` for both drives or `SWEEP_SWEET7=return`
to stage the Greenwood's arrival and drive home. The direct outbound
route ran through the flood channel and the car caught fire. The
surface route goes south of the freeway before turning north. It
reached the cemetery with 80,547 ms left in one Chromium run.

The road follower tried to reach a traffic link across the cemetery
wall from inside the grounds. The replay now drives the Admiral
through the east gate near `(946, -1103)` with accelerator and arrow
keys. Two wanted stars made the direct trip unreliable. Patrol cars
boxed in the Admiral and CJ was arrested on the way back.

The return trial turned north at the gate and drove into the open
`sprLAe` bay at `(1025, -1024)`. The garage repaired the car, took
$100, cleared both stars and incremented stat 138. The replay backed
out of the bay and resumed driving by script. It reached the house
and reloaded 15 passes, one successful date and $400.

Chromium also completed both drives in one `streets` replay. The
Greenwood reached the cemetery with 80,580 ms left. The Admiral
left by the east gate, paid for the repair and returned to Grove
Street. Sweet arrived with CJ. One of the recruits stayed behind.
The game registered `SWEET_7` and the next disc reload retained the
payment, Sweet stage 9, 96 mission respect and the donut shop marker.

In one early respray frame a recruit appeared through the roof. A
[separate window test](STREET_PASSENGER_COMBAT.md#passenger-windows-under-group-orders)
reproduced the pose with both rear seats occupied in the Admiral.
The fix keeps the window with the seat and checks both torso positions
when the attacker changes sides. A later respray had one
recruit aboard and no active drive-by at the sampled frame, so it
cannot establish roof clearance during the same pose. All three modes
skip the opening cinematic and assist walking, combat and access to
the save disc. Manual play and matched PC timing remain open.
