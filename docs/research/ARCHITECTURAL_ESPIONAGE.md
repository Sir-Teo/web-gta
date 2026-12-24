# Architectural Espionage

CJ could start block 96 with a camera and wait indefinitely outside
the casino. The planning office stayed locked. The photographer never
needed to drop a camera, so local 154 stayed zero. The script still
tests that reference before it checks CJ's inventory.

## Pickup reports

In gta-reversed `7beed6d04d`, `CPickups::Init` clears 20 reports
and `IsPickUpPickedUp` (0x454B40) searches them all. A match clears
that slot to zero. The supplied Android 2.11.311 arm64 library does
the same at 0x402CB8 and 0x405324. The previous web implementation
rejected zero before searching. [ScmPickups](../../src/engine/ScmPickups.ts)
now searches the same 20 entries, including zeros.

An empty slot matches zero without creating a pickup. When all 20 slots
contain real reports, querying zero fails until a report is consumed.
The [unit test](../../tests/scm-pickup-commands.test.ts) checks both
states, wraparound and repeated queries. The mission still requires
weapon 43. A player without one can collect the photographer's camera.

| Instruction | PC script byte | Android script byte |
| --- | ---: | ---: |
| Load HEIST1A | 2279859 | 2331636 |
| Create the camera with 20 shots | 2284769 | 2336526 |
| Check pickup 154 on PC or 162 on Android | 2284865 | 2336622 |
| Check for weapon 43 | 2284881 | 2336638 |
| Unlock PAPER | 2284973 | 2336730 |
| Choose HEQ4 or HEX2 after the second question | 2288065 | 2339826 |
| Set upper air conditioner health to 450 | 2289411 | 2341181 |
| Check damage to that unit | 2294643 | 2346413 |
| Check photograph of the plans after evacuation | 2297912 | 2349682 |
| Reach the street outside the office | 2301062 | 2352836 |
| Reach the handoff | 2301445 | 2353219 |
| Award 10 respect | 2303412 | 2355191 |
| Register HEIST_1 | 2303416 | 2355195 |
| Close PAPER | 2303449 | 2355228 |

## Browser checks

The [short test](../../tests/browser/heist1-plans.spec.ts) skips the
opening scene, leaves CJ outside and requires an enabled entrance with
36 shots and a zero pickup handle. The two full recordings played the
50-second scene. One started with a camera and answered yes twice.
The other collected the camera and answered yes, no, yes. Both destroyed
the air conditioner, took one photograph, escaped and completed the
handoff. The story, progress and mission counters increased by one,
respect increased by ten, the wanted level cleared and control returned.

Placing CJ at the centre of the narrow interior marker caused a false
stall. Collision resolution pushed him outside its bounds. Walking
from the lobby with W activated the existing exit. The entrance geometry
and collision rules are unchanged.

The [replay commands](../port/README.md#replay-architectural-espionage)
launch the mission directly, unlock the city, supply weapons and assist
travel, facing and gun aim. The clerk, shutter and lobby exit use browser
input. These checks leave normal campaign entry, unassisted combat and
travel, the other air conditioner and live Android behavior unverified.
