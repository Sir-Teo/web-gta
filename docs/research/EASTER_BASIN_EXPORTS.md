# Easter Basin exports and outstanding imports

## A passenger lost at the ship

A Buffalo was sitting in the delivery zone with a mission passenger in the
first seat. The vehicle had been released to the population. The web script
picked it, deleted the passenger and switched to the export camera. In PC
MAIN the search is at 122567 and the deletion at 122888. Android MAIN has
the same sequence at 134703 and 135024. The mistake happened at selection.

The PC [sphere search](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script10.cpp#L1287-L1328)
and [area claim](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script4.cpp#L323-L350)
exclude cars with the active [law enforcement flag](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.h#L685).
The [rectangular](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script7.cpp#L927-L954)
and [angled](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script12.cpp#L2788-L2820)
borrowing commands allow them. All four check
[CVehicle::CanBeDeleted](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L1268-L1296).
In the supplied modified 2.11.311 APK, the arm64 sphere search checks the
flag at 0x439820 and calls CanBeDeleted at 0x439840. The routine at
0x6da2f8 checks entry and exit flags, the driver, eight passenger slots and origin.

[WorldFleet](../../src/simulation/WorldFleet.ts) shares the existing seat
checks across the four commands, including script seats whose models have
yet to load. [The passenger test](../../tests/browser/export-passenger.spec.ts)
keeps the occupant alive and verifies that the unattended Buffalo pays
$35,000 once the passenger has left. [The patrol test](../../tests/browser/script-random-car.spec.ts)
toggles the flag on one police car. Police motorcycles still use the
ambient rider as the indication of a working patrol. There is no claim here
that every native passenger animation or vehicle origin has a web equivalent.

## Three export lists

PC MAIN 130813–131081 and Android 142664–142932 specify the same 30 models.
Matching vehicles.ide and handling.cfg entries give the same base values.
MAIN applies the car's health and awards $50,000, $100,000 and $200,000
for completing the lists. The [browser test](../../tests/browser/exports.spec.ts)
uses 750 health for the Sentinel and 1,000 for all other deliveries.

| Deliveries | Total earned | Balance after reload | Additional progress | Filled import slots |
| ---: | ---: | ---: | ---: | ---: |
| 10 | $422,250 | $423,250 | 1 | 18 |
| 20 | $874,250 | $875,250 | 2 | 30 |
| 30 | $1,435,250 | $1,436,250 | 3 | 42 |

The six extra imports are Monster, Windsor, Bandito, Turismo, Vortex and
Bullet. After the last reload the test opens all seven days by touch,
checks each day's six model IDs and prices, and exits without a debit.
The board uses every seventh slot and 80% of the handling value.

## When a paid car should return

The PC [pool save](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pools.cpp#L298-L320)
calls the pedestrian and object writers. The APK calls SaveVehiclePool too
at 0x5677c0. Its count and write loops check the vehicle origin, player
driver and IsMissionSave at 0x56622c–0x566250 and 0x566358–0x56637c.
An empty mission vehicle qualifies. A released, empty car does not qualify
for an ordinary save.

PC MAIN 126640 stores the paid car in global byte offset 4472. The dock
cleanup at 129564–129625 can release it when CJ leaves, depending on the
crane and its load. Android creates it at 138504 and has the analogous
release at 141476. Returning to the area resets the menu at PC 121322.
A menu that reopens cannot tell us whether a car was actually restored.

The [campaign vehicle table](CAMPAIGN_VEHICLES.md) now keeps the original
handle for a live, unoccupied script-owned import. Earlier delivery-only
slots still check the saved model against unlocked imports and the ship
bounds from PC 127228, then bind a new handle. Older saves without a car
invalidate a stale import reference.
The [save tests](../../tests/browser/import-board.spec.ts) collect the
save pickup from the dock to isolate the owned case, then separately
release a Club and save at Angel Pine. [Unit coverage](../../tests/campaign-checkpoint.test.ts)
includes a reused handle and malformed snapshots.

## Scope

The [setup](../../tests/browser/easterBasin.ts) stages story progress,
city access, money and the relevant STEAL4 instructions. The test supplies
vehicles at the ship, seats CJ, skips delivery scenes and moves him between
sites. The game computes the rewards, flags, menus and saves. The
[crane test](CRANE_VEHICLE_DAMAGE.md) covers one import unloaded by touch.
Continuous acquisition and hauling of all 30 vehicles, saves mid-lift,
moving vehicles with occupants and live Android play remain unverified.
