# Combat in Reuniting the Families

## Scripted descents

The mission registers the line before the officer spawns and checks
`GET_SCRIPT_TASK_STATUS` for `CREATE_SWAT_ROPE` (0x0503). Scripted
officers follow the [shared rope simulation](NATIVE_POLICE.md#swat-descent).
An assisted [mission replay](../../tests/browser/drugs4-motel.spec.ts)
observed four riders outside and two inside before the rooftop fight.
It completed the getaway and recorded the `LA1FIN1` pass. This checks
the browser mission flow against the supplied script. The replay assists
movement and gunfire.

## Helicopter crew

In block 37 of the Android 2.11.311 script, `LA1FIN1` attaches four SWAT
officers to helicopter 48@. The corresponding PC block `DRUGS4` uses helicopter
40@. Both scripts select MP5s and 190-degree limits. Three officers receive
shooting rate 70. The fourth keeps the default 40 from the PC `CPed` constructor.
The setup repeats for the alternative scene path.

The four officers hate Sweet's ped type. Two also hate CJ's. The mission gives
them decision makers without individually issuing timed attacks. Treating
an attachment like an occupied car seat prevented their on-foot hate response.

- [Target selection](../../src/main.ts) transforms the turret axes with the carrier,
  uses the attachment as the eye position and respects the script scanner settings.
  The [heading test](../../src/simulation/nativeRiderThreat.ts) checks the front
  hemisphere on first sight of a pedestrian. Tracking uses the turret limit.
- [Gun control](../../src/simulation/scriptDriveBy.ts) shares the attachment muzzle,
  line of sight and collision code with timed attacks. The [on-foot controller](../../src/simulation/npcGun.ts)
  uses the weapon fire marker and the rate-dependent burst and pause from
  `CTaskSimpleGunControl::ProcessPed` (PC TaskSimpleGunControl.cpp, lines 193 and 261).
  A direct scripted attack replaces an automatic reaction and owns its task timer.
- The renderer used to discard aircraft attachments at the car-seat check.
  Attachments now get a character pose before the renderer selects seats.
  [VehicleOccupants](../../src/render/VehicleOccupants.ts) supplies the visible bones and
  [hit spheres](../../src/combat/nativePedHitSpheres.ts) to the player weapon trace.
  The firing clip tracks the current gun timer. Scripted gestures take priority.
- [Browser test](../../tests/browser/script-aircraft-crew.spec.ts) and
  [burst timing checks](../../tests/script-driveby-native-collision.test.ts) cover
  the scanner gates, the two rates, the ammunition rule and script priority.

This models the instant-hit reaction to CJ and other script actors. Ambient targets
without a script handle and the exact pose of a free-aiming gunner remain separate work.

## Shotgun spread

The PC `CWeapon::SetUpPelletCol` at `0x73C710` puts the first pellet on the aim
line. The supplied Android arm64 library at `0x6FED58` gives the others a
radius from 0.2 to 1.0 times the spread depth. This agrees with the iOS
routine at `0x100499000`. The reversed PC source uses 0 to 0.8. The mobile
pattern applies to player, rider and pedestrian hits. The SPAS-12 fires eight
pellets per shell and the two other shotguns fire fifteen.

The PC routine at `0x73CA4C` uses the shooter's forward vector for steep shots
at an actor or vehicle. The [frame checks](../../tests/npc-gun.test.ts) cover
vertical shots in both directions. [Damage checks](../../tests/weapons.test.ts)
use an eight-centimetre strip at ten metres to distinguish the centre pellet
from the outer pattern, then a broad target to count every hit.

The browser still casts rays from the muzzle. This check does not establish
equivalence to the native collision model's short parallel pellet lines or
its separate surface-normal orientation for buildings.
