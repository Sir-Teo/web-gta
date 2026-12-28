# Object definitions and placed entity classification

## Source contract

Pinned gta-reversed [FileLoader.cpp](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/FileLoader.cpp) loads `DATA/OBJECT.DAT` before the first IPL. `LoadObjectInstance` uses the selected model's object-info index: minus one selects `CBuilding` or `CAnimatedBuilding`; any assigned index selects `CDummyObject`. [BaseModelInfo.cpp](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Models/BaseModelInfo.cpp) initializes this index to minus one. Thus an IDE static-object section, immovable mass, fixed physics body or visible mesh is not sufficient evidence that an entity belongs to the native building category.

[ObjectData.cpp](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/ObjectData.cpp) reads a model name followed by seven floats and five integers as its minimum 13 fields. Optional fields are three effect-offset floats, an effect name, five breakable-property floats and two integers, for 24 total fields. Field order is encoded in `OBJECT_DATA_FIELDS`: model; mass, turn mass, air resistance, elasticity, percent submerged, uproot limit, collision-damage multiplier; damage effect, special collision response, camera avoidance, explosion flag, effect type; effect offset/name; smash multiplier, break velocity XYZ, velocity randomness, gun-break mode and sparks flag.

The loader ignores blank/semicolon lines, ends at an asterisk and uses common comma/control-whitespace normalization. The inspected source adds hash-comment skipping as a NOTSA change. It zeroes the property structure before scanning but does not initialize the temporary effect-name buffer. Consequently an enabled effect without its name is unsafe to interpret as a complete effect definition. The buoyancy calculation is `(100 / percentSubmerged) * (mass / 125)`; zero submerged percentage requires separate diagnostics.

Model lookup precedes assignment; unmatched names do not create models. Five default property records are initialized, some definitions reuse those defaults, and identical properties can reuse an earlier record. [ObjectData.h](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/ObjectData.h) reserves 160 records. This is not a 160-line file limit because model definitions can share property records. Mass 99999 can select an assigned default object record; it does not turn the model back into a building. Later dummy-to-object conversion and dynamic behavior are separate lifecycle work.

## Implemented raw reader

`assets/objectData.ts` preserves ordered rows, physical line numbers, raw numeric input units, field counts and absent optional values. It supports 13–24 contiguous fields, comments, a terminator, BOM and common delimiters. Required invalid tokens, integer-column lexical/range violations, nonfinite or float32-overflowing inputs and unsupported row lengths fail with line diagnostics. This deliberately stricter validation does not emulate malformed native `sscanf` partial scans or trailing garbage. Optional effect/buoyancy issues are retained with the row. No byte narrowing, default-property coalescing, effect lookup, buoyancy conversion or physics behavior is fabricated.

The browser's limits are 4 MiB of text and 50,000 raw model definitions, not the native property-record capacity. `indexObjectData` preserves last-definition lookup order with case-normalized model names while the raw ordered records remain available. `placedEntityKind` returns dummy for a defined model and building for an absent model only when a table is explicitly available. Without a table it returns unknown. It does not imply that unknown records are confirmed buildings.

## Required integration

