# CAT1 · Local Liquor Store

The web and Android scripts both send Catalina after three couriers. The
[assisted browser test](../../tests/browser/cat1-quad.spec.ts) launches block
41 directly and stages CJ’s quad alongside the couriers, at the cases and at the
return marker. The script creates the riders, sets their relationships and
controls the chase. Catalina chooses targets, fires, spends ammunition and deals
damage through gameplay. The test verifies each target, the counter advancing
from 1 through 4, the 1,000-dollar reward, `CAT_1`, story and progress counters
and restored player control. Loose cash can change during the chase, so reward
verification uses the balance at the return scene.

## Positioning during the replay

The test sweeps the proposed lane for obstacles before placing CJ at
courier speed. For pickups the seated character command preserves the
requested height. The [vehicle placement command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L1644-L1695)
snaps the quad back to the road, which could put it inside a wreck.
The mission checks a box extending one metre horizontally on each axis
and two metres vertically at web offset 1229077 and Android offset 1287519.
The script still awards every case. The test fails if CJ loses his seat
away from home, the simulation reports a fault or a case goes uncounted.

The [rider changes](BIKE_KNOCK_OFF.md) apply during ordinary gameplay.
The lane and pickup placement changes apply only to the assisted test.

## Script comparison

Offsets are decimal bytes from each file start. Android refers to the supplied
modified 2.11.311 package. The recordings run the web script.

| Instruction | Web main.scm | Android mainv1.scm |
| --- | ---: | ---: |
| Hate event 36, response 1022 | 1227106 | 1285544 |
| Set Catalina’s accuracy to 35 | 1227140 | 1285578 |
| Increase accuracy to 50 and 70 | 1228635, 1228731 | 1287077, 1287173 |
| Test all wheels at the return marker | 1234777 | 1293219 |
| Award 1,000 | 1245009 | 1303451 |
| Register CAT_1 | 1245026 | 1303468 |

## Targeting and collision

[ComputePedThreatResponse](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Events/EventHandler.cpp#L2136-L2151)
passes the hated pedestrian into the drive-by task. Keeping this reference lets
the existing [weapon code](PLAYABLE_WEAPONS.md) aim a zero-offset shot at
bone 3 and apply the task’s entity sight, lifetime and range checks. Ambient
targets without a script handle still supply a moving point. In a stationary
side view, the previous point one metre above the vehicle origin was about
0.63 m from the driver’s spine. The chassis can shield the lower torso even
with the corrected aim. The [exposure test](../../tests/browser/quad-fire.spec.ts)
places the shooter above the driver and checks that the rider loses health while
the vehicle stays intact.

The supplied ARM64 libGame.so has SHA-256
`4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`.
Virtual addresses below refer to that build only.

- `CTaskSimpleCarDrive::ProcessPed` at 0x63c0a8–0x63c0d8 enables
  `bTestForShotInVehicle` for base type 9, subtype 2 or model 531. These are
  bikes, quads and tractors. The NPC drive-by task sets the same flag at
  0x61ef04–0x61ef0c. Both writes set bit 4 of the byte at ped offset 0x592.
  `CWorld::ProcessLineOfSightSectorList` reads that bit at 0x4cae58.
- The host queries the [animated body](BIKER_BULLET_COLLISION.md) on demand.
  It still checks script protection, the shooter’s own vehicle, cover and
  nearer tyres. Direct collision is separate from
  [automatic targeting](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/PlayerPed.cpp#L399-L405).
  A quad keeps its automobile base type for that check and for shot range.
- The host derives eligibility from the current vehicle and active drive-by.
  Flag persistence after firing stops and group membership changes remains
  unverified.

## Return marker and rendering

Opcode 09D0 enters `CRunningScript::ProcessCommands2500To2599` at 0x448520.
At 0x4490cc the command selects automobile or bike contact counts. The
comparison at 0x449444 requires exactly four. The previous adapter queried a
car-only property and returned zero for every quad. A replay remained at the
cabin past 115 seconds of game time with all cases collected.

The quad now probes its four native automobile suspension lines for the
mission and wheel statistics. A test supports only three corners, with both
axles touching. The motorcycle uses its existing four line timers. The [quad handling update](QUAD_HANDLING.md)
also uses the four lines to apply automobile suspension and tyre forces.
Normal campaign entry, unassisted riding and live Android timing remain
unverified.

The quad model has one wheel mesh under the front right dummy.
[CVehicleModelInfo](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Models/VehicleModelInfo.cpp#L584-L711)
mounts copies at the other wheel frames. The web renderer now uses the
automobile model preparation, outward wheel orientation, steering and axle
scales. The bike loader retains colour indices, and paint markers use the
instance palette at creation and after script colour changes.
