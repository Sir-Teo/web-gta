# Garage doors, repairs and open-door saves

These comparisons use the supplied modified Android 2.11.311 arm64 library
and the pinned PC matching source. Android addresses refer to static
inspection. The browser runs use the web game’s actual vehicle bodies,
garage controllers, storage and script adapter with staged placements.

## Cars parked behind an open door

Once a hideout opens, its stored slots are empty. The cars are now in the
world. A free-roam autosave used to write just the empty slots. The next
reload lost a car even if it had never moved.

Android CGarages::Save calls CloseHideOutGaragesBeforeSave at 0x569cbc.
The branch at 0x3f8054–58 skips closed doors. For a garage in use, the
call at 0x3f8020 stores up to four vehicles. The
[PC path](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2822-L2849)
and [selection rules](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2283-L2324)
explain which cars qualify.

[Progression](../../src/simulation/Progression.ts) now asks the active
garage system for the same storage plan when a free-roam save runs. Only a
confirmed checkpoint commits the removals and closes the doors. A rejected
write cannot remove a car. Moving the car outside empties the next save.
[Storage tests](../../tests/progression.test.ts) cover opening, open,
closing, write failure and an explicit checkpoint. The
[Sultan test](../../tests/browser/garage-upgrades.spec.ts) reloads an
open garage after a page-hide event and checks that one car comes back.

## When a door should stay open

The [PC door and occupancy checks](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L1782-L1831)
iterate the vehicle pool. The web hideout previously omitted bikes even
though it could store them. Android counts vehicle centres at 0x3f5b14.
The check at 0x3f59ac first asks whether any sphere touches the garage.
It then looks for a sphere outside the box expanded by that sphere’s
radius, as in the [PC point test](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2798-L2820).
The additions and subtractions at 0x3f5a5c–d0 distinguish a protruding
bumper from an entire sphere outside the door.

[ScmGarages](../../src/engine/ScmGarages.ts) now shares the test across
hideouts and script garages. In the [doorway test](../../tests/browser/garage-doorway.spec.ts)
a PCJ-600 across the entrance holds the door up after CJ walks twelve
units away. A Buffalo whose bumper overlaps the threshold lets it close.

## Pay ’n’ Spray

Android 0x3f38b8 calls the stationary player vehicle check and 0x3f38cc
checks sprayability. Dirt clears at 0x3f393c and again at 0x3f4178.
[Service entry](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L495-L521)
allows a second vehicle nearby. [Closing the door](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L565-L578)
pushes other vehicles clear when they straddle the entrance. The Android
calls at 0x3f39b4 and 0x3f35b8 precede the closing steps for the spray
and bomb shops. The [repair and colour pass](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L609-L704)
covers cars and bikes. Android calls ChooseVehicleColour at 0x3f42f4.

The [Idlewood tests](../../tests/browser/pay-n-spray.spec.ts) check the
charge, dirt, health, paint and tyre states. Garage service keeps an
existing paintjob and honours script restrictions on colour changes.

## Motorcycle tyres and mission repairs

The [burst command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script7.cpp#L604-L618)
and [query](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script6.cpp#L1020-L1046)
map motorcycle wheel numbers 0 and 2 to the front, 1 and 3 to the rear.
Query 4 tests either tyre. Quads have four separate states. Bicycles reject
punctures. Android CBike::BurstTyre writes the affected byte at 0x6bbf8c.
CBike::Fix clears the pair at 0x6bc684. The PC
[burst routine](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L2993-L3028)
and [repair](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L3197-L3205)
use the same statuses. The web motorcycle uses these flags for grip,
wheel movement and audio. The [force helper](../../src/simulation/burstTyreImpulse.ts)
uses a 0.02 multiplier for bikes and 0.03 for cars.

The [FIX_CAR handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script13.cpp#L175-L182)
sets health to 1,000 after the class repair. The [browser test](../../tests/browser/vehicle-damage-flags.spec.ts)
checks a Landstalker, PCJ-600, Quadbike and BMX. The [shooting and strip tests](MOTORCYCLE_TYRES.md)
cover weapon hits, cover and a moving rider. Handling at speed still needs
a direct comparison.

## The adjacent doors in Temple

The Temple and Idlewood spray shops share the name `sprLAe`. In
Temple, the TransFender entrance near (1041.35, −1025.93) is closer
to the centre of the spray shop than to the centre of the much larger
mod shop. The old search assigned both doors to Pay ’n’ Spray.
TransFender opened along with it.

The [PC assignment routine](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2984-L3009)
checks the oriented garage box first, with a seven-unit margin on all
sides including the floor and ceiling. Overlapping boxes compete by
3D distance to the centre of each floor. The [door pair](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2724-L2766)
is then chosen by horizontal distance within a garage.

The [Temple check](../../tests/browser/temple-respray.spec.ts)
stages a colour-locked Elegant at 675 health outside the bay and
drives in with the keyboard. Chromium and WebKit assigned
`lawnspraydoor1` to the spray shop and `garagdoor1_lawn` to
`bodLAwN`. The repair restored 1,000 health for $100, kept the
paint and advanced the respray counter once. Idlewood's service
flag stayed clear.

## Door travel and collision

The [object update](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L3059-L3105)
starts from the map placement each time. Door height is the vertical
extent of the collision box less 0.1. A rotating door rises 48% of
that height at full travel. Flag 2 reverses the turn. A plain door
rises by its height divided by 1.1. The two hangars are special.
Type 44 lowers the door by its height. Type 45 moves along world X
by −14 times the X component of the door's right vector.

The [garage update](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L470-L492)
samples collision before moving the door. An open rotating door
or one opening past 40% has collision off. Closing restores collision.
The [unit checks](../../tests/scm-garages.test.ts) cover the threshold,
inversion, both hangar axes, overlapping garages and search margins.
The Idlewood check measures the raised and shut heights and reads the
object's collision flag.

### Airfield doors and blocked hideouts

The [airfield replay](../../tests/browser/hangar-doors.spec.ts)
activates the two hangars and checks the live objects partway through
travel and fully open. At the abandoned airfield the doors stayed shut
with CJ on foot eight metres from the box. A Maverick staged there
opened both leaves. The placements in `countn2_stream2.ipl` moved
14 units apart on each side to X 383.477 and 426.117. At Las Venturas
an approach on foot lowered the AT-400 door from Z 19.75 to 0.408.
These checks read the game objects. Physical clearance for a taxiing
aircraft and the rendered view from the cockpit remain open.

The [forced close](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L1171-L1193)
applies when a blocking vehicle has kept the garage open and CJ is
more than 70 metres away. The [vehicle search](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L1833-L1858)
goes backwards through the pool. It removes at most one unlocked,
deletable vehicle touching the garage with its centre outside.
The browser uses the storage pool of cars, bikes and aircraft.
The [Johnson doorway test](../../tests/browser/garage-doorway.spec.ts)
puts three bikes across the threshold. The last slot is mission-owned,
so only the middle bike is cleared. A unit test checks 70 and 70.01
metres and verifies that an ordinary close leaves the vehicles alone.
