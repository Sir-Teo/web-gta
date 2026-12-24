# Cop Wheels

HEIST4 is block 99. Its opening scene is named HEIST5A. The comparison
uses the project's PC script, gta-reversed at `7beed6d04d` and static
inspection of the supplied Android 2.11.311 build. The timings below
are browser measurements.

## Two ways the delivery could stall

The Packer could stay at its starting point until the mission's offscreen
stuck check moved it. The truck spawns away from the player, at a specified
height. Disabling collision loading suppressed streaming requests but left
the truck waiting for collision. The road simulation would never start.

The arm64 dispatch for car command `0587` at `0x429e04` and character
command `0588` at `0x42a3cc` shares the update at `0x42a420`.
The disable branch at `0x42b02c` clears the static wait. Enabling loads
on a mission thread sets the wait. Compare
`Scripts/Commands/CharacterCommands.cpp`, functions
`DoSetPedIsWaitingForCollision` and `SetLoadCollisionForCharFlag`.
The browser keeps two separate safeguards. A low-Z spawn still needs a
floor height. Pedestrians beyond the streamed area suspend walking until
there is ground under them.

Once the truck moved, CJ could still get trapped on the second motorcycle.
The script attaches the bike to the deck, freezes it and gives control
back after a camera sequence. Both sides can be blocked by the truck and
other cargo. The browser read zero speed from the position-driven bike, so
CJ tried to step off instead of jumping.

`Entity/Physical.cpp` lines 2311–2314 use the carrier's velocity at the
attachment point and its angular velocity. `Entity/Vehicle/Vehicle.cpp`
line 1041 permits a solo rider to jump when squared horizontal speed is
at least 0.07 in native units, about 13.23 m/s. The browser now updates
that motion with the attached pose, uses it for script queries and
dismounts, and clears it on detach. On a slower stretch CJ can still wait
for the speed to change.

## Script positions

Offsets are decimal byte positions. The Packer is local 244 on PC and 252
on Android. It must travel around the route while CJ collects four police
motorcycles. Each bike must enter the indicated part of the deck faster
than the truck with a speed difference strictly below 10.

| Operation | PC | Android |
| --- | ---: | ---: |
| Create the Packer | 2348008 | 2399790 |
| Disable its collision loading | 2348273 | 2400055 |
| Start the first road leg | 2349549 | 2401331 |
| Check the angled loading area | 2352846 | 2404633 |
| Test both speed limits | 2352917, 2352946 | 2404704, 2404733 |
| Attach, then freeze | 2352961, 2352997 | 2404748, 2404784 |
| Start the drop-off | 2354572 | 2406359 |
| Award 20 mission respect | 2359796 | 2411583 |
| Register HEIST_4 and advance progress | 2359809, 2359820 | 2411596, 2411607 |

## Checks

The [collision tests](../../tests/browser/script-request-collision.spec.ts)
read the script condition in the same instruction sequence that changes
each flag. A [remote driving test](../../tests/browser/script-remote-carrier.spec.ts)
checks that the truck advances along a road without a waypoint jump. An
[attachment test](../../tests/browser/script-car-attach.spec.ts) checks
an offset load on a turning carrier, through freeze, release and detach.

The [mission test](../../tests/browser/heist4-carrier.spec.ts) unlocks the
city, launches the block directly, moves CJ near each bike and places the
ridden bike 11 metres behind the moving truck. It aligns with one rail,
sets initial speed to the truck's speed plus 8 and uses W for throttle.
Both loading areas are ahead of that starting point. The test uses F to
board and dismount. It checks that four distinct bikes were ridden and
attached, the truck moved, control returned and the mission count,
progress, story variable and mission respect changed as expected.

An earlier trial coasting between the rails stalled near the back of the
truck. Aligning with a rail and using throttle succeeded. That comparison
changed both inputs, so it does not isolate either as the cause. The
assisted route leaves ordinary city travel, police pursuits, steering
onto the deck and campaign entry unverified.

## The title after the cutscene

The old neighborhood can appear briefly at the award. In the PC
reference, `CHud::DrawAfterFade` suspends area titles during widescreen
and `CHud::SetZoneName` only accepts automatic changes after the previous
title fades. An extra replay kept watching and confirmed the drop-off
title became Whitewood Estates, matching WWE in `zones/info.zon`.
