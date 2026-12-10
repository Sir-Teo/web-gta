# Combat and population corrections — September 16, 2026

## Observed runtime defects

- Police spawn scoring preferred behind-camera nodes but still accepted visible nodes. Model downloads could finish after the camera turned. Roadblocks had no view check.
- Civilians and foot police appeared on visible sidewalk nodes; traffic and population cleanup could remove entities while they were visible.
- Native vehicle LOD callbacks existed but gameplay never invoked them. Physics activation at 100 m also hid the entire car, defeating its distant model.
- Every officer used a wanted-level timer, pistol effects/audio, and guaranteed target damage, even when holding an automatic weapon. The damage did not come from the muzzle ray.
- Every bullet multiplied damage by the player's melee strength and knocked its victim down. Civilians fled from the player even when the incident was elsewhere. Punches triggered knockdown without reducing health.

## Changes

After an asynchronous model load, ambient foot spawns recheck the distance band against the current player or vehicle focus, current camera visibility, and current ground support. This does not apply to scripted actors or vehicle occupants stepping out.

Gang and dealer candidates use the same visible and hidden creation bands as other ambient pedestrians both before and after model loading. Previously their initial check rejected every visible position, even in the far visible band. `CPopulation::Update` supplies these bands upstream; `AddToPopulation` itself remains unreversed, so this is not a claim of exact category-specific placement.

Stationary police and gang shooters turn toward the live target between shots, at their pedestrian heading rate. This follows `CTaskSimpleGunControl::ProcessPed`'s aiming rotation; weapon IK still controls where the hands and torso point. Scripted moving-fire tasks retain their travel heading. Sprint animation selection follows the requested gait, including scripted runs and follower sprints, rather than the flee timer alone.

`CWanted::WorkOutPolicePresence` counts living cop-type pedestrians independently of their AI task. The browser now counts nearby scripted cops on foot or riding, even if they are not running ambient pursuit AI. A witnessed shot can raise the wanted floor to one star without hitting anyone; unobserved shots still do not raise it.

Population creation uses an expanded camera frustum test. Visible candidates wait; police and traffic repeat the test immediately before creating the car, after asset loading. Police also recheck proximity. Ambient pedestrian, generated-car, police and traffic cleanup waits off camera. This is a conservative browser policy, not a port of the unreversed population generator. In the playable world, reinforcements now arrive as police-car crews; the independent wanted-triggered sidewalk cop filler is disabled. Car crews stepping out and carjack victims remain visible transitions, not ambient spawns. Ambient patrolling foot-police scheduling remains unfinished.

Street pedestrian candidates need a floor below the spawn probe and room for a standing capsule. Beside the storm drain, a gang formation offset can put the probe's origin inside the `hydro3_lae` collision volume. Rapier reports zero travel from inside the volume, so that offset is discarded. Gang members, civilians, dealers, and both sides of a gang war check support and clearance again after their assets load.

Gameplay now calls the existing native car LOD adapter with camera-to-clump distance. Physics activation and visual visibility are separate. The original high-detail / low-detail thresholds and outer cull are retained; damage-frame visibility composes with atomic LOD selection. This still lacks native alpha ordering, component-facing culling and fades.

Officers load their actual weapon's native skill/animation group (including `colt_cop`), damage, range, magazine, fire marker, loop and reload timing. Effects and sound use that weapon ID. Firing waits for a clear target and a stationary firing stance. A ray from the gunflash/hand determines the actual impact, including cover, cars, the player and other pedestrians. Target position is captured for a firing cycle, allowing motion to escape the aim rather than assigning damage directly. Each muzzle ray then disperses inside the native weapon.dat crosshair radius (the same GetWeaponRadiusOnScreen row the player crosshair uses), so officers miss at range instead of landing perfect rays. Muzzle flashes, reload reactions and fire animation loops follow the state. Pursuing officers now use the run animation at their running speed, fixing the walk-animation slide. Exact native NPC burst-command selection remains unfinished; dispersion beyond the weapon radius is still not represented.

At one star an unarmed player no longer draws gunfire. The native pursuit code selects the nightstick unless the player's weapon is instant-hit/projectile (with further state exceptions); the browser uses chase/arrest for the non-gun branch and has not yet added the nightstick attack task. Armed one-star and higher-star pursuits can use guns.

Surviving ordinary bullet hits use a native hit reaction without forcing a knockdown. Explosions, melee and lethal hits retain knockdown/death behavior. Gun damage uses weapon damage without the unsupported universal ×3 multiplier; the existing melee multiplier remains. Civilians flee the remembered incident location. Punches now reduce health using the existing browser unarmed damage value (15), which remains approximate.

## References and limits

