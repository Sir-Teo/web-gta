# Playable weapons

The browser arsenal exposes all 44 native handheld IDs: 0–18 and 22–46. IDs 19–21 are internal projectile types, not additional selectable guns. Everything is unlocked for this exploration build; inventory state lasts for the current session.

## Controls and behavior

- Backquote opens a searchable arsenal and pauses the world. Select a weapon to equip; refill restores ammunition for every weapon.
- Hold the right mouse button to aim. Fire with the left button while aiming or with Ctrl. The wheel cycles weapons. Automatic weapons continue firing while the trigger is held. A depleted clip reloads automatically if there is reserve ammunition.
- With [touch assist](TOUCH_AIM.md) enabled, hold Aim to select a target. Drag toward a nearby target to switch. Releasing Aim clears the selection. The [weapon skill check](VITAL_STATS.md#which-target-earns-practice) uses the active lock when a bullet hits something.
- Third-person shots check the line from the firing hand to the camera target. With either rifle, a rocket launcher or the camera, aim first and let the sight settle. Press fire once for each shot. Holding the button as the sight opens does not fire.
- Melee sweeps a short volume in front of the player. Civilians lose health, fall, recover when alive, and remain down when killed. Nearby civilians flee gunfire and explosions.
- Rockets explode on impact. For guidance, keep a red lock on the same vehicle through release. Without it, CJ fires a regular rocket. Grenades bounce until their fuse expires. Molotovs create fire. A tear gas canister emits smoke as it moves and can choke nearby people until it disappears. [Satchels](AGAINST_ALL_ODDS.md) follow the surface they hit. A charge can fall if that surface breaks. The detonator sets it off wherever it ends up.
- Cars lose health and become disabled, darkened wrecks at zero health, with an explosion that can damage nearby cars. Destroyed cars cannot be entered. Blasts and tear gas can also damage the on-foot player through walls.
- Flamethrower and spray can apply short-range damage. The extinguisher removes nearby fire. Camera use downloads the rendered frame as PNG. Night vision changes the view filter; thermal mode highlights civilians. An airborne parachute slows descent to 3 m/s and uses the native canopy and hanging pose.

## Native assets and source references

`src/weapons/assets.ts` reads the packaged static world archive. Held weapons use original DFF/TXD resources, HUD icons are decoded from their TXDs, and use poses come from the original IFP packs. Name-only tracks in sniper/flamethrower clips are resolved to native skeleton bone IDs. Missing resources surface as an unavailable weapon instead of silently substituting a model.

Weapon clumps attach to the native right hand (bone 24). Their root frame is replaced by the hand transform, with no second Z-up conversion. Firearm use and reload animations layer only spine, head and arm tracks over locomotion, preserving the walking and crouching legs. A browser upper-body aim correction aligns the native firearm pose with the camera; this is not the original IK implementation. Rocket projectiles use `missile.dff`. The canopy uses `parachute.dff`, `paracx.txd` (as specified in the acquired `levelxre.ide` record 3131), and `PARA_float_O` from `parachute.ifp`.

Pinned gta-reversed reference revision: `0076f9017b4aeef7433957ac2bd8b6988e9df166`:

- [eWeaponType.h](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Enums/eWeaponType.h): native weapon ID roster.
- [WeaponInfo.cpp](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/WeaponInfo.cpp): native fire-type categories and WEAPON.DAT loading.
- [VisibilityPlugins.cpp](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/VisibilityPlugins.cpp): `RenderWeaponPedsForPC` copies the hand-bone matrix into the weapon root frame.
- [Ped.cpp](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Entity/Ped/Ped.cpp): native weapon model creation and gunflash frame lookup.

WEAPON.DAT supplies damage, base ranges, clips, skills, firing times and reloads. The browser applies a minimum reach of 120 units to CJ’s aimed bullet path. The projectile and explosion rules below use the supplied game binaries. The renderer loads weapon assets lazily and keeps their state separate from Rapier.

## Projectiles on Android

The following addresses are in the supplied 2.11.311 ARM64 `libGame.so`. The comparison used static inspection. Runtime checks use the web build.

- **Slots and timing.** `CProjectileInfo::AddProjectile` at `0x6f78a8` takes the lowest free slot among 32. `Update` at `0x6f8508` keeps a projectile alive at its exact deadline. A grenade or Molotov lasts two seconds, a rocket three, a guided missile or flare ten, and a gas canister twenty. An overdue explosion uses the current position before further movement.
- **Throws.** The zero-force branches at `0x6f7318` and `0x6f74b0` let a blocked grenade or satchel drop behind CJ. A Molotov retains its minimum launch speed. It bounces while its previous position is within √2 metres of the thrower's body origin. A satchel's two-second timer limits new attachments while CJ has detonator ammunition. Emptying the detonator clears that deadline on the next overdue update. A charge that drops from a damaged prop keeps its original deadline.
- **Tear gas.** The game attaches `teargasAD` at launch (`0x6f7b64`). Its particle data starts emission at two seconds. After 2.5 seconds, each game frame rolls a 16-bit value. A value below 6554 calls `SetPedsChoking` at the canister (`0x6f8298`). Each eligible ped strictly within six metres on both horizontal axes and five vertically receives a one-point torso hit before damage modifiers. Mission-created peds, occupants, burning peds and fireproof peds are exempt. When a script removes a canister, damage and emission stop immediately and existing particles fade.
- **Rockets.** At `0x6fc904`, CJ’s shoulder launcher rechecks the locked vehicle. An [NPC launcher](COMBAT_AND_POPULATION.md) follows the entity named by its task and coasts when given only a coordinate. If CJ loses or changes the lock, his launcher fires a plain rocket. A SAM site launches a guided round along the sum of its forward and up vectors, including when targeting CJ on a jetpack. Guided rounds keep their type after losing their target. At `0x6f7f68`, the guided blast uses full force for CJ's shoulder launcher and reduced force for NPCs, SAM sites and aircraft. The pilot retains credit for a player aircraft's damage. See [Hydra countermeasures](VERTICAL_BIRD.md#countermeasures).
- **Checks.** The [flight](../../tests/native-projectile-flight.test.ts), [gas](../../tests/native-tear-gas.test.ts) and [satchel](../../tests/satchel-attachment.test.ts) tests cover timing, contact and cleanup. The [browser checks](../../tests/browser/script-projectile-box.spec.ts) use the original HEIST9 vent check and two original `CLEAR_AREA` instructions to distinguish retained and removed projectiles.

## Native WEAPON.DAT tuning

`data/weapon.dat` (11,585 bytes, SHA-256 `033b3db4…a420f8`) is now part of the hash-locked static world resources. `src/weapons/weaponData.ts` ports `CWeaponInfo::LoadWeaponData` field order for `$` gun rows, pound-sign melee rows and `%` aim offsets, including the hexadecimal flag bitfield, the 30 Hz animation-loop frames and `SetAnimLoopInfos`' 50 Hz end quantization. The inventory keeps authored catalog values only until this file loads.

For that resource hash, `src/weapons/assets.ts` applies the 17 field differences from the supplied Android 2.11.311 `assets/data/weapon.dat` after parsing. Sixteen melee rows use weapon range 1.76, including the parachute. The shovel and all 13 separate `melee.dat` combo ranges stay at 1.6. The extinguisher radius rises from 0.5 to 0.55. All gun flags, animation timings and aim offsets match. Other resource hashes keep their own values.

- **Skill levels.** Pistol through Tec-9 (IDs 22–32) select POOR, STD or PRO rows with `CPed::GetWeaponSkill`'s player rule: PRO at the PRO row's required stat, POOR at or below the POOR stat, otherwise STD. The micro SMG and Tec-9 share one stat (`GetSkillStatIndex`). Confirmed hits add 5 skill points; `CStats::UpdateStatsWhenWeaponHit` is not reversed, so that increment remains authored. The arsenal readout shows Poor/Standard/Hitman.
- **Clips, damage and range.** Clip size, per-hit damage and weapon range come from the selected row (for example Desert Eagle 70 damage at POOR and 140 above it; M4 50 rounds; hitman pistols 34). The [120-unit minimum](../../tests/player-aim-reach.test.ts) leaves longer ranges and shotgun reach intact. `DoBulletImpact` sets damage to 150 when the muzzle is [strictly less than one metre](../../tests/weapons.test.ts) from the pedestrian’s origin in 3D. This includes seated occupants and the sawn-off shotgun. The pump shotgun, SPAS-12 and pedestrians with critical hits disabled keep their ordinary damage.
- **Fire timing.** Trigger input for IDs 22–36 advances the [UseGun animation](../../src/weapons/nativeUseGunStep.ts). A cold press starts at zero and a fully aimed press resumes from the ready pose. A shot requires the animation to cross `fire + 0.01` seconds. Holding fire renews eligible loops at their exact start time. At 60 Hz the standard Colt first fires on tick 13 from the hip and tick 1 from steady aim. The SPAS-12 fires on ticks 15 and 3 respectively. [Browser checks](../../tests/browser/player-gun-markers.spec.ts) count one sound per round, including multi-pellet shots. Direct single-weapon test and script shots can still specify an immediate ray.
- **Reloads.** The weapon timer uses the native reload duration and, for weapons with a reload animation, waits for 90% of the final clip. Paired weapons play the reload twice. The pump shotgun cycles its shell during recoil. The `bReload2Start` rows resume at the ready pose. [Player tests](../../tests/weapons.test.ts) check the next shot after refilling, stance changes, and the reload sounds.
- **Animation groups.** Guns use the row's `ms_aAnimAssocDefinitions` group: fire, crouch-fire, reload and crouch-reload clips from the named IFP (for example micro SMG and Tec-9 use `colt45`, MP5 `uzi`, minigun and extinguisher `flame`, combat shotgun `buddy`, poor rifles `riflebad`). This supplies the previously missing Desert Eagle, combat shotgun, MP5 and crouched reload poses.
- **Aiming.** Third-person free aim uses a rotating spread offset scaled by accuracy, range and the attack counter. Each round raises the counter and it decays between rounds. Crouching halves the offset. The first shot from a rested arm is exact.
- **Shotguns.** The first ray selects the victim, then pellet lines spread with distance. The SPAS-12 uses 8 lines and the other shotguns use 15. Pellets that hit that victim contribute to the total damage. Each eligible contact also advances [weapon practice](VITAL_STATS.md#shotgun-contacts).

## Dual wielding

The Hitman rows for the pistol, sawed-off shotgun, Micro Uzi and Tec-9 carry `TWIN_PISTOL`. Both player and NPC models use bone 34 for the left weapon, rotated 180° about X and translated by (0.04, −0.05, 0). The left marker follows the right by half a loop. A tap plays through both markers unless interrupted. Ammo, the active skill row, and the left hand's obstruction are checked at firing time. [Live tests](../../tests/browser/player-twin-fire.spec.ts) follow the two muzzle positions, clip counts, sounds and separate flash materials. The [NPC test](../../tests/browser/npc-dual-wield.spec.ts) also checks the last shell, hiding and switching weapons.

## Country rifle

The Android player task explicitly handles weapon 33 at 0x6893ac–434 even though its row lacks the first-person flag. Entering aim selects mode 34. The [camera](../../src/weapons/nativeFirstPerson.ts) has a fixed 70° field of view with a centered siteM16 sight. A [fresh trigger press](../../tests/browser/player-country-rifle.spec.ts) fires through the center after the animation reaches its marker. A mounted gun retains mode 45.

`FireM16_1stPerson` casts a 300 m country rifle ray from the camera. After the occupant query, the horizontal distance check at 0x6fbfe4–6fc0d8 accepts up to 100 m for an ordinary target. Non-bike vehicles and their riders retain the longer reach. Mode 45 uses the long reach for every target. [Range and recoil tests](../../tests/country-rifle-hit.test.ts) cover elevation, bikes, cars and the 30% recoil scale when crouched or attached.

## Scoped shots and photographs

On Android 2.11.311, `CPad::GetWeapon` (0x49dfb8–e048) checks a fresh press for weapons 33–36 and 43. Requesting the camera consumes the opening press. A new press on the first ready step starts FIRE immediately. Once AIM is moving, taps are ignored through the step that pauses the animation at its loop start (0x61549c–5e8). The [input tests](../../tests/browser/player-scope-timing.spec.ts) cover both keyboard and touch.

| Weapon | First ready step to shot at 60 Hz | Settled aim to shot | Releasing aim before the shot |
| --- | ---: | ---: | --- |
| Sniper rifle | 15 steps | 3 steps | The shot uses the ordinary instant-hit path. |
| Both rocket launchers | 25 steps | 3 steps | The launcher keeps the round. |
| Camera | Same step | Same step | The shutter has already fired. |

The [launcher tests](../../tests/player-launcher.test.ts) cover the first metre in front of the firing hand. Buildings, vehicles and objects can detonate the round at the far end of that segment. Pedestrians and sensors are excluded. `FireProjectile` (0x6fc970–9ac, 0x6fcad4–cb08) still spends the round and reports a gunshot if all 32 projectile slots are occupied.

The [heat-seeker sight](../../tests/browser/native-heat-seeker.spec.ts) picks a vehicle from the camera and tests visibility from CJ's root. The Android timer at 0x45a56c–5a0 enables the first normal test at 1,002 ms of game time and repeats it each update. Losing sight clears the target and preference immediately. The same vehicle needs another 1,501 ms for a red lock. Glass marked see-through can pass the sight check while blocking the physical launch.

The [target picker](../../src/weapons/nativeHeatSeeker.ts) checks health and the homing flag for each vehicle, including individual [train carriages](../../tests/browser/launcher-train.spec.ts). When single-precision scores tie, the [higher vehicle slot wins](../../tests/browser/launcher-target-order.spec.ts), matching the descending Android scan at 0x700210–29c. Cars, bikes, boats, aircraft and train carriages share [110 slots](../../src/simulation/nativeVehicleSlots.ts). Campaign saves retain each eligible vehicle’s slot. Older saves and occupied slots use the next ordinary allocation.

A launched missile follows the original vehicle even after it becomes a wreck or a script disables targeting. [Deleting that vehicle](../../tests/native-projectile-flight.test.ts) ends guidance. A new vehicle in the same physics slot cannot inherit the missile.

A standard rifle or launcher reload lasts 1,000 ms. The clock must pass the deadline. Player input precedes the clip refill on that update, so firing requires another press. The camera checks the shutter deadline itself. It accepts the next picture strictly after 1,100 ms. At the end of a 36-shot roll with film in reserve, a [480 ms reload](../../tests/weapon-reload.test.ts) replaces that delay. `GetWeaponReloadTime` uses the first qualifying marker at 380 ms plus 100 ms (0x703554–5dc).

The [stance checks](../../tests/browser/scope-stance.spec.ts) distinguish touch from a keyboard or controller. With touch input, the active sniper and camera views bring CJ out of a crouch. Neither launcher allows crouching.

## Area weapons

The [flamethrower, minigun, spray can and extinguisher](../../tests/browser/player-area-markers.spec.ts) advance on the 30 Hz game frame. From rest, the short `flame` clips fire on frame 12 and wrap within the same update. The spray can starts on frame 13 standing or 12 crouched. Its continuous flag requires a renewed command for each pulse after the first (0x6153d4–498). At the end of the spray loop a frame passes without a pulse. The [minigun](../../tests/browser/minigun-spin.spec.ts) spins during windup and while aimed without ammunition. The firing sound takes priority on the last loaded round.

The [nozzle position](../../src/weapons/nativeAreaAim.ts) uses the right-hand bone and the weapon row's offset. When aiming, the stream follows CJ's heading with a vertical correction for the crosshair. From the hip, a keyboard and mouse use the full camera ray. With touch or a gamepad, an unaimed extinguisher points 20° down. The other two point horizontally.

The flamethrower, spray can and extinguisher now emit `CShotInfo` particles: speed per native 50 Hz step, lifespan in milliseconds, `ms_afRandTable` spread, SLOWDOWN (0.96 per step) and RANDSPEED, with the original squared-distance-versus-range test preserved. Flames set civilians on fire with an initial [7–8 second burn timer](COMBAT_AND_POPULATION.md) and 0.5 damage per step. Each shot has a [one-in-four chance](FINALE_ESCAPE.md) to attempt ground ignition ahead. Cars within the four-metre box burn at 1.2 health per step. Spray damages once per shot. The extinguisher removes nearby fires and burning civilians. Molotov and creeping fires ignite civilians instead of applying blast damage.

On Android arm64, `CShotInfo::AddShot` copies the weapon radius at 0x6f92cc–d0. `Update` uses a minimum range of 1 for pedestrian checks (0x6f95a4–b8) and passes the original radius to `ExtinguishPointWithWater` (0x6f97b8–d0). Water reaches a fire strictly inside the sphere (0x494cec–f0). The extra 5 cm can therefore reach a world fire without changing the pedestrian check.

## Stealth kills

The knife's melee row names the `stealth_kn` group. While aiming with the knife at a standing, unhurried civilian within 2.5 m whose facing points away (`CPedIntelligence::TestForStealthKill`), CJ blends `KILL_Partial`; attacking after a 1/16 s blend (`m_BlendAmount > 0.5` at blend delta 8) starts `CTaskSimpleStealthKill`. CJ plays `KILL_Knife_Player` and closes to one metre at up to 0.05 m per native step; the victim turns away, plays `KILL_Knife_Ped_Damage`, then dies with `KILL_Knife_Ped_Die`. Input is locked for the kill clip. The damage-response calculator and stealth-kill sound are not reversed/mapped.

## Drive-by firing

[Script weapon selection](STOWAWAY.md#what-the-weapon-command-changes)
now follows the driver's entry and exit path. Only a drive-by gun swap
creates a saved weapon. The Stowaway tests cover both starting inventories.

Scripted riders use the held instant-hit weapon's data, model and ammunition.
The [native PC task](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Tasks/TaskTypes/TaskSimpleGangDriveBy.cpp#L741-L813)
fires the ped's active weapon. A sampled scripted motorcycle pillion uses
the right-hand bone for the muzzle and the selected face of the bike for
the collision origin. Other riders still use approximate window origins.
[Passenger poses](gameplay-audit/passenger-and-escort.md) now hold at the
aim frame between task events. Burst timing remains approximate.
[NPC weapon slots and magazines](STREET_PASSENGER_COMBAT.md#weapon-slots-and-magazines)
survive a change of selected weapon, boarding and exit.
The [targeting and sight checks](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Tasks/TaskTypes/TaskSimpleGangDriveBy.cpp#L483-L572)
use the rider's seat position and transform entity-relative offsets through
the target's matrix. Weapon range is strict and separate from the abort
radius: once the rider has been inside that radius, moving outside ends
the task. A dead target also ends it; a deleted target leaves the original
coordinates as a world point. The initially blocked sight check samples
building collision after a randomized delay under a second, ignores
see-through surfaces, and caches the result for roughly two seconds.
Point targets skip the ray. [Automatic reactions](QUAD_CHASE.md) retain an
available pedestrian handle. An ambient target without a handle uses a moving point.

For an actual instant-hit round, the native task passes an explicit world
point only when the script supplied a nonzero offset. With a zero-offset
ped target, [FireInstantHit](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Weapon.cpp#L1917-L1932)
aims an NPC's round through that ped's `BONE_SPINE1`. The port samples that
bone from the active pose, falling back to the entity position when the
pose is unavailable. The sight and range checks still use the script aim
point, not the firing bone.

For scripted NPCs, [`TargetWeaponRangeMultiplier` (PC 0x73B380)](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Weapon.cpp#L553-L597)
extends the ray to three weapon ranges for a non-`CBike` vehicle or a ped
seated in or attached to one. The endpoint spread is unchanged, so its
angle is narrower. A motorbike target uses ordinary reach; the PC test
does not exclude BMX or quad targets. This does not extend the task's
firing gate or bypass intervening cover. The staged SMOKE3 check measures
the extended ray while Smoke fires at an attached actor on a moving train.

The [script command](https://github.com/pedrokilo/ReSA/blob/d9b2031e99aaaa4ba991c63fdaa2c3c2117bb2e7/source/game_sa/Scripts/RunningScriptCommands1800To1899.cpp#L302-L328)
keeps an existing scripted drive-by when its target matches the command's
ped operand (including no ped for an existing point task). It does not
deduplicate two vehicle tasks just because their vehicle operands match.

CJ can fire a Micro SMG, MP5 or Tec-9 during a drive-by. [While driving a car](CAR_DRIVE_BY_POSES.md), hold Q to look left or E to look right, then hold Ctrl to fire. CJ raises the gun in his right hand and starts shooting once the aiming pose settles. Returning to a forward view stops firing and refills the magazine from the remaining ammunition. On boats, CJ aims the same weapons over the gunwale in the camera direction. Each shot reports `FIRE_WEAPON` and excludes CJ's vehicle from its collision checks. [Rival gang cars](../../src/simulation/GangDriveBy.ts) carry a passenger who fires a Micro SMG from a left or right shooting pose using the spread from `weapon.dat`.

When a mission gives CJ [passenger aim](PLAYER_BIKE_PASSENGERS.md#scripted-passenger-fire),
he keeps the current instant-hit weapon. The passenger animation controls
the shot timing. Ctrl, left click and touch Fire work from a car window,
a motorcycle rear seat or a quad rear seat while the driver follows the mission.

## Remaining scope

Bouncing objects still use a small Rapier contact offset and a speed threshold for settling. Exact contact geometry and the full native sound sequence remain unverified. Goggles use a visual mode rather than native face attachment. Parachute steering uses normal movement controls with a descent cap rather than native parachute physics.

## Verification

`tests/weapons.test.ts` exercises ammunition, cooldowns, reload cancellation, nearest-hit collision, muzzle obstruction, shotgun pellets, fuses, rockets, remote charges, hazards and utility state. `tests/driveby.test.ts` covers window-side firing, ammunition/cooldown/crime reporting and refusal for unoccupied cars and two-handed weapons. `tests/browser/weapons.spec.ts` loads and equips every weapon, fires/reloads/pauses through real controls, downloads a camera photo, toggles vision and scope, checks native canopy rendering/descent, applies firearm damage to native civilians and cars, binds every configured reload clip, and checks that weapon overlays leave walking leg poses unchanged. Screenshots are written to `artifacts/weapons-*.png` and `artifacts/arsenal.png`.
