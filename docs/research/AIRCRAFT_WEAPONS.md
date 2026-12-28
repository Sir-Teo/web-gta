# Aircraft weapons and script Hunter fire

The attack-player and dogfight-player missions now fire the existing fixed forward guns and enemy heat-seekers.
The firing checks follow the pinned iOS executable. Helicopter attack guns and
unguided rockets are now integrated separately ([native evidence and scope](HELICOPTER_AI_WEAPONS.md)). Scripted Hunter
fire is connected separately through `FIRE_HUNTER_GUN` (0541).

## Source observations

The executable is the hash-verified arm64 slice selected by `scripts/content/lib/ios-executable.mjs`:
gta3sa.app revision `67f70cb72eb207aeca650ea9e8c10b0e7dda166a`, SHA-256
`9bc5884cc0f671ad426b2d8143ec3db3a88c78ab756685ed4352af7a08471e78`.
The instructions below were disassembled with Capstone 5.0.7. These are static assembly observations.

- `GetAIPlaneToAttackPlayer` (`0x10019d134`) calls the gun check at `0x10019d218` and the missile check at
  `0x10019d240`, both with `FindPlayerVehicle(-1, false)`. No vehicle means no weapon target, even though steering
  continues toward CJ on foot.
- `GetAIPlaneToDoDogFight` (`0x10019e280`) calls the same checks at `0x10019e420` and `0x10019e448`, with its
  actual target entity. Mission 63 sets that to the player's vehicle or ped. Breaking away does not suppress firing.
- `TestWhetherToFirePlaneGuns` (`0x10019fa50`) clears the gun flag first. It sets it only with a target, weapon
  selection 0 or 1, distance strictly below 150, and normalized target-offset dot forward strictly above float32 0.8.
  It uses the current target position, independently of the steering prediction. Constants: `0x1005908dc` = 150,
  `0x10058ca08` = float32 0.8.
- `TestWhetherToFirePlaneMissiles` (`0x10019fb60`) compares current and previous clock values divided by 2000:
  the unsigned multiply by `0x10624dd3`, shifted right 39, implements that division. It fires only on a crossed
  boundary, at distance strictly above 30 and below 160, with the same forward-dot test. The older audit's
  once-a-second description was incorrect. Constant: `0x10058e844` = 160.
- The missile check has no weapon-selection or model gate. It calls `CProjectileInfo::AddProjectile`
  (`0x100491668`) directly with WEAPON_ROCKET_HS (20), force 1, the plane's forward direction and the target entity,
  from position + 4 forward - 3 up. This is one heat-seeker, distinct from the player's pair of unguided rockets.

## Integration