Pinned gta-reversed revision `0076f9017b4aeef7433957ac2bd8b6988e9df166`:

- [CTaskSimpleUseGun](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Tasks/TaskTypes/TaskSimpleUseGun.cpp): weapon-aware aiming/firing task, animation groups, hand-based gun firing. Parts of ProcessPed remain unreversed/commented.
- [CTaskComplexPolicePursuit](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Tasks/TaskTypes/TaskComplexPolicePursuit.cpp): SetWeapon's one-star distinction.
- [CCopPed](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Entity/Ped/CopPed.cpp): pistol, SWAT, FBI and army loadouts with shooting accuracies 60/68/76/84; the browser scales the weapon.dat cone by 60/accuracy (street cops unscaled), since the executable mapping is not reversed.
- [CTaskSimpleGunControl](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Tasks/TaskTypes/TaskSimpleGunControl.cpp): burst and attack-period rules. The default period is an executable-memory reference, so this pass does not claim to have ported it.
- [CPedDamageResponseCalculator](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/PedDamageResponseCalculator.cpp): damage/death/armour interfaces. AccountForPedDamageStats is an executable call, not evidence for a universal multiplier.
- Local `weapon.dat`, `ped.ifp` and weapon IFPs supply the loaded numbers and poses. See [car LOD](CAR_LOD.md) for VisibilityPlugins thresholds.

The browser still approximates combat decision-making, pedestrian event responses, navigation, arrest and population scheduling. These fixes address the observed shortcuts, not complete original-game equivalence.

Pursuit destination selection now includes the player's height. The previous XY-only nearest-node query could select an overpass instead of the closer street in 3D. A two-level graph regression covers this distinction; A* remains the browser route adapter, not native CPathFind.

## Verification

Targeted browser scenarios cover off-camera population blocking, canceling a car spawn after an asynchronous load, low-detail car rendering beyond the physics radius, nonfatal bullet reactions, one-star non-gun pursuit, two-star shooting, cover, surrender, car crews exiting and returning, traffic, weapons, and a live Grove pursuit. The live capture is `artifacts/combat-pursuit-playtest.png`. Exact burst spacing, full pedestrian decision makers and nightstick attacks remain open.

## Cars striking pedestrians

Before this change, a car touching an upright pedestrian only knocked it down for a fixed time. Pedestrians took no damage from cars, and because their bodies are kinematic, the physics solver treated each one as an immovable wall that stopped the car.

Car and pedestrian colliders now share no solver contact (`simulation/solverGroups.ts`). The impact follows two reversed routines, ported in `combat/nativeCarPedHit.ts`:

- **`CPhysical::ApplyCollision`, ped branch.** The struck ped has `bDisableTurnForce`, so the vehicle's mass and turn mass count ten times. The common normal speed, mean elasticity of 0.05 and the two intensities follow the source. The ped's force never points down, and it is halved when the car is nearly still. The car's force is divided by ten again, so a car barely slows.
- **`CTaskSimpleKillPedWithCar::ProcessPed`.** Sides beyond 99 percent of the car's half-width are left or right hits, and run-overs when the ped is within 85 percent of the leading half-length. A ped above the car's origin is thrown onto the bonnet with the source's speed formula. Anything else is dragged under the front. The ped takes 1000 damage as `WEAPON_RAMMEDBYCAR` or `WEAPON_RUNOVERBYCAR` on the arm or seat, with the ported death animation choice. The car is pushed back by 100 scaled by `min(1, mass / 1400)`, and run-overs play `AE_PED_CRUNCH`.

Known differences:

- `CPed::KillPedWithCar` (0x5F0360), which chooses between the kill task and lesser responses, is a retail stub upstream. The kill gate is authored: a ped impact intensity above 12, about 8 m/s of closing speed on a 70 kg ped. Below it, cars faster than 2 m/s keep the old authored knockdown, and slower cars only push the ped by the native impulse.
- `CPedGeometryAnalyser::ComputePedHitSide` is a stub; the side facing the car's approach is used. The contact normal runs from the ped's centre to the car's centre of mass rather than from the collision point.
- The reversed task maps the ped into the car's frame with `TransformPoint`, which would give world coordinates. The inverse rotation is used, since the bounding-box tests need model space.
- Pedestrians are kinematic, so thrown and bonnet speeds only slide the body along the ground. `DamageCarBonnet`, the hit-and-run event, pad shake and hits on the player on foot are not reproduced.

Verification: ten unit tests cover the impact maths, the kill gate crossing, the clamp and each branch of the kill task. A browser test stands a civilian in front of the Grove Street car at 12 m/s: the pedestrian dies, and the car keeps more than 60 percent of its speed.

