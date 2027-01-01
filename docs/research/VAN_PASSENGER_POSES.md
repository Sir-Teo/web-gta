# Van rear-seat positions and facing

CPed::SetPedPositionInCar at PC `0x5DF910` has a special transform for handling
animation group 13, used by the Pony, Rumpo, Burrito, ambulance and Enforcer:

- Passenger 1 (the left rear seat) moves 0.6 forward from its seat dummy and
  turns -pi/2 relative to the vehicle.
- Passenger 2 turns +pi/2 with no additional translation.
- The driver, front passenger and other animation groups retain their ordinary
  seat positions and facing.

The rear passengers therefore face inward. Source:
[Ped.cpp at the pinned PC reference](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Entity/Ped/Ped.cpp).
The native Z rotation maps to the same-signed renderer Y rotation; the extra
translation stays in the vehicle frame. The raw model dummy is unchanged.

`nativeCarSeatPose` now feeds script riders, CJ's passenger pose, recruited
street followers and seated police crews. Rendered bodies and bullet targets
share the adjusted point and facing. Before a head model is available, the
head-position fallback rotates its offset by that facing too. The Enforcer's
rear seated death pose uses CAR_DEAD_RHS, as DieInCar selects for all passengers,
while its driver uses CAR_DEAD_LHS.

## Getting into the Burrito

The [scripted boarding test](../../tests/browser/driver-selection.spec.ts)
uses model 482. The animation row for group 13 in the supplied
`handling.cfg` selects standard clips at the front. At the rear,
[the animation table](../../src/assets/vehicleAnimGroups.ts) maps
slots 6–7, 10–11 and 18–19 to the left and right `VAN_open_back`,
`VAN_getin_back` and `VAN_close_back` clips. The door approach uses
the final get-in translation with zero sideways seat offset. The
seated transform above takes over once the passenger boards.

The test tries a locked handle, retries with the door unlocked and
checks both rear doors moving at once. It samples the left and right
get-in clips on the actors and checks that both doors close before
the seats fill. A separate case checks the front passenger. This
does not measure clearance between actors at the rear opening or
the transition into the seated pose against PC footage.

### Suspension rebound while loading

A repeated test hit an intermittent failure before the first pose.
The van had four grounded wheels but was moving upwards at 2.69 m/s.
With two physics steps in the same frame, the second step applied
the exit-speed check while the clip promise was pending. This
cancelled the order before the actor tried the locked handle.

The [entry task](../../src/simulation/WorldPedestrians.ts) now waits
for a phase before testing whether the vehicle is moving too fast.
The speed checks during the actual animation still apply. The
regression sets the measured vertical velocity for two steps, restores
it and checks that the door stays reserved, the handle rattles and
the actor finishes outside. Five paired Chromium repeats covered the
rebound case and simultaneous boarding.

Focused algorithm checks cover the native offsets and groups, fallback aim and
head-ray intersections, and Enforcer rendering/target binding. The live native
Burrito check measures actual character-root positions and forward vectors for
all four scripted seats, CJ's rear seat and both recruited rear passengers.
The ordinary-car and passenger-combat regressions pass alongside it. Logs:
`artifacts/van-passenger-browser.log`; screenshot: `artifacts/van-passengers.png`.

This verifies this native seating transform and its host bindings. Complete
native boarding/exit tasks, van drive-by choreography and the combine's separate
chassis/seat transform remain outside this change.

The full unit suite passes 5,371 tests with 51 skipped on October 25. All three
combined car/street/van browser checks pass. Logs:
`artifacts/final-unit-tests.log` and `artifacts/van-passenger-build.log`.
