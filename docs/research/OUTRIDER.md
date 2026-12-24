# Outrider and the phone status check

During the opening call in Outrider the browser could hide CJ's weapon
and disable on-foot pickups indefinitely. He could stand on the two
visible mission pickups without receiving a rocket launcher or rifle.

## Reproduction

1. Start block 60 (SYN3) with San Fierro available and neither weapon.
2. Let the phone dialogue finish. Meet the car and take it to the van.
3. Approach each pickup after regaining control. With empty weapon
   slots the launcher should supply 20 rockets and the rifle 40 rounds.

The [short test](../../tests/browser/script-ped-phone-anim.spec.ts)
starts a call over a new launcher pickup. It checks the status by
opcode, issues the same conditional hang-up and observes collection.
It also tests an NPC using a phone while another animation is active.

## Script and engine evidence

| Action | PC main.scm | Android mainv1.scm |
| --- | ---: | ---: |
| Start the phone task | 1600303 | 1659135 |
| Query task 1833 | 1600670 | 1659502 |
| Stop if status differs from 7 | 1600699 | 1659531 |
| Create launcher with remaining allowance | 1601554 | 1660386 |
| First to fourth van crossing tests | 1604343, 1604516, 1604689, 1604862 | 1663204, 1663377, 1663550, 1663723 |
| Register SYND_3 | 1618292 | 1677153 |

