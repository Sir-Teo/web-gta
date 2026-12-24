# Ice Cold Killa

## Full chase, 23 December 2026

The browser runs PC block 61. The supplied modified Android 2.11.311
package has the same escape sequence in mainv1.scm. Offsets below are
absolute byte positions in the respective scripts. The Android check
was static. All recorded play was in the browser.

| Action | PC | Android |
| --- | ---: | ---: |
| Load the two scenes | 1619014, 1624467 | 1677875, 1683312 |
| Create the Broadway (575) | 1620412 | 1679273 |
| Substitute the Pizzaboy (448) if the original car was destroyed | 1627040 | 1685881 |
| Give Jizzy 300 health and the Micro SMG | 1625231, 1627845 | 1684076, 1686682 |
| Issue the escape command directly | 1628064, 1628118 | 1686905, 1686959 |
| Check for fire, leave immediately and flee | 1628362, 1628391, 1628398 | 1687203, 1687232, 1687239 |
| Report destruction of the phone | 1628511 | 1687352 |
| Create the phone and prompt CJ | 1629804, 1629829 | 1688645, 1688670 |
| Confirm collection | 1630002 | 1688843 |
| Award $12,000, 30 mission respect and SYND_4 | 1631093, 1631106, 1631119 | 1689934, 1689947, 1689960 |

### The same command has two different starting states

