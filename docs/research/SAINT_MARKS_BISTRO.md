# Saint Mark’s Bistro

The browser run started at Verdant Meadows with the 76-pass save from
[High Noon](MISAPPROPRIATION.md#high-noon). It used a jetpack to reach
Caligula’s, walked into the casino and took the mission at the contact
marker. On the way back to the airport CJ picked up armour on the field.
The outbound Shamal flew east to the mission transition.

The PC mission counts 19 deaths. At the kitchen exit the counter read 16,
including Forelli. The last three guards started in the courtyard and
could move up the steps once Forelli was down. One attempt died on those
steps. The connected run used the combat shotgun at the bottom of the
stairs and reached the return flight with 15.2 health left.

Playwright sent keyboard and mouse input, with positions, aim and mission
state read from the running game. The run used the normal cutscene skips.
It supplied no health, armour, weapons, movement, kills or mission flags.

Touch mode also applies the armour grant in APK block 92 at +7031.
It adds 100 up to the player's current maximum. The web hook runs as
the asset wait finishes at +6981, before a guard spawn can suspend and
retry. The [script test](../../tests/android-mission-orders.test.ts)
checks the loading branch and the upgraded cap of 150.

## Braking on the return flight

The first return flight touched down at Las Venturas and travelled over
400 metres with the brake held. The game still classified the Shamal as
airborne. It lost the plane and failed the mission. The previous Freefall
landing had also overshot the intended stopping point.

The Shamal’s collision box extends 1.152 metres below the origin. The old
ground test allowed another 0.8 metres, leaving its threshold above the
deployed wheels, which extend about two metres below the origin. The
aircraft now also checks the original suspension lines for ground contact
when the wheels are down. The contact tolerance does not change the range
used for wheel lighting. Retracted gear cannot supply a ground contact.

In the [runway test](../../tests/browser/aircraft-brakes.spec.ts) the
Shamal accelerated past 16 m/s and the player applied the brake. Before
the fix it was still moving at 24.4 m/s six seconds later. With the fix it
stopped within 60 metres without damage.

## Forelli’s retreat

The first runs sometimes left Forelli in the dining room indefinitely.
The script checks the same half-metre box each time it tests whether he
can leave for the kitchen. He entered it at Y 491.916 and the script set
his heading, ordered him to stay in place and started his attack. His
remaining walk speed carried him back to Y 492.016 as he turned. The box
ends at 491.947. The retreat was still waiting after 23 seconds.

A stationary guard now drops the previous stride when ordered to hold
position at zero target speed. Explicit movement orders still work.
The [regression test](../../tests/browser/script-go-to-point.spec.ts)
measured 14 cm of drift before the change and requires less than 2 cm.

On the campaign replay after the fix he stayed at Y 491.916 until CJ
descended. The original script then advanced from stage 2 to 3, sent him
down the stairs at stage 4 and reached stage 6 in the kitchen.

## Connected pass

The next run used the pistol, combat shotgun and Micro SMG from the
High Noon save. Forelli reached the yard. CJ cleared the kitchen, caught
him from the stairs and fought the last three guards outside. CJ boarded
the return flight with 81.2 health and no armour.

With the landing gear down and the brake held, the Shamal came to rest
at (1477.69, 1640.52, 11.80) with all 1000 vehicle health remaining.
The script registered CASIN10, moved both progress and passes from 76
to 77, added $20,000 and raised respect from 689 to 724. No script errors,
skipped opcodes or subsystem faults were reported.

## Leaving the airport

A second flight stopped at (1476.43, 1648.63). In both runs, while CJ
walked east towards the airport gate, the empty Shamal fell through the
unloaded runway. The mission was already complete. The flight exception
for a plane created in the air had survived landing. Even an ordinary
parked aircraft could keep using a cached ground check after losing the
terrain under it.

Landing now clears the initial flight exception. Parked aircraft
invalidate their ground check when leaving the collision window. The
[parking test](../../tests/browser/aircraft-parking.spec.ts) stages the
last half metre of landing and a second parked jet, visits the gate and
returns. Both aircraft resume within 10 cm of their original heights.

The first campaign branch continued on foot past the airport gate,
answered calls 51, 25 and 38, picked up the Las Venturas armour at
(2106, 1004) and saved at Four Dragons. The slot reloaded with 77 passes,
77 progress, 724 respect, $170,492, full health and full armour.
