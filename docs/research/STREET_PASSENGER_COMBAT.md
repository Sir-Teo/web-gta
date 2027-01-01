# Street follower combat in vehicles

Street recruits now participate in the existing seated-head bullet path. Their
targets use the same native seat dummies and rendered head nodes as their ride
poses. The original code only enumerated traffic drivers, police/gang crews and
mission riders, leaving recruits stored by CarEntry immune while riding.

Boarding retains health, the pedestrian's defense multiplier, critical-hit and
targeting flags, weapons, identity and member slot. Noncritical damage follows
the existing on-foot AccountForPedDamageStats rules (iOS `0x10028a070`), including
the player ped's reduced damage to followers. The later
[creator fix](SEATED_BULLET_CREATORS.md) keeps vehicle rounds outside that
group reduction and distinguishes protection and recruit kill accounting.
A critical instant-hit headshot
bypasses these reductions. Wounds survive the return to the street.
The later [ordinary death-threshold fix](SEATED_HEALTH_THRESHOLD.md) also ends
an accepted wound below one HP, matching the existing walking calculator.

Foot NPCs, including police, and gang-car shooters now ask the same
CheckForShootingVehicleOccupant adapter as scripted drive-bys. The first ray hit
must still be the vehicle; a nearer tyre takes precedence, and the shooter's
own body/car remains excluded. These NPC hooks currently transfer hits only to
mission riders and street followers. Other driver/crew damage paths retain
their existing coverage.

The [pinned PC DieInCar task](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Tasks/TaskTypes/TaskComplexDieInCar.cpp)
chooses an immediate exit when the car can be stepped out of; a passenger in a
moving car dies seated, using CAR_DEAD_RHS. The host now keeps this distinction.
It clears a killed follower's drive-by, reports the kill once with its player/
NPC attribution and excludes it from the living group. A seated corpse remains
in its vehicle after CJ leaves and reserves its seat if he returns. Retiring the
vehicle retires the retained corpse. A corpse placed outside is rebuilt dead,
without another kill event or cash from dying inside a vehicle.

The exit placement is the existing authored placement at the passenger's door;
full native leave-and-die animation/task choreography, all damage-event
responses and complete NPC combat equivalence remain unverified.

Focused checks:

- `passenger-damage.test.ts`: retained wounds, friendly scaling, critical death,
  corpse pose/lifetime, exit timing, death attribution, seat ownership and
  disposed/wrecked exclusions.
- `npc-seated-shot.test.ts`: the gang shooter's muzzle hit transfers to an
  occupant without also damaging the car.
- `street-passenger-damage.spec.ts`: live native head rays, wound preservation,
  a real foot cop's muzzle ray, group/kill statistics, corpse retention and
  vehicle disposal.

All eight new unit checks and the 12 combined browser regressions pass on
October 25. The browser run also covers ordinary entry/exit, a moving-car
roll-out, NPC jacking, bike targeting and scripted/group drive-bys. Logs:
`artifacts/passenger-combat-regressions.log` and
`artifacts/passenger-combat-build.log`.

## Script references and group slots

The supplied Android 2.11.311 ARM64 library provides the following checks.
Addresses are relative to the library image.

| Operation | Static evidence | Behavior in the browser |
| --- | --- | --- |
| `GET_GROUP_MEMBER` | `0x443ff8` to `0x444074`, `GetMember` at `0x59e760`, null result at `0x444e64` | Read the exact slot. An empty slot returns −1. Later members keep their indices. |
| `SET_GROUP_MEMBER` | `0x42d784` to `0x42d7c0`, `AddFollower` at `0x59e51c`, duplicate check at `0x59e560` | Mission followers and street recruits share slots 0 through 6. A full player group releases its first nonmission member before the duplicate check. |
| Passenger entry and exit | `0x64659c`, `0x6dbd0c`, `0x646800`, `0x6dbe18` | The car holds a reference to the ped. Removing that reference leaves the ped's identity intact. |
| Named and random passenger creation | `0x418580`, `0x4185bc`, `0x429368`, `0x5c44c8`, `0x65043c` | Both commands use the passenger task. Automatic placement scans for the first free seat. A named seat releases its occupant unless an exit is underway. |
| Failed placement | `0x6463a8`, `0x646448`, `0x64659c`, `0x6dbbb4`, `0x6dbcd8` | The new ped already references the vehicle when seat assignment fails. The script keeps a handle. The vehicle gains no occupied slot or additional passenger. |
| Vehicle cleanup | `CanBeDeleted` at `0x6da2f8` | Only the driver and the eight passenger pointers count when checking for a mission occupant. An unassigned rider cannot protect a car by himself. |

