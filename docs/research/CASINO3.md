# You've Had Your Chips and guard sight

Two guards watch the factory gate from a parked car. The web game used to look for both characters in the script NPC pool when it tested sight. CJ has his own player handle. Every sight query involving him returned false, including the two that can trigger the alarm before he fires. The browser also applied a forward range limit to both sight commands and cast from the observer's origin to the target's head.

With the same approach before firing to the lookouts at (1041, 2104), the old game stayed at the objective. The corrected game played the warning from the car, moved the guards onto the walkway and restored control. An approach from south of their watch area still got CJ into the factory quietly.

## Which sight check the scripts request

Both commands use the character matrix, including seat placement, and cast between points one unit above each ped origin. Vehicles and other peds do not obstruct either cast. A failed lookup for a missing NPC still returns false.

| Script command | Facing and planar range | What blocks the ray |
| --- | --- | --- |
| HAS_CHAR_SPOTTED_CHAR_IN_FRONT | The target can be level with the observer or ahead, strictly below 40 units | Buildings |
| HAS_CHAR_SPOTTED_CHAR | No angle or distance gate | Buildings and objects, subject to the material's shoot-through flag |

The pinned PC matching source supplies the two distinct calls in [script4.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script4.cpp#L927-L936) and [script13.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script13.cpp#L817-L826). [Ped.cpp](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L911-L951) supplies the range, ray endpoints and masks.

There is a reference conflict. The [gta-reversed handler](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/CharacterCommands.cpp#L3392-L3394) passes true for the front command too. The supplied modified Android 2.11.311 arm64 library independently agrees with the PC matching source. The calls at `0x41c950` and `0x44929c` pass one and zero respectively. The callee at `0x588ab0` gates the range and direction test on zero and raises both endpoints. The PC [ped routine](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L1634-L1667) also shows the two modes.

The packaged PC and Android main scripts each have 68 calls across ten mission blocks. CASINO3 and MANSIO2 have six front checks between them. RYDER2, TWAR7, HEIST1, HEIST5, HEIST9, GROVE1, RIOT2 and FINALEA use targeting. This is a count of static sites. Each caller also has its own conditions.

## Mission 86

These are decimal byte offsets in the PC main script and the supplied Android mainv1 script.

| Event | PC | Android |
| --- | ---: | ---: |
| Watch area, then two checks from the parked car | 2119990, 2120067, 2120134 | 2171733, 2171810, 2171877 |
| Warning CA3_8 and alert state 99 | 2121312, 2121342 | 2173055, 2173085 |
| Machine health set to 1,000 | 2117571 | 2169310 |
| Test health, then accept weapon types 27, 25 and 26 directly | 2121414–2121488 | 2173157–2173231 |
| Break the part and count it once | 2121620–2121706 | 2173363–2173449 |
| Nine destroyed, advance to the casino return | 2121868–2121882 | 2173611–2173625 |
| Raise the garage door | 2118570 | 2170313 |
| Register the pass, 20 mission respect and $10,000 | 2124631–2124669 | 2176374–2176412 |

Both scripts also contain a Y coordinate of 21099.809 in the separate angled-area test at 2114684 and 2166423. It is unusual but shared. No coordinate or mission bytecode was changed.

## Reproduction and limits

The [two browser routes](../../tests/browser/casino3-factory.spec.ts) use direct launch, city access, supplied equipment, assisted CJ movement and aim. The script runs the opening scene, alarm, guard placement, machine reactions, garage and rewards. Neither route sets the alert flag, damages a machine directly, moves a guard or sets a pass key. The [run instructions](../port/README.md#check-the-factory-lookouts-and-machines) cover both approaches.

The quiet run destroyed nine machines with nine combat shotgun rounds. On the spotted run the M4 first reduced a machine's health while it was still a live target. The other eight fell to the shotgun. Both runs reached nine broken, untargetable parts, opened and closed the garage with the two crew members in the car, returned control and advanced the pass count and progress by one each.

[Command checks](../../tests/scm-camera-vectors.test.ts), [vision tests](../../tests/script-ped-sight.test.ts) and the [depot mesh test](../../tests/browser/shoot-through-fence.spec.ts) cover dispatch, player lookup, seat direction, distance, cover and material filtering. A complete run from campaign entry with ordinary player input and live Android timing remains unverified.

## Campaign entry from the quarry

The [connected replay](../../tests/browser/casino3-factory.spec.ts) reopens
the 67-pass ranch save, collects the airport combat shotgun and enters
through the Four Dragons door. INITIAL places model 351 at (1407, 1098, 11)
with 50 rounds at PC byte 243927 and APK byte 312044. The saved Uzi alone
did not get through the first attempt. On the quiet route the replay used
eight shotgun rounds, broke all nine machines and closed the return gate.
Reloading preserved 68 passes, 614 mission respect and $172,492. Travel
and aiming were assisted. [Don Peyote and Caligula’s](CASINO_PROGRESSION.md)
continue from that checkpoint.
