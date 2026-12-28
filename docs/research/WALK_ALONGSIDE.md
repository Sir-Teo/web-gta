# Walking alongside a character

Android 2.11.311 and the packaged web scripts each contain one `0859` instruction,
at byte 448 of `home_brains.scm` (`HMLES`). Both encode `59 08 03 00 00 02 0c 00`.
The resident in local 0 follows CJ in global 12. The selector drawn at 109 is
overwritten with 3 at 118. The branch at 351 requires 0, then checks proximity,
sight and whether CJ is out of a car. The browser test stages the instruction
with a live resident and CJ. It does not establish spontaneous branch selection.

## Android ARM64

- The handler at `0x440cac–c4` creates `CTaskComplexWalkAlongsidePed` with a 10 m
  limit. At `0x68767c–6a0` only planar distance squared **above** 100 ends the
  task. A removed target also ends it. A seated actor leaves first at `0x687344–380`.
- At `0x687434–4c4` each seek gets 50 seconds, a one-second refresh, a 0.5 m
  arrival radius and a 5 m slowdown radius. Move state 7 selects walk under
  5 m, run under 10 m and sprint from 10 m on the final leg (`0x668730–794`).
  The 3 m value written at `0x6876f0` selects route or direct travel. A fresh seek
  starts on nodes unless already inside the arrival radius. A finished leg can
  switch to direct at 3 m or less. While moving, a refresh switches to direct
  below 2 m and back to nodes above 4 m (`0x57f744–77c`, `0x57f998–fa08`,
  `0x57fc54–fd70`). A seek ending leads to a 10 ms stand and a new seek
  (`0x687560–5b4`). Starting inside the radius adds a 100 ms stand.
- `0x687a54–ab0` captures the planar leader-minus-follower vector after at least
  nine static frames with the leader under 2 m away. At `0x5b2010–2128` the
  initial contact counts, as do up to four frames without another hit. Moving
  0.25 m in three dimensions resets the count. The node seek adds the vector in
  world coordinates (`0x698708–768`). Direct movement uses the leader matrix.
  For a moving go-to leader, a walking follower behind this point aims 2 m
  ahead when the squared gap is under 2. Walk clip rates change in opposite
  directions by 0.0125 around a quarter-metre gap, bounded by 0.85 and 1.25
  (`0x687724–9fc`). Ordinary player input alone does not identify a go-to task.

## Web scope

An NPC can match another NPC or a script-directed CJ. The web code checks
active point and route orders in place of the exact simplest task and uses
a blocked character sweep for the collision record. It adjusts the WALK
clip and stride at 30 Hz, keeping pose blends, aiming and reaction clocks
on elapsed time. Speed requests last one physics step. Cancelling the task
releases the rates on both actors. If a follower ducks in response to an
event or waits for collision data, the task stays assigned and resets its
two requested rates to 1. CJ resumes normal speed immediately. A follower
waiting for collision data holds its last pose until animation updates resume.
Script-directed CJ as follower shares the seek and range rules.
His control adapter does not expose the collision
counter or paired walk clips. The existing scripted vehicle exit adapter is
unchanged.

[Unit checks](../../tests/native-walk-alongside.test.ts) exercise the boundaries,
contact offset, moving target, clip rates, and scripted player. The
[animation tests](../../tests/alongside-animation.test.ts) compare walk and
transition times on a loaded MALE01 model. They also check that the leader
regains normal speed on the first physics step of either interruption while
the follower keeps the same order. The
[Chromium test](../../tests/browser/walk-alongside.spec.ts) starts the resident
2.4 m from CJ, checks approach and renewed following after a move, and expects
the task to end when CJ leaves range. A separate staged case gives CJ a
scripted walk and checks both actors' clip rates before and after cancellation.
