# Amphibious Assault and the flight to the next ship

## Connected replay

The [next three replays](DA_NANG_THANG.md#connected-replay) use the ship save to reach the ranch.

Start at Doherty with the [night save after Lure](RAN_FA_LI_AND_LURE.md#connected-replay). The first test exports ship.json. The second loads it and returns to Woozie.

```sh
SWEEP_ASSAULT_FROM=/path/to/swim2.json npx playwright test wuzi2-assault.spec.ts --workers=1
SWEEP_FLIGHT_FROM=/path/to/ship.json npx playwright test wuzi5-flight.spec.ts --workers=1
```

The [ship replay](../../tests/browser/wuzi2-assault.spec.ts) starts with 53 passes, 100 lung capacity and $111,492. It follows the pier sequence and taps Dive on a mobile viewport. The test places CJ under the live second beam while the mission reports swim state 4. The searchlight detects the position, but the patrol stays inactive. It then places CJ at the surface of the same beam. The patrol responds. Moving a treading swimmer several metres down without diving had alerted the patrol because the script reads the swim task's state.

The boarding test checks the transition from swimming at the platform to standing on it. At the plant marker the alarm must allow entry. Tapping Enter advances the mission to WZI2_32. Returning to shore pays $11,000 and adds 25 mission respect. The next save restores 54 passes, 52 progress units, $122,492, 474 mission respect and Woozie stage 4. The contact starts The Da Nang Thang.

The [helicopter replay](../../tests/browser/wuzi5-flight.spec.ts) lets the pilot and recording fly the route. It checks minigun selection, CJ's position relative to the airborne helicopter, the scripted hit to 300 vehicle health and the handoff to swimming with the knife selected and no minigun. The observed 100 to 75 player health change follows the mission's integer division by four and multiplication by three.

Both tests use assisted travel to the contact and skip the opening movie. The first also stages positions between the pier, training area, beam, platform, bug and shore. It leaves swim state, detection, button handling, rewards and cleanup to the game. The replay does not establish continuous swimming, platform climbing, evading the ship guards or completion of the rescue on the second ship.

## Swimming corrections

The [PC swim task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleSwim.cpp#L440-L581) and the supplied Android 2.11.311 arm64 libGame.so at 0x68DBBC agree on the following rules.

- In the last 0.65 units below the surface, a swimmer facing level or up gets a target depth based on the updated pitch. Android 0x68E124–0x68E1FC applies the normal speed correction. The web build turned CJ upward but omitted the depth correction. At a pitch of 0.4 radians, starting 0.25 below the surface, a 1/50-second step moved up 0.001 instead of down 0.019.
- A swimmer pitched downward still turns as the previous rotation rate decays in deep water. Android 0x68E080–0x68E0B8 adds that change to pitch.
- Android 0x68E200–0x68E234 limits the ped origin to −69 before movement and removes downward speed. The web build allowed the swimmer to continue below that limit. The correction keeps upward momentum, moves the physics body and resets downward motion carried into the next stroke. The renderer tracks feet one unit below the ped origin.

[Swim calculations](../../src/simulation/nativeSwim.ts) and [movement](../../src/simulation/Simulation.ts) use the game's 1/50-second velocity units and the browser's actual physics step. [Calculation tests](../../tests/native-swim-core.test.ts) cover the depth threshold and direction. [Simulation tests](../../tests/swim-integration.test.ts) include rising from the limit and returning to tread at 30 and 60 steps per second.

## PC and Android script evidence

Offsets below are decimal bytes relative to each mission, except for the absolute MAIN locations. The package comparison is static. Android changes local indices and the prompt command.

| Event | PC | Android |
| --- | --- | --- |
| WUZI2 checks water at the platform, then requires being out of water | 7495, 7640 | 7611, 7784 |
| Read swim state and check any searchlight | 8047, 20193 | 8184, 20330 |
| Prompt, plant input and return marker | 7828, 7848 (pad 15), 7884 | 7972, 7987 (widget 69), 8021 |
| Register WUZI_2 | 26595 | 26760 |
| MAIN launches 57 from Woozie stage 4 | 68536, 68580 | 75747, 75791 |
| Attach player with weapon 38 and start recording 25 | WUZI5 at 1774, 1806 | WUZI4 at 1774, 1806 |
| Slow playback, apply vehicle hit, give knife and set player health | 2369, 2782, 3642, 4006 | 2369, 2782, 3642, 4006 |

The [second PC codebase](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script9.cpp#L243-L287) identifies the first lit searchlight by slot and reference number. The script separately decides whether that detection alerts a patrol.
