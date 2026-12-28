# Player group visibility during missions

`MAKE_PLAYER_GANG_DISAPPEAR` (08F5) and `MAKE_PLAYER_GANG_REAPPEAR` (08F6) now
act on CJ's current followers. Previously the commands only updated a game flag.
The [command handlers](../../src/engine/ScmGameCommands.ts) keep that flag for
inspection and [the mission host](../../src/simulation/ScmMission.ts) performs each
operation even when the preceding command had the same value.

## Reference behavior

The supplied Android 2.11.311 ARM64 library uses slots 0 through 6 of the player's
group, skipping vacant slots and mission-created actors. The leader occupies slot 7.
The two methods share a saved byte per follower slot in `abTempNeverLeavesGroup`.

| Operation | Visibility | Collision | Group membership flag |
| --- | --- | --- | --- |
| Hide at 0x5bd3e8 | Off | Off | Save the current `neverLeavesGroup` flag, then enable it |
| Restore at 0x5bd498 | On | Enable on foot, leave unchanged in a seat | Apply the value saved for the current slot |
| Mission cleanup at 0x40e548 | Restore | Same as restore | Run before releasing mission pedestrians at 0x40e83c |

The saved byte starts at zero. Another hide overwrites it. If the slot's occupant
changes, restore reads the slot's saved value for the new occupant. While the flag
is active, the normal distance check cannot remove the follower. Death still can.
A new recruit joining after a hide remains visible until another command.

## Script coverage

The packaged Android scripts contain 84 hide and 88 restore instructions in 31
missions. The web scripts contain 79 and 83 in 26 missions. Counts agree in every
shared mission. Android missions 135–139 each add a pair. The counts include alternate
branches. For example, SWEET6 hides the gang before CLEAR_AREA and has two restore
sites. Mission 18 has three restores without a hide in that mission.

The [Chromium regression](../../tests/browser/gang-visibility.spec.ts) dispatches
the two original POOL2 instructions in isolation. It checks visibility, collider
state, both prior flag values and preservation of mission followers and bystanders.
A second scenario covers two seated recruits with different saved flags, verifies
that their seats and references remain intact and follows them back onto the street.

[Slot tests](../../tests/gang-visibility.test.ts) cover repeated commands, replacement
occupants, cleanup and a restore without an earlier hide. [Seat tests](../../tests/gang-passenger-visibility.test.ts)
cover rendering, including waiting for a door and rolling out. The browser omits hidden
seat poses, so a hidden passenger has no rendered skeleton until shown again.

The Android evidence comes from static code and script inspection. Live checks used
the web port in Chromium.