`nativePlaneWeapons.ts` implements those geometric and clock checks. `WeaponSystem` evaluates them for live,
unoccupied, unfrozen fixed-wing aircraft in missions 35, 59 and 63. Each aircraft has its own gun timestamp,
shared by AI, pilot controls and script fire. Guns reuse the supported models' rates and weapon.dat
damage/range. The shared gun path uses [model-specific origins and paired shots](PLANE_GUN_POSITIONS.md#paired-shots-and-aim).
Player and remote aircraft apply the model's aim angle before each trace. Enemy aircraft retain their forward fire.
Dispersion still needs reference testing. The RC Baron's single M4 nose gun was subsequently connected by the remote-control work (REMOTE_CONTROL.md).

Missiles inherit the launcher's speed and use the existing native projectile flight, homing, fuse, collision and
blast code. The target resolver now also accepts CJ's body for dogfight missiles aimed at him on foot. Enemy rounds
carry `byPlayer: false` through pedestrian, vehicle and scripted-object damage, immediate aircraft blasts, missile
blasts and resulting ground fires, without reporting player crimes or shaking his controller on firing.

Projectile collision excludes its actual owner independently of player attribution. A missing owner excludes
nothing. SAM's negative owner sentinel is checked before querying Rapier: `getRigidBody(-1)` can resolve to body 0
in this binding, which otherwise excluded CJ from the SAM's collision line. Removed aircraft owners likewise do
not fall back to excluding CJ.

## Verification and limits

`tests/plane-weapons.test.ts` checks boundary distances, aim angle, selection, the two-second clock, independent
gun cooldowns, walls, player/pedestrian/vehicle hits, enemy attribution, missile spawn/speed/homing/blast, and mission
and aircraft-state gates. `tests/projectile-attribution.test.ts` additionally checks collision with CJ before the
fuse expires, both for a SAM and after its aircraft owner has been removed.

`tests/browser/script-plane-weapons.spec.ts` gives a live Hydra the script's dogfight command and observes its guns,
missiles and the player's lock warning. The Rustler case checks enemy damage. The Hydra case checks that an
automatic flare diverts an incoming missile. Both targets use fixed collision bodies. Full MANSIO2 verification remains separate.
[Police helicopter gunfire](NATIVE_POLICE.md#searchlight-and-gunfire) uses the Android pursuit controller.
The extra aircraft-avoidance call in attack-player steering,
entity-dogfight mission 62 and full combat choreography still need integration or verification.

Validation on October 21: `npm run build` passed and the full unit suite passed 3,267 tests (51 skipped), using
`--maxWorkers=4 --testTimeout=30000 --reporter=dot`. Seven targeted browser cases passed: the new plane-weapons
case, all four plane navigation/pursuit cases, the SAM site and the existing player prop-shot regression.
Browser checks used system Chromium, one worker and no retries; the local config override is kept under ignored
`artifacts/`. No full mission sweep was run.

## FIRE_HUNTER_GUN and the shared vehicle timer (October 22)

DESERT5 uses 0541 once, in flight school's helicopter-weapons exercise. The iOS handler at `0x1001e4a78`
resolves the vehicle, then its tail at `0x1001e569c–0x1001e5798` does the following:

- Require `now > uint32(vehicle.m_nGunFiringTime + 150)`. Equality does not fire; unsigned addition wraps
  before the comparison. The timestamp at vehicle offset `0x65c` is the same field used by ordinary plane guns.
- Construct a fresh minigun (weapon 38) with 5,000 rounds. It has no model, health, occupancy or control gate.
- Transform `CAutomobile::vecHunterGunPos` through the current vehicle matrix, then add native move speed times
  `CTimer::ms_fTimeStep`. The reversed reference supplies the static offset `{0, 4.8, -1.3}` (PC `0x8d3394`);
  the iOS handler reads the corresponding BSS global at `0x1008f7e84`.
- Pass this position as both origin arguments to `CWeapon::Fire`, with the vehicle as creator, and add a shell
  with XY direction `{0, float32(0.1)}` and size `float32(0.025)`. Report weapon-fire audio, then store the time.

`nativeHunterGun.ts` preserves the unsigned clock comparison and float32 origin arithmetic. The live host uses
the existing mounted-gun hit, tracer, surface and damage paths with minigun data. It carries vehicle ownership
through damage and does not add player-input crime or pad-shake calls. It does not consume CJ's inventory ammo.
The vehicle timer also replaces the port's separate AI and global player gun clocks, so changing aircraft leaves
each aircraft's timer intact and entering an AI aircraft does not reset its gun.

The shell path uses the creator's bound sphere for the camera-frustum check and the creator position for the
native ten-metre camera-distance gate (`CWeapon::AddGunshell`, Android `0x6febb8–0x6fed24`).
Every accepted 0541 shot ejects the explicit small casing. When the ordinary minigun effect is active,
a second, larger casing leaves 0.65 units behind the muzzle along the creator's right axis.

The unit checks cover strict and wrapping timing, rotated/velocity-offset origins, enemy hits on CJ, shared
pilot/script timing, independent vehicles, ammo preservation and the shell camera boundary. Actual 0541 bytecode
in the browser fires the original Hunter model into a collision target, emits the expected origin and shell
parameters, preserves enemy attribution and suppresses a second call in the same frame. The existing live Hydra
dogfight check covers AI guns and missiles after the shared-timer change.

The focused checks cover firing and impact behavior. A complete DESERT5 run and parity for all impact forces remain open.

## Android aim, dispersion and muzzle lighting

In the supplied 2.11.311 arm64 build, `FireInstantHit` (`0x6fa708–0x6fa9ec`) retains the vehicle forward
axis for effects. Player and remote guns adjust the line of fire through drive-by aiming. Aircraft can
acquire vehicles as well as pedestrians. The [RC Tiger](REMOTE_CONTROL.md) only acquires pedestrians.

Each barrel then draws a separate offset for each native world axis. The horizontal offsets range from
−0.2 to 0.2 and the vertical offset from −0.1 to 0.1 before scaling. The scale is 0.1 for controlled
models 447, 469 and 564, 0.3 for other controlled vehicles and 0.6 for AI. Normalize the resulting vector
before tracing. The web implementation matches the float32 arithmetic for supplied draws. The random
sequence comes from the browser. [Integration tests](../../tests/vehicle-gun-spread.test.ts) check both
barrels independently, including their unchanged visual axes.

Ordinary aircraft guns use `DoPlaneGunFireFX` (`0x6e8364–0x6e8528`). Each barrel reuses a flash
attached to the aircraft and supplies a brighter radius-three light at its motion-adjusted muzzle.
The scripted 0541 minigun follows the alternating ordinary weapon effect, with a dimmer light.
The web renderer retains a shot over two 60 Hz physics steps to bridge the 30 Hz game frame.
Particles already emitted stay in world space when the creator moves.

## Hearing and near misses

Each barrel emits its own pair of events, including rounds that miss.
See [mounted gunfire](COMBAT_AND_POPULATION.md#mounted-gunfire) for the
vehicle source, full ray, seated listeners and script timing.

## Enemy mounted guns and seated occupants (October 25)

Enemy fixed-wing, helicopter and scripted Hunter-gun rounds now ask the shared
NPC occupant query before applying bodywork damage. CJ's vehicle/head handoff
and animated motorcycle/bicycle body can receive the hit while his physical
collider is off. Script riders and street passengers also use this adapter.
A nearer car tyre consumes the round; cover, own-body exclusion and shot
protection retain their existing gates. The tracer ends at the actual recipient.
The hit retains enemy attribution and adds neither player crime nor practice.

PC [CVehicle::FirePlaneGuns, 0x6D4D30](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Entity/Vehicle/Vehicle.cpp)
constructs a fresh CWeapon and calls FireInstantHit with the vehicle as creator.
It therefore uses CWorld's bullet collision and the occupant handoff rather
than a bodywork-only gun ray. Script 0541 reaches the same gun family through
CWeapon::Fire. The shared head/sphere evidence is in
[PLAYER_VEHICLE_SHOTS.md](PLAYER_VEHICLE_SHOTS.md).

Focused real-Rapier units fire the public Hunter-gun method through a car/head
handoff and an exposed bike torso, check armour/piece and tracer endpoint, and
cover wall, protection, nearer tyre and creator attribution. Existing timer,
shell, aircraft and helicopter units pass alongside them. Player-owned mounted
guns retain vehicle-creator attribution; the next section adds their occupant
transfer. Complete impact effects and coverage of every vehicle variant remain open.

Live original Greenwood driver/rear passenger, Burrito rear passenger and
BMX/PCJ driver/pillion checks invoke the public Hunter-gun path along measured
exposed lines. Native player armour scaling and body-piece IDs are retained;
the player flag blocks the car-seat hit. Actual 0541 bytecode and a freely
flying attacking Hunter also pass their existing shell, timer, gun, rocket and
aircraft-damage requirements.

## Player-controlled mounted guns and source-specific crime events

Player-controlled aircraft and scripted Hunter guns now use the outgoing NPC
roster's animated biker and vehicle/head queries. Direct body collision stops
at cover or a nearer tyre. Head transfer still requires the target's vehicle
as the first physical hit, and the shooter's own carrier remains excluded.
The actual body piece controls ordinary versus critical NPC damage; vehicle
creators do not receive the player-ped point-blank override. Accepted hits
produce the native ped blood metadata instead of vehicle sparks, and tracers
end at the selected sphere.

The creator remains a vehicle. PC CWeapon::GenerateDamageEvent (0x73A530)
reports DAMAGED_PED only for a player-ped creator, and DoBulletImpact
(0x73B550) similarly gates its immediate impact crime and weapon practice.
CEventDamage::IsCriminalEvent (0x4ADA90), however, also accepts a vehicle whose
driver is FindPlayerPed. ReportCriminalEvent (0x4B3440) then queues the victim's
ordinary or cop firearm crime. The host therefore queues this one event for
a player-driven mounted shot, without adding the two immediate pedestrian
reports or practice. A remotely controlled vehicle with no CJ driver still
damages its victim but queues no damage criminal event. A surviving active
drive-by retains GenerateDamageEvent's event-group exception.

Sources at the pinned PC revision:
[Weapon.cpp](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Weapon.cpp),
[EventDamage.cpp](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Events/EventDamage.cpp).
Geometry, damage, head/blood state and exact creator-specific crime units
exercise the public Hunter-gun method, including cover, tyres, protection,
own-car, cops, remote control and alive/fatal active drive-bys. Existing
handheld/sniper crime behavior uses the original player-ped default.

The live original-model check seats CJ in a Hunter and fires its actual aircraft
gun method into a Greenwood civilian driver, rear-seat cop and a PCJ rider.
Each takes the minigun's 140 damage with critical hits disabled, the car/bike
bodywork remains at 1,000, the proper victim crime is queued once, and no
practice callback runs. An RC Baron with no CJ driver similarly deals its M4's
30 to the PCJ pillion, emits body-hit metadata and queues no victim crime.
Existing incoming-player and civilian/cop/gang handheld crime cases also pass.

This distinguishes damage-event crime from the host's existing player-input
fire-weapon/explosion notifications. It does not establish complete native
mounted weapon effects, barrel positions, all kill/stat attribution or
retail pursuit behavior.

## Vehicle gun sound, damage and impulse on Android 2.11.311

The arm64 calls to `ReportWeaponEvent` carry the live vehicle. The audio
weapon can differ from the one used to calculate damage.

| Source | Android call | Event | Audio weapon |
| --- | --- | ---: | ---: |
| Plane guns, once per volley | 0x6e721c | 149 | 31 |
| Predator fixed guns | 0x701cd8 | 149 | 31 |
| Scripted Hunter gun 0541 | 0x42928c | 149 | 38 |
| Remote Tiger | 0x6a99e0 | 145 | 38 |
| Police helicopter | 0x6c8274 | 145 | 31 |

The airborne minigun selects event 152 for playback. The dry layer scales
the distance factor by 0.66f (0x3a5f94–0x3a5fd0). The browser tests check
the sound requests and the audio tests check their layers and source.

For a mounted bullet that reaches vehicle bodywork, `DoBulletImpact`
(0x6ffa10–0x6ffbbc) passes the vehicle that fired it into `InflictDamage`.
Player credit still gates damage and statistics. Script command 051D can
identify the firing vehicle. The occupant weapon event (0x6db790) and
player petrol-cap bonus (0x6db85c) require a ped. The hit does not run a
panel collision. ZERO2's [controlled combat test](../../tests/browser/zero2-combat.spec.ts)
checks the RC Baron's handle on vehicle hits.

Normal impulse is applied at the contact point even on bullet-proof
bodywork. The M4 coefficient is −10 and the minigun coefficient is −20,
both scaled by min(1, mass / 1000). The browser uses Android's normal-load
case. It has no equivalent of the load monitor guard at 0x6ffb3c. Tyres,
riders and the separate 06BC single round keep their own handling.
[Regression tests](../../tests/mounted-car-impulse.test.ts) cover a
Greenwood, a Rustler and a Tampa.
