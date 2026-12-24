# Turning vehicles and crossing the Palomino Creek bridge

## Heading and velocity

[SET_CAR_HEADING in gtasa-pc-matching](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script2.cpp#L357-L367)
changes the heading and updates the render matrix. The
[gta-reversed placeable](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Placeable.cpp#L85-L90)
uses [SetRotateZOnly](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Core/Matrix.cpp#L199-L207)
to replace the axes while keeping the origin.

In the supplied Android arm64 library, command 373 enters at 0x416eec,
looks up the vehicle, branches to 0x417694, calls SetRotateZOnly at
0x4176e4 for a vehicle with a matrix and updates the render matrix at
0x4177a0. Small Town Bank explicitly sets forward speed after the heading
at PC offsets 1257552 and 1257562, Android offsets 1315998 and 1316008.

The [browser host](../../src/main.ts) previously treated a heading
change like a teleport. It cleared velocity, angular velocity and the
bike's suspension contacts. The [test](../../tests/browser/script-vehicle-turn-speed.spec.ts)
runs the opcode on a moving car, a police bike and the player's vehicle
alias. The heading changes, world velocities and contacts stay intact.
A sleeping, abandoned bike checks its tyres again at the new angle.
This keeps the PCJ-600 in the sloping yard in OG Loc within reach.

## Spawning and teleporting

The [CREATE_CAR handler](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L3098-L3106)
passes the mission flag to [CreateCarForScript](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1574-L1606).
Android tests that flag at 0x3cc990. When it is clear the car and bike
branches call PlaceOnRoadProperly at 0x3cc9ac and 0x3cc9b8. Both paths
start with the model's base offset. Mission threads can deliberately
place vehicles above a street. Ordinary scripts run the wheel probes
before clearing the area. The [dock check](../../tests/browser/script-road-spawn.spec.ts)
uses the import location at PC offset 126640 and Android offset 138504.
Two raised inputs distinguish the paths on the same surface.

[SetCoordsOfScriptCar](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1644-L1684)
teleports the vehicle and runs the road probes even in a mission.
[CBike::Teleport](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L2318-L2349)
resets both speeds and suspension. [Road placement](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L3257-L3336)
averages the points beneath the front and rear ends of the collision box
and adds [ride height](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L489-L493).
Android calls the bike method at 0x3cce68, with vertical probes at
0x6bc844 and 0x6bc8f0. The [slope test](../../tests/browser/bike-fleet.spec.ts)
checks the calculated height and pitch. It also drops the bike from
seven metres above its prior location, beyond both five-metre probes.

## Crossing the bridge

Catalina follows carrec157 in Small Town Bank. The script starts playback
at PC offset 1269078, Android offset 1327538. The [bridge test](../../tests/browser/bike-bridge-jump.spec.ts)
places a police motorcycle on the approach, then uses the throttle.
The dip leads into a jump over the gap. The test checks an airborne
sample over the creek, a landing beyond the gap, unchanged rider health
and successful terrain updates.

The terrain window is specific to the browser. [Motorcycle suspension](../../src/simulation/WorldBike.ts)
tracks four line ratios separately from the short contact timers used
by [CBike::ProcessControl](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Bike.cpp#L1411-L1431).
In flight a road may be well below the wheels. An exterior terrain
update for an airborne dynamic bike checks the incoming geometry for
[hull overlap](../../src/simulation/nativeSceneDestination.ts).
Grounded bikes retain the wheel support test. The [collision checks](../../tests/bike-terrain-support.test.ts)
exercise a clear gap, an intersecting beam and narrow ledges.

[Run the browser checks](../port/README.md#check-vehicle-placement-and-the-bridge-jump).