The browser used to get a driver out of a moving car for
`TASK_FLEE_CHAR_ANY_MEANS`. It also discarded the script's firing flag,
burst length, recovery and vehicle distance. The
[PC task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFleeAnyMeans.cpp#L70-L179)
checks whether the actor is in a vehicle. The ARM64 instructions at
`0x65D67C` and `0x65D688` read the vehicle and in-vehicle flag. Drivers
and passengers keep their seats. This branch starts cruise at 40 with
style 3. A preceding exit changes the decision. The ordinary SYND4
chase has its own speed changes.

The [matching PC drive](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3794-L3813)
uses vehicle identity. The [simple task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3085-L3103)
checks seat loss. A later order from another occupant can replace the
autopilot while the first actor stays in the same sequence step. The
browser previously restarted the old flight and cancelled the newer
command. Removing the threat releases the flight even with the actor
still seated. Native control checks for a null reference at `0x65D784`
and asks the child to abort at leisure at `0x65D974`.

Both scripts use the command seven times across their main program and
mission blocks. SYND4 uses three seconds of firing, one second of recovery
and a 10 m threshold for threatening another vehicle's occupants. The
three armed SYN2 calls use three seconds, five seconds and 50 m. The
fourth SYN2 call disables firing. The
[secondary gun task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFleeShooting.cpp#L63-L92)
requires a weapon with the aim-with-arm flag. A browser test checks
movement, actual ammunition consumption and recovery together.

### Finding another car on foot · 24 December 2026

The browser could warn a driver during a scripted escape, yet only an
ambient pedestrian could approach the car. A mission actor kept running.
Replays of PC commands 1628064 and 1579684 reproduced this with a parked
Landstalker ahead. The seven PC commands match the seven Android commands
byte for byte after adjusting the local actor slot by eight where present.

The [matching PC task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskFlee.cpp#L749-L895)
uses only the closest vehicle in the cached scan. It must be ahead of
the actor, who must be farther from the threat than the script specifies.
The [other PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFleeAnyMeans.cpp#L161-L214)
omits the eligibility check before notifying occupants. In the supplied
ARM64 library, control starts at `0x65D750`. The scan at `0x65D790`,
distance and facing branches at `0x65D830` and `0x65D890`, and the call
to `IsVehicleStealable` at `0x65D89C` support the matching implementation.

The browser checks eligibility before warning anyone. An attacking actor
aims toward the chosen car and approaches its original position. SYN2's
non-shooting variant can start entry directly once the vehicle is slow
enough. The script runner owns boarding so the actor retains the original
handle and sequence step. The [PC entry timer](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L2041-L2056)
and ARM64 instruction at `0x6394D8` allow 10,000 ms. On timeout or loss
of the car, the actor resumes flight.

### Driving a replacement vehicle

A successful [theft](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexStealCar.cpp#L73-L104)
sets up a [normal cruise](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCarAccessories.cpp#L3150-L3157)
at 10. The [escape drive](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.h#L706-L719)
then uses speed 40 with style 2 to avoid traffic. The
[second PC source](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexCarDriveMission.h#L33-L41)
agrees. The APK constructs the task with speed 40 at `0x639240`,
mission 1 at `0x639244` and style 2 from the pair at `0x23DB40`.
Its type inherits the ordinary drive loop at `0x63DE1C`. No timed
change to style 3 was found. The earlier description of a short
intermediate drive was incorrect.

The [drive destructor](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L3714-L3727)
restores the prior mission, style and speed. The browser checks set
style 1 on the staged car, observe style 2 and traffic scans during
escape, then clear the task and check cruise 10 with style 1.

### Running without shooting

The [non-shooting choice](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFleeAnyMeans.cpp#L83-L89)
passes a sprint and a random heading to
[WanderFlee](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskFlee.cpp#L27-L39).
Android selects one of eight directions at `0x65D6E4`, passes move
state 7 and constructs the task at `0x65D6F0`. The browser follows
pedestrian links with that initial direction. The armed child's safe
radius and timer no longer end this branch. The vehicle selection
distance still applies. Clearing either type of flight stops its
movement and any active burst.

### Completing an armed escape on foot

The [armed task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskFlee.cpp#L676-L681)
starts SmartFleeEntity. The APK makes that call at `0x65D000`. The
[PC distance test](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskFlee.cpp#L436-L471)
and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexSmartFleePoint.cpp#L146-L166)
both require the runner to clear the radius around **two** positions,
the last accepted threat position and the runner's own starting point.
The APK compares squared 3D distances at `0x65C418` and `0x65C440`.
A distant threat alone used to end the browser's escape immediately.

The sources disagree about when a moving threat changes the route.
[gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexSmartFleeEntity.cpp#L106-L119)
restarts the check every second and accepts equality. The
[matching PC implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskFlee.cpp#L606-L632)
and the APK at `0x65CBA0` skip the timer reset while displacement
is at most one metre. The browser follows that branch. Once due, the
check can succeed on the next frame. It restarts both timers and can
alert nearby witnesses. This also applies to ambient tracked flight.

When the armed child ends, [the parent finishes](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskFlee.cpp#L781-L790).
The browser test shortens the timer to 1.2 seconds to check that the
sequence advances to an explicit standstill. The original scripts use
much longer timers. The test isolates task completion from mission timing.

### Approaching and boarding

The approach uses the collision model radius plus 0.35 m, passed at
`0x65D4A0` to the constructor call at `0x65D4B4`. The
[PC movement task](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskGoTo.cpp#L719-L731)
keeps that radius even when the car moves.

A driver can start getting out after the warning. In one trace the
actor reached the vehicle about one second later while the driver was
still exiting. The browser abandoned the attempt. Both
[matching PC code](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Task/TaskCar.cpp#L622-L642)
and [gta-reversed](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexEnterCar.cpp#L166-L175)
wait for a busy door. Android checks the door at `0x635A08` and
rechecks it in the wait task at `0x645DA0`. The browser now waits for
the voluntary exit to release the door within the same ten-second
deadline. It transfers the departing driver's identity to the pedestrian
before removing the old traffic controller. A door left fully open skips
the opening animation. [Traffic tests](../../tests/browser/traffic-driver-reactions.spec.ts)
separate voluntary exits from forced pullouts.

The [street tests](../../tests/browser/driver-selection.spec.ts) check
both original commands, a protected car, a lost car, a stopped civilian
and the entry deadline. These are staged encounters. A mission pass alone
does not establish that the actor selected a replacement vehicle.

### A rider could be killed by the bike they just left

With the bike's mount clip loaded, the exit point was close enough to
overlap the scooter. In a full replay the actor had 300 health while
leaving and zero 33 ms later. The damage record identified a vehicle
impact (50). The mission still awarded a pass. Two isolated runs also
lost health on the first step away from a moving Pizzaboy.

The [PC jump-out task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskSimpleCarJumpOut.cpp#L173-L182)
ignores the departing vehicle. [CPhysical](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Physical.cpp#L3961-L3970)
releases it on separation. Scripted moving-bike exits now share the
existing bike crash check. This excludes that bike from contact damage
and character movement only while its bounds overlap the rider. Other
traffic stays active. The short browser check loads the real clip,
leaves at 18 m/s and checks health, the new order and cleared exclusion
after separation.

### Scope and remaining gaps

The [full test](../../tests/browser/synd4-escape.spec.ts) launches the
mission with city access. It assists CJ's travel and pistol aim, enters
through PDOMES, leaves through PDOMES2 and plays both scenes. The scooter
variant destroys the parked Broadway before entering the club. Both
variants require an armed survivor on foot, the phone drop and collection,
restored control, the pass key, progress, money and respect. Destruction
of the getaway with Jizzy still aboard can produce SYN4_32, an intended
failure branch. The tests leave that condition intact.

The [short checks](../../tests/browser/script-flee-any-means.spec.ts)
cover the driver, the exit order and the moving bike. The
[unit tests](../../tests/scripted-flee.test.ts) cover both timings, the
distance boundary, the firing flag and all eight starting headings.
The pedestrian link selector is an approximation. Exact paths, moving
occupied traffic, long-gun approaches and the native delay when a child
defers a request to abort remain unverified. The tests do not establish ordinary campaign entry,
unaided difficulty, exact ejection motion or live Android timing.

## Earlier skylight check

October 22, 2026. Mission 61, `SYND4` (Ice Cold Killa), uses GXT table `SYN4`.

`tests/browser/synd4-skylight.spec.ts` launches the actual mission, supplies CJ's rooftop movement and the
cutscene skip button, and enters the club through the exterior `PDOMES` ENEX. It checks the real area-3
transition and entrance stack, then moves CJ from the loaded balcony to the lower club objective. After the
club cutscene, `SYN4_05` is displayed and CJ remains grounded at height 905.3 in area 3. The mission stays active,
with no skipped commands, interpreter give-ups or page errors. The controlled opening check passes.

Earlier player-only sweeps teleported directly to the mission's interior locate coordinates at heights 921
and 905 while the world remained in area 0. CJ fell and the mission reported failure. Those probes bypassed
the required entrance transition; they do not establish an interior-streaming failure. No product change was
needed to pass the controlled skylight check.

The diagnostic sweep now routes nearby interior destinations through enabled ENEX links, respects script
control and active transitions, and calculates 3D box centers from the correct two corners. Four unit tests
cover literal operands, variable-coordinate rejection, box layouts and entrance selection. The corrected
90-second player-only probe reaches 51.9% of the mission block and the post-cutscene stage without ending,
skips, give-ups or page errors. It later waits at relative offset 5263; an NPC also falls and drowns during the
probe. This remains an incomplete heuristic run, not proof that the chase or full mission works.

The prior October 11 mission table and saved ZERO2 sweep remain intact. Ignored diagnostic outputs are
`artifacts/synd4-skylight-browser.log`, `artifacts/synd4-routed-probe.log` and
`artifacts/port/synd4-routed-player-only-90s.json`.

## Connected replay

Use the [Snail Trail checkpoint](SNAIL_TRAIL.md#connected-replay) and the
[campaign helpers](COUNTRYSIDE_RETURN.md#reproducing-the-connected-save).

```sh
SWEEP_ICE_FROM="$(countryside_slot trail trail)" replay_countryside ice synd4-escape
```

After Snail Trail the garage requires syndicate stage 6 and C.R.A.S.H.
stage 2. The contact works from 20:00 until 05:59. During the day MAIN
prints MTIME1. The [replay](../../tests/browser/synd4-escape.spec.ts)
uses the Doherty disc to advance six hours at a time during daylight.

| Operation | PC byte | Android byte |
| --- | ---: | ---: |
| Check stages | 68879, 68886 | 76090, 76097 |
| Check the clock | 68912, 68919 | 76123, 76130 |
| Launch SYND4 or print the daytime message | 68965, 68976 | 76176, 76187 |
| Give CJ the silenced pistol with 200 rounds | 1620793 | 1679654 |
| Advance syndicate stage to 7 | 1631067 | 1689908 |
| Move the syndicate marker to Pier 69 | 1631139 | 1689980 |
| Check the player and launch SYN5 at the pier | 69189, 69231 | 76400, 76442 |

At 18:35 the contact showed MTIME1 and left the pass count at 47.
After another disc save the clock read 00:36. Returning to the same
marker then started SYND4. The replay uses the game's clock, the
original Broadway and the pistol issued by the mission. It skips the
opening scenes and assists CJ with travel and aim.

Jizzy got out of the burning Broadway and fired while escaping. CJ
collected the dropped phone and finished the call. The save restored
48 passes, 46 progress points, 314 mission respect, $59,492 and 32 rifle
rounds. The syndicate marker moved from Doherty to (−1717.05, 1280.91,
6.23). Approaching it after reload started SYN5. The [connected replay](PIER_69.md)
continues through the Speeder escape, helipad and Woozie call.
