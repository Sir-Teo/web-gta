# Countryside saves and parked vehicle rewards

## The phone delay

The [Angel Pine test](../../tests/browser/angel-pine-checkpoint.spec.ts) starts
from a staged Badlands pass, waits for more than seven seconds of game time,
uses the disc and reloads. The original web save restarted the full 15-second
delay. With 8.1 seconds already elapsed, the answer prompt now appears about
7.5 seconds after launch. Startup and the phone script's sampling interval
account for part of that time. The [clock tests](../../tests/story-territory.test.ts)
also save twice and execute the elapsed-time calculation and strict comparison
from MAIN at the exact expiry and one millisecond later.

| Instruction | PC file offset | Supplied Android file offset |
|---|---:|---:|
| Badlands sets the delay to 15,000 ms | 1204441 | 1263030 |
| MOB_CAT starts the shared timer | 181907 | 193798 |
| MAIN reads the time and subtracts the start | 99673–99686 | 107486–107499 |
| MOB_CAT compares elapsed time with the delay | 181984 | 193875 |
| CAT launches Tanker Commander | 65695 | 72906 |
| CAT3 starts the trucking script | 1296891 | 1355376 |
| Register the CAT_3 pass | 1296974 | 1355459 |
| Mark the tanker job complete | 1297021 | 1355506 |
| Offer calls 24 and 15 | 182185, 182313 | 194076, 194204 |
| Create The Truth's contact thread | 182384 | 194275 |
| Launch Body Harvest | 66567 | 73778 |

