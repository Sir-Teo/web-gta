# Parked script vehicles in campaign saves

## Failure

In Angel Pine the short checkpoint saved stage 13 and discarded the entire
vehicle pool. The full campaign checkpoint kept only the current dock order.
Both paths could leave a saved script referring to a missing vehicle or let
a later vehicle take its number. Claiming a previously released car also
left the script pool reporting it as population-owned.

## References

The supplied modified Android 2.11.311 arm64 library is the reference for
ordinary saves with CJ on foot. These are static observations.

- CPools::Save calls SaveVehiclePool at 0x5677c0. The count and write loops
  at 0x56622c and 0x566358 check origin, driver, passenger pointers and
  IsMissionSave. The branch for an empty mission vehicle reaches the writer.
- The writer calls GetVehicleRef at 0x5663e4 and writes the reference
  followed by the model. The loader reads both at 0x5669dc–0x5669f0, requests
  the model and reloads the reference into w22 at 0x566a0c. The allocation
  at 0x566a60–0x566a64 passes it to CVehicle::operator new.
- CVehicleSaveStructure::Construct at 0x564424 copies the matrix and four
  paint bytes. The [PC structure](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/VehicleSaveStructure.cpp#L13-L44)
  corroborates these fields. The PC [vehicle loader](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pools.cpp#L214-L266)
  builds vehicles by class. Its [ordinary pool save](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pools.cpp#L298-L320)
  omits the vehicle writer. The web choice follows the APK here.
- The [PC area search](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script4.cpp#L323-L350)
  sets mission ownership on a successful claim. Both the browser entity
  and its script record now reflect that transition.

## Web behavior

An eligible parked vehicle makes [the save menu](../../src/main.ts) choose
the full campaign format even at an early story milestone. The
[vehicle table](../../src/simulation/campaignVehicles.ts) preserves the
next unused script handle, the gaps in the pool, model, position, rotation,
health, four paint indices, door lock and dirt level. Each restored vehicle
gets its original reference before its assets arrive. Re-saving while a
restored model streams keeps the pending record. The saved position is the
body centre and gets no additional ground offset.

The [checkpoint reader](../../src/simulation/campaignCheckpoint.ts)
validates the table before replacing threads. Slots containing only the
earlier delivery record still rebind the dock car. A legacy slot with no
vehicle data clears a stale import reference. A garage stores released
vehicles through its own existing system. Its storage plan excludes mission cars.

The [Angel Pine test](../../tests/browser/campaign-vehicles.spec.ts) stages
six vehicles, saves at the disc, reloads, releases one car, deletes another,
creates a Club and repeats the save. It checks the vehicle IDs and ownership,
missing occupants' vehicles, paint, lock, health, placement and second reload.
It also checks [damage and component visibility](VEHICLE_UPGRADE_RESTORE.md)
on a Buffalo that was locked after losing its passenger door.
The [checkpoint tests](../../tests/campaign-checkpoint.test.ts) also check
bad references, invalid fields, a second save during streaming and legacy slots.

This covers parked vehicles with live script handles. It does not implement
Android mission autosaves, saving a seated player or NPC occupants, train
consists, moving crane attachments, garage tuning on a script vehicle or a
full physics snapshot. A newly requested vehicle that has never loaded
has no state to capture yet. Testing used staged browser scenarios.

## Walking past the Johnson garage

At the garage approach a wall intersected the standing capsule by 0.00809
units. The ground was 0.02508 below the feet. The web
[movement controller](../../src/simulation/characterMovement.ts) leaves wall
contacts up to 0.02 deep alone. The native [shift routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Physical.cpp#L1966-L2110)
uses contact normals and depth. The 0.02 tolerance belongs to the web controller.

[Window validation](../../src/simulation/nativeSceneDestination.ts) accepts
this shallow side contact at the unchanged pose when the same enabled,
fixed collider persists. A new wall, moving body, low ceiling, deeper overlap
or a recheck after a floor lift still gets the obstruction check.
The [garage test](../../tests/browser/safehouse-garage.spec.ts) checks the
override counter. [Scene tests](../../tests/native-scene.test.ts) isolate the
different contacts.