## Melee input, combo swings and hit reactions

- **Left click attacks.** SA's left button fires or swings. The browser also uses a left drag to turn the camera when the pointer is not locked, and a left press only attacked while aiming, so fists and melee weapons could not be used from the mouse at all. A short, nearly still left click (under 6 px and 350 ms) now attacks; under pointer lock the held left button fires.
- **Combo swings.** Each swing plays its stage's clip from the native melee group tables (`aMelee_1Animations` and the rest in `Animation/AnimAssocAnimations.h`): FightA_1 to FightA_3 for fists, Bat_1 to Bat_3 for bats and clubs, and likewise for knives, swords, chainsaws, dildos and flowers. Before this, every swing replayed the first clip.
- **Chaining.** An attack press buffers into the next link at the chain frame. The combo's attack flags set the last link, and the gym styles also apply the player's script-supplied move mask. The terminal attack finishes its clip before a buffered press starts a new combo. The mask and link decisions come from `ChooseAttackPlayer` in the iOS executable (`0x1003aa554–0x1003aa770`).
- **Scripted interruption.** `CLEAR_CHAR_TASKS_IMMEDIATELY` and `CPed::Teleport` flush CJ's tasks, including his swing, its contact frame, and any queued combo command. The fight task's immediate abort clears its animation (`0x1003a91ac–0x1003a92f4`). `CTaskSimpleThrowProjectile::MakeAbortable` ends the throw animation and cancels a release that has yet to occur. A projectile already released belongs to the world. The cutscene pad flag blocks gameplay input while `MakePlayerSafe` holds the player (`0x100256c00`). Script reads of raw buttons still work.
- **Hits during a throw.** A standing physical hit fades the active throw association over 125 ms (`CTaskSimpleBeHit::StartAnim` and `CAnimManager::BlendAnimation`). `UpdateBlend` removes the association before its time can advance again and calls its finish callback. A fading windup can hand over to the throw clip. A fading throw only spends the round if it reaches the release frame in time, and the projectile starts from CJ's blended right-hand pose.
- **Turning during a swing.** With no explicit target, `ChooseAttackPlayer` scans the nearby ped list for a living ped within two units who needs the smallest turn from CJ's current body heading. It writes the desired heading to `m_fAimingRotation` (`0x1003aa574–0x1003aa684`). CJ turns at his normal rate, holds that heading through the swing, and chooses again when a buffered link starts.
- **Stealth takedowns.** `TestForStealthKill` rejects seated or crouching targets and checks that the head is at or above the root. The browser's crosshair selection requires a clear path to the target. `CTaskSimpleStealthKill::ProcessPed` reads the target's live position and brings CJ to one unit with local animation motion. An immediate task clear ends CJ's side of the sequence. The victim's first clip finishes before `ManageAnim` requests damage. A melee-proof victim plays the final clip and recovers without taking damage.
- **Gun-butt strikes.** `RequirePistolWhip` checks the locked pedestrian or the nearby scanner within one unit and the frontal 60 degrees, using the pedestrian's animated head height. Both standing and ducking `PISTOL_WHIP` rows strike on frame 7. The iOS gun task calls `FightStrike` with that combo (`0x1003ada20–0x1003ada5c`), so contact is tested against the pedestrians in reach at that frame. With a live lock, CJ turns at his usual rate toward the target's current position (`0x1003ada6c–0x1003adab4`). The transition aborts aiming IK and waits for a reload already playing (`0x1003ad8a4–0x1003ad8e4`). The strike never fires the muzzle flash. Holding the trigger through recovery proceeds to gunfire. A fresh press after recovery can start another strike without spending a round.
- **Gym moves.** `GIVE_MELEE_ATTACK_TO_CHAR` resets the previous style's mask when the style changes. Command 1 clears the extra moves, 2 through 5 grant the second strike, third strike, ground move and running move respectively, and 6 grants all four. The command handler and its jump table are at `0x1001fcb18–0x1001fcb50` and `0x1001fd054–0x1001fd0b4` in the iOS executable. Earlier browser saves stored the latest command, which now converts to its effective mask on load.
- **NPC openers.** `ChooseAttackAI` (iOS `0x1003aa818–0x1003aa944`) samples once at the start of a fight. It chooses the third move above 0.8 when available, then checks for a ground target when the third move was unavailable or the roll was lower. Otherwise it chooses the second move above 0.5 when available, or the first. It applies the script move mask to the three gym styles. Against wanted CJ with more than 20 HP, a third move that carries `FALL_3` in the effective mask falls back to the first or second opener. Follow-up moves advance at the chain frame (`0x1003a9b00–0x1003a9cac`). In the browser, changing targets restarts the swing and the last move holds through its clip.
- **Contact.** Player and NPC attacks on foot test the move's `START_LEVELS` offset and radius against the victim's animated collision spheres. `AMOVING` adds the attacker's displacement for the step. Extended hit levels get a second ped probe 1.5 strike radii farther forward (iOS `0x1003a9950–0x1003a99dc`, `0x1003aac64–0x1003aadc8`). A player swing can reach multiple overlapping peds. `FightHitPed` reads damage from the chosen move and skips damage to CJ during his get-up task (`0x1003ab310–0x1003ab458`). Street brawlers and nightstick officers use the one-unit separation from `CTaskComplexKillPedOnFootMelee::CreateSubTask` when closing on a target.
- **Ground targeting.** For a named ped, `FindTargetOnGround` checks head height relative to the attacker, narrows the forward distance for a ducking target, and checks distance along the target's right and forward axes. A fall animation still playing delays the NPC's choice of ground attack (iOS `0x1003ac0dc–0x1003ac2b8`). The player's nearby search checks the frontal 60 degrees for candidates with a low head and includes corpses (`0x1003ac2d8–0x1003ac4ac`).
- **Running and ground attacks.** Free running and sprinting use `AMOVING`. Walking and the aimed shuffle use the standing combo. `CTaskSimplePlayerOnFoot::ProcessPed` updates movement before processing the weapon. Releasing the movement input or switching to walking on the attack frame makes CJ use a standing move. A downed ped in reach takes `AGROUND`. When the current weapon or style lacks the selected special move, `ChooseAttackPlayer` uses the standard fist combo's corresponding animation and timing (`0x1003aa6a4–0x1003aa798`). The held weapon stays equipped.
- **Movement through a swing.** `aWeaponDescs4/5` enable forward velocity extraction for the three standing attacks and for kung fu's moving attack. `CTaskSimpleFight` starts the swing's blend at 8 per second (iOS `0x1003aa038–0x1003aa078`). The browser blends the authored step with walking or shuffling, then sweeps the fighter's capsule. Hit probes use the resulting position on the contact frame, including when a wall stops the step.
- **Bumping pedestrians.** A movement sweep contact or touching capsules raises the bump response. Nearby pedestrians keep their heading until contact, so a boxing step preserves the side of the punch when the strike lands before the bodies meet.
- **Hit reactions.** Player and NPC combo hits go through `CEventDamage::ComputeDamageAnim` with the attacker's combo and current move. Frontal hits play the combo group's reaction. Each move's `FALL_*` flag controls whether that reaction floors the victim. `NOFALL_1..3` lets a frontal hit use its combo reaction when low health would ordinarily cause a fall. These flag tests come from the iOS damage animation routine (`0x10028bdc8–0x10028bf28`). `FightHitPed` measures attack direction from the attacker's position at contact (iOS `0x1003ab4cc–0x1003ab50c`). Side and rear hits use directional reactions, and an NPC's flinch lasts through its hit animation.

