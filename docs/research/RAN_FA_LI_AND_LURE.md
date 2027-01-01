# Woozie's airport delivery, decoy and swimming requirement

## Connected replay

Start with the [Mountain Cloud Boys](MOUNTAIN_CLOUD_BOYS.md#connected-replay) slot. Use the JSON attachment from each test as the input to the next one. The tests load the existing game at Doherty, enter the contact marker and check the next save through the game.

```sh
SWEEP_RAN_FROM=/path/to/mountain.json npx playwright test farlie4-campaign.spec.ts --workers=1
SWEEP_LURE_FROM=/path/to/ran.json npx playwright test driv6-lure.spec.ts --workers=1
SWEEP_SWIM_FROM=/path/to/lure.json npx playwright test wuzi2-training.spec.ts --workers=1
```

| Reloaded slot | Cash | Mission respect | Passes | Progress | Woozie stage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mountain Cloud Boys | $97,492 | 414 | 51 | 49 | 1 |
| Ran Fa Li | $103,492 | 429 | 52 | 50 | 2 |
| Lure | $111,492 | 449 | 53 | 51 | 3 |

- [Ran Fa Li](../../tests/browser/farlie4-campaign.spec.ts) checks the prompt after leaving the Manana, the truck blockade, passenger fire and the damage counter. Pay 'n' Spray closes, records one respray and restores the script's 3,000 health and 100 on the counter. The final pursuers spawn before the delivery. The save launches Lure.
- [Lure](../../tests/browser/driv6-lure.spec.ts) waits for the Sanchez crews to shoot at the Rancher. It checks the initial 9,000 health, damage, all seven route flags, the finish, removal of the counter and the reward. For example, 8,358.75 health displayed 89 after the script subtracted 3,000 and divided by 60.
- The separate Lure failure test sets Rancher health to 5,400, 3,600 and 3,000. The script changed both front doors from intact to damaged, then damaged and open, then missing. It removed the meter at zero and displayed DRV6_16. After the ten-second timer and the phone exchange, DRV6_7 appeared. The campaign kept the Ran Fa Li reward and the same marker launched DRIV6 again.
- [Amphibious Assault](../../tests/browser/wuzi2-training.spec.ts) reached W2_ALT at 0 and 50 lung capacity without advancing the story. Repeated dives and recovery raised stat 225 to 100. Reloading daytime saves at 13:16 and 19:18 produced MTIME1 at the marker. A third reload at 01:20 kept the stat and opened WOOZIE2 on arrival. The script requires **more than 50** and a start between 20:00 inclusive and 06:00 exclusive.

In the successful runs, travel, boarding, leaving the car, placement in deep water and cutscene skips are assisted. The game controls attacks, vehicle damage, repairs, lung gains, elapsed time, save time advances and mission rewards. Live fire and streaming can change the timing. Continuous driving and natural door loss under sustained gunfire remain open. [The next replay](AMPHIBIOUS_ASSAULT.md) completes Amphibious Assault with assisted travel and follows the helicopter in The Da Nang Thang.

## Script comparison

These are decimal byte offsets from the PC and supplied modified Android 2.11.311 MAIN.SCM files. Mission offsets are relative to their respective script. The first row uses absolute file offsets.

| Check | PC | Android arm64 package |
| --- | --- | --- |
| MAIN launches 54 and 55, then checks stat 225 and time for 56 | 68297, 68349, 68371–68528 | 75508, 75560, 75582–75739 |
| FARLIE4 sets health, displays F4_D, checks respray, restores health, requests re-entry, registers FAR_4 | 828, 1580, 1865, 1877, 1998, 8062 | 832, 1584, 1861, 1873, 1994, 8058 |
| DRIV6 displays DRV6_18, sets health, computes damage, enables strong vehicle, registers FAR_5 | 1382, 1412, 3313–3321, 4531, 12788 | 1386, 1416, 3317–3325, 4535, 12792 |
| DRIV6 controls the doors, exposes the decoy and checks the timer before failure | 3411–3620, 3712, 4210, 4321 | 3415–3624, 3716, 4214, 4325 |
| WUZI2 loads W2_ALT or WOOZIE2 | 124, 264 | 124, 264 |

Woozie's stage uses global byte 2172 on PC and 2168 on Android. The damage counters use 29000 and 7744 on PC and 34468 and 13292 on Android. The browser follows the PC script addresses. The Android comparison is static.

## Motorcycle crash damage

[WorldBike](../../src/simulation/WorldBike.ts) previously ran the ejection check and charged crash damage only to quads. SET_CAR_STRONG also had no field to set on either vehicle. The [matched PC implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L527-L643) supplies the bike logic. The [second PC source](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Bike.cpp#L633-L635) identifies the original call at 0x6B8EC0.

The supplied APK's libGame.so at 0x6B5F5C checks damage permission before ejection, records a vehicle ram as weapon 49, then checks collision proof. A building contact whose normal projects more than 0.6 along the bike's up axis causes no health loss. Subtract 25 from the scaled impact before multiplying by the handling damage coefficient. The first hit that crosses one health leaves one. A bike still takes the hit if its rider falls. A quad uses the automobile calculation and stops on ejection.

| Vehicle taking the hit | Normal loss | Strong loss |
| --- | ---: | ---: |
| Player's vehicle | 1/2 | 1/6 |
| Other vehicle rammed by the player | 1/1.5 | 1/12 |
| Other vehicle | 1/4 | 1/12 |

Android 0x6B5FAC calls ReduceVehicleDamage at 0x6DB228. Android uses 0.95 normally and 0.42 at full completion. The browser uses the [PC values](VEHICLE_DAMAGE_GATES.md) of 1 and 0.5 for the player's stand and health checks. Both use the original impact for ejection. The bike routine lacks the automobile's player-only collision gate. Weapon protection stays separate.

The [bike](../../tests/bike-crash-damage.test.ts) and [quad](../../tests/quad-crash-damage.test.ts) tests cover those differences. The [wall replay](../../tests/browser/bike-driver-crash.spec.ts) uses the mission command to strengthen one bike in each pair. The same impact reduced health from 1,000 to 990.295 normally and 996.765 with protection, whether the driver stayed on or fell. Fixed scenery is classified using physics bodies and the prop registry. Police wanted-level changes and rider dialogue on impact still need separate checks.
