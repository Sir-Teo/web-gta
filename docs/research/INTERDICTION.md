# Interdiction

## Station and helicopter defence

The PC script and the supplied Android 2.11.311 build both place CJ's
feet one metre below the station floor. With the area fully loaded, the
web replay measured 40.4297 at his feet and 41.4297 on the mesh. The
controller missed the floor and fell out of the shot during the walk.

The reference is gta-reversed `7beed6d04d`, `CharacterCommands.cpp`
and `CRunningScript::SetCharCoordinates` in `Scripts/RunningScript.cpp`.
The command adds the pedestrian's base offset. The web controller works
in foot coordinates. On release from placement, a standing pedestrian
can now recover a walkable floor at the native origin. The check accepts
up to 2 cm of penetration or up to 4.5 cm of clearance, including the
controller's 2.5 cm gap. [Driving school](DRIVING_SCHOOL.md) exercises
the clearance case. The live and incoming-terrain checks use
the same candidate pose. A ceiling can veto the move. Ordinary walking,
crouching and the maximum step height are unchanged.

The [station test](../../tests/browser/des3-placement.spec.ts) uses the PC
camera, placement and walk instructions from the mission. It checks the
authored height, the walk and the final position. In the repaired run CJ
was grounded 0.29 m from the mark. [Placement tests](../../tests/character-movement.test.ts)
cover solid, triangle and heightfield floors with and without walls.

## Damage paths

The transport starts with 5,000 health. The script sets collision
protection and limits damage to the player. The ordinary hard-landing
path used to ignore those flags. Cars and quads also had gaps in their
impact checks. See `CAutomobile::VehicleDamage` in
`Entity/Vehicle/Automobile.cpp` and Android arm64 `libGame.so` at
`0x6A483C` and `0x6A4964–0x6A49A4`. The collision check precedes
quad ejection. The source check permits a player vehicle to ram a
protected target. Collision protection still applies to the player's
vehicle. [Aircraft](../../tests/aircraft-collision-proofs.test.ts),
[cars](../../tests/car-last-damage.test.ts) and
[quads](../../tests/quad-crash-damage.test.ts) have independent tests.

The mission itself checks each attacker against a box extending 40
units from the transport on each axis. Once the timer exceeds 50 ms,
it takes five health points if either is close and health exceeds 100.
At 300 or less the script orders an emergency descent. A burning aircraft
can still explode on contact. In a hands-off run the transport reached
100, struck the ground and triggered `AIR1_08` followed by `M_FAIL`.
Ordinary collision damage and this scripted failure have separate tests
and traces. The earlier recording lacked the health history needed to
attribute that particular loss.

## Script locations

Absolute decimal byte offsets in PC `main.scm` and the supplied modified
APK's `assets/data/script/mainv1.scm`. The transport is PC local 74
and Android local 82. The APK comparison is static.

| Event | PC | Android |
| --- | ---: | ---: |
| Load DESERT3 | 1945943 | 1998484 |
| Place CJ and start the walk | 1947121, 1947151 | 1999658, 1999688 |
| Create the launcher with 40 rounds | 1948206 | 2000739 |
| Seat CJ as passenger zero | 1951143 | 2003695 |
| Show AIR1_06 | 1954037 | 2006589 |
| Create 20 spare rockets on the summit | 1954186 | 2006738 |
| Check attackers and update health | 1954316–1954597 | 2006872–2007153 |
| Switch the first attacker to its final approach | 1954710 | 2007266 |
| Show AIR1_09 and check for pickup on foot | 1957015, 1957385 | 2009581, 2009955 |
| Remove the collected object and show AIR1_10 after dialogue | 1957444, 1958097 | 2010014, 2010667 |
| Check for return to the garage on foot | 1958444 | 2011014 |
| Check for a dead transport and show AIR1_08 | 1959422, 1959441 | 2011992, 2012011 |
| Initialise the 80-second cargo descent | 1959620 | 2012190 |
| Set health, collision protection and damage source | 1960558–1960603 | 2013135–2013180 |
| Check 300 health and order the crash | 1961193, 1961226 | 2013770, 2013803 |
| Award $1,000, register DESERT3 and set stat 330 | 1969905–1969944 | 2022050–2022089 |

## Browser replay

The [assisted replay](../../tests/browser/des3-interdiction.spec.ts) launches
block 77 directly. Set `SWEEP_SCENARIO_DIR` as shown in the
[run instructions](../port/README.md#replay-interdiction) for the full
118-second opening. The test stages access to the region, equipment,
travel, aiming, firing and the two on-foot markers. It leaves the
passenger ride, attacker waves, damage, cargo descent, dialogue and
mission result to the game.

In the first checked run CJ started with 600 M4 rounds and used 328.
The transport retained 2,130 health. The mission registered DESERT3,
paid $1,000, cleared wanted level, advanced the story and set stat 330.
The repeat setup equips standard body armour at launch. Manual play
from a campaign save remains open.

## Connected replay

The same test can start with the [58-pass ranch save](HIGHJACK.md#connected-replay)
after call 43. It uses the launcher and both ammunition pickups without
granting weapons, health or armour. It skips the opening scene, assists
travel, taps Aim and uses the weapon system to lead targets and fire.
The first attempts showed two ways to die after the first pair fell.
A helicopter crashed beside CJ. A shot from the spare ammunition pickup
hit the roof. The successful route moved to the spare rockets, then back
into the open before firing. It targeted the first attacker in the second
pair before the fifth spawn.

The transport had 3,645 health at its lowest during defence. CJ fired 21
rockets and had 39 left. The mission dropped the package, accepted the
on-foot collection and garage return and paid $1,000. The ranch save
restored DESERT3, 59 passes, 57 progress units, stat 330 and $175,492.
The [next replay](VERDANT_MEADOWS.md#connected-replay) buys the airstrip.

```sh
SWEEP_DES3_FROM=/path/to/interdiction.json npx playwright test des3-interdiction.spec.ts --workers=1
```

## Open flight behaviour

Some assisted launcher attempts left the last attacker far from CJ.
One campaign attempt had four kills with the last helicopter more than
550 metres from CJ and moving away. That attempt was stopped there.
When the fifth helicopter spawns, both scripts can change the first
attacker's role while retaining its previous follow step. Step two can
then use approach coordinates set only by an earlier step. See PC
1954710, 1962948–1963151 and 1963355–1963544, or Android 2007266,
2015452, 2015670–2015704 and 2016121. Compare the same flight with
native gameplay before changing steering. No mission locals, flight
paths or damage thresholds were changed to force an outcome.