Player strikes against cars use overlapping browser collision shapes. NPC attacks on vehicles and direct melee collision on seated riders still use separate browser approximations.

A physical hit reaction, knockdown or death owns CJ's pose over the gun animations. In the original, `CTaskSimpleBeHit::StartAnim` blends in the punch reaction and `CAnimManager::BlendAnimation` fades the reload association in the same animation category. `CWeapon::Update` can complete a timed reload without an active reload association.

`CTaskSimpleBeHit::ProcessPed` (PC `0x620A20`) updates the aiming rotation each frame during a frontal physical hit from an NPC. CJ and pedestrians on foot turn toward the attacker's current position at their own heading change rate. The reaction keeps its original contact direction when the attacker moves. A full hit interrupts an armed pedestrian's burst, and the gun can fire again after recovery. Reload timers keep running through the hit.

`FrameUpdateCallBackSkinnedWithVelocityExtraction` (PC `0x4D1680`) extracts the weighted forward motion of `HIT_FRONT`, `HIT_WALK` and the combo hit clips. The browser feeds that shift into the character sweeps for CJ and pedestrians, so a boxer can drive a victim backward until their capsule reaches a wall. Lateral motion stays in the pose for these clips.

Browser tests chain both standard fists and boxing against a civilian, follow the boxing knockdown with a ground kick, and move the trainer during a frontal hit to check that CJ follows the trainer's new position. The side and rear hits exercise their directional reactions.

## Bullets on props and tyres

`CWeapon::DoBulletImpact` (0x73B550) is reversed even though `FireInstantHit`, the hitscan itself, is not. Two of its branches are now ported.