`CarEntry` owns the recruit through the exit timer and any wait for the
walking model. The script pool moves a non-owning reference between the
walking body and the live seat. This lets scripts change armour and bullet
protection, observe a drive-by shot, and read the attacker and weapon after a
hit. Removing a member during loading keeps him out of the group when he
returns. Deleting the ped cancels the pending restoration. Once a displaced
recruit has reached the door, his position and heading remain available even
if the car disappears before his walking model loads.

The [camera checks](../../tests/browser/seated-group-tasks.spec.ts) execute
the original `camera.scm` instructions at byte offsets 1408 and 1483. A
movement order issued during the staggered group exit reaches the same
recruit exactly once. The checks also cover an earlier order and an order
with CJ still driving. They stage the script operands and skip the camera UI.

Other browser checks cover [mixed groups](../../tests/browser/mixed-group-slots.spec.ts),
[seat changes](../../tests/browser/seated-group-member.spec.ts),
[resident model IDs](../../tests/browser/seated-group-model.spec.ts),
[deletion and delayed loading](../../tests/browser/seated-group-cleanup.spec.ts),
[passenger creation](../../tests/browser/seated-group-create.spec.ts),
[bullet damage](../../tests/browser/seated-group-damage.spec.ts) and
[drive-by commands](../../tests/browser/seated-group-shooting.spec.ts).
Exit animation timing and the later behavior of a ped denied a seat still
need comparison on a running Android device.

## Choosing a passenger door

PC `TaskCarAccessories.cpp` 183–216 and 350–405 ask for a free seat at
a clear door. When possible the passenger picks a door that no one
is entering through. If all suitable doors are busy, the passenger
approaches one and waits. `TaskCarUtils.cpp` 2433–2550 compares
horizontal distances and uses the same clearance test as an exit.

The [automatic seat selector](../../src/simulation/CarEntry.ts)
uses the [seat ray, door sphere and vertical checks](../../src/simulation/nativeCarExit.ts).
A second car can obstruct the doorway. Occupants keep their seats.
The [browser test](../../tests/browser/script-enter-car.spec.ts)
uses a four-door car and checks the busy front door with and without
a rear seat available. It then places a vehicle collider at the door
and checks that only rear seats remain eligible. Named seat requests
keep their own approach and timeout behavior.

## Passenger windows under group orders

The group allocator used the attacker’s bearing to assign each shooter
a window. A front passenger and a recruit in the left rear seat could
both get the right-hand animation. The [seat lookup](../../src/simulation/passengerDriveBy.ts)
uses the same rule as the player passenger at 0x61EF64. Script seats
0 and 2 use the right window and seat 1 uses the left. Street passenger
indices start at 1 and need conversion first. The target still selects
the aim direction. Explicit script drive-by orders retain their own
handedness.

The [mixed crew test](../../tests/browser/group-drive-by.spec.ts)
moves one attacker from right to left. It checks the weapon models,
the animations on both gun hands and the position of each spine in
vehicle space. The script passenger rides in the front of the
Greenwood and the rear of the Admiral.

| Passenger | Attacker on the right | Attacker on the left |
| --- | --- | --- |
| Script right | `gang_drivebyrhs` | `gang_drivebytop_rhs` |
| Recruited rear left | `gang_drivebytop_lhs` | `gang_drivebylhs` |

The [threat scanner checks](../../tests/browser/rider-threat-drive-by.spec.ts)
also inspect seat choice when a rider spots an enemy or a driver alerts
the group. In the earlier build, switching aim to the left moved the
rear-left shooter's spine 9.8 cm to the right of the Greenwood centre
and 7.6 cm to the right of the Admiral centre. He appeared through
the roof in both cars. In Chromium and WebKit the left shooter's
spine stayed 46.4 cm left of the Greenwood centre and 48.6 cm left
of the Admiral centre in that pose. Both torsos stayed on their own
side through both poses. Other vehicles still need comparison.

