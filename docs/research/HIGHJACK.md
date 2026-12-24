# Highjack (TORENO2, block 76)

The web build targets the PC mission. The supplied modified Android 2.11.311
package provides a second script and a compiled arm64 reference. Script
offsets below are absolute decimal byte positions in PC `main.scm` and Android `mainv1.scm`.
The mobile mission uses different locals for the cab, bike and tanker.

| Script action | PC | Android |
| --- | ---: | ---: |
| Load DESERT2 | 1926792 | 1979629 |
| Attach tanker to cab | 1928478 | 1981319 |
| Check the angled area alongside the cab | 1929997 | 1982838 |
| Display HOLD_1 | 1930100 | 1982941 |
| Require more than 3,500 ms in position | 1930203 | 1983044 |
| Attach the bike to the cab | 1930225 | 1983066 |
| Remove Cesar from the bike while preserving his position | 1932080 | 1984921 |
| Test the delivery position | 1934695 | 1987540 |
| Detach the tanker for scripted staging | 1935107 | 1987952 |
| Attach the tanker again | 1935227 | 1988072 |
| Clear CJ's tasks immediately | 1935235 | 1988080 |
| Place CJ beside the truck | 1935240 | 1988085 |
| Put Cesar in the driver's seat | 1935339 | 1988184 |
| Order the drive to (-2053.3, 178.8, 27.8) | 1935347 | 1988192 |
| Pay $7,000 and register DESERT2 | 1936898, 1936922 | 1989743, 1989767 |
| Check destruction of cab and tanker | 1937158, 1937199 | 1990003, 1990044 |

## Two ways the delivery could look successful while the rig was broken

**Streaming.** The scripted cab could keep driving outside the loaded
terrain while the trailer slept. In a reproduction their tow points were
107.43 m apart and the link still reported attached. The trailer now uses
the cab's active range and remote road height. Both remote bodies exchange
the same four impulses and test for separation. Returning to live collision
still requires ground support. A replacement link or disposal also releases
the old references and collision filter.

The order follows gta-reversed `7beed6d04d`,
`Entity/Vehicle/Automobile.cpp` lines 1004–1014 and Android
`libGame.so` at 0x6A9288, 0x6A929C, 0x6A92C4 and 0x6A92D4.
The PC link updates at 0x6DFC50 and 0x6E0050 are wrappers. The existing
[impulse implementation](../../src/simulation/nativeTowLink.ts) uses the
iOS functions at 0x100481EB4 and 0x100482240. See also
`CTrailer::SetTowLink` in `Trailer.cpp` and the two reference
registrations at Android 0x6D2D80 and 0x6D2D90.

**Driver handoff.** A seated SET_CHAR_COORDINATES moves the vehicle.
Clearing only the script queue left CJ in the cab when the script placed
him on foot. Moving him then pulled the cab off the trailer. The immediate
task abort now releases the seat before the next instruction. A player's
exit keeps a running engine on and seating a new driver clears the
driverless state. The frozen aircraft exit in CASINO9 retains its own path.

PC `CharacterCommands.cpp` calls `CPedIntelligence::FlushImmediately`.
The task manager passes immediate priority (2). At Android 0x5B1CF0 and
0x684D1C the same path reaches `CTaskSimpleCarDrive::MakeAbortable`
(0x63BCEC, PC wrapper 0x63C670). The priority check at 0x63BD08 precedes
door selection at 0x63BD38 and the call to set the ped out at 0x63BD74.
`CVehicle::RemoveDriver` (PC 0x6D1950, Android 0x6DC028) exempts
the player from engine shutdown.

## Replay scope

Use the [browser commands](../port/README.md#replay-highjack). The old
sweep attacked a required driver because the truck had a red marker.
The revised helper supplies boarding, approach, speed matching and travel
to the delivery area. It only moves a connected pair. The script controls
the timer, transfer, struggle, final driver change, payout and cleanup.
After reaching the garage it explicitly detaches both vehicles, places
them for the shot and restores the link before handing over the wheel.
The test also measures the final drive and checks the balance change from
the garage, since income on the approach can vary. The full opening runs
when a scenario directory is set.

The [tow tests](../../tests/browser/trailer-tow.spec.ts) isolate remote
physics, re-entry, reference cleanup and immediate task aborts. The
[passenger regression](../../tests/browser/script-player-passenger.spec.ts)
also exercises FINALEC's two original seat-switch commands at PC bytes
2690516–2690601. CJ's seated clip can start in the first physics step of
a ride. Boarding now clears older on-foot reactions while preserving a
seated clip already playing for the active task.

These checks leave manual riding and steering, Android device timing and visual parity open.

## Ranch bike placement

The [ranch campaign replay](../../tests/browser/toreno2-highjack.spec.ts) exposed a failure before the freeway. The mission creates a PCJ-600 at height 10.8 and sets its heading to 32.7 degrees at PC 1927359–1927382 and Android 1980196–1980219. Adding the model offset put its centre at 11.315. The surface was at 11.342. The parked bike went to sleep with its hull inside the ground. On mounting, the bike rose at over 4 m/s in one trace. Another run threw CJ off before Cesar got on.

The [matched PC creation routine](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1577-L1626) and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/CarCtrl.cpp#L300-L334) distinguish immediate placement from mission cleanup. The [cleanup wrapper](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/MissionCleanup.cpp#L106-L110) gives address 0x4652D0. The [matched body](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L1647-L1687) waits for collision and placements, then calls [CBike::PlaceOnRoadProperly](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L3257-L3335). The Android cleanup at 0x40DCE4 checks type 9 at 0x40DDFC and calls the bike routine at 0x40DED4 via 0x7FBD10. That routine starts at 0x6BC78C.

[WorldFleet](../../src/simulation/WorldFleet.ts) now defers this road placement for mission bikes. A change of heading keeps the pending placement. Moving the bike replaces it. The [placement checks](../../tests/browser/script-road-spawn.spec.ts) measure the initial height, then 11.929 at rest and the same heading, and check that the rider stays on. They cover a distant road and a move before the original terrain loads.

## Connected replay

Starting with the [save after call 42](MONSTER.md#connected-replay), the test places CJ beside the bike and taps Enter. The script accepted the hold after 3,534 ms and transferred Cesar. The tow link survived the garage sequence. Cesar drove over 41 metres. The $7,000 payment brought the balance to $174,492. The Doherty save reloaded at 58 passes, 56 progress units and 564 mission respect. The test assists travel, cab speed matching, entry to the cab and delivery.

The [call test](../../tests/browser/desert-call.spec.ts) accepts call 43, checks that the contact changes to sprite 42, saves at the ranch and reloads into Interdiction. The call and marker are at PC MAIN 184735–184811 and Android 196619–196695. Mission 77 launches at PC 71234 and Android 78445.

```sh
SWEEP_HIGHJACK_FROM=/path/to/hijack.json npx playwright test toreno2-highjack.spec.ts --workers=1
SWEEP_INTERDICTION_FROM=/path/to/highjack.json npx playwright test desert-call.spec.ts --grep 'call 43' --workers=1
```