- **Props.** Props below the breakable damage effects are pushed, not damaged. A static prop with no uproot limit unfreezes, and a moving prop takes `ApplyForce(normal x -2)` at the hit point, a fifth of that for shotgun pellets. Breakables take `ObjectDamage` by their OBJECT.DAT gun-break mode: 50, 151, or 151 times the smash multiplier. Props of 99998 kg or more, and those with a damage multiplier of 99.9 or more, ignore bullets. So a pistol round knocks a cardboard box off the kerb, one shot breaks a road barrier, and a lamppost needs twenty.
- **Tyres.** `FireInstantHit` sets `CWorld::bIncludeCarTyres`, so shots also test the wheel spheres `CAutomobile::SetUpWheelColModel` builds: half the IDE wheel size at each wheel frame. A hit runs `CAutomobile::BurstTyre`: the Rhino is immune, a tyre bursts once, `AE_TYRE_BURST` plays, and the car takes a random sideways nudge and yaw of up to 0.03 of its mass and turn mass. The existing wheel port then applies the burst: random suspension drops from `DoBurstAndSoftGroundRatios`, the lateral noise of `fBurstTyreMod` 0.13, and the automobile damage manager's wheel damage effect of 0.5 on grip, which had been passed as 1.

- **Vehicle push.** A round into a vehicle's body applies `ApplyForce(normal x k x min(1, mass / 1000))` at the hit point, with k of -20 for the Desert Eagle and minigun, -4 for the shotgun and SPAS-12, and -10 otherwise.

Known differences: `Fx_c::AddTyreBurst` is a retail stub, so no burst effect plays. `CVehicle::InflictDamage` is a stub too, so non-wheel hits keep the existing vehicle damage. Every instant-hit shooter tests tyres and pushes the car it hits: the player (on foot and in drive-bys), armed pedestrians and cops, and gang drive-bys, which skip their own car's wheels (`src/weapons/bulletVehicle.ts`).

Verification: unit tests cover each branch of the object rule. Browser tests knock the Grove Street cardboard box loose with a pistol, burst the Greenwood's front-left tyre with one round, and drive the car afterwards.

## Explosions

Explosions used authored radii and damage (7 to 12 units, 140 to 220 health) with a line-of-sight check. They now follow the reversed `CExplosion::AddExplosion` and `CWorld::TriggerExplosionSectorList` (`combat/nativeExplosion.ts`).

- **Parameters.** Radius and force per type: grenades, rockets and cars 9 or 10 units with force 300, boats and aircraft 25 with 600, objects, mines and tank shells 10 with 150, small blasts 3 with 90. Weak rockets deal a fifth of vehicle damage. Molotovs have no blast force, so they do no blast damage or push; their fire does the harm.
- **Falloff.** Everything whose position lies inside the radius is hit once, when the explosion is added, at strength min(1, 2 (radius - distance) / radius): full strength inside half the radius. Walls do not shield anything.
- **Peds.** 250 damage at full strength. The push is mass / 1400 x falloff x force, capped at a quarter of the ped's mass, less the speed it already has away from the blast, plus a lift of 4 for a standing ped. The player takes the same damage.
- **Vehicles.** 1100 damage at full strength, so a car inside half a grenade's radius is destroyed and can set off its neighbours. The push is only a turn force at the nearest point of the vehicle's bounding box, scaled by min(1, mass / 3000); the exploding vehicle itself takes a fifth.
- **Props.** A static prop unfreezes when the force exceeds its uproot limit; otherwise it takes a token ObjectDamage of the falloff. Moving props are pushed and spun about half their bounding radius above their centre, and take ObjectDamage of 300 x falloff. Causes-explosion props such as petrol pumps set off an object explosion of their own.

Known differences: the pedestrian push slides the kinematic ped rather than launching it, and the player is not pushed. `CVehicle::InflictDamage` is a stub, so vehicles take the damage through the existing damage path. Radius growth, point lights, creeping fires and the bomb timer are not reproduced. Hydrant and glass responses are not wired.

Verification: unit tests cover the parameters, falloff, and the ped, object and vehicle responses. A browser test sets off a grenade beside the Greenwood: the car is wrecked, a civilian three metres away dies, and a black bag by the house is thrown loose and smashed. The weapon, aircraft, FX, combat audio and vehicle life browser tests pass.

## Fire

Flame hazards were authored: a fixed radius that dealt 12 health every half second to anything inside, with a separate seven-second burn list. Fires now follow the reversed `CFire` and `CFireManager` (`combat/nativeFire.ts`).

