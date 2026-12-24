# The Da Nang Thang and touch aim through cover

## Mission objects and line of sight

The browser offered objects marked by MAKE_OBJECT_TARGETTABLE for touch aim. Its visibility check considered the fixed map and vehicles, but missed solid mission props held in place by kinematic bodies. A target behind a second portakabin remained selected even when a ray from the camera hit the nearer cabin. Treating all solid objects as blockers also fails. A large target's front face lies between the camera and its centre.

[ScriptObjectViews](../../src/simulation/ScriptObjectViews.ts) now gives the [aim check](../../src/input/aimVisibility.ts) the body of each eligible object. The ray checks solid script objects and accepts the first hit if it belongs to the target, even if it strikes another collider on that body. Other solid props block it. Sensors do not. A passenger's own car keeps its existing exception. The browser uses its touch camera and angular selection, so this check covers visibility only.

- The [matched PC player code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L1650-L1659) submits eligible objects to [EvaluateTarget](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L1871-L1888). Its [visibility routine](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L1467-L1496) checks the entity hit by the ray against the intended target.
- The [other PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/PlayerPed.cpp#L769-L790) agrees on the first hit at 0x60B550. Its destination expression reads entity1 again. The matched implementation and Android both read entity2.
- In the supplied modified Android 2.11.311 arm64 libGame.so, FindWeaponLockOnTarget checks CanBeTargetted at 0x5B97BC. EvaluateTarget calls LOSBlockedBetweenPeds at 0x5B9BF4. The routine saves the second argument at 0x5B9004, reads its position at 0x5B908C–0x5B90D4 and compares it with the first hit at 0x5B9120.
- The [two-object browser test](../../tests/browser/touch-object-target.spec.ts) checks acquisition, obstruction, removal of collision and withdrawal of target eligibility. The [physics tests](../../tests/aim-visibility.test.ts) cover compound bodies, moving cover, sensors, seats and walls.

## Rescue route

Load the 54-pass slot from [Amphibious Assault](AMPHIBIOUS_ASSAULT.md#connected-replay). The [rescue replay](../../tests/browser/wuzi5-rescue.spec.ts) follows recording 25, boards via the water marker and approaches the hold from above. Placing CJ directly at the visible marker at height 6.4 missed the entrance test. The actual script checks the volume between heights 8 and 12.2 and waits until CJ has stopped.

Inside the hold, CJ collects the ship's Tec-9 and armour. The guard's death enables the lock as a target. One Tec-9 hit reduces the lock's health from 1,000 to 950. Both scripts check for less than 999 and then break the lock. A sniper rifle is unnecessary. The campaign test checks the real collision hit and the resulting command, separately from the touch visibility test.

The crew survives, the bridge scene gives CJ a katana, and the replay switches back to the Tec-9 to defeat the captain. All four captives must be alive at the rendezvous. The script handles the boats. Travel between encounters, weapon selection, aiming and the opening movie skip are assisted. The test does not establish uninterrupted combat, sword fighting or touch accuracy against the tiny padlock.

| Event | PC WUZI5 | Android WUZI4 |
| --- | ---: | ---: |
| Enter the hold | 7257 | 7261 |
| Create the 48-round Tec-9 pickup | 7738 | 7742 |
| Enable lock targeting | 12055 | 12059 |
| Read lock health and break it | 12175, 12202 | 12179, 12206 |
| Restore player health | 16032 | 16043–16050 |
| Enter the bridge and receive a katana | 16368, 18569 | 16387, 18588 |
| Meet the captives and board the dinghy | 18949, 19451 | 18968, 19470 |
| Pay $15,000, award 30 respect and register WUZI_4 | 20715–20736 | 20734–20755 |

Offsets are decimal bytes relative to the mission. The PC script sets health to 100 after the rescue. Android reads stat 24. The web game runs the PC script, and the replay checks 100.

The reward and the next contact update occur on separate script ticks. In PC MAIN, WUZI waits before checking stage 5 at 68080–68103. FLOW waits 1,000 ms at 95280 and creates the garage contact at 96087–96134 when the syndicate stage is 9 and Woozie's stage is 5. The launch for mission 63 is at PC 69099 and Android 76310.

## Yay Ka-Boom-Boom

The [depot replay](../../tests/browser/syn7-depot.spec.ts) starts at the garage with 55 passes. CJ receives the Tampa, shoots the gate guards with the gun from the ship and takes the car into the factory. The test taps the on-screen Fire button. The script arms the car, makes CJ get out, starts a 40-second timer and clears it on reaching either exit volume. The garage objective opens only after CJ leaves the factory area.

| Event in SYN7 | PC | Android |
| --- | ---: | ---: |
| Play recording 483 | 5143 | 5114 |
| Show activation help and check button 17 | 8965, 8987 | 8936, 8958 |
| Start the armed phase | 9000 | 8975 |
| Order CJ out and show the timer | 10067, 10080 | 10042, 10055 |
| Clear the countdown | 10399 | 10374 |
| Return to the garage | 13389 | 13364 |
| Award $25,000 and 60 respect, register SYND_7 | 14767–14792 | 14742–14767 |

Android also accepts opcode 0x0A52 with argument 25 at 8964. The arm64 command handler dispatches to 0x44A32C and calls CTouchInterface::IsReleased at 0x44A34C. The web replay exercises button 17 through touch. It leaves the timing of the Android widget release untested.

Moving the car across the city immediately after the garage recording gave CJ an extra $470. MAIN had sampled the vehicle in the air and treated the assisted move as a jump. PC MAIN checks for airtime at 160523 and pays the amount in global 5208 at 161800. Android does the same at 172414 and 173691 using global 5304. The replay lets the car settle before travel and checks the mission payout against the balance immediately before returning home. The two guards, timer, area flag and pass reward are separate checks. Vehicle placement, re-entry, combat aim and travel on foot are assisted. The ramp jump, timed escape on foot and failure on timeout still need gameplay coverage.

## The ranch call

SYND exits when its stage reaches 10. MOB_SF then offers call 41. The [touch call test](../../tests/browser/desert-call.spec.ts) checks that the ranch contact is absent before CJ answers. After the conversation there is one DESERT thread, a contact with sprite 37, and a save disc with sprite 35. The number of available saves rises from 16 to 17. The test saves at the new disc, reloads, checks both locations and enters Monster.

| MAIN event, absolute decimal offset | PC | Android |
| --- | ---: | ---: |
| SYND checks for stage 10 | 68611 | 75822 |
| MOB_SF checks for stage 10 and offers call 41 | 184353–184385 | 196237–196269 |
| Start DESERT and create the save and contact | 184456–184527 | 196340–196411 |
| Launch mission 75 | 71094 | 78305 |

## Connected replay

Run each test from the previous test's exported save. The rescue and depot tests use assisted movement and combat. Neither test sets completion flags. The final test uses the Action button for the call and assists the trip to the ranch.

```sh
SWEEP_RESCUE_FROM=/path/to/ship.json npx playwright test wuzi5-rescue.spec.ts --workers=1
SWEEP_DEPOT_FROM=/path/to/rescue.json npx playwright test syn7-depot.spec.ts --workers=1
SWEEP_DESERT_FROM=/path/to/depot.json npx playwright test desert-call.spec.ts --workers=1
```

| Slot | Passes | Cash | Mission respect | Progress |
| --- | ---: | ---: | ---: | ---: |
| ship.json | 54 | $122,492 | 474 | 52 |
| rescue.json | 55 | $137,492 | 504 | 53 |
| depot.json | 56 | $162,492 | 564 | 54 |
| desert.json | 56 | $162,492 | 564 | 54 |

The amounts are from the connected run with a settled car. The [Monster replay](MONSTER.md#connected-replay) starts at the last slot and continues to Hijack.