[PC task lookup](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/PedScriptedTaskRecord.cpp#L141)
can find a record by actor and opcode. In the browser the call lives
alongside the primary task. Its status previously came back as 7 even
as [the phone](../../src/simulation/PlayerPhone.ts) remained in its
talk state. Both scripts skipped the instruction that would end it.
[The host](../../src/simulation/ScmMission.ts) now checks the call
directly for opcode 1833 (0x0729). During the call it reports 1. The
hang-up clears the request and normal pickup processing resumes once
CJ puts the phone away. The ordinary pickup restrictions remain intact.

MAIN and 135 PC and 151 Android mission blocks contained 12 explicit
queries per platform across blocks 18, 33, 58, 60, 64, 70, 88, 97
and 98. Ten sites conditionally stop the phone. The other two query
after a stop. This comparison used the modified Android 2.11.311
package. It provides static evidence only.

## Escort checks

The four roadblocks contain three cars each and 3, 6, 6 and 3 gunmen.
The middle groups each have three elevated gunmen. The scripts can also
advance when the van crosses a designated area. Record both the clearance
flags and the van's coordinates to tell these outcomes apart.

The final destination is (−2127.42, −100.65, 34.37). Both scripts check
that CJ is within a 20-unit box in X and Y. The van check uses 20 or 35
units depending on the driver's task status, with a 5-unit vertical
tolerance. Both then register SYND_3 and request one point of progress,
$9,000, 25 mission respect and at least three wanted stars. The wanted
level is part of the ending.

The assisted browser run cleared all four groups while the van was
still short of the first roadblock. The driver reached the destination
with 1,000 vehicle health. The browser recorded SYND_3, restored control
and awarded all four outcomes above. The test helped CJ travel and aim.
One assisted position during the third group briefly placed him below
the map and was corrected. The van, enemies, inventory, timers and
objective flags remained under game control.

## Van stops outside loaded collision

In an earlier direct replay the van stayed at (−1748.59, 304.03, 7.27)
with a reported speed of 7.41 m/s. The next point was (−1746.57, 306.18,
6.08). The horizontal separation was about 2.95 metres. Including height,
it was 3.18 metres. The older trace did not record collision state, so the
exact cause of that pause remains uncertain. A controlled replay reproduced
a stall at the same separation and speed with collision coverage turned off.

Three original behaviors interact here.

1. [UpdateCarAI](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carai.cpp#L933-L943)
   clears the ordinary straight-line mission once the horizontal distance
   is under three metres. The Android arm64 code takes this branch at
   0x3C4480–0x3C44C4.
2. The [route command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script11.cpp#L1788-L1813)
   passes radius −1 to the route. [DriveToPoint](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L4012-L4034)
   checks all three axes and the cleared mission before completing a normal
   arrival. Android 0x63E3C4–0x63E414 has the same distance and status tests.
3. [Collision availability](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/carctrl.cpp#L4724-L4761)
   determines when the car changes physics mode. Outside collision coverage,
   [CPhysical](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Physical.cpp#L4621-L4636)
   still advances the vehicle on a road height derived from navigation nodes.
   [The second PC source](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Physical.cpp#L300-L317)
   and Android's collision checks at 0x3D399C and 0x3D3A2C and speed application
   at 0x4A2F70 agree.

The web stopped supplying a road height at step one. A van outside active
physics then held the same position and speed indefinitely. The [driving
code](../../src/simulation/ScriptCarMissions.ts) now retains road support while
a coordinate task is pending, including when it needs to acquire its first
link. Braking and the original distance checks still run. Completion releases
the extra support. No changes were made to mission data, speed or waypoints.

The [browser regression](../../tests/browser/script-car-drive.spec.ts) uses
model 440 on a level road outside the collision window. Before the fix, its
position remained at −17.04334 on the travel axis for the rest of the
one-second test. It now coasts inside the three-dimensional radius and
finishes at 30, 60 and 120 Hz without a recovery warp. The [task test](../../tests/script-car-missions.test.ts)
checks the first link and release. A driver three metres directly above
the target still fails the arrival test.

## Connected replay

Use the [campaign helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save)
and the [Mike Toreno checkpoint](T_BONE_MENDEZ.md#connected-replay).

```sh
SWEEP_ESCORT_FROM="$(countryside_slot rescue toreno)" replay_countryside escort syn3-escort
```

The [escort test](../../tests/browser/syn3-escort.spec.ts) starts at the
garage, with 14 rockets and an empty rifle. MAIN launches block 60 at
PC byte 68871 and Android byte 76082. The pickups bring the totals to
20 rockets and 40 rifle rounds. The two scripts check the launcher at
1601483 and 1660315 and the rifle at 1601604 and 1660436 respectively.

The player boards the bike, dismounts and uses both weapons. The test
assists CJ's positioning, aim and firing. The game drives the van and
runs the four groups of three cars and 3, 6, 6 and 3 gunmen. The clear
flags are locals 176–179 on PC and 184–187 on Android. All four were
set before the van passed the first group. The van finished with 1,000
health. CJ had 10 health, no rockets and 29 rifle rounds left in the
repeat run. The test did not exercise ordinary bike travel or an escort
under sustained fire.

| Checkpoint | Passes | Progress | Respect | Cash | Garage sprite |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mike Toreno | 45 | 43 | 259 | $38,492 | 43 |
| Outrider | 46 | 44 | 284 | $47,492 | 16 |

Three wanted stars appeared at the end. The first diagnostic saved as
soon as control returned. The garage still showed sprite 43 before saving
and 16 on reload. MAIN replaces the marker at PC 95970–95992 and Android
103783–103805. The test now waits for this change before comparing the
two snapshots. The repeat passed through the Doherty disc and reload.
The [Snail Trail replay](SNAIL_TRAIL.md#connected-replay) starts at that
C.R.A.S.H. marker.

## Mission entry while aiming

The Doherty contact checks CAN_PLAYER_START_MISSION before choosing a
mission at PC byte 68707 and Android byte 75918. Until this repair, the
web version reported an attack only while a fire button was down. With a
Micro SMG raised, entering the marker launched Outrider and dropped CJ's
aim. A save disc already waited for the weapon to be lowered.

* [ProcessPlayerWeapon](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskPlayer.cpp#L654-L690)
  gives the player a secondary gun task for aiming in third or first
  person, even before firing. [CanPlayerStartMission](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/PlayerPed.cpp#L278-L296)
  rejects a player with that task.
* The second PC implementation [assigns the same task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimplePlayerOnFoot.cpp#L635-L644)
  and [checks its slot](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/PlayerPed.cpp#L227-L250).
* The APK constructs the gun task with aim command 1 at
  0x68A08C–0x68A09C and sets secondary slot 0 at 0x68A0A8–0x68A0AC.
  CanPlayerStartMission queries that slot at 0x5B6964–0x5B6970.
  The pickup code calls this check at 0x403C20.

The [browser check](../../tests/browser/mission-aim.spec.ts) uses the
ordinary touch Aim button. It tests a pistol, sniper rifle and launcher,
then checks the garage with the saved Micro SMG. The marker waits while
the weapon is raised and starts the mission when CJ releases aim. Empty
hands still allow targeting without a gun task. The web uses the current
weapon mode as a proxy for this part of the task system. Attack recovery
and the duration of other combat tasks remain separate checks.

```sh
SWEEP_ESCORT_FROM="$(countryside_slot rescue toreno)" replay_countryside aiming mission-aim
```