- **Pool and lifetime.** Up to 60 fires, each at a world position or on a ped, the player, or a vehicle. World fires burn their time times 1 to 1.3; peds burn 7 to 8 seconds, the player 2.333 seconds and vehicles 3 to 4. When the time runs out a fire loses one strength step and gains 7 more seconds, going out at strength 1. Fires beyond 60 units of the camera go out.
- **Farm objects.** The iOS `CFire::ProcessFire` path at `0x10023ca30` rolls once in four updates, then applies `24 × timeStep` damage within three units. `CObject::ObjectFireDamage` at `0x1002d9820` handles grass plants and greenhouses. TRUTH2 requests `TRUTHSFARM.ipl`, and the game streams the original 44 plants. At zero health the plant shows its damaged atomic, which the mission reads to remove its radar marker. Plant damage follows the placement across streamed windows and clears when the farm is unloaded.
- **Spread.** A fire sets the player alight within the square root of 1.2 units, and one frame in 32 it lights vehicles within 2 units. A fire at strength 2 or less absorbs a random weak fire within 3.5 units, gaining a strength step. Effects follow strength: `fire`, `fire_med` and `fire_large`, and move with a burning target.
- **Damage.** Burning peds and the player lose 0.5 health per native frame (`CTaskComplexOnFire::ComputeFireDamage`); burning vehicles take 1.2 per frame. A ped that burns to death keeps its fire, a unit lower, until the fire burns out or the body is removed.
- **Sources.** A molotov is an `EXPLOSION_MOLOTOV`: 0 to 3 fires within 4 units, then for 3 seconds it sets peds within a 6-unit box alight, starts a world fire unless one burns within 2 units, and lights cars at the point. Rocket and object explosions add 0 to 3 fires. Flamethrower shots light the peds they reach, set cars within 4 units alight every fourth frame, and start world fires where they touch geometry. Extinguisher shots remove 2 strength per second from fires within their radius.

Known differences: `CCreepingFire` is not ported because its status table starts at zero, so it never starts a fire; the flamethrower's one-in-three creeping attempt therefore does nothing, as natively. A water shot that reaches a burning ped puts its fire out, standing in for the retail damage response. Fire shadows, coronas, point lights and the fire engine's response are not reproduced. The removal distance uses the player as the camera.

Verification: unit tests cover start times, the pool limit, burn-out and strength steps, player and vehicle ignition, merging, water and the blast fire count. A browser test sets off a molotov at CJ's feet: world fires start, a civilian four metres away burns, and CJ loses health standing in the fire. The weapon, FX, combat audio, explosion and vehicle life browser tests pass.

## Player damage reactions

CJ had no reaction to damage at all: no flinch when shot or punched, no knockdown from blasts, and no death pose, because health zero only returned the locomotion to idle.

- **Damage events.** NPC gunfire, punches, nightsticks, gang drive-bys and explosions now pass their weapon and source position with the damage, as `CEventDamage` does. Each hit runs the ported `CEventDamage::ComputeDamageAnim` for a player victim, including the player's 2500 ms hit-animation delay for guns.
- **Knockdowns.** A damage choice that falls, or any surviving blast, floors CJ: the fall clip plays, he lies a second, and `getup_front` plays, with input ignored throughout, as in `CTaskComplexFallAndGetUp`. Explosions floor through the blast's lift (`bIsStanding` cleared and 4 up in `TriggerExplosionSectorList`), using the explosion knockout clip for the hit direction.
- **Death.** A killing hit plays the ported `ComputeDeathAnim` clip and holds it until respawn. Deaths without a damage event, such as fire or a wrecked car, hold `ko_shot_front`.

Known differences: the lie-down time is authored at one second, since `CTaskComplexFallAndGetUp`'s timings are not wired. The player is kinematic, so blasts do not throw him through the air. Fire and falls do not pass a damage event.

Verification: a browser test floors CJ with a small blast, returns control after the get-up, and holds a death clip when a grenade kills him. The combat, police, wanted, drive-by, fade, character and progression browser tests pass.

## Cars striking the player

Pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166, with the Vice City
reimplementation (reVC, `src/peds/PedFight.cpp`) for the retail stubs.

- `CPhysical::ProcessCollisionSectorList` (Entity/Physical.cpp) calls
  `KillPedWithCar` for a player only when the player is stuck and the car moves
  faster than 0.05 units per frame. Every other contact is the ped branch of
  `ApplyCollision`, which the browser already ports as `carHitsPed`, plus a
  `CEventVehicleCollision`.
- `CEventHandler::ComputeVehicleCollisionResponse` (0x4BD6A0) answers the event
  for the player:
  - A car at 0.5 units per frame (25 m/s) or more starts
    `CTaskComplexHitPedWithCar`. The intensity loses the player's own forward
    walk into the car times its mass, and is capped at 20.
  - A slower car makes a grounded player look at it. A standing player whose car
    has a driver is annoyed instead, and shakes a fist with no weapon, knuckles,
    a golf club or a knife (`CTaskSimpleShakeFist`, the `fucku` clip).
  - A player in the air takes the hit task with the raw intensity.
