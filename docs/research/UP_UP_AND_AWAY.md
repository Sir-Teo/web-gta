# Up, Up and Away!

HEIST5 is block 100. Its opening cutscene is HEIST6A. The table compares the
packaged PC script with the supplied modified Android 2.11.311 build. Offsets
are decimal bytes from each main.scm. The runtime measurements come from
the browser. Android playback and hardware controls remain untested.

| Script check | PC | Android |
| --- | ---: | ---: |
| Return to the street and record the casino door | 2360797, 2360939 | 2412584, 2412726 |
| Spawn the Leviathan and attach its magnet | 2361731, 2361764 | 2413518, 2413551 |
| Lock and freeze the helicopter | 2361771, 2361793 | 2413558, 2413580 |
| Send the Patriot to the gate and request opening | 2364563, 2364868 | 2416361, 2416666 |
| Detect entry to the depot | 2365829 | 2417627 |
| Mount weapon 38 | 2366731 | 2418571 |
| Unlock and unfreeze after the fight | 2367798, 2367820 | 2419620, 2419642 |
| Create the van and show WINCH_V | 2368159, 2368518 | 2419981, 2420340 |
| Read the vehicle on the hook | 2368609 | 2420431 |
| Check the stopped van and its ground contact | 2369118, 2369384 | 2420940, 2421206 |
| Release the load and check landing | 2370644, 2370776 | 2422466, 2422598 |
| Order CJ out of the aircraft, then walk to the handoff | 2371338, 2371510 | 2423160, 2423332 |
| Register HEIST_5 | 2373733 | 2425555 |

## Repairs and evidence

- **Landing softlock.** The script disabled player input and waited for CJ
  to leave. The player task adapter only checked passengers, bikes and
  cars. Two assisted deliveries reached the wait at relative offset 11405
  and stayed there with the pilot seated. The task now uses the same
  ground exit checks, clips and collision restoration as manual exit. The
  [driver tests](../../tests/browser/script-pilot-exit.spec.ts) cover a
  Leviathan, Beagle and Dinghy on the ground with input disabled.
- **Mounted gun.** The weapon switched but CJ remained in the chase
  camera. The [attachment test](../../tests/browser/script-player-on-object.spec.ts)
  checks the centred sight, fire, dismount input and return to the old weapon.
  The implementation follows gta-reversed `7beed6d04d` under
  `source/game_sa`, specifically `Entity/Ped/Ped.cpp` lines 3123–3176,
  `Hud.cpp` lines 700–734 and `ControllerConfigManager.cpp` line 1458.
  The mounted view covers instant-hit guns. The pool cue object retains
  its special handling.
- **Winch access.** The [rope model](../FIDELITY_AUDIT.md#cranes-and-their-ropes-october-11-2026) reads
  the turret axis and Fire. The keyboard has Num 2 to lower, Num 8 to
  raise and Ctrl to release. [Touch](../../tests/browser/touch-winch.spec.ts)
  replaces Rocket with Winch while equipped. Drag vertically to move the
  magnet and tap to release. A [standard controller](../../tests/gamepad-input.test.ts)
  uses D-pad down and up plus Circle or B. The right stick remains available
  for the camera. These bindings are browser choices. [WINCH_V](../../tests/touch-gxt-text.test.ts)
  changes with the active input device.
- **Casino staff.** MAIN checks CJ's area and entrance at 155033 and
  155059. The casino ambience script places two bartenders and three
  guards at 667, 683, 852, 868 and 884. With the door recorded and the
  street visible, they fell about 21 metres before the terrain unloaded.
  The browser now stores the area when it creates the scripted spot.
  For a recorded interior door while outdoors, it compares the distances
  to the street and interior ends. This is a browser approximation.
  The [door test](../../tests/browser/script-entry-exit-history.spec.ts)
  checks five inactive interior bodies and one active street placement.
  Mission-owned placements also request collision through the same path as
  CREATE_CHAR, as indicated in the partial reference implementation in
  `Scripts/Commands/CharacterCommands.cpp` lines 2944–2957.

## What the tests exercise

The [depot test](../../tests/browser/heist5-gate.spec.ts) skips the intro,
stages the approach outside and waits for the original Patriot to trigger
both GATEOS scripts. It checks each sliding panel against its own endpoint,
then uses W to cross on foot as the jeep drives out.

The [full mission test](../../tests/browser/heist5-fuel.spec.ts) sets the
city unlock and starting armour, lets the 54-second opening play and
stages the approach, roof, helipad, pickup hover and landing. It aims at
the Hunters and guides the loaded aircraft with velocity and heading
inputs. The route over the city is continuous. The game handles weapon
damage, the two kills before the timeout, boarding, magnet contact, the
suspended van, release, landing checks, the exit and walk, and the award.
It grants one pass, one progress point, one story increment and 25 respect.
Unassisted navigation, combat difficulty, the alternate entry with a
military vehicle and touch-only completion still need playtesting.