The PC save contains [the game clock](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/SimpleVariablesSaveStructure.cpp#L60-L66),
[script globals and the last pass time](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/TheScripts.cpp#L1262-L1284).
The [load routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/TheScripts.cpp#L1115-L1136)
restores those script values. [REGISTER_MISSION_PASSED](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script3.cpp#L1242-L1248)
sets the timestamp used by [CJ's mood selection](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Audio/Entities/AEPedSpeechAudioEntity.cpp#L547-L556).
In the supplied ARM64 library the time references are at `0x563854` and
`0x563C28`. The last pass time is written at `0x56A8EC` through `0x56A8F8`,
read at `0x56B608` and used for the 180,000 ms window at `0x384000`.

A reload starts a new browser clock. The [shared timer code](../../src/simulation/phoneCheckpoint.ts)
stores elapsed game time and reconstructs the start on the new clock. A
negative start is valid. Early story checkpoints now also carry the age
of the last pass. Older saves without these optional fields retain their
previous behavior.

## All four first choices

The [shared campaign test](../../tests/browser/catalinaCampaign.ts) visits
Catalina through the phone contact, waits for four available choices and
moves the car to one marked destination. The four cases start from separate
Angel Pine saves. The bank route includes the Badlands photo objective.
The other three run the Badlands reward instructions. All use assisted
travel. The table gives decimal offsets for the launch and pass instructions
in each script file.

| First job | PC launch / pass | Android launch / pass | Reward in the tested route |
|---|---|---|---|
| [Local Liquor Store](../../tests/browser/cat1-quad.spec.ts) | 65645 / 1245026 | 72856 / 1303468 | $1,000 and stat 318 |
| [Small Town Bank](../../tests/browser/cat2-bank.spec.ts) | 65670 / 1275693 | 72881 / 1334153 | $10,000 and stat 315 |
| [Tanker Commander](../../tests/browser/cat3-tanker.spec.ts) | 65695 / 1296974 | 72906 / 1355459 | $5,000 on this delivery and the trucking contact |
| [Against All Odds](../../tests/browser/cat4-betting.spec.ts) | 65720 / 1316983 | 72931 / 1375452 | $2,000 after a $100 respray |

Each job increments the job counter at PC global byte 256 or Android 252.
Only the three robberies advance the robbery counter at PC 6080 or Android
11624. The four completion flags start at PC 2856 and Android 2852.
Comparing raw global numbers between builds would misidentify the job.

Local Liquor Store uses assisted quad positioning and pickups while Catalina
fires. Small Town Bank assists aim, travel and motorcycle remounts. Tanker
Commander assists alignment and travel. Against All Odds supplies a car
and $100, assists heading and weapon selection, and uses separate throws
for the door and safe. The getaway includes the four-star response,
boarding, a paid respray and the final drive into the cabin trigger.

Each route checks one completion flag and one new pass. The test saves at
the disc, reloads, answers calls 24 and 15, saves again and enters the
restored Truth marker. It checks for exactly one Body Harvest mission.
The [return to Catalina](COUNTRYSIDE_RETURN.md) continues from the tanker
save and follows the next three jobs. Alternate orders and continuous
travel without staging still need verification.

## Body Harvest and the Picador

| Parked vehicle action | PC | Supplied Android |
|---|---:|---:|
| INITIAL creates eight combines | 219926–220399 | 288043–288516 |
| INITIAL disables the eight slots | 220485–220534 | 288602–288651 |
| TRUTH1 enables all eight with count 101 | 1335211–1335260 | 1393680–1393729 |
| INITIAL creates Ryder's Picador with its plate | 215539 | 283656 |
| RYDER2 switches the Picador off | 812907 | 871983 |

The [PC save routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/TheCarGenerators.cpp#L112-L137)
stores used script placements by slot and the special plates. Map
placements are separate. [Loading](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/TheCarGenerators.cpp#L58-L78)
preserves the indices. The APK checks for a used slot with IPL ID zero
at `0x56D16C`, writes the two-byte index and 32-byte record at
`0x56D190` through `0x56D1B8`, and checks the loaded slot at `0x56D2D0`.

[Web checkpoints](../../src/simulation/parkedCarCheckpoint.ts) keep the
script placements, switches, ownership and plate table. The fleet must
refresh its records even when the restored count is unchanged. The short
story format runs INITIAL again and reapplies switches only to matching
models. Older full saves can recover these eight combines from the TRUTH1
counter and the original model-532 handles. For new saves an explicit
off switch wins.

The [browser tests](../../tests/browser/parked-rewards.spec.ts) run the
installed reward block separately. All eight slots are checked before
and after reload. For one farm, the test approaches from 148 m, waits
for the combine to appear and moves closer to check physics activation.
A legacy case removes the new table from a fresh slot. A separate test
runs RYDER2's switch instruction and verifies the disabled Picador and
plate through a short story save.

## Farm traffic during the day

[PC cargen.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/cargen.cpp#L328-L370)
checks the spawned vehicle's model. From 07:00 through 21:59 a tractor
or combine can acquire a worker driver. The nearest land node must
score strictly below 20 using both the height-weighted position and
the distance to a connecting segment. The first adjacency must be
loaded. A closed road is still eligible. If either check fails the
vehicle stays parked. The constants are in
[cargen.h](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/cargen.h#L63-L66).

The [route tests](../../tests/traffic-route.test.ts) check a score of
exactly 20 and a missing first neighbour. [WorldTraffic](../../src/simulation/WorldTraffic.ts)
starts the driver at cruise speed 7. The vehicle counts towards random
traffic. [WorldFleet](../../src/simulation/WorldFleet.ts) retains the
generator ID to prevent duplicate spawns and uses the 255-unit extended
removal range. The generator waits for the player to leave.

The [farm replay](../../tests/browser/farm-generators.spec.ts) stages
the time and enables the original generator after the paths load.
In Chromium, the combine at global 11472 took link 76 to 72 in area
18 at 07:00 and moved 12.8 m in 4.5 seconds. The tractor at 11452
started on link 104 to 92 at 21:00 and moved 9.4 m. At 22:00 and
06:00 respectively they stayed unoccupied and moved less than 5 cm
as the suspension settled. With the camera multiplier fixed at one,
the browser test then moves the vehicles just inside and outside each
removal range. The parked ones survived at 169 units but disappeared
at 171. Both driven vehicles survived at 254 and disappeared at 256.
A full circuit and a player taking the vehicle after a long chase
still need testing.

## Taking a parked vehicle

The [PC generator loop](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/cargen.cpp#L419-L455)
and [second PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/CarGenerator.cpp#L348-L378)
add 60,000 ms to the existing generation timestamp when the player takes
the vehicle. The time starts from the previous schedule, so the remaining
wait on boarding can be shorter than one minute. The generator also waits
for the player to leave its range. The normal timing and distance gates
have a [startup exception](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/cargen.cpp#L580-L612)
for nearby spawns. The APK adds 4 ms at `0x6C32C0`, tests the timer at
`0x6C3EEC`, adds 60,000 and sets the distance flag at
`0x6C3F80–0x6C3FA0` and clears the flag at `0x6C413C–0x6C4140`.

The [fleet](../../src/simulation/WorldFleet.ts) used a private timer while
the save code read the script slot. Both now use the same record. The
short story format appends a distance flag and remaining time when needed.
Four-field rows still load. The [lifetime tests](../../tests/browser/generator-lifetime.spec.ts)
take a car generated at 200 ms, save at 1,200 ms with 59,004 ms left and
restore at 2,000 ms. After the startup window, a distant visit before the
deadline leaves the flag set. At expiry the car stays absent until a
distant check and a return to the 140–160 m band.

A second test replaces a slot while a BMX is loading. The previous request
must neither publish a bike nor overwrite the new timer. An already parked
vehicle from a replaced slot is retired unless occupied or protected.
Rebuilding the list with the same script records leaves parked cars intact.
[SwitchOff](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/cargen.cpp#L107-L121)
and APK `0x6C328C` clear only the count. Switching off during loading no
longer creates a false theft delay.

## Ownership and police

The [generator](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/CarGenerator.cpp#L260-L269)
copies the script ownership flag to each new vehicle.
[Script-created cars](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1608-L1625)
already belong to the player. The [driver](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarAccessories.cpp#L1675-L1686)
and [passenger](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleCarSetPedInAsPassenger.cpp#L56-L66)
tasks claim an unowned vehicle once. The APK copies bit 3 to vehicle
bit 17 at `0x6C36CC–0x6C36DC`. It checks that bit and reports crime 6 at
`0x646D44–0x646D70` for a driver or `0x646400–0x646428` for a passenger.

The old web path registered theft when another occupant left. The new
[seat check](../../src/simulation/VehiclePool.ts) triggers on the player's
first successful entry, even within one frame. The
[wanted test](../../tests/browser/wanted.spec.ts) uses three generated cars
and a controlled [police presence](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Crime.cpp#L105-L122)
result. It checks an owned car, an unwitnessed passenger entry, a repeat
driver entry and a witnessed first drive. The two fresh claims each use
a 14 m witness check. The first queues a report and the second raises one
star.

Further checks include every farm's ground placement, older rewards and
saving actual parked vehicle bodies. Android evidence is static and comes
from the supplied modified 2.11.311 package.

## Reproduction

```sh
npx vitest run tests/story-territory.test.ts tests/campaign-checkpoint.test.ts tests/scm-car-generators.test.ts tests/vehicle-pool.test.ts
npx playwright test generator-lifetime.spec.ts wanted.spec.ts parked-rewards.spec.ts angel-pine-checkpoint.spec.ts --workers=1
SWEEP_VERIFY_CAT1=campaign npx playwright test cat1-quad.spec.ts --workers=1
SWEEP_BADLANDS=1 npx playwright test cat2-bank.spec.ts --workers=1
SWEEP_VERIFY_CAT3=campaign npx playwright test cat3-tanker.spec.ts --workers=1
SWEEP_VERIFY_CAT4=campaign npx playwright test cat4-betting.spec.ts --workers=1
```