- The hit task's `CreateFirstSubTask` and `HitHurtsPed` and `KillPedWithCar`
  (0x5F0360) are retail stubs. The Vice City `KillPedWithCar` gives the player
  a non-lethal branch above an impulse of 10: 30 damage as `WEAPON_RAMMEDBYCAR`,
  a fall away from the car, 0.75 of the car's speed unless the ped hit a wall,
  and `ApplyMoveForce(-60 x min(1, mass / 1400))` on the car. The browser uses
  that outcome for both the stuck case and the hit task.
- Car and player colliders skip each other in the solver, like pedestrians, so
  the car no longer meets a kinematic wall. The impulse stays in the player's
  move speed on top of the walk animation and decays like pedestrian impulses.
  The part of the impulse that only cancels the player's own walk into the car
  is dropped, because the animation sets that speed again every frame.

Known differences:

- `m_bIsStuck` is approximated as a push the character controller could not
  carry out.
- The damage passes through the existing player damage scaling, so CJ loses 12
  health rather than 30.
- The look-at is an IK request and is not drawn.

## Police on foot: weapon choice, nightstick and arrest

Pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166.

- `CTaskComplexPolicePursuit::SetWeapon` (0x68BAD0) runs while the pursuit's
  subtask is the arrest. A street cop starts unarmed, carrying a nightstick and
  a pistol (`CCopPed` constructor). At one star it draws the nightstick unless
  the player's active weapon fires instant hits or projectiles, in which case
  it draws the pistol. Above one star it keeps whatever is already in hand and
  otherwise draws the pistol, so a cop who drew the nightstick keeps it.
- `CTaskComplexArrestPed::ControlSubTask` (0x68D350) still calls the retail
  code upstream, but its decompiled body is kept in the file. On foot the cop
  runs `CTaskComplexKillPedOnFoot`. Once the suspect's fall-and-get-up task is
  in its fall, within 3 units and 2 units vertically, the cop sets a 100 s down
  time and switches to `CTaskSimpleArrestPed`. That task gives a melee-armed cop
  its pistol, plays `ARRESTgun` and puts the suspect in `PEDSTATE_ARRESTED`,
  which `CGameLogic::Update` turns into the busted sequence. The other cops seek
  the suspect to 4 units.
- The nightstick uses weapon.dat's `BBALLBAT` combo. Its melee.dat FLAGS
  (0x64f) set `FALL_3`, so the third swing knocks the victim down.
  `CTaskSimpleFight` is mostly a retail stub, so the browser swings on the
  melee.dat hit frames, chains on the chain frames while the player stays in
  reach, and scales the move damage by the cop's pedstats attack.
- `CPlayerInfo::ArrestPlayer` keeps the wanted level, which sets the busted fee,
  until resurrection clears it.

The previous browser build arrested a suspect who stood still or held H to
surrender for 1.2 s, and cleared the wanted level at once. Neither exists in
the original game, and both are removed.

