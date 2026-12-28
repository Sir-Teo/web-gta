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

## Driving the chase vehicles

The Vortex is a plane in the PC game and uses the car body in the
browser. [DrawRadar](https://github.com/gta-reversed/gta-reversed/blob/0076f9017b4aeef7433957ac2bd8b6988e9df166/source/game_sa/Hud.cpp#L1123-L1145)
excludes it from the rotating plane ring but draws its altimeter.
The [water crossing test](../../tests/browser/vortex-hover.spec.ts)
checks the bar and its height mark while CJ pilots the hovercraft.
It also checks that the Vortex can move from open water onto Santa Maria
Beach without overriding a failed terrain check. While the craft is upright
over water, the browser checks the hull against the incoming collision
geometry. A bridge deck above the water restores the wheel support check.
The [terrain regression](../../tests/hovercraft-terrain-support.test.ts)
checks new and retired decks before and after the physics update.

The kart stalled on the steps up to the Santa Maria boardwalk at
(643.30, −1785.93). The front and rear wheels touched the slope and
the accelerator was fully pressed. The kart's front ride height was
0.284 m and its lowest collision spheres extended 0.303 m below the
body origin. Even on level ground they pressed into the road.

The [PC suspension setup](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Automobile.cpp#L597-L617)
raises low spheres on vehicles with `MF_FORCE_GRND_CLEARANCE`.
The clearance is 0.12 m for the kart and 0.25 m for other flagged
cars. The browser applies this adjustment once during body setup.
The [boardwalk regression](../../tests/browser/kart-clearance.spec.ts)
starts westbound at (690, −1799). Holding W used to stop the kart
at X 641.84. It now crests the steps and drives onto the wooden deck.

## Verification limits

The [isolated regression](../../tests/browser/script-enter-car.spec.ts)
leaves CJ on foot. It checks the two approach points and the untimed
driver task. The [mission replay](../../tests/browser/mansion5-chase.spec.ts)
uses keyboard entry into the buggy and moves it to the beach with
Madd Dogg aboard. It parks away from the two dismount positions.
The short check stops at the hovercraft chase. The full run assists
travel behind the actual playback vehicles, including the pier marker.
The script handles boarding, vehicle changes and mission progress.

Another check started block 105 directly and skipped the opening
scene. From the mansion driveway onward, a keyboard pilot used
read-only telemetry. CJ entered the BF Injection with F and waited
for Madd Dogg to board. They drove up the winding driveway and
followed the roads to the filling station at (−129, −1210) with
1,000 vehicle health. After backing away from a tree, they crossed
the grass north of it and triggered the scene together. Control
returned in the Vortex with `MAN5_G4` and recordings 700 and 701
running. This check stopped at the start of the chase.

In a separate browser run, the setup launched block 105 directly and
moved the occupied buggy to the beach with Madd Dogg aboard. From
there a keyboard pilot used read-only telemetry and waypoints from
the supplied chase recordings. CJ steered the Vortex past the moored
boats, reversed off a pier support and climbed the bank east of the
pier. The script changed vehicles. CJ's kart crossed the boardwalk
steps with 1,000 health and recovered from a wall at the final alley.
The studio scene began with 994.6 kart health. Skipping the scene
returned control with `MAN_5`, one mission passed and no script errors
or skipped commands. This verifies both chases from the staged beach
approach. The run did not test unlocking the mission through a normal
campaign.

A historical run reported MAN5_F2 soon after control returned. That
run lacks CJ's position at the failure. It does not establish why the
distance check fired. The boarding stall is a separate reproduction.

## Connected campaign after Home Coming

The hospital return after an unsuccessful Beat Down on B Dup preserved
80 passes and removed the weapons. The player rode back to the ranch,
collected 2,500 minigun rounds through the reward and save cycle and
saved again at the mansion with full armour. The driveway marker
started MANSON5 from this slot.

This time the drive, both chases and the studio scene ran together.
Playwright used normal keyboard and mouse inputs, guided by read-only
game telemetry and the supplied chase paths. There were no direct
mission starts, vehicle placements or edits to the campaign state.
Madd Dogg boarded the buggy, which reached the beach via the driveway,
coast road and filling station. The Vortex rounded the pier and
reached the vehicle switch without damage. The kart took the
boardwalk steps and hit a low wall near (997, −1249). Reversing and
turning away from the corner triggered the studio sequence with
996.19 vehicle health. The scene skip returned control near
(1181, −1159). MAN_5 increased passes and progress to 81 and respect
to 854. The game reported no skipped commands, thread failures or
subsystem faults.
