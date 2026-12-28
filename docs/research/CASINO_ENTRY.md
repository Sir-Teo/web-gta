# Breaking the Bank at Caligula's

Five assisted browser replays completed block 101. The last two used
the final door and pathfinding changes. The game registered
HEIST_9, granted $100,000 and 100 respect, advanced the story and
mission counters, cleared the wanted level and returned player control.

An older replay reached area 1 at 44.3 seconds. Its wait at relative offset
2618 belongs to a loop that covers multiple objectives. That wait and
the last cue alone cannot identify a broken door.

| Instruction | PC byte | Android 2.11.311 byte |
| --- | ---: | ---: |
| Give the croupier disguise in slot 17 | 2381599 | 2433417 |
| Rebuild the player model | 2381667 | 2433485 |
| Record the Four Dragons door | 2381731 | 2433549 |
| Mark the casino entrance | 2381966 | 2433784 |
| Check the player near the interior entrance | 2384570 | 2436388 |
| Check the croupier texture | 2384842 | 2436660 |
| Place the next marker | 2385420 | 2437238 |
| Announce the four-minute objective | 2385928 | 2437746 |
| Check arrival at the staff door | 2386515 | 2438333 |
| Swipe the staff card | 2387816 | 2439608 |
| Detect the vent projectile | 2389706 | 2441498 |
| Move on to the second reader | 2391730 | 2443490 |
| Swipe the second card | 2392880 | 2444635 |
| Rotate the hall door | 2392981 | 2444736 |
| Spawn the forklift | 2393119 | 2444874 |
| Read fork travel | 2393978 | 2445733 |
| Show the roller door control | 2394053 | 2445808 |
| Check door height against 1002.8 | 2394350 | 2446175 |
| Start the escort | 2399376 | 2451157 |
| Send the crew to the top of the stairs | 2401916 | 2453697 |
| Send the crew to the vault landing | 2401939 | 2453720 |
| Require two crew members downstairs | 2403065 | 2454850 |
| Test arrival at the lower landing | 2404774 | 2456559 |
| Enter the generator objective with charges | 2404020 | 2455805 |
| Check all four generator explosion types | 2406075–2406177 | 2457860–2457962 |
| Register the player inside the vault | 2409153 | 2460938 |
| Test the five vault and three stair guards | 2425360–2425406 | 2477139–2477185 |
| Move the corridor obstacle | 2410800 | 2462585 |
| Start the return to the van | 2412726 | 2464511 |
| Route crew to the end of the upper hall | 2414068 | 2465853 |
| Route crew to the van | 2414091 | 2465876 |
| Position the first crew member beside the van | 2414787 | 2466572 |
| Ask CJ to take the elevator | 2417163 | 2468928 |
| Enable JUMP1 | 2418249 | 2470014 |
| Start removing the goggles | 2418291 | 2470056 |
| Turn off night vision | 2418298 | 2470063 |
| Place CJ upstairs | 2418823 | 2470588 |
| Create the roof parachute | 2419162 | 2470927 |
| Check for CJ on the roof | 2419490 | 2471255 |
| Check for collection of the parachute | 2421535 | 2473304 |
| Start the final escape | 2421599 | 2473368 |
| Check the airstrip marker | 2422395 | 2474174 |
| Register HEIST_9 | 2426018 | 2477797 |
| Add $100,000 to the player score | 2426050 | 2477829 |
| Award 100 mission respect | 2426060 | 2477839 |
| Clear the wanted level | 2426068 | 2477847 |

The [entry test](../../tests/browser/heist9-entry.spec.ts) unlocks the
city, skips the opening and stages CJ on the exterior MAFCAS trigger
after the first exchange. The game loads the interior, moves the player
to its entrance and starts the timer. The test checks the new marker,
all three guards' areas, the alarm state and the rendered disguise. It
also checks for solid floor below the roof at three points beyond the
staff door.

## From the stairs to the loading bay

