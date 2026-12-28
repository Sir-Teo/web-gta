# Deconstruction

Two independent faults could block the same objective. A script-created portable toilet stayed fixed when a bulldozer hit it. In a direct launch from Los Santos, the ground could also stay solid at the destination.

## What the scripts require

The project uses the PC script. Block 50 is DECON there and GARAG2 in the supplied Android 2.11.311 package. The following byte offsets refer to each build's own MAIN file. Both versions use the same cabin impact threshold, pit coordinates and pass key.

| Event | PC | Android |
| --- | ---: | ---: |
| Replace the original terrain with the excavation | 1384334 | 1442848 |
| Freeze the first portable toilet | 1384646 | 1443160 |
| Disable collision on the replacement during the scene | 1389577 | 1448087 |
| Restore collision for the push | 1391295 | 1449801 |
| Test the object's position in the pit | 1392615 | 1451121 |
| Check vehicle contact with a cabin | 1399326 | 1457841 |
| Compare the speed and mass product with 65,000 | 1399349 | 1457864 |
| Restore the terrain after failure | 1402873 | 1461388 |
| Install the filled terrain | 1402940 | 1461455 |
| Register GAR_2 | 1402968 | 1461483 |
| Set stat 324 | 1403013 | 1461528 |

Of the 2,565 decoded instruction positions, 2,562 have the same command name. Android checks the dedicated skip button at 1445731 and 1448502 where PC reads button 16 at 1387217 and 1389992. Android displays the timer with label BB_19 at 1454596. PC uses the unlabeled form at 1396090. Matching command names alone do not establish matching operands. Local slots, global offsets and used-object indices differ.

## Touch Skip

The [touch controls](../../src/engine/androidMissionOrders.ts) now use the Android skip action in both
scripted scenes. In a mobile Chromium replay the original Cross checks ran 472 and 625 times without
offering Skip. After the change each tap set local 35 to 99 on the following tick. The script restored
control and hid the button. This check staged six cabin breaks through the game world so the script
could count them and reach the second scene.

## Vehicle contact

In the airport reproduction a model 486 bulldozer reached 7.54 m/s. The game reported contact, but the portable toilet stayed exactly at its starting position. The vehicle prop lookup covered map props. Only the forklift's separate load handler looked up script objects. A second issue surfaced after connecting the lookup. Some contacts with the kinematic body had a local contact point and no solver point.

The [vehicle contact handler](../../src/simulation/vehiclePropContacts.ts) now recovers the contact point from the vehicle's local coordinates in that case, checking both solver masks. The [script object adapter](../../src/simulation/scriptVehicleProp.ts) applies linear and angular speed in the script's coordinate system once. The existing dynamic body takes over. Frozen, attached and held props cannot be pushed. Forklifts retain their load handling.

The reference is gta-reversed at 7beed6d04d, Entity/Physical.cpp, CPhysical::ApplyCollision and ProcessCollisionSectorList, and Entity/Object/Object.cpp, CObject::ObjectDamage. OBJECT.DAT gives PORTALOO mass 50, turn mass 100 and an uproot threshold of 100. PORTAKABIN has mass 99,999, damage multiplier 0.01 and break effect 200. The cabin stays fixed while damage goes through the script object pool, including collision proofs, player attribution and break records. The mission still decides which cabins count.

## The missing pit

The swap can run before the construction site streams in. The browser searched the current terrain window and found no match. [The selector](../../src/simulation/nativeBuildingSwap.ts) now includes permanent text IPL buildings from the active dataset. It counts the same loaded row once, skips dummies and LODs and keeps the sixteen-result search limit. A distant replacement updates the permanent model and bounds. The existing swap ledger applies its geometry and collision when that window arrives.

The relevant placement is SFSe.ipl row 420. At native coordinates (-2049, 250), the original surface was at 34.58 m. The open excavation measures 31.51 m. The [building test](../../tests/browser/building-swap.spec.ts) issues the original instruction in Los Santos, travels to the site, checks the new floor and executes the failure instruction to close the hole. The existing checkpoint test covers the filled model and reload.

Two [connected campaign runs](SAN_FIERRO_CALLS.md#the-garage-route)
now check the filled pit and the next contact after reloading at Doherty.

## Reproduction

The [impact tests](../../tests/browser/dozer-object.spec.ts) drive into a movable toilet, a frozen one and a heavy cabin on flat ground. The [mission replay](../../tests/browser/decon-demolition.spec.ts) supplies city access and assists approaches, initial vehicle speed and mixer parking. The game handles impacts, the excavation, the six cabin flags, the timer, the position check and the final pour. The script checks the object within (2.898, 5.050, 2.000) of (-2048.886, 250.661, 32.518). The first push must move the replacement toilet from its original spawn. To make the second impact reproducible after a miss, the test can line up that same settled object on solid ground at (-2049.15, 241.85), 8.81 m south of the target centre. It then checks that the dozer dislodges the load again and that it falls into the target volume. The mission can reposition it off camera after accepting the push. No test positioning runs during ordinary gameplay.

In the December 23 assisted pass the first impact moved the load from Y 222.64 to 232.33. After staging, the same object entered the pit at (-2048.98, 246.75, 34.32) while still moving. The game then advanced to the mixer. The full GARAG3A opening finished, GAR_2 registered, the mission and progress counters each advanced once and the game set stat 324 to 1. The filled surface replaced the excavation. Earlier continuous-push attempts sometimes caught against the pipes.

See the [replay commands](../port/README.md#replay-deconstruction). The Android comparison is static. Unassisted campaign entry, phone controls and frame-by-frame correspondence with native physics remain open.
