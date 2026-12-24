# Dam and Blast and Key to Her Heart

The browser runs the PC script. The comparison below uses byte offsets in the
packaged PC `main.scm` and the supplied Android 2.11.311 `mainv1.scm`.
The numbered blocks are 98 (HEIST2) and 97 (HEIST3). The scene names are
HEIST4A and HEIST2A respectively. The Android checks are static. All timings
below come from the browser.

## Leaving the Nevada

An early exit press let CJ leave the aircraft while the door lock was 4.
Waiting for the actual jump prompt exposed a separate problem. The browser
removed him from the plane in one step. The script registered the jump, then
waited for him to be in the aircraft at the marker. When the empty aircraft
crashed the mission failed.

| Script operation | PC | Android |
| --- | ---: | ---: |
| Lock the player inside | 2329956 | 2381714 |
| Check whether CJ is sitting or the jump flag is set | 2330169 | 2381927 |
| Require the vehicle in the smaller checkpoint box | 2330303 | 2382061 |
| Unlock for the jump | 2330365 | 2382123 |
| Set the jump flag after the sitting task ends | 2331929 | 2383699 |
| Start recording 805 | 2330606 | 2382364 |
| Register HEIST_2 | 2346044 | 2397826 |
| Unlock during cleanup | 2346510 | 2398292 |

The PC [character commands](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/CharacterCommands.cpp#L2154)
distinguish a driving task from vehicle occupancy. The
[jump task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleCarJumpOut.cpp#L149)
sets the ped out only after the animation passes 150 ms for planes or 70 ms
for helicopters. The browser uses simulation time for these thresholds.
It ends the sitting state immediately and keeps the old seat until release.
This models the task transition. It does not reproduce the door animation.

Lock 4 now discards a player exit request, including a queued request to
leave after slowing down. A scripted removal can still take the player out.
Cleanup in both scripts can unlock a car after deleting it. Unlocking an
absent vehicle now has no effect. A pending vehicle still holds the opcode
and other lock writes still require a vehicle.

## Casino lighting

Both missions select the street and then record the casino door at
2016.422, 1017.102. See 2327531 and 2304291 on PC or 2379285 and 2356070 on
Android. The scene restored daylight correctly. The door handler then
reapplied the casino's extra colour, giving sky RGB (1, 1, 1) and a far
clip of 400 even at the jump cue. The browser now retains the door history
and applies its lighting only when the visible area matches. Ordinary door
transfers still use [TransitionFinished](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/EntryExit.cpp#L461).
The PC handler for the history command is unreversed. The visible-area check
is a browser correction based on the two scripts and a reproduced lighting leak.

## The second tail and the porch

The alert meter rises when CJ follows too close. The first proximity check
is at 2309991 on PC and 2361770 on Android. Style 5 at PC route commands
2307536 and 2319896 becomes style 1 at Android 2359315 and 2371662.
The existing [route overrides](../../src/engine/androidMissionOrders.ts)
already account for this difference. The earlier close-follow failure
does not justify lowering the detection threshold.

The final approach uses two untimed walks at PC 2321350 and 2321373,
Android 2373116 and 2373139. The script waits for task 1560 to finish.
The actor repeatedly caught the last 24.4 cm step, about 59 cm from her goal.
The wait was 50.43 seconds in the first complete run and 2.53 seconds in
the repeat. These are single observations from polling the same sequence.

The [movement retry](../../src/simulation/characterMovement.ts) checks
the fixed step surface at the controller's minimum tread width. It sweeps
up for headroom, then tries the original stride with the same obstacles and
requires grounded forward travel. The temporary pose is restored before
integration. The 50 cm arrival radius and the mission's wait are unchanged.

## What the replays cover

- [Dam and Blast](../../tests/browser/heist2-dam.spec.ts) sets city access
  and flying skill, moves CJ to the runway and into the plane, and stages
  the flight approach. It presses exit early and again at the cue, waits
  for playback and freefall, and opens the chute with keyboard input. It
  moves CJ to shore, the pickup, the entrance, each generator and the exit.
  Five separate button presses start the plant sequences. The escape and
  final dive run under script control.
- [Key to Her Heart](../../tests/browser/heist3-tail.spec.ts) gives CJ an M4,
  follows behind the target by moving CJ on foot along her previous positions,
  and assists travel, equipment collection and the encounter. The target
  follows her own routes. Both routes reached their last point with zero
  sampled alert in the repeat. The test also checks the contact flag.
- Both launch the mission directly, check restored control, the pass key,
  mission and progress counters, story counter and runtime faults. Ordinary
  campaign entry, unaided flying and landing, pursuit difficulty, combat
  balance and live Android timing remain unverified.
