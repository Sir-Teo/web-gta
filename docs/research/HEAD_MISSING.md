# A missing head and the Badlands photograph

In Badlands, the witness must still be identifiable in the photograph.
The script asks whether his head is missing twice. Both positive branches
print `BCR1_09` and jump to `PRINT_BIG M_FAIL`. A fatal torso hit leaves the
ordinary photograph checks available.

## What the scripts ask

These are absolute byte offsets in the packaged browser `main.scm` and the
supplied Android 2.11.311 `mainv1.scm`. L denotes a local slot and G a
global byte offset. The scan includes the main thread, 135 browser and
151 Android mission blocks, and 78 streamed scripts per version.

| Mission | Browser 09A8 | Android 09A8 | Effect |
| --- | --- | --- | --- |
| 14 SWEET1B | 516638 L35 | 575735 L43 | Records the result before the fixed camera sequence. A missing head skips the branch that sets drunkenness to 100. |
| 39 BCRASH1 | 1202074 and 1202584 L284 | 1260663 and 1261173 L292 | Both checks lead to failure at 1204282 or 1262871 respectively. |
| 51 SCRASH3 (Android thread SCRASH1) | 1407217 G7504 | 1465756 G13052 | Preserves the previous appearance when replacing the body. |
| 97 HEIST3 | 2312200 L56 | 2363979 L64 | Uses negated 09A8 together with negated IS_CHAR_DEAD before reading health. |

Badlands creates model 147 at browser offset 1190969 (Android 1249477)
and disables shooting the witness in a vehicle at 1190988 (1249496).
The two checks occur on different mission stages. The first may also
unlock the witness's car before printing the message.

Mission 51 reads the dead actor's coordinates and pickup coordinates,
records a positive result in L100 (Android L109), deletes the actor and
creates model 252 in L101 (L110). It marks the replacement as no longer
needed and silences him. If the result was positive, it issues
`EXPLODE_CHAR_HEAD` at 1407304 (1465843), then both paths issue `TASK_DIE`.
The original actor had critical hits disabled at 1404039 (1462578).
HEIST3 likewise disables them at 2311557 (2363336). The presence of
these conditionals alone does not show that a normal shot can trigger
them in either mission.

## Reading the actor state

In Android arm64 `libGame.so`, `IS_CHAR_HEAD_MISSING` (09A8,
`0x4466f8–446764`) checks the handle and its pool generation, then requires
both bit 7 of the byte at CPed +0x585 and part 2 at +0x930. A rejected
handle takes the false branch to `UpdateCompareFlag` at `0x4470c8`. A
valid actor may already be dead. The adjacent 09A9 hashes a text label
at `0x445308–445330`.

The CPed constructor clears the bit and initializes the part to 255
(`0x586e84–586fb0`). `RemoveBodyPart` (`0x598740–59878c`) checks the
model's node and `CLocalisation::ShootLimbs`, writes the part and sets
the bit. These are the two direct CPed byte stores found for +0x930.
The result stays with the actor through the death task. A fresh actor
starts clear. `PreRenderAfterTest` (`0x58eff8–58f0c0`) uses the same
predicate and zero-scales the matrices for bone IDs 5, 8, 6 and 7.

`ShootLimbs` and `KillPeds` (`0x497798` and `0x4977f8`) both read
`CLocalisation::nastyGame`. Initialization, normal and French settings
enable it. The German setting clears it (`0x497658–497704`).

## How a hit changes the result

The damage response distinguishes ordinary death at event +0x48 from
forced death at +0x49. Armour is applied before the force decision
(`0x4e5988–4e59d8`). `ComputeWillKillPed` writes the latter from
`ComputeWillForceDeath` at `0x4e5e98–4e5ea0`. The health test alone
can set +0x48 at `0x4e5f88–4e5fb0`. The event handler calls
`CEventDamage::ProcessDamage` only while the actor passes `IsAlive`
and event +0xd bit 0 is set (`0x4f5ed8–4f5efc`). `IsAlive` excludes
ped states 54 and 55 (`0x58d4dc`).

`SET_CHAR_SUFFERS_CRITICAL_HITS` (0446) writes the inverse flag at
CPed +0x584 bit 44 (`0x425298–4252b0`, `0x4253c4`). When set, this
prevents all the following force decisions (`0x4e6154–4e6358`).

