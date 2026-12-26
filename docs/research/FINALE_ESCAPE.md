# End of the Line · save state, blast protection and fire

The web game runs the PC script. The Android comparison used the supplied modified 2.11.311 APK with SHA-256 `b49deccac256b9bef1021d0878fb719417825666c00f4ef8371d57b9a22719ff`. Android addresses below are static virtual addresses in the arm64 `libGame.so`. The gameplay tests ran in the browser.

## Campaign handoff

The RIOT thread reads the story stage at global byte 2516 and the handoff flag at 604. Stage 3 with flag 0 launches mission 111 automatically. With flag 1 the player can retry at the Grove marker. Stage 4 with flag 1 launches mission 112. Mission 112 owns the eventual RIOT_4 pass. An escape can reach the chase even after CJ has fallen beneath the map, so observing the next mission alone misses the fault.

| Script event | PC offset | Android offset |
|---|---:|---:|
| FINALEA requests CARTER on success | 2655895 | 2707644 |
| FINALEB suppresses additional generations | 2657277 | 2709026 |
| FINALEB raises the limit to three | 2671251 | 2723004 |
| FINALEC suppresses additional generations | 2676105 | 2727858 |

Neither 111 nor 112 requests CARTER again. [CIplStore save and load](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/IplStore.cpp#L799-L832) persists placements under script control. Android saves and restores per-slot flags at `0x56dd98` and `0x56de7c`. The web checkpoint saves the requested group names. On load it also retracts startup requests absent from the save so streaming can replace both the scene and collision. The web representation records requests, since the renderer can unload distant placements.

Older slots predate this table. The fallback uses city unlock stat 181 to remove BARRIERS1 after LA1FIN2 and BARRIERS2 and CRACK after SYND_7. RIOT stages 3–5 recover CARTER. An explicit empty table wins over this fallback. No temporary farm or debug placements are inferred.

## Blast protection

[MakePlayerSafe](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/player.cpp#L606-L650) sets the same proof as [SET_CHAR_PROOFS](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script3.cpp#L665-L690). [TriggerExplosionSectorList](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/World.cpp#L1358-L1380) skips protected entities before applying force. Android checks physical bit 23 at `0x4cbeb4`. The web health check previously ran after the push. The browser regression compares both states at the same blast location and checks the ordinary launch and landing path.

## Fire behavior

- [Mission cleanup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L281-L296) sets the limit to 99,999. Initialization uses 999,999. Android writes these values at `0x40e350` and `0x4929d0`. The live and script pools now receive changes together. Existing fires keep their current count.
- [The fire record and manager](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.h#L108-L135) hold a signed byte and a 32-bit limit. The [world allocation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.cpp#L191-L209) and Android at `0x4943e8`, `0x494910` and `0x4951b8` compare before storing the byte. A request of 100 stays 100 with the initial limit. Truncating the limit first incorrectly gave 63.
- [Ground ignition](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.cpp#L751-L786) accepts zero as ready. Android at `0x494a10` confirms the branch. At least six slots must be inactive. A floor hit marks the cell before the water check. [The cooldown](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.cpp#L619-L633) visits one cell per frame in a 32 × 32 grid. Android at `0x495634` uses the same sequence of 6, 5, 4, 0.
- [Spread, merging and removal](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.cpp#L939-L1018) match the Android branches at `0x493b28`, `0x49422c` and `0x493dd0`. Below 25 active fires, a positive generation count allows a 1 in 128 attempt each update. A child inherits script ownership and one fewer generation. A merge moves the survivor 30% toward its neighbor and keeps the lower count. Removal uses horizontal distance. The current host still uses CJ as the distance origin.
- The [gta-reversed area effect](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Weapon.cpp#L1304-L1313) estimates one attempt in three. Android `0x6fcd84–0x6fce0c` tests for weapon 37 and two low bits equal to 2, giving one in four. The web implementation uses that observed branch. It increments stat 216 only on successful ignition. Exact PC odds remain unconfirmed.

## Regression coverage

[Save validation](../../tests/campaign-checkpoint.test.ts), [fire behavior](../../tests/native-fire.test.ts) and [opcode tests](../../tests/scm-fires.test.ts) cover the state changes independently. [The blast test](../../tests/browser/player-explosion-push.spec.ts) and [ground fire test](../../tests/browser/clear-area-fires.spec.ts) use the live game.

Run the [assisted escape](../../tests/browser/finale-transition.spec.ts) with `SWEEP_VERIFY_FINALEB=1 npx playwright test finale-transition.spec.ts --workers=1 --retries=0`. It stages the post-A flags, opens the script save menu and reloads the page. The legacy case removes the placement list from that save before loading it. Both paths require city unlock 3 on resume. Loading just the script checkpoint misses the host-owned city stat. It skips the opening cutscene and moves CJ to escape objectives. The game owns the countdown, doors, protection, explosions, cleanup and launch of the chase. The shorter test stops when control returns in C. The connected test below can continue to the epilogue. A continuous playthrough from A through C and an Android interruption test remain open.

The same [suite](../../tests/browser/finale-transition.spec.ts) also starts FINALEB
directly, stages travel to the factory pickup and sets the camera angle. It switches
from night vision to the extinguisher with the wheel and holds Aim and Fire. The
script must report the near flame out and the more distant one still burning.
For a manual check, stand about two metres from the flame, aim at its base and
hold Ctrl for a few seconds. A brief burst can leave a weakened fire burning.

## Playing through the palace and escape

The [palace runs](PALACE_WALL.md) reached the factory office in sections.
For the next retry, the test driver staged travel and earlier guard deaths
up to that office, and restored health, armour and ammunition. From the
office through the return of driving control in FINALEC, the driver used
keyboard and mouse inputs, paused between actions and skipped eligible
scenes with Enter. It read position, target and fire data to guide the
inputs. The scripts handled all transitions and the countdown.

| Section | What worked |
|---|---|
| FINALEA | Clear the guard at the filing cabinets. Take the office stairs. In the lounge, cut south through the doorway, then east and back north. The side rooms near the last staircase hold health and armour. In the penthouse, use the M4 on Smoke above the vest. The armour pickup is on the west side. |
| Start of FINALEB | RIOT advanced to stage 3. CJ had 54.8 health, 100 armour and just under seven minutes. Switch back to the rifle for the first two flights. The south bedroom still has a heart. |
| Factory catwalk | The office pickup topped up an extinguisher left in the inventory by an earlier test. Use the wheel to select it. With right mouse held, aim at the bases and hold Ctrl. Seven flames went out along the catwalk. Follow the cage east, north and west to the stair. |
| Factory floor | Switch back to a firearm before the descent. The two riflemen near the bottom can kill CJ while he has the extinguisher out. Cross east between the tables. Use the extinguisher again on the last approach and the burning doorway. |
| Lower floors | The armour at the factory stairs and in the first-floor booth replenished CJ. Take the stairs down from the foyer. The interior exit was reached with 191 seconds left. Outside, go west around the wall and then north past the guards. |
| Window and chase | The jump sequence began with 167.9 seconds remaining, 100 health and 51.05 armour. RIOT advanced to stage 4 and returned driving control in the Feltzer (model 533, message `RM4_41`). There were no recorded script failures, skipped opcodes or subsystem faults. |

The [first ladder and chase run](DOOR_ANGLE_AND_LADDER.md#separate-input-replay)
was separate.

## Timed escape from the 85-pass campaign

The [campaign entry](PALACE_WALL.md#campaign-entry-after-los-desperados)
continued from the penthouse to the Feltzer without a restart. The
controller read game state and sent keyboard and mouse input, including
aiming, scene skips and pauses. The script advanced from stage 3 to 4.

| Point reached | Time remaining | What happened |
| --- | ---: | --- |
| Penthouse | 7:00 | CJ had 100 health, 93.4 armour, night vision and no extinguisher. |
| Office | 6:19 | After collecting armour on the stairs, CJ picked up the factory extinguisher and selected it with the wheel. |
| Catwalk | 5:42 | All seven fires along the route went out. CJ switched back to the minigun before descending. |
| Factory | 5:02 | Spraying the table fire and burning doorway cleared the return route. The vest by the stairs restored full armour. |
| CARTER exit | 3:59 | The booth vest worked again. Crossing the last burning corridor cost 19.25 armour. |
| Window | 3:43 | Contact with fire just before the jump left 100 health and 64.11 armour. |

The cutscene placed CJ in the driver's seat at (2515.86, −1269.42).
The Feltzer had 2,000 health and the script showed RM4_41. The
fire truck was moving and Sweet was already on the ladder.

## Fire contact and handoff to the chase

- [CWorld::ClearExcitingStuffFromArea](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/World.cpp#L3803-L3816) extinguishes ground and vehicle fires and removes explosions even when projectiles stay. The [explosion search](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Explosion.cpp#L103-L112) uses a strict sphere. Android confirms that comparison at 0x6f70a8–0x6f70f8. [Player protection](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/player.cpp#L606-L636) has separate fire and explosion radii. Android loads 4,000 at 0x4b0808 before removing explosions. The protection command also clears projectiles.
- Lingering Molotov ignition, aircraft follow-ups and ground ignition from wrecks share the lifetime of their respective explosion slots. The [PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Explosion.cpp#L448-L477) attempts ignition on 1 in 32 updates with a victim. It uses the explosion position. The supplied Android code at 0x6f6be8–0x6f6ca4 reads the victim transform and raises the ray by two units. The web implementation uses this latter position for a moving wreck. Exact PC placement still needs a moving-wreck capture.
- [Mission cleanup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script.cpp#L380-L392) [releases script ownership](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.cpp#L515-L524) so surviving fires decay normally. Android has the same call at 0x40e6a0. A zero script count alone says nothing about contact with a surviving ground flame.
- [Fire contact](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Core/Fire.cpp#L864-L877) compares squared 3D distance to the ped origin against 1.2. Android performs the test at 0x493a8c–0x493ad8. The web simulation stores feet, one unit below that origin. At the window a flame 1.025 units below the origin reaches only about 0.39 units sideways. Once protection ends, a fire close enough to that point can legitimately damage CJ.

## Scripted movement during the jump

[PlayAnimScriptCommand](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script11.cpp#L83-L143) sets separate velocity flags. The Android build sets bits 0x40 and 0x80 at 0x43cc5c and 0x43cc68. [RpAnimBlend](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Plugins/RpAnimBlendPlugin/RpAnimBlend.cpp#L1057-L1071) requires the first flag for forward Y and the second as well for lateral X. An on-foot task sends only those axes through collision movement. Other translation stays in the rendered animation. These choices belong to each play request so the next user of the same clip keeps its own settings.

| Script and byte offsets (PC / Android) | Flags | Browser check |
|---|---|---|
| FINALEB JUMP_ROLL at 2671449 / 2723202 | 0, 0 | Keep the player at the window. The animated root ends 18.4102 units forward and 0.6338 to the side. Check both the rendered bone and the ped during the held frame. |
| WUZI1 CS_PLYR_PT1 at 1452725 / 1511361 | 1, 1 | Execute the original PC instruction on clear ground. The player moves 4.0205 units forward and the skeleton stays with the player. |

Run `npx playwright test scripted-root-motion.spec.ts clear-area-fires.spec.ts --workers=1` for the short checks. Use `SWEEP_VERIFY_FINALE_CHAIN=1 npx playwright test finalec-ladder.spec.ts --workers=1 --retries=0` for the connected replay. The harness positions the Feltzer for the ladder catch. The script checks the catch, changes the seats and gives the player the gun. Add `SWEEP_VERIFY_FINALEC_END=1` to assist passenger aiming and continue through the credits and return of control.