Status: implemented by the later sections (capacity/deduplication rules not verified). The import, provenance, collider ownership and sun-LOS filter below were implemented in [Session import and collider classification](#session-import-and-collider-classification) (`src/ui/localObjectData.ts`), and movable props in [Car impacts on props, destruction and break pieces](#car-impacts-on-props-destruction-and-break-pieces) (`src/simulation/nativeObjectDamage.ts`). The game now classifies with the published `object.dat` by default (`applySceneObjectData` in `src/main.ts`); a local file overrides it for the session. The original to-do follows.

Add explicit local object-data import before assigning native scene entity categories. Preserve the table's provenance and diagnostics, and keep unknown classification visible when the source is unavailable. Resolve definitions against the same model associations used for IPL assembly. Carry model/category ownership into each installed collider and remove that metadata when its placement is disposed. Update building-only sun LOS to filter verified dummy/object colliders while defining a visible policy for unknown sources. Do not disable physical collision merely because a model is a dummy. Follow up with native object-property conversion, capacity/deduplication rules and dummy-to-object behavior before introducing movable props.

Verification: 254 unit tests across 51 files and build passed. New cases cover all field positions, omitted/partial optional fields, line handling, termination, error diagnostics, duplicates and classification independent of mass. Synthetic definitions were used; no retail file was bundled or used to claim compatibility. At this step the reader was not yet connected to local import or scene collision (the next section connects it), so browser/production tests were not repeated for the data module.

## Session import and collider classification

Imported scenes now accept a local OBJECT.DAT through the Lighting panel's object-definitions disclosure. Parsing completes before classification changes; a malformed replacement retains the previous classification. Read-request tokens invalidate stale results after newer selections, reset or disposal. Files are neither uploaded nor persisted. The control is disabled in the authored scene, whose geometry has no native model association. Missing scene installation produces an explicit message rather than a false success.

Every installed collision source now owns an entity-kind field alongside its model/placement/surface metadata. Loading a table updates these records in place: listed models become dummy objects and absent models become buildings. Clearing restores unknown. Disposal clears the same source map, so no separate handle cache can outlive the colliders. Physics bodies and collider handles remain unchanged. The sun query applies a predicate that skips known dummies while retaining the fixed-collider fallback for unknown sources. This does not implement dummy-to-dynamic-object conversion, native mass/buoyancy/effects, original entity pooling or surface-specific LOS.

Verification: 256 unit tests across 51 files, all 50 browser tests, build and extended production smoke passed. Unit checks verify in-place metadata updates, preservation of collision, unknown reset, disposal and filtered sun rays. The imported-scene browser test loads definitions through the controls, verifies dummy classification, rejects a malformed replacement, clears back to unknown and resumes walking on the retained floor. Its menu capture was inspected. Production exercises the picker and clear flow without development hooks and reports `localObjectDataVerified`, no page errors and no external runtime requests. No retail file or original-game comparison was used.

## Car impacts on props, destruction and break pieces

Cars hitting OBJECT.DAT props now follow two fully reversed routines at the pinned revision: the static-object branch of `CPhysical::ApplyCollision` (Physical.cpp) and `CObject::ObjectDamage` (Object.cpp). `simulation/nativeObjectDamage.ts` ports both as pure functions over native units (mass, units per 1/50 s frame).

- **Impact.** The collision mass is `1 / (|r x n|^2 / turnMass + 1 / mass)`, and the intensity is `-(elasticity + 1) * mass * closing speed`, with the vehicle elasticity of 0.05 dropped after a wall hit. Bikes triple the object damage. ObjectDamage only runs above an object damage of 20 and only for props with a damage effect.
- **Damage.** Health starts at 1000 and loses damage times the collision-damage multiplier. The effect applies above 150 scaled damage or at zero health: change model, smash completely, change then smash, or breakable. Smashing turns off collision and visibility.
- **Response.** A destroyed prop gives the car only `n * intensity / (2 * multiplier)` in place of the collision response. `WorldCar` restores its pre-step motion and applies that impulse, one prop after another on the updated velocity. A surviving prop stays a wall when the intensity is within its uproot limit, when its limit is 9999 or more, or when its mass is 99998 or more.
- **Uprooting.** Above the uproot limit the prop unfreezes, and the same impact resolves through the general two-body branch of `ApplyCollision`: a common normal speed from both collision masses, the mean elasticity, a 0.3 cut to the car's vertical force below a normal Z of 0.7, the player car's 0.8 lever arm, and a 0.2 intensity push back for uproot limits above 200. The car gets its native impulse; the prop becomes a dynamic body with its OBJECT.DAT mass and turn mass, its centre of mass at its origin, its elasticity as restitution, air resistance as damping, and the native impulse as its starting velocity. Props with no damage effect are included, so parking meters move too.
- **Side effects.** Destruction plays `CAECollisionAudioEntity::ReportObjectDestruction`, a wood splinter or glass smash picked from the first collision sphere, box or triangle surface. `TryToExplode` sets off `EXPLOSION_OBJECT`, radius 10, half a unit up, once per prop with the causes-explosion flag, such as petrol pumps. The OBJECT.DAT effect plays on hit above 30 damage, on destruction, or both, unless the prop exploded.
- **Break pieces.** Breakable props hand their Rockstar breakable geometry plugin (rwID 0x0253F2FD, `assets/breakable.ts`) to a port of `BreakManager_c` and `BreakObject_c` (`simulation/nativeBreakObject.ts`, rendered by `render/BreakPieces.ts`). Pieces are grouped by material, or by face above the smash multiplier, prelit with the frame ambient, tumble for five frames, settle against the ground found below the object, puff smoke and optional sparks on landing, and fade over 256 to 287 frames. They step at the PC frame limiter's 30 fps (`APP_MAX_FPS`), because their lifetime counts frames.
- **Streaming.** A smashed prop stays removed, and an uprooted prop keeps its last pose, while its placement remains in the streaming window, including across window replacements. A prop that streams out is forgotten, as SA recreates the object when its area streams back in.

- **People on foot.** The movement sweep of CJ, and of anyone else a prop holds up, reports the props it runs into, and the ped branch of `ApplyCollision` decides the response. A static prop unfreezes when 70 times the closing speed, in units per frame, beats its uproot limit: any walk knocks bags and boxes loose, and only a sprint moves a traffic cone. A moving prop counts ten times its mass against a ped and takes the common-speed push, so CJ shoves loose boxes along.

- **Blast impulses.** A newly released object uses its OBJECT.DAT mass and turn mass before the first impulse. A 150 kg hydrant can settle and become fixed again. A second grenade uses the position where it landed, even outside the original blast radius.
- **Hydrant spray.** The collision and blast paths both set the exploded flag on the first release, even when the camera rejects the effect. The [vertical jet and both sounds](NATIVE_FX.md#android-particle-timing-and-water-sounds) stay at the original position. The [Grove Street tests](../../tests/browser/native-prop-smash.spec.ts) check both releases and the two sound layers.

See the [fidelity audit](../FIDELITY_AUDIT.md) for the later work on change-model props, parking meters and glass.

Known differences:

- After uprooting, the prop's motion, its later contacts and its rest are Rapier's, not `CPhysical`'s. The speed-dependent air resistance used at 0.1 and below is replaced by no damping. `GetHasHitWall` is not tracked, so the elasticity term always applies.
- The greenhouse's two-stage glass sound and the lamppost flag that flattens the contact normal remain unverified.
- Effects at a fixed offset use the rotated offset plus the object position. The reversed source adds the position a second time, which would place the effect at twice the object's coordinates, so it is treated as a transcription slip.
- Break pieces are drawn without fog and without the draw-last pass split. Other props and people on foot do not damage props yet.

Verification: unit tests cover ObjectDamage thresholds and effects, the impact, response and two-body maths against retail OBJECT.DAT rows, the effect rule, the destruction sounds, the breakable plugin reader against the retail `lamppost3.dff`, and the break-piece simulation. Browser tests drive the Grove Street car north into a bag, a cardboard box and `lamppost3`, and separately into a fire hydrant. The car keeps going past the kerb, the lamppost throws three pieces that land and fade, and no smashed prop returns after the streaming window is replaced. The hydrant is uprooted, the car keeps more than 80 percent of its speed, and the hydrant stays dynamic and displaced after a window replacement. The start package `world-start.scene.bin` was rebuilt so its models carry the breakable plugin; apart from that field and its old warning, it matches the previous build. No retail capture was compared.

## Script attachments

The Android ARM64 handlers for 0681 (vehicle), 069A (object) and 069B
(character) share 0x4331cc–220. They convert local X, Y and Z angles from
degrees to radians and place the child immediately. The parent's full
matrix transforms the offset. The orientation is the parent multiplied
by the local rotation in Z, X, Y order. This lets a Rustler's ammunition
follow its bank and puts the gym weights back on their racks at the
authored angles. A bike supplies its lean and a forklift uses its moving
frame. Hanging props keep their independent orientation.

At 0x4aadb8 a live object parent losing collision releases only model 363.
CASINO2 disables collision on a dynamite bundle before attaching two
sticks to it. Those sticks stay attached. A script-created satchel model
also remains separate from the [thrown charge pool](AGAINST_ALL_ODDS.md).

The [script tests](../../tests/script-attached-charge.test.ts) replay
instructions from DESERT6, CASINO2, GYMBENCH and GYMDUMB. The
[gym check](../../tests/browser/gym-counters.spec.ts) samples the visible
bar's forward axis. The [collision check](../../tests/browser/object-world-intersection.spec.ts)
moves each participant before the next physics step and verifies that the
new poses take effect without moving a physics body.

## Detached dynamite in Explosive Situation

In CASINO2, damaging the forklift with the quarry truck releases the last bundle.
The PC script disables collision on the dynamite at byte 2099716, detaches it at
2099723 and places it relative to the forklift at 2099745. Android 2.11.311 uses
the same sequence at 2151591, 2151598 and 2151620. Both place the object at
`(0, 1.8, -0.4)` in the vehicle's local frame.

For finite mass, `CPhysical::ApplyGravity` checks the collision flag before changing
vertical speed (PC `0x542FE0`, Android arm64 `0x4A23E8`). A detached bundle used
to keep accelerating through the quarry floor. The browser now turns off gravity
while collision is disabled and preserves the object's velocity. Re-enabling
collision restores gravity subject to the object's own gravity setting.

`CPhysical::PlacePhysicalRelativeToOtherPhysical` (PC `0x546DB0`, Android arm64
`0x4AA79C`) copies the parent's orientation and velocity. It transforms the offset
and advances the result by the parent's velocity times 0.9 of the current step.
The [command test](../../tests/scm-world-routines.test.ts) checks that transform.
The [physics test](../../tests/browser/script-object-collision.spec.ts) checks coasting
and falling after collision returns. The [mission replay](../../tests/browser/casino2-quarry.spec.ts)
places CJ on the floor independently of the bundle's height so it cannot follow a
falling object through the ground.

The connected replay starts at the Four Dragons after reloading Fender
Ketchup. The same four bundles register before the six bike checkpoints.
PC 2106377–2106484 and Android 2158240–2158347 start HEIST and QUARRYS,
register CASEEN2 and award $7,000, 15 respect and one progress point.
The ranch save retained both scripts and both casino markers. Vehicle
entry and travel between objectives are assisted.

## Scripted ATMs in Small Town Bank

In CAT2 the visible cabinets have collision disabled. The script checks the hidden KMB_ATM3
objects at 1258665 and 1259013. Health below 500 breaks the first shell. Zero releases cash,
and all three HAS_PICKUP_BEEN_COLLECTED checks have to succeed before stage 28. These are file
offsets in the packaged PC main.scm.

Two independent behaviors matter here. Addresses below are ARM64 virtual addresses in the
supplied Android 2.11.311 libGame.so.

- 07F7 takes a switch. ProcessCommands2000To2099 at 0x43f578 saves the nonzero effect from
  object offset 0x1a8 to 0x1a9, then clears it. At 0x43f2fc it restores the saved value and
  clears the saved byte. Repeated commands preserve the original effect. KMB_ATM3 uses
  effect 20 and multiplier 1. The first cabinet can still lose health with its effect off.
- DoBulletImpact at 0x6ff8f8 takes the fixed-object branch to 0x6ffaf0 and supplies 50
  damage to ObjectDamage at 0x6ffbe8. The [PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Weapon.cpp)
  omits this default damage for ordinary objects. The first ATM stayed at 1000 with that
  behavior. Applying 50 only once per blast exhausted the mission's shells on the third ATM.
  FireInstantHit calls DoBulletImpact inside the pellet loop at 0x6fb020. Each intersecting
  pellet needs a separate damage call because [ObjectDamage](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Object/Object.cpp)
  checks a 150-point threshold per impact after subtracting health.

The change applies to scripted objects hit by the existing shot calculation. It retains the
separate sniper and gun-break rules. It does not add impulses to light scripted objects or
resolve pellets against secondary targets outside the first collider.

[Command tests](../../tests/scm-objects.test.ts) use CAT2's switch instructions.
[Short browser tests](../../tests/browser/script-break-object.spec.ts) check the two blasts
and existing breakables. The longer [bank replay](../../tests/browser/cat2-bank.spec.ts)
assists aim and positions CJ by the machines and pickups. The mission supplies the weapon
and ammunition, handles the guard, changes the objects and checks collection. In the measured
run one shell hit the guard and two hit each cabinet, leaving 41 of 48.

```sh
SWEEP_VERIFY_CAT2_BANK=1 npx playwright test tests/browser/cat2-bank.spec.ts --workers=1 --retries=0
```

### From bank to alley

A second failure occurred after the window and the first alley encounter. In an isolated
reproduction a walk of about 11 units started at a path node over 1,100 units away. While
civilian creation was blocked, the pedestrian loader still held Los Santos areas 6, 7, 14,
15, 22 and 23. Now it requests areas 30, 31, 38, 39, 46 and 47 around the bank even when
the population limit prevents adding anyone. The
[PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/PathFind.cpp#L774)
updates the player's path regions independently of civilian creation. The browser retains its
existing sector window and shares its load with any pending population work.

The first local waypoint can also lie across a wall from an actor leaving cover. The task at
1266357 has no timeout. For blocked outdoor mission walks under 30 units the browser tries
a bounded search of up to 160 cells. It tests the actor's own capsule for the first step away
from a wall, restores the normal margin for subsequent steps, and checks the last leg up to
the task's arrival radius. The original task still checks arrival. This obstacle recovery is
a browser adaptation. [Two alley starts](../../tests/browser/cat2-path.spec.ts) exercise the
route in the original area with a neutral actor and ambient spawning disabled.

Both [FollowNodeRoute](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFollowNodeRoute.cpp#L197)
and [FollowPointRoute](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFollowPointRoute.cpp#L122)
create a new go-to task on each leg. The simple and fine versions each test
[HasCircledTarget](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleGoToPointFine.cpp#L51).
Both route types now remember each side of the waypoint visited at the right height and
clear that history on arrival or replacement. [Unit tests](../../tests/script-route.test.ts)
and [browser checks](../../tests/browser/script-go-to-point.spec.ts) cover the transitions.

### Fallen officer in the alley

On the eighth leg, CAT2 asks Catalina to go to (2318.622, 45.029, 25.476) at file
offset 1267157. One successful replay spent over two minutes near (2318.52, 40.18)
beside the dead officer at (2319.14, 40.19). Other replays cleared this stretch
quickly. Checking only for arrival missed the repeated contacts.

The [controller regression](../../tests/browser/cat2-path.spec.ts) uses model 294,
the `WOMAN` walkcycle from 1245695 and officer 283. The standing officer blocks
the approach. On the same route after his death, the controller previously reported
885 contacts in one run. It now reports zero and the officer's collider is still
enabled. The [player controller](../../src/simulation/Simulation.ts) already steps
over the low ball that represents fallen pedestrians. Other walkers now exclude
those same shapes from their movement queries. Standing capsules, airborne movement,
the low body's own car filter, and non-movement queries keep their existing rules.
This is a browser physics adaptation. The PC reconstruction delegates
[pedestrian pre-collision handling](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L3734)
to the original executable. The Android pre-collision routine at 0x58fd04 does
not establish an equivalent rule for the browser's low ball.

### Roadblock cleanup

After the motorcycle pursuit, CAT2 clears the tasks of eight officers, releases each officer
at 1270837 and sets two relationships at 1270846 and 1270859. The first edit stopped the
mission when the officer was still seated. The [command](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/CharacterCommands.cpp)
calls [CleanUpThisPed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/TheScripts.cpp)
and releases mission ownership. The ped can still exist in the world. Script-spawned drivers
and passengers now retain the same reference as other released characters until the host
removes the actor. [The browser regression](../../tests/browser/script-ped-keeps-relationships.spec.ts)
runs two iterations of the packaged loop on a sheriff's vehicle and checks both relationship
bits on each occupant. [Pool tests](../../tests/scm-ped-pool.test.ts) also cover reclamation.

The extended [bank replay](../../tests/browser/cat2-bank.spec.ts) follows both riders
through the pursuit and checks that Catalina joins CJ on his motorcycle. The test assists
CJ with aim, travel, spacing from the other bikes and remounts after falls. The mission
controls Catalina and the roadblock. After the return to the cabin the test checks for
the `CAT_2` pass, one additional mission and progress point, stat 315 set to 1, a cash
increase of at least $10,000 and control returned to the player. It starts the mission
directly and does not exercise saving or reloading.

```sh
SWEEP_VERIFY_CAT2_END=1 npx playwright test tests/browser/cat2-bank.spec.ts --workers=1 --retries=0
```

## Releasing vehicles and clearing an area

TWAR7 releases the two chase bikes at 871062 and 871067. It then clears a 20-unit radius
around the alley at 871129. Android SMOKE1 does the same at 930129, 930134 and 930196.
Release alone permits later removal. The area clear can then remove the empty bikes.

Both [ClearCarsFromArea](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L1567)
and [ClearExcitingStuffFromArea](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/World.cpp#L2783)
keep a boat in contact with CJ. [CanBeDeleted](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L1268)
also checks the occupants. A released car can still have a mission passenger. A handle
retained for a pedestrian released to the population no longer conveys mission ownership.
The radius clear additionally checks the player's followers in passenger seats and
safehouse garage bounds for all vehicle types. The box clear omits those two tests.
The browser uses the same deck and hull contact query as boat boarding.
See [vehicle placement tests](../../tests/traffic-recovery.test.ts) and
[passenger scenarios](../../tests/browser/area-occupants.spec.ts).