## CJ as the passenger target

The attack crew used to lose CJ as soon as he boarded a car as a
passenger. Boarding disabled his on-foot collider, and the attacker's
line-of-sight check only received the vehicle if CJ was driving.
In a staged check the passenger stayed in seat 0 for 3.2 seconds.
The shooter fired zero rounds.

The [host](../../src/main.ts) now gives [gang attackers](../../src/simulation/GangDriveBy.ts)
the vehicle CJ is riding in, including the passenger seat. The attack
uses the rendered spine as the aim point and the occupied vehicle's
velocity for dispersion. A clear line to an exposed passenger can end
without hitting a vehicle collider. The ordinary shot still tests
obstructions, tyres, skinned riders and vehicle occupants in order.

The [browser checks](../../tests/browser/gang-wave-drive.spec.ts)
stage a stationary target with a driver and CJ in seat 0. Midpoint
random draws remove dispersion. Three Micro SMG rounds directed at
the spine cost the model 492 sedan 60 health and left CJ unharmed.
On the model 461 motorcycle three rounds left the vehicle unharmed
and cost CJ 19.8 health. Clearing the passenger's can-be-shot flag
during that burst prevented further wounds on the next two shots.
Both checks passed in Chromium and WebKit. Moving passengers, boat
and aircraft body hits, and matched PC timings need separate checks.

### Terrain under frozen vehicles

Both browsers reported that the new terrain could not support the
frozen motorcycle. The [terrain test](../../tests/browser/script-teleport-terrain.spec.ts)
isolates this by boarding each vehicle at a scripted height above
the street. Previously each caused two terrain overrides. Automatic
exterior changes now check hull clearance while the script holds
the vehicle. The [clearance test](../../tests/bike-terrain-support.test.ts)
also covers a beam intersecting the bike. In both browsers the frozen
body stayed at its original height with zero overrides, then landed
on the installed street after release.

## Weapon slots and magazines

Before this fix, a street recruit given a Tec-9 and two rounds fired eleven
Micro Uzi shots in the browser test and got out with both rounds intact.
The passenger now fires two Tec-9 shots and gets out with zero rounds.
The selected weapon determines the model in his hand, firing range, damage
and reload time.

The following observations come from static inspection of the supplied
Android 2.11.311 ARM64 library.

| Code | Observation |
| --- | --- |
| `0x64662c` → `0x58df88`, `0x646998` → `0x58e0d0` | NPC passenger entry hides the held model. Exit restores it. The selected slot and ammunition survive both changes. |
| `0x61edd8`, `0x61ee08`, `0x6201c8` | The drive-by task reads the active slot, requires an instant-hit weapon and calls the same weapon firing routine as the pedestrian on foot. |
| `0x6f9c8c`, `0x6fa2d8`, `0x70120c` | A successful NPC shot spends a magazine round. Totals below 25,000 also decrease. Infinite ammo preserves both counts. A reload fills at most the remaining total. |
| `0x61f208` | The two-second pause belongs to the drive-by task. The weapon retains its own reload delay through a task change. |
| `0x587380`, `0x587398`, `0x587448` | A repeat grant adds ammunition except for identical gifts in slot 10. Replacing a weapon in slots 3 through 5 shares its ammunition with the new type. |
| `0x42807c`, `0x425154`, `0x58de1c`, `0x58ddac` | Slot queries include stowed weapons. Ammunition queries require the exact type. Set and add commands address the slot. Setting a lower total caps the loaded rounds. |
| `0x590d30`, `0x590e48`, `0x5912c4` | The first attachment saves the selected type and total. Each attachment gives the NPC 30,000 rounds. On release a living NPC empties the current weapon, selects the saved type's slot and restores the saved total. A replacement gun stays in that slot. |
| `0x407608`, `0x407688`, `0x40773c`, `0x8791a6` | Death pickups consider all 13 slots. The ammo cap is the street amount divided by two and rounded down. Empty firearms, fists and detonators do not drop. |
| `0x4076c4`, `0x404eb4`, `0x4048b0` | A matching timed pickup less than 5.5 units away receives the ammo and keeps its 20-second deadline. Mission pickups persist. |
| `0x404f48`, `0x402ee8`, `0x4030ec`, `0x40424c` | The camera must be less than 100 horizontal units from the pickup's stored position, truncated to eighths. Each frame checks visibility for 1/32 of the slots and collection for 1/6 in ascending slot order. An overdue gun can still be collected on its first visible update before expiry is checked. |