| Weapon IDs | Forced death decision | Part selection by ProcessDamage (`0x4e704c–4e7148`) |
| --- | --- | --- |
| 22–34, 38, 52 | NPC victim and hit piece 9. Rifles 33 and 34 qualify directly. Others use the low three random bits equal to zero. A seated NPC with a vehicle or a player attacker with the aim condition below also qualifies. | Only 24–27, 30, 31, 33, 34 and 38 dispatch. Pieces 5–9 map to parts 3, 4, 7, 8 and 2 via `0x266dd0`. |
| 16, 35, 36, 39, 51 | Requires KillPeds, a nonplayer outside a vehicle, and remaining damage plus 1 strictly above health. | 16, 35, 36 and 51 choose from parts 3, 8, 2, 4, 7 at `0x266964`, indexed by truncating `(rand() & 65535) × 5 / 65536`. |
| 0–15, 46 | Only 8 reaches the force path here. It needs a player attacker in fighting combo 11. Move 2 first accepts an odd draw. A failed draw or another move uses a one-in-eight check. | The forced melee branch selects part 2. |

At `0x613d54–613d64`, `CTaskSimpleFight::GetComboType` compares
the string `SWORD` at `0x251ad3` and returns 11 at `0x613dd4`. The
supplied `weapon.dat` assigns that combo to both the katana and cane.
Only the katana satisfies the additional weapon 8 check.

For player gunfire, `0x4e6298–4e62c4` accepts player data +0x8c equal
to 5 or +0x48 bit 3. The former is the aim bone selected by
`bSwipeTargetHeads` (`0x5b6f2c–5b6f98`, `0x6fb24c–6fb274`).
The latter is the free-aim flag. `CCamera::IsTargetingActive` checks
it separately from the lock target (`0x46de7c–46de98`). Android
samples the non-rifle roll before applying these overrides.
`ComputeHeadShot` (`0x4e7238–4e72a8`) uses the wider force mask.
A forced pistol headshot can count as a headshot and leave 09A8 false.

`EXPLODE_CHAR_HEAD` (0321) constructs a damage event with no attacker,
weapon 34, piece 9 and damage 1000 (`0x41ca54–41cad0`). It checks
`AffectsPed` before computing the response and posts the event to the
ped's event group (`0x41cd3c–41cd54`). Protection and the force
decision still matter. The command never writes the part byte directly.

## Medics and browser scope

Medics check the missing-part bit independently of the part number.
Their two nearest-accident lookups pass the exclusion flag at
`0x6589b4` and `0x658d18`, filtering such casualties at
`0x452c84–452c90` and `0x452d24–452d40`. Even if CPR runs, its
completion marks the accident handled and skips the revival event
when the bit is set (`0x6576d8–6576e4`, `0x6577d8–6577e0`).

[WorldPedestrians](../../src/simulation/WorldPedestrians.ts) tracks
`missingBodyPart` for eligible firearm, blast and katana outcomes.
All five possible blast results prevent CPR. Only part 2 gives a
positive [mission query](../../src/simulation/ScmMission.ts) and
changes [on-foot characters](../../src/render/NativeCharacter.ts) and
[script vehicle occupants](../../src/render/VehicleOccupants.ts).
The other parts have no visual effect in the browser. The
[firearm helpers](../../src/ped/nativeNpcCritical.ts) separate the
critical decision from part selection. The browser uses its aim state
and normal localization. Exact random stream parity and regional
settings are outside this comparison.

[The Badlands regression](../../tests/browser/badlands-head-check.spec.ts)
uses the Angel Pine checkpoint, shortens travel and supplies a rifle
hit to the witness created by the mission. It compares the two script
outcomes for head and torso hits. This exercises the mission decision
after impact. It does not measure player aim or projectile accuracy.

[Script protection and handle tests](../../tests/browser/script-head-state.spec.ts) exercise the real 0321 and
09A8 instructions on foot and in a car, including the negated query after deletion.
[Damage tests](../../tests/ped-part-state.test.ts) cover armour, critical-hit masks, free aim,
script riders, the SWORD combo and the five blast results. [Skinning tests](../../tests/native-character-head-state.test.ts)
check the four affected matrices, instance isolation, pose queries, collision spheres and reuse.
Script riders keep the state through seat transfers, bike exits and a return to an on-foot body.
The occupant renderer restores the original bindings when another character reuses a seat.
A character attached outside a vehicle uses the on-foot critical-hit decision.
