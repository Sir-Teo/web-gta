# Cut Throat Business

## Beach handoff

In block 105 the player, Madd Dogg and OG Loc each have a scripted
boarding task. The script waits for Loc to get into his Vortex. His
task has a timeout of −2, so it cannot count on a timed warp. In the
browser he could walk against the hull and never get in. The script
then stayed in its boarding loop at offset 4232 with controls disabled.

The game already used the final root key of the get-in animation for
a loaded vehicle. An NPC could be the first to approach a vehicle whose
animation group had never been requested. In this case the fallback
put the approach point inside the hull. The [NPC task](../../src/simulation/WorldPedestrians.ts)
now requests the [vehicle animations](../../src/main.ts) when it starts.
The existing door calculation picks up the clip once it loads. This
does not change seat selection, entry deadlines or the chase limits.

The supplied PC and Android vortex.ifp packages both contain 15,216
bytes before archive padding. Their SHA-256 digests agree. In both,
CAR_jumpin_LHS has 11 root keys. The final translation is
(0.9375, 0.458008, −0.439453). Combined with the handling seat offset
of 0.65, the local driver's approach X moves from −0.65 to −1.5875.

The reference is gta-reversed `7beed6d04d`,
`CVehicleAnimGroup::ComputeAnimDoorOffsets` at 0x6E3D10. The supplied
Android 2.11.311 arm64 build calls the same calculation at 0x6EA79C
from `CCarEnterExit::GetPositionToOpenCarDoor` at 0x64CFF0. The Android
comparison uses the modified package and is static.

## Script checks

Offsets are decimal bytes in the PC main.scm and Android mainv1.scm.

| Instruction | PC | Android |
| --- | ---: | ---: |
| Send Loc to the hovercraft | 2537156 | 2588963 |
| Start recordings 700 and 701 | 2538199, 2538207 | 2590010, 2590018 |
| Lose Loc at 240 metres | 2538792 | 2590607 |
| Test the pier arrival box | 2538841 | 2590656 |
| Move Loc to the pier on recording 702 | 2539581 | 2591396 |
| Start the getaway kart on recording 703 | 2540223 | 2592038 |
| Order CJ into his kart | 2540247 | 2592062 |
| Start recordings 704 and 705 | 2540823, 2540871 | 2592638, 2592686 |
| Lose Loc at 130 metres | 2541113 | 2592928 |
| Pause Loc near the studio | 2544299 | 2596110 |
| Register MAN_5 | 2545876 | 2597687 |
| Award 50 respect | 2546056 | 2597867 |

## Recorded pass

The full replay finished BHILL5A (75 seconds) and BHILL5B (63 seconds)
without a skip. The script advanced the story, mission count and progress
by one each, awarded 50 respect and returned control with MAN_5.
See the [replay commands](../port/README.md#replay-cut-throat-business).

## Verification limits

The [isolated regression](../../tests/browser/script-enter-car.spec.ts)
leaves CJ on foot. It checks the two approach points and the untimed
driver task. The [mission replay](../../tests/browser/mansion5-chase.spec.ts)
uses keyboard entry into the buggy and moves it to the beach with
Madd Dogg aboard. It parks away from the two dismount positions.
The short check stops at the hovercraft chase. The full run assists
travel behind the actual playback vehicles, including the pier marker.
The script handles boarding, vehicle changes and mission progress.

A historical run reported MAN5_F2 soon after control returned. That
run lacks CJ's position at the failure. It does not establish why the
distance check fired. The boarding stall is a separate reproduction.
A manual chase and a start through normal campaign progression remain
to be tested.