The [loading bay replay](../../tests/browser/heist9-bank.spec.ts) stages
travel, facing, weapon selection and parking. It uses F at both readers
and to board the forklift, Ctrl to throw a canister and activate the
goggles, and a standard gamepad's right stick for the forks. The script
runs the timers, staff dialogue, blackout, vehicle recordings and crew
arrival. The bay check ends when the player regains control at stage 8.

### Missing floors

The browser kept an interior scene until the player had moved 150 m
from its centre. It only requested placements within 100 m. At the
stairs, lower landing and vent, rays found the roof at 1014.64 but no
floor below. CJ fell out of the casino. The same rays now find floors
at 1003.54, 1000.10 and 999.97.

[The PC streaming function](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Streaming.cpp#L178)
follows the camera and checks a 40 m neighbourhood inside. The browser
keeps its centre fixed between transfers. Doors, saves and script loads
now request the 150 m travel range plus those 40 m. The additional
placements can increase the cost of loading a large interior.

### Unreachable projectile condition

Both scripts give the larger X and Z first. Passing those corners
straight to the inclusive range check made a successful throw impossible.
The [script handler](../../src/engine/ScmGameCommands.ts) orders each
axis before calling the projectile query. The PC reference tests each
active projectile against [CBox::IsPointInside](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Collision/Box.cpp#L81).
The [instruction test](../../tests/browser/script-projectile-box.spec.ts)
uses the PC bytes and checks all three axes, weapon filtering and
retention. The mission replay throws through the opening and lets the
script start the guard sequence.

### Roller door

The original HM9_53 help named the opposite direction. On the forklift
positive stick Y raises the forks, as in the [moving component tests](MOVABLE_VEHICLE_PARTS.md).
Use Num 2, drag Lift down, or pull the right stick down. The gamepad
now operates the vertical axis on the same six vehicles that offer the
touch control. It retains radio controls and horizontal camera movement.
The controller feeds the same signed value to the vehicle and the script.
Full stick travel opened the door in 4.6 game seconds. Half travel took 9.1.

The PC script checks button 3 while the forks move. Android also reads
the fork height at 2445948 and can accept movement without a held button.
The browser uses the PC condition. The replay requires a nonzero script
axis, at least 1.3 m of fork travel and a door height of at least 1002.8.

## Reaching the vault landing

The staff stairwell rises about 2 m above the upper waypoint before
switching back repeatedly to descend to the vault. The former search
took one floor sample per horizontal grid coordinate, from a fixed
height. It missed the first rise and could never return beneath an
earlier landing. It fell back to a single waypoint behind the wall.

[CTaskComplexFollowNodeRoute::CanGoStraightThere](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexFollowNodeRoute.cpp#L159)
checks clearance, including height. The browser uses its own local
search when an interior has no loaded navigation nodes. For walks
between levels, that search now samples near the previous foothold,
distinguishes stacked floors, and checks ramps against the character's
45-degree climb limit. It allows foot clearance at stair edges and
preserves the head clearance. Level routes and short outdoor detours
keep their original search budget.

In [the stair test](../../tests/browser/heist9-entry.spec.ts), a separate
actor receives the mission's two coordinates in both directions. Each
walk must cross an intermediate landing and finish within 25 game
seconds. This excludes the [50-second timeout warp](../../src/simulation/nativeFollowNodeRoute.ts)
for the script's -1 time argument. A [unit test](../../tests/interior-ped-route.test.ts)
also covers two destinations directly above each other.

The hall behind the second reader requires a longer search after the
crew leaves the vault. With the reader door open and the corridor
obstacle in its later position, four different starts needed between
3,167 and 3,323 fine-grid expansions to find the path. The previous
2,048-step search then switched to a coarser grid that could miss
the stair landings. Multi-level routes now spend the combined limit of
4,096 expansions on the fine grid. This can cost more per expansion.
The [corridor test](../../tests/browser/heist9-entry.spec.ts) checks a
stair landing and arrival at the hall endpoint from two starts.

## The vault and the roof

The full replay starts with armour, unlocks the city and stages travel,
parking, aim and weapon selection. It uses Tab to pick up charges and
Ctrl to place and detonate one. The mission tests the blast, opens the
vault and waits for five vault guards and three guards on the stairs.
When CJ reaches the van, the script positions the crew beside it. This
handoff alone cannot confirm that every team member walked back. In two
runs CJ waited outside the 10 m trigger. All four arrived within 5 m
of the van after 33.3 and 38.4 seconds of game time, before the 50-second
fallback. The full replay now waits for that arrival before moving CJ.

### Paired exits

The service elevator puts CJ upstairs inside the casino. The script
enables JUMP1, then checks for him near (2269.07, 1624.65, 93.92) in
the outside world. He entered through MAFCAS, so the interior side of
JUMP1 had no recorded return door. It sent him to its own indoor spawn
at Z 1090.47. He now lands outside at (2271.07, 1619.49, 94.94).

The pinned [PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/EntryExitManager.cpp#L321)
writes a return link when one already exists. In the supplied Android
2.11.311 arm64 libGame.so, both LinkEntryExit (0x3e9a64–0x3e9a6c)
and PostEntryExitsCreation (0x3e9c04–0x3e9c0c) skip that write if
the slot is occupied. The [door manager](../../src/world/nativeEntryExits.ts)
uses this Android condition with the project's existing PC pool order.
The first matching entrance supplies a default for travel and markers.
The browser keeps the PC door history separate. Writing a default as an
actual visit made the Four Dragons script assign area 0 to CJ at 2381731
and prevented five interior staff from appearing. The [street tests](../../tests/browser/script-entry-exit-history.spec.ts)
check the correct area and lighting. Entering a shared room updates its
return link. [Checkpoint tests](../../tests/native-entry-exits.test.ts)
cover a different entrance, an old save with no return link, a cancelled
exit, and rejection of an unrelated door.

The roof objective also requires pickup 371 at (2267.989, 1699.668,
101.400). The helicopter sequence alone does not advance the script to
stage 18. The full test moves CJ to the pickup and uses Tab if the
goggles still occupy the equipment slot. It stages travel to the
airstrip, so it cannot establish that the parachute descent, helicopter
theft or flight are playable from start to finish.

### Lighting

The script starts a removal animation and immediately turns off night
vision. The animation used to toggle the effect again on completion,
turning the screen green after power returned. The [PC task](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Tasks/TaskTypes/TaskComplexUseGoggles.cpp#L27)
chooses its action when it starts. The browser retains that choice.
[Tests](../../tests/goggles-take-off.test.ts) check that finishing removal
leaves night vision off and preserves a subsequent infrared effect.

## Why the disguise used to be invisible

The script and inventory agreed on CROUPIER and VALET. The appearance
cache only distinguished the tank colour, hairstyle and body blend. The
live renderer rejected replacement geometry with a different vertex
count except for the scalp. A model change can now replace a single
material garment while keeping the original skeleton. The jacket uses a
separate map so the hands can keep their skin. The
[change and restore test](../../tests/browser/player-uniform.spec.ts)
compares vertex data, triangle indices, textures and skeleton identity.
The [assembly test](../../tests/player-base-body.test.ts) covers both
uniforms on gameplay and cutscene skeletons.

The PC shopping table assigns both croupier and valet to the valet model.
The supplied Android package's clothes.dat hides the original torso and
selects suit1tr with suit1trblk and shoe with shoedressblk. The
[extraction script](../../scripts/content/player-uniforms.mjs) checks
the hashes of the four local archive members. It reads three model
variants per garment and the first RGB DXT1 level per texture. Running
`node scripts/content/player-uniforms.mjs <local.apk>` regenerates the
seven uniform files and the two [balaclava files](CLOSEST_STEALABLE_OBJECT.md#balaclava-and-footsteps)
in public/play/uniforms. Only the selected garments load when the outfit changes.