The [upright-car path](NATIVE_ARREST_TASK.md#upright-car-arrest-in-the-browser)
now runs alongside the on-foot path. The cop's fight idle, blocking and the
gap between combos are still browser choices.

## Guns aimed at pedestrians

Pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166.

- `CTaskSimplePlayerOnFoot` raises `CEventGunAimedAt` on the locked-on ped
  while the player's weapon fires instant hits.
- `CEventGunAimedAt::AffectsPed` needs the ped alive and not already reacting.
  The aimer must be inside the ped's seeing range, 15 units by default, and in
  front of it. The ped must not be in the player's group or riding in a driven
  vehicle. An affected cop reports `CRIME_AIM_GUN`.
- `CEventHandler::ComputeGunAimedAtResponse`:
  - A fleeing ped keeps fleeing.
  - A street ped on foot holding a gun turns on an unfriendly player with
    `CTaskComplexKillPedOnFoot`.
  - Everyone else takes the task its decision maker lists.
- `CTaskComplexReactToGunAimedAt` turns to face the aimer. With pedstats flag
  0x80 the ped cowers and then flees. Otherwise it says the "gun cool" line,
  raises its hands for 3 to 5 s, and walks off away from the aimer for 10 s.
  `CPedStats::LoadPedStats` fills the flags from the shooting-rate column,
  whose values of 35 to 60 never set 0x80. So every ped raises its hands.

Known differences:

- The decision-maker files (`data/decision`) are not in the content depot. The
  browser gives the reaction task to peds on the rand_norm and rand_weak makers
  (pedstats column K, 2 and 4). Peds on rand_tough (3) keep what they were
  doing, and cops only report the crime.
- The "gun cool" and "pull gun" lines are not voiced.

## Gunshots heard by pedestrians

- `CEventGunShot::AffectsPed` reaches street peds within 45 units of the
  shooter, player or ped, except the shooter and its group. A silenced shot sets `bHasNoSound`, so it only reaches peds that face
  the muzzle with a clear line of sight.
- The previous browser build scared peds within 35 units, and within 8 units
  of a silenced shot whatever they faced.
- Known difference: the response again comes from the missing decision makers,
  so affected peds flee as before.

## Burning pedestrians

Pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166, `CTaskComplexOnFire`
(Tasks/TaskTypes/TaskComplexOnFire.cpp), fully reversed.

- A ped set alight runs `CTaskComplexSmartFleeEntity` away from the player with
  a 1000-unit safe distance, whoever lit the fire.
- `ComputeFireDamage` takes `0.5 x timeStep x m_fireDmgMult` health per frame
  through `CPedDamageResponseCalculator` alone. No `CEventDamage` is raised, so
  a burning ped never flinches.
- It says `CTX_GLOBAL_PAIN_ON_FIRE` with a tenth probability each frame.
- At zero health it runs `CTaskComplexDie` with `KO_SHOT_FRONT_0`.
- Spray can and extinguisher hits no longer count as fire damage. They are
  spray hits, so a doused ped does not start the fleeing task.

Known differences:

- The pain line uses the substitute combat vocals, and a two-second gap stands
  in for the speech entity's one-line-at-a-time rule.
- The task ends a quarter second after the fire manager stops burning the ped.

## Pedestrians in the path of a vehicle

Pinned gta-reversed 0076f9017b4aeef7433957ac2bd8b6988e9df166, with the Vice City
reimplementation (reVC, `src/control/CarCtrl.cpp`) for the stubbed scan.

- `CEventHandler::ComputeVehiclePotentialCollisionResponse` (0x4C0C80) is fully
  reversed and needs no decision maker. For a vehicle faster than 0.05 units
  per frame, with the ped within 2 s of travel of its leading edge:
  - Level with or behind the vehicle's middle and outside its width, less a
    margin: an evasive step, or now and then a turn and a shaken fist.
  - Inside its width there: hands up for 3 s (10 or 20 percent), else a dive.
  - Ahead of it: nothing unless the horn sounds or a 5 to 10 percent roll
    passes, then mostly an evasive step and sometimes a dive.
  - Beyond 2 s, a honking player sends 2.5 percent of street peds running
    (not cops), 7.5 percent turn and shake a fist, and 10 percent turn to look.
- `CTaskComplexEvasiveStep` turns to face against the avoid direction and plays
  `EV_step`, which backs about a unit away. `CTaskComplexEvasiveDiveAndGetUp`
  turns to the dive direction, plays `EV_dive` (about 6.8 units forward, a
  front animation), turns a quarter and gets up with `GETUP_FRONT`.
- `CVehiclePotentialCollisionScanner` (0x603720) is a retail stub. The browser
  raises the event every frame with the test of its Vice City ancestor,
  `CCarCtrl::SlowCarDownForPedsSectorList`: inside an 11-unit box, within
  4 units of height, ahead of the leading edge, due to be reached within 4 s,
  and no further aside than half the width plus 0.5.
- `CPedGeometryAnalyser::ComputeMoveDirToAvoidEntity` is a stub too. The avoid
  direction points straight out of the path, on the ped's side.

Known differences:

- The scanner's interval is unknown, so the per-frame rolls may make peds
  react more often than the original.
- The clips' root motion is applied at a constant speed over the clip.
- Cops are left out, so they neither dodge nor register the speeding and
  vehicle damage crimes that `CTaskSimpleEvasiveDive` reports for them. The
  dodge line is not voiced.

## Dragged out of a car and seeking a fallen suspect

- The explicit drag-out task still uses `CTaskComplexCarSlowBeDraggedOut`:
  `CAR_jackedLHS` plays
  through the door, and `CTaskSimpleCarSetPedSlowDraggedOut` sets the player
  out at the clip's end offset, on the ground. The fall-and-get-up that follows
  is the window in which a cop can arrest, as on foot.
- `CTaskComplexArrestPed::ControlSubTask` replaces the attack with
  `CTaskComplexSeekEntity` when the suspect is falling but out of reach. A cop
  now runs in to arrest a fallen suspect instead of shooting him.
- A stopped unit's crew pulling a suspect off a bike still uses a browser
  proximity timer. It is not the upright-car arrest task.
