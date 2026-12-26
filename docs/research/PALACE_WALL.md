# End of the Line · the palace wall

An ordinary Landstalker could satisfy FINALEA’s wall objective. The
original mission sets the wall to 100 health. Hitting it with model 400
at 20 m/s reduced health to zero, hid the wall, recorded weapon 50 and
made the script's smashed-object query succeed.

## Damage rules

[The PC object code](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Object/Object.cpp#L1011-L1051)
checks collision and proofs, deducts scaled health and then decides
whether to record the weapon and apply the damage effect. The
[matching loader](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/FileLoader_overlay.cpp#L1528-L1528)
looks up the special model by its original spelling, `imy_shash_wall`.
PC levelxre.ide assigns ID 3059.

The supplied APK's arm64 `CObject::ObjectDamage` at 0x53a4f4 stores
health at 0x53a5a0. It checks the special wall at 0x53a5d4, resolves the
vehicle or seated ped's ride and compares it with 601 at 0x53a620.
Model 530 as the direct damager is rejected at 0x53a634. The last weapon
is written at 0x53a640. The damage effects follow.

- A regular car can leave the wall at zero health while it stays solid
  and visible. The S.W.A.T. vehicle can then break it.
- A forklift chassis can reduce a breakable object's health without
  smashing it. The fork mechanism still lifts movable loads separately.
  A shot from a seated ped is distinct from a collision by the chassis.

## Mission evidence

| Action | PC script | APK script |
| --- | --- | --- |
| Create the wall | 2623667, global 10884 | 2675368, global 16432 |
| Spawn the S.W.A.T. vehicle | 2626908 | 2678609 |
| Query the smashed wall | 2629646 | 2681351 |
| Advance the exterior objective | 2629753 | 2681458 |
| Read the active area | 2631498 | 2683203 |
| Advance to the interior | 2631856 | 2683561 |
| Give control back | 2634056 | 2685801 |

The [collision test](../../tests/browser/palace-wall.spec.ts) reproduces the
mission's replacement of the wall at the original location. It runs both
vehicles from the same spot. The [mission test](../../tests/browser/palace-entry.spec.ts)
uses block 110 itself. Sweet boards the Greenwood, the script dispatches
the S.W.A.T. vehicle, and keyboard acceleration from rest breaks the wall.
The CARTER entrance moves CJ to area 2 and the mission returns control
inside. The test skips movies and assists vehicle entry, travel, approach
position and the walk to the door.

An independent browser run staged the story prerequisites and a rifle
loadout with armour. Starting at the Grove marker, it used game controls
to board the car, drive Sweet to the overlook, cross the hillside and
fences, fight through the lot, take the S.W.A.T. vehicle, ram the wall
and walk through the palace entrance. CJ died to gunfire in the first
floor foyer. This run used telemetry to guide movement and aim, with
pauses between sections. It did not change positions or mission state
once the marker was reached.

An isolated retry used the assisted approach above, then keyboard and
mouse through the first room and factory to the office beyond the
catwalk. Both armour pickups worked. The first sits inside the booth
behind the foyer counter. The next is beside the guard at the top of
the factory stairs. The cage forces a circuit of the upper walkway.
Watch for the rifleman behind the filing cabinets inside the office.
See [the escape notes](FINALE_ESCAPE.md) for follow-up runs.

## Campaign entry after Los Desperados

The [85-pass Johnson house save](STORY_TERRITORY.md#riot-and-los-desperados-from-the-mansion-save)
started the mission at Sweet’s marker. CJ drove the Greenwood to the
overlook, crossed the fences on foot, fought through the lot and drove
the S.W.A.T. vehicle into the wall. The entrance gave control back
inside CARTER at (2543.26, −1303.84). Two attempts ended in the first
room after collecting the booth armour.

The S.W.A.T. vehicle starts at 3,000 health. PC offsets 2626908–2626985
apply damage and tyre protection to the vehicle. The player can still
[take a hit in the driver’s seat](PLAYER_VEHICLE_SHOTS.md). On one
approach CJ had 65.68 armour left at the wall and 57.43 when he stopped
inside the yard. Vehicle health was still above 2,990.

Another attempt reached the lounge and died by the doorway to the
south bedroom. The successful route stopped just inside the first
double doors to clear the room, then used the vest by the factory
stairs, circled the catwalk, cleared the office and climbed to the
lounge. CJ collected armour in the north room and left the southern
health pickup alone. He reached the penthouse with 100 health,
100 armour and 1,200 minigun rounds. After the fight, RIOT launched
[the timed escape](FINALE_ESCAPE.md) with 100 health, 93.4 armour,
1,169 rounds and no extinguisher.

This was an automated browser run. Read-only game state guided keyboard
and mouse inputs, including aiming. Escape paused play between sections.
Enter skipped eligible scenes. There were no position changes, health
refills or mission transitions injected by the controller.

## Incoming fire inside the palace

Single-hit losses in the run included 6.6, 8.25 and 9.9 points. These
match 20, 25 and 30 base damage multiplied by the PC
[player factor](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/PedDamageResponseCalculator.cpp#L40-L63)
of 0.33. The script sets several guards to higher shooting rates than
the [default 40](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L228).
The [PC gun task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleGunControl.cpp#L181-L263)
and [browser burst model](../../src/simulation/npcGun.ts) both shorten
the pause as the rate increases. For a sufficiently full magazine,
rate 40 requests 4–5 rounds per burst, rate 70 requests 8–9 (guard 87
at PC 2632746) and rate 80 requests 9–10 (guard 83 at PC 2640104).
The 2000 ms base period comes from the mobile executable. PC source
references a data address for that constant.

[PC weapon line tests](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Weapon.cpp#L417-L422)
enable the surface shoot-through check. In the browser the player and
on-foot guards share the [bullet trace](../../src/weapons/skinnedPedBulletLine.ts)
that clips hit spheres at solid cover and permits surfaces flagged for
shoot-through. The [cover tests](../../tests/skinned-ped-bullet-line.test.ts)
exercise both cases. These checks support the damage and burst rules.
They do not establish frame-by-frame parity with a PC recording, or
verify the surface flags on every prop in the palace.

```sh
npx playwright test palace-wall.spec.ts dozer-object.spec.ts --workers=1
SWEEP_PALACE_ENTRY=1 npx playwright test palace-entry.spec.ts
```