The script handle holds the inactive slots. The current body owns the live
magazine. On a switch, the pool copies the remaining rounds and reload time
before changing selection. A delayed model request can only install its gun
if the original selection and skill still apply.

For example, in a staged run of WUZI1, local 35 received 5,000 Micro Uzi
rounds, switched to fists and received another 5,000 rounds. Selecting the
Uzi recovered 10,000 rounds. A later grant brought the total to 99,999.

The [street passenger tests](../../tests/browser/seated-group-weapons.spec.ts)
exercise real SCM commands and check the gun attached to the hand. The
[mission passenger test](../../tests/browser/seated-weapon-skill.spec.ts)
places a target 42 metres away, between the MP5's 40 and 45 metre skill
ranges. Additional checks cover [slot rules](../../tests/scm-npc-weapon-slots.test.ts),
[model loading](../../tests/passenger-weapon-roundtrip.test.ts) and
[magazine state](../../tests/street-driveby-magazine.test.ts). The
[object attachment test](../../tests/browser/script-player-on-object.spec.ts)
checks both explicit release and object removal. The
[death pickup test](../../tests/browser/npc-weapon-slot-drops.spec.ts)
spends the last two Tec-9 rounds and checks that only the knife and
the seven remaining pistol rounds drop. The [pickup timing tests](../../tests/weapon-drop-slices.test.ts)
cover visibility, delayed collection during busy frames, expiry and slot reuse.

## Shared pickup slots

World pickups, script placements, dropped weapons and cash share
[620 slots](../../src/engine/PickupSlots.ts). The script receives its
reference immediately, even if the mesh is still loading. A late load
cannot attach an evicted item to its replacement.

| Android ARM64 code | Behavior |
| --- | --- |
| `0x404d38–0x404ddc` | Search from slot 0, or from 619 for types 11 and 13 and an explicit reverse request. When full, reclaim the first type 8 slot, then the first type 4 or 5 slot. Return −1 if none qualifies. |
| `0x402cc0`, `0x405028–0x405048`, `0x405508` | The low 16 bits identify the slot. Its generation starts at 1 and increments before the script receives the reference. Removal leaves the old coordinates readable until slot reuse. |
| `0x41a210–0x41a288` | CREATE_MONEY_PICKUP uses the ground height plus 0.5 when Z is at most −100. A nonzero permanence flag selects type 19. Ordinary cash uses type 8. |
| `0x4073ec`, `0x4074f0–0x40754c` | Death drops read an unsigned balance and include exactly $10. Each cash wad uses two random angles. The preceding ground probe determines the next height. A failed probe skips the payout draw. |
| `0x404e60–0x404ee8`, `0x6819ec–0x681a10` | Timed weapons, ordinary cash and slow timed items have 20, 30 and 120 second deadlines respectively. A dropped jetpack uses the nearby ground search and requests a reverse slot search. |

In the [browser saturation test](../../tests/browser/pickup-pool.spec.ts),
559 occupied slots left room for 61 new placements. Four more placements
reclaimed two cash pickups and two timed items, in that order. The next
request failed without creating a collection report. The test also checks
that the initial street bribe survives.

DEBT assigns money to the driver and passengers while they are already
seated. SMOKE1 and SMOKE2 assign it before a warp. The amount and the
script-assigned flag now follow the character in both directions. The
[browser checks](../../tests/browser/npc-weapon-slot-drops.spec.ts) issue
SET_CHAR_MONEY through the script runtime and verify the resulting cash
after exit. The scripted passenger drops $10 once. Of two street recruits
carrying $32,768 and $9, only the first drops cash.

[Checkpoint tests](../../tests/pickup-slots.test.ts) cover displaced references,
pending reports, saved property earnings and a released slot that last held
a weapon drop. [Expiry tests](../../tests/script-pickup-expiry.test.ts) cover
the remaining time on reload and the last chance to collect overdue cash.
The Android comparison used static inspection and staged browser runs.
Full mission playthroughs and frame-by-frame Android timing remain unverified.
