# Learning to Fly

## Touch controls

The second visit to Verdant Meadows opened the preview, but a phone player
could not start a lesson. The PC script draws its own screen, hides the HUD
and polls the stick, arrows and two face buttons. The web controls treated
the stick as dance input. That produced two sets of arrows and hid the
buttons needed to start or leave the lesson. The same issue blocked retry.

[ScriptButtonReads](../../src/input/scriptButtons.ts) now identifies the
flight-school picker while DESERT5 owns the screen and the HUD is off.
It maps the script's pad reads to Left, Right, Back and Select. On the
results screen it offers Back and Select. The circuit direction question
draws DES5_FH and accepts only Left or Right. Leaving a screen discards
its recent reads so they cannot hide the aircraft controls. The closing tick
can still read Back and the arrows. The [input tests](../../tests/script-buttons.test.ts)
check that those final reads do not reopen the prompts or cancel an
unrelated Action button. The HUD
uses the existing touch names for the school instructions.

[PC matching](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L3714-L3721)
and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/PadCommands.cpp#L14-L16)
both check the pad state outside the transition from the front end.
[Button numbers](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script5.cpp#L112-L155)
10, 11, 15 and 16 select D-pad left and right, triangle and cross.
[RunningScript](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/RunningScript.cpp#L434-L458)
maps those buttons to the current pad state.

The supplied modified Android 2.11.311 build also checks widgets.
In arm64 libGame.so the handler for 0x0A52 calls CTouchInterface::IsReleased
at 0x44A34C. The web game still runs the PC script, with touch buttons
driving its pad inputs. Phone release timing has not been compared live.

## Script locations

Absolute decimal offsets in PC main.scm and Android mainv1.scm.

| Event | PC | Android |
| --- | ---: | ---: |
| First visit records the introduction | 2042084 | 2094544 |
| Hide the HUD for lesson selection | 2042325 | 2094785 |
| Browse left and right, widgets 76 and 77 | 2042489, 2042620 | 2094973, 2095135 |
| Start, widget 78 | 2042882 | 2095357 |
| Ask for circuit direction | 2043055 | 2095528 |
| Accept left or right | 2043195, 2043226 | 2095620, 2095732 |
| Leave the lesson picker, widget 75 | 2043329 | 2095807 |
| Restore the HUD for flight | 2043525 | 2096001 |
| Takeoff skill increase and landing unlock | 2044856, 2044870 | 2097478, 2097492 |
| Takeoff results, widgets 74 and 79 | 2044931, 2044962 | 2097571, 2097600 |
| Landing skill increase and circuit unlock | 2046312, 2046326 | 2098940, 2098954 |
| Graduation registers DESERT5 | 2069607 | 2121555 |

## Which circuit

The PC labels pair left with counterclockwise and right with clockwise.
The mission's PC direction branch at 2043195–2043289 leaves the course at
4 or 6 on left, and selects 3 or 5 on right. Android at 2095614–2095743
does the opposite. Both build the same routes. From the westbound departure
the next checkpoint is 300 metres south on courses 3 and 5, or 300 metres
north on 4 and 6. See PC 2059600–2059682 and Android 2113224–2113296.

[TouchControls](../../src/input/TouchControls.ts) reverses the two pad
inputs only while this question is visible. The touch prompt names the
arrows and omits the inactive exit hint. Left now starts course 3 and
Right starts 4. This leaves the PC keyboard and gamepad branch as shipped.
The [tests](../../tests/browser/flight-school-campaign.spec.ts) browse to
landing and back, wait for the course question, check that Select and Back
disappear and verify the signed distance to the second checkpoint.

## Restoring the HUD

Backing out of school after landing returned control but left the clock,
health, cash and weapon display hidden. The script restores radar at PC
2070153 and Android 2122096. It then finishes without restoring the HUD.

The [PC mission cleanup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L302-L324)
resets these flags independently of the fade. In Android arm64 the corresponding
stores start at 0x40E3D8. The timer unfreezes at 0x40E460 and the HUD
enable byte is written at 0x40E484. [ScmRuntime](../../src/engine/ScmRuntime.ts)
now clears mission display overrides, blip filtering, radar zoom, flashing
and timer pause when the mission thread retires. [Cleanup tests](../../tests/script-mission-control-handback.test.ts)
also check that retiring an ordinary thread leaves the display alone.

## Connected replay

Start with the [airstrip purchase](VERDANT_MEADOWS.md#connected-replay)
save. The test assists travel to the school, skips the introduction by
touch and returns for the lesson screen. Two simultaneous touch inputs
send the Rustler off the runway. A failed attempt leaves the grade, unlocks
and skill unchanged. Select retries the lesson. The [flight helpers](../../tests/browser/flightLessons.ts)
use keyboard pitch, gear, throttle and brakes, leaving physics and scores
to the game. The game saves and reloads at the ranch after each successful
lesson. The campaign retained 60 passes and $95,492. Takeoff scored 92%
and landing scored 100%. The second slot restored 120 flying skill and
opened the circuit choice.

```sh
SWEEP_SCHOOL_FROM=/path/to/verdant.json npx playwright test flight-school-campaign.spec.ts -g 'flight school from' --workers=1
SWEEP_CIRCUIT_FROM=/path/to/lessons.json npx playwright test flight-school-campaign.spec.ts -g 'circuit by touch|restores the HUD' --workers=1
```

For a landing-only replay use `SWEEP_LANDING_FROM=/path/to/takeoff.json`
in place of the first variable. To run both lessons without leaving the
school between them, add `SWEEP_SCHOOL_CONSECUTIVE=1` to the first command.
An earlier approach missed the landing. The consecutive replay later scored
92% and 100% without changing aircraft physics. The original miss has no
trajectory trace, so its cause remains open. The later replays below cover both
directions in both circuit lessons. Steering entirely by touch and a
physical phone run remain open. The separate [graduation check](PLAYABLE_AIRCRAFT.md#flying-school)
starts with nine grades already set.

## Flight grades on touch screens

The touch rules use the Android ring radius of 36 and the same tolerance
along each axis. All ten lessons use the Android time thresholds. The
desktop rules keep radius 15 and the original time thresholds. The
[scoring tests](../../tests/android-mission-orders.test.ts) run the web
subroutine at +26882 with both sets of inputs. It computes the time
component before the script applies position and damage.

| Lesson | Desktop seconds for 100 / 70 | Touch seconds for 100 / 70 |
| --- | ---: | ---: |
| Takeoff | 30 / 45 | 40 / 60 |
| Landing | 25 / 40 | 35 / 55 |
| Circle Airstrip | 60 / 75 | 80 / 100 |
| Circle Airstrip and Land | 80 / 95 | 110 / 130 |
| Helicopter Takeoff | 45 / 60 | 60 / 80 |
| Land Helicopter | 30 / 45 | 40 / 60 |
| Destroy Targets | 80 / 105 | 110 / 140 |
| Loop-the-Loop | 21 / 27 | 30 / 40 |
| Barrel Roll | 18 / 23 | 25 / 35 |
| Parachute onto Target | 55 / 70 | 75 / 95 |

The [saved campaign replay](../../tests/browser/flight-school-campaign.spec.ts)
selected the courses by touch and flew with a virtual gamepad. All four
runs passed eight rings with 1000 aircraft health. Times below measure
elapsed game time from the first controller sample. The displayed time
comes from the lesson clock.

| Direction | Circuit | Grade | Circuit with landing | Grade |
| --- | ---: | ---: | ---: | ---: |
| Left | 71.084 s | 100% | 89.483 s | 100% |
| Right | 71.083 s | 100% | 89.217 s | 95% |

Each run saved and reloaded the grade. Both directions unlocked
Helicopter Takeoff after the landing lesson.

## Circuit scoring and airport access

The two scripts place the same eight rings on the left course. The
[virtual gamepad](../../tests/browser/flyCircuit.ts) starts banking before
the first ring to clear the ridge. It uses the next turn to plan the approach
to each ring. On the second circuit the final ring is 20 units farther east
and 30 lower. The approach leaves enough runway for the gear and brakes.

| Rule | PC | Android |
| --- | --- | --- |
| Checkpoint tolerance along each axis | 15 at 2040247 | 36 at 2092667 |
| Eight-ring test | 2047099 | 2099766 |
| Circuit timing, seconds for 100 and 70 | 60 and 75 at 2047695 | 80 and 100 at 2100408 |
| Circuit with landing, seconds for 100 and 70 on time alone | 80 and 95 at 2049492 | 110 and 130 at 2102276 |
| Pilot's licence notice at 180 flying skill | 2068440 | 2120259 |
| Los Santos gate reads stat 223 | 138881 | 150732 |
| Slide a gate panel open | 139331 | 151182 |

PC averages the timing and position scores on the landing circuit, then
deducts damage. Stopping outside the target costs 50 position points at
2065808. The first attempt overshot and scored 68%. Descending earlier
brought the Rustler to a stop near x = 303, within the 288–328 target.
The two passing runs scored 78% and 92%. They used the original PC script.

The [airport check](../../tests/browser/airport-licence.spec.ts) moves CJ
to both sides of the Los Santos gate with the mission override off. From
the public side, both panels stayed closed at 120 skill and opened at 180.
They closed when CJ left and opened from inside at either skill. The test
checks the script objects. It does not drive through the opening.

[PC SLIDE_OBJECT](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script4.cpp#L622-L637)
returns success immediately when the object is already at the destination.
The [web handler](../../src/engine/ScmGameCommands.ts) now skips both the
collision query and the position write in that case. The
[regression](../../tests/scm-checkpoints-and-batch.test.ts) checks the
stationary case separately from blocked and moving panels.

## Hunter takeoff and landing

The [keyboard replay](../../tests/browser/flyHunter.ts) climbs from the
airstrip, waits for the script's altitude check, turns to face west and
flies through the ring. A sustained nose-down input tipped the Hunter
past vertical in an abandoned attempt. Short presses guided by pitch
and angular speed kept the second flight level enough to pass. The
landing lesson starts airborne, heading east. The replay lowers speed
and altitude together and holds the collective down at touchdown.

| Rule | PC | Android |
| --- | --- | --- |
| Altitude and heading of 80–100 degrees | 2050442, 2050544 | 2103324, 2103498 |
| Takeoff seconds for 100 and 70 | 45 and 60 at 2050976 | 60 and 80 at 2104022 |
| Landing initial forward speed | 15 at 2051663 | 15 at 2104757 |
| Stopping area around (308, 2502.31, 17.07) | 26.31 per axis at 2051895 | 26.31 per axis at 2105107 |
| Landing seconds for 100 and 70 on time alone | 30 and 45 at 2052195 | 40 and 60 at 2105407 |

Both lessons scored 100%. The sixth ranch reload retained grades of
92, 100, 78, 92, 100 and 100, flying skill 360, the licence notice,
60 passes and $95,492. Selection 9 opens Destroy Targets. At this point
the mission pass still depends on the remaining four grades.

## Destroy Targets and the two stunts

The [Hunter replay](../../tests/browser/flyTargets.ts) tracks the three
stationary trucks and the two moving SUVs in turn. It uses rockets and
the [mounted gun](PLANE_GUN_POSITIONS.md#paired-shots-and-aim), then
lands in the marked area. The earlier browser runs below used the PC
scoring schedule. Touch mode now grants the additional Android time.

| Check in the mission script | PC offset | Android offset |
| --- | ---: | ---: |
| Destroy Targets setup | 2053083 | 2106343 |
| SUV routes | 2053568, 2053680 | 2106828, 2106940 |
| Stopping check | 2054089 | 2107349 |
| Seconds for 100 and 70 on time alone | 80 and 105 at 2054389 | 110 and 140 at 2107649 |
| Loop pitch samples | 2055482, 2055686 | 2108886, 2109090 |
| Barrel roll samples | 2057162, 2057246 | 2110709, 2110793 |

The first loops ended at the hospital. The death came from the parachute
script while the pilot was still in the seat. In both versions PLCHUTE
checks IS_CHAR_IN_AIR at local offset 438, then downward velocity and
height. Its fatal animation runs at 2436 on PC and 2440 on Android.
The [PC command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script11.cpp#L2390-L2409)
checks the ped's airborne state. The browser now uses the player's
airborne flag and excludes occupied seats. The [seat regression](../../tests/script-airborne-occupant.test.ts)
checks drivers and passengers, including the transition after leaving.
The aircraft can still report that its wheels have left the ground.

The [PC pitch command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script10.cpp#L1861-L1871)
converts a negative pitch to its positive equivalent. A nose-down
10 degrees reads as 350. The [roll command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script9.cpp#L2563-L2572)
keeps the sign. The [matching](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L9074-L9095)
and [reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Automobile.cpp#L4787-L4806)
vehicle functions explain the units. Android arm64 shows the same
distinction at 0x43c3ec and 0x4358c8. The correction stays at the script
boundary. The [stunt replay](../../tests/browser/flyStunt.ts) flies both
rings with keyboard input and verifies the script accepted a full turn.

## Graduation and N.O.E.

The [connected campaign](../../tests/browser/flight-school-campaign.spec.ts)
earned 95, 95, 100 and 85 in the final four lessons. The last ranch reload
retained all ten grades, 600 flying skill, the licence, 61 mission passes
and $95,492. The school became a short-range marker and the airstrip
contact launched N.O.E.

The [next replay](../../tests/browser/desert6-flight.spec.ts) uses assisted
travel to the Rustler, cargo approach and final runway approach. It flies
through the checkpoint and stops on the runway with keyboard controls.
Touch mode gives the Rustler 2000 health at the heading command
at 1974891, following Android's health write at 2027040. The desktop
Rustler starts at 1000. The touch boarding test waits for the scripted
hangar placement after tapping Skip. A separate run played the full
73-second scene and continued through the ranch reload.
PC and Android create the checkpoint at 1972152 and 2024297, check for
a stop at 1974093 and 2026242 and pay $15,000 at 1981191 and 2033348.
The ranch reload retained $110,492, 62 passes, 61 progress and stage 6.
The contact opened [Stowaway](STOWAWAY.md). The full low-altitude trip
and a physical phone run remain open.

## Replaying lessons three through ten and N.O.E.

Supply the previous lesson's saved game. Each run writes the next slot
in its Playwright output directory. The tests assist travel to the school
and the save disc. The original script and flight physics run throughout
each attempt. Use a separate output directory for each run to retain the
previous save. The airport check accepts either lessons.json or circuit.json.
Set `SWEEP_CIRCUIT_RIGHT=1` on either circuit command to fly clockwise.

```sh
SWEEP_FLY_CIRCUIT_FROM=/path/to/lessons.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run3
SWEEP_FLY_CIRCUIT_FROM=/path/to/circuit.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run4
SWEEP_HUNTER_FROM=/path/to/circuitLanding.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run5
SWEEP_HUNTER_FROM=/path/to/hunter.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run6
SWEEP_HUNTER_FROM=/path/to/hunterLanding.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run7
SWEEP_STUNT_FROM=/path/to/targets.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run8
SWEEP_STUNT_FROM=/path/to/loop.json npx playwright test flight-school-campaign.spec.ts -g 'fly the circuit' --output=run9
SWEEP_GRADUATE_FROM=/path/to/roll.json npx playwright test flight-school-campaign.spec.ts -g 'graduate from' --output=run10
SWEEP_NOE_FROM=/path/to/graduation.json npx playwright test desert6-flight.spec.ts -g 'after flight school' --output=noe
SWEEP_AIRPORT_FROM=/path/to/circuit.json npx playwright test airport-licence.spec.ts --output=airport
```
