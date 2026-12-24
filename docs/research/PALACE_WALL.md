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
position and the walk to the door. The rest of the interior and a full
unassisted finale remain open.

```sh
npx playwright test palace-wall.spec.ts dozer-object.spec.ts --workers=1
SWEEP_PALACE_ENTRY=1 npx playwright test palace-entry.spec.ts
```
