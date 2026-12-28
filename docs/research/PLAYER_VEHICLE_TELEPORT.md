# Player position during an occupied-vehicle teleport

ZERO4's original return executes SET_CHAR_COORDINATES on CJ while he remains
in its frozen BMX, then deletes that bicycle before another physics step.
The host moved the vehicle immediately but left `sim.player.position` at the
old arena until the later vehicle update. Deletion used that stale player
position for the exit, so CJ stayed in the arena and fell after its script
changed to area zero. The original result still registered ZERO_4 and paid
$7,000; those result fields alone therefore did not establish a usable return.

The initial full-route trace and black screenshot are preserved as
`artifacts/zero4-route-before-player-teleport.json` and `.png`. The focused
before-fix trace is `artifacts/script-player-vehicle-teleport-before.json`:
vehicle body X is -2244.668945, while both seated and just-exited player X
remain 2499.999756. No physics step intervenes between those observations.

The occupied branch of `teleportPlayer` in main.ts now updates the player's
current and previous position with the moved body immediately. A kinematic
body's next translation is updated too. The command's existing vehicle-base
offset, zero speeds and streaming request remain in use. This makes later
commands in the same script step see the destination, including vehicle
deletion and the scene-window selector.

The reference is CRunningScript::SetCharCoordinates in
`source/game_sa/Scripts/RunningScript.cpp` at revision
4281f82d8af83e14935ac84a69dfd1ceebb9f256, together with the actual ZERO4 return
at SCM offsets 1910762/1910819 and bicycle deletion at 1910883. This is a host
synchronization correction, not a new native-physics capture.

`tests/browser/script-player-vehicle-teleport.spec.ts` recreates the frozen-BMX
teleport and deletion in one browser evaluation. Immediate seated and exited
positions must retain the destination. Its return check also waits for terrain
installation, actual destination ground collision and a grounded player.
Other vehicle families share the occupied branch; this focused case does not
separately establish every family or passenger-seat pose.

All 5,190 unit tests pass (51 skipped) and the build passes after the correction.
The stricter focused browser check passes in 17.5 seconds, with the final player
at native (-2244.668945, 132.188248, 35.344850) on foot and all terrain holds and
pending installations clear. The existing house/street transfer passes in the
same run. No skipped commands, give-ups or page errors occur in the focused
check. Full ZERO4 route/result/return evidence is recorded separately in
[the mission validation](ZERO4_VALIDATION.md).

## Black Project and consecutive terrain loads

Mission 81 puts CJ in a Camper, moves him to (36.09, 1921.04, 18.93) and
requests a scene at (106.90, **−1923.21**, 18.35) before the next wait. The
signed Y matches in the web and Android scripts at mission offset +1708.
In Android 2.11.311 ARM64, `03CB` passes the three coordinates through at
`0x41eb7c`. Streaming also loads collision around the player at `0x3aebec`.

The two windows installed during one hold in Chromium. A seated CJ already
reported grounded, so the second check expected wheel contact before physics
had resumed. The Camper's base offset put its origin at Z 19.77517. All four
wheel rays started 2.82 m above the floor at Z 16.6406 and reached only 1.08 m.
Both installs now check the scripted pose for hull obstruction. The ordinary
wheel test resumes after the hold. The [mission replay](../../tests/browser/black-project.spec.ts)
checks that the briefing needs no terrain support override.

## Which move owns the ground lookup

A script Z at or below −100 requests the ground. While collision loads the
temporary height is 20, which a later command can also specify explicitly.
The [placement tests](../../tests/browser/script-player-vehicle-teleport.spec.ts)
cover replacing that lookup at identical coordinates and boarding another
vehicle. A seated lookup stays with the vehicle moved by the command. A
pending on-foot lookup cannot change a vehicle's height.

The order of clearance depends on the seat. Android `SetCharCoordinates`
at `0x41605c` moves the vehicle first and clears traffic intersecting its
hull. On foot, `0x4160d8` calls clearance before moving the ped. The search
uses the destination, while the exact collision test at `0x423880` uses
the ped's current pose. The [clearance test](../../tests/browser/cheat-clear-space.spec.ts)
runs Black Project's `00A1` at web offset 2005928 and checks which parked
vehicles survive both moves, including one protected by a mission driver.

## Wheel contact after relocation

During a normal jump the tyres can use their last road surface for up to
four native time units. Applying that rule to a teleport left a car with
four active tyre responses on the first airborne step. In a Chromium check
with the accelerator held, a Greenwood moved 10 m up still had 3.167 units
on every timer at 60 Hz. No tyre impulse occurred in that sample.

Android ARM64 `CAutomobile::Teleport` calls `ResetSuspension` at
`0x6ad318`. The quad uses that routine through `0x6d1094`. The motorcycle
performs equivalent writes at `0x6ba2c4`. These clear the current suspension
contacts, wheel angles and slip states. Wheel speeds, previous compression
and transmission history survive. The browser resets both visual angle
samples so interpolation cannot bring the old wheel pose back.

The [car](../../tests/browser/script-player-vehicle-teleport.spec.ts) and
[motorcycle and quad](../../tests/browser/bike-cornering.spec.ts) tests
check the script commands with rolling vehicles. The [force tests](../../tests/native-vehicle-forces.test.ts)
compare the first step after relocation with ordinary airborne contact
retention and verify that traction can return on the next real hit.

Holding both pedals can trigger the burnout turn before the wheel contact
test. With the road cache empty, that turn needs the transformed end of
the rear-left suspension line. The raycast controller supplies the point
separately so it can apply the turn without inventing a tyre contact.
