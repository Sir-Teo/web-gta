# Misappropriation

The first run started from the Prickle Pine save after Madd Dogg. I walked
to the contact, drove across the desert and climbed to a position north of
the ruins. Two sniper shots from about 73 units away brought down the
carrier. The briefcase appeared but all nine guards stood still. Their task
status was already 7 (finished).

## The weapon change

VCRASH1 offsets 6394, 6408 and 6419 issue a Micro SMG, select it and order
each nearby guard to approach the case while firing. All three instructions
run before the promise that loads the gun model settles. The movement task
was still reading the AK-47's flags. That selected the gun control task,
which ended immediately with CJ beyond the rifle's range.

The task now reads the selected weapon's row from the loaded weapon data.
The Micro SMG permits aiming with one arm while moving. The
[browser test](../../tests/browser/script-weapon-change.spec.ts) checks both
directions of the switch, including actual movement after the first one.

## Campaign replay

On the next run the same two shots sent all nine guards toward the case.
Guard 7 reached it near (-1312, 2548), picked it up and became the new
target with 200 health. The game displayed `VCR1__2`, then `VCR1__7` and
`VCR1__9` as he boarded and fled. CJ reached the second helicopter under
fire and died on takeoff. The script removes that helicopter's protection
at offset 3517. This run verified the handoff and escape.

On the successful attempt I approached from the north to about 19 metres
and shot the carrier with the sniper rifle. CJ reached the case near
(-1312, 2548) before the other agents and flew out in the helicopter.
VCRASH1 took the Prickle Pine save from 74 passes and 74 progress to
75 of each. Respect stayed at 689 and cash at $150,492. I answered call
13 at Verdant Meadows and saved inside. This first pass continued the
older rescue test described in [Madd Dogg](MADD_DOGG.md).

## Parking outside the airstrip interior

The helicopter dropped below the runway while CJ was inside the save
room. The room is close enough to keep the helicopter in simulation,
but the exterior collision surface is unloaded. A parked car fell too
and a bike stopped below the runway. The simulation now holds vehicles
outside the active area and resumes them on return. The
[parking regression](../../tests/browser/airstrip-parking.spec.ts)
covers all three vehicles. The [area test](../../tests/browser/script-area-visibility.spec.ts)
also checks vehicles in the shared area.

The connected run from the 72-pass save reached the ruins in a Jester.
CJ climbed the north ridge, approached the same carrier and fired twice
from about 20 metres. He collected the case near (-1311, 2551) and took
off with 100 health and 960.8 helicopter health. This repeated the
75-pass result after the keyboard and mouse flight and rescue.

## High Noon

Starting at the airstrip after call 13, I used the jetpack pickup to
reach the next contact. After the opening scene I ran around the fence,
took the Bandito and followed the Buffalo to the highway. Leaving the
road above the bridge on one attempt let Pulaski get away.

The script sets the Buffalo's health to 2,250 and disables its fuel
tank weak point. It keeps the car protected for 26 seconds after control
returns (VCR2 offsets 1809–1951). On the successful run I left the
buggy near (-477, 2057) and fired the rocket launcher toward the bend.
The car's health went from 2,250 to 1,150 to 50 and then zero. Pulaski
survived the wreck on foot with his full 500 health. Four sniper hits
started the closing scene. The script only orders him to attack on foot
inside a 20-unit box around CJ (offsets 2695–2771).

VCRASH2 registered pass 76 and progress 76 with $150,492 and 689
mission respect. I drove the replacement Buffalo back to Verdant
Meadows and answered call 49. The save reloaded with the Caligula's
contact available for Saint Mark's Bistro. The connected run from before Freefall
repeated the chase and the on-foot fight, again reaching 76 passes,
76 progress and zero wanted stars. Neither run reported a skipped
command, abandoned script or subsystem fault.
