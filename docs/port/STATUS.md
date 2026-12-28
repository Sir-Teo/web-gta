# Port status

[Motorcycle tyre hits](../research/MOTORCYCLE_TYRES.md) now respect cover
and puncture protection. Crossing the STEAL5 strip on a PCJ-600 bursts
each tyre once. [Quad handling](../research/QUAD_HANDLING.md) now uses
each wheel's contact, surface and damage for braking and steering.
[Bike and quad riders](../research/BIKE_KNOCK_OFF.md) can recover from
a slow airborne roll. Scripted drivers use all four crash settings.

[Garage doors and repairs](../research/GARAGE_SERVICE.md) now account for
motorcycles. An open garage retains parked vehicles in a background save.
The repair command restores full health and Pay ’n’ Spray repaints bikes.
After [leaving a suspended import](../research/CRANE_VEHICLE_DAMAGE.md)
and saving at Angel Pine, CJ can place a second order on his return.

[Garage storage](../research/VEHICLE_UPGRADE_RESTORE.md) retains both cars
while one is downloading and preserves upgrades, remaining nitro and paint.
A parked mission car keeps its damaged components after a campaign reload.

[Campaign vehicle saves](../research/CAMPAIGN_VEHICLES.md) keep parked
script vehicles and their original handles across two Angel Pine reloads.
The Johnson garage approach no longer triggers terrain retries for a
shallow brush against the same wall.

The [export checks](../research/EASTER_BASIN_EXPORTS.md) cover all 30
staged deliveries, three campaign reloads and 42 import slots. The ship
ignores unattended cars with mission occupants. Campaign saves retain an
outstanding import still owned by the script on the ship and drop stale
references to released vehicles.

The [dock crane](../research/CRANE_VEHICLE_DAMAGE.md) can lower an imported
Club onto the dock without crushing it on release. A touch test follows
the order through pickup, unloading, driver entry and a short drive.

The [Easter Basin import board](../research/EASTER_BASIN_IMPORTS.md)
survives campaign reloads. Older saves with an active import manager
recover its board without losing the vehicle list. Touch tests cover
insufficient funds, a single purchase and returning from Angel Pine.

The 2026-12-24 [vehicle checks](../research/VEHICLE_HEADING_AND_JUMPS.md)
cover moving vehicles that lost speed when a script turned them,
the PCJ-600 parked on a slope and the dock's vehicle placement.
The police bike crossed the gap at Palomino Creek under throttle
and landed without a terrain warning. The full bank pursuit still
uses assisted travel.

The 2026-12-24 [camera and Badlands checks](../research/CAMERA_AND_BADLANDS.md)
cover witness photos, vehicle obstructions, shutter counts across
reloads and scripted ammunition changes. Photo Opportunity passed
with assisted travel and aim. The Badlands test starts at a seeded
Angel Pine save and follows the first Catalina call through the
robbery choices. The bank payout of $10,000, one photograph and
29 passes survived the third reload. Physical Android play and an
unaided campaign run remain open.

The 2026-12-23 [static census](CENSUS.md) against gta-reversed `7beed6d04d` covers 1,570 commands at 416,669 sites.
It flags 25 authored commands, zero silent commands, zero skipped commands and zero stops.
All 78 streamed programs decode. The eight bytes in `aaa.scm` match MAIN's global space size and build.
The [engine scan](ENGINE_CENSUS.md) counts 1,773 cited functions among 8,143 reversed hooks.
[Script state](../research/SCRIPT_STATE.md), [campaign and world tests](../research/CAMPAIGN_AND_WORLD.md) and [pedestrian event history](../research/PED_EVENT_HISTORY.md) describe the scope of the fixes.

On 2026-12-23 [Up, Up and Away!](../research/UP_UP_AND_AWAY.md)
passed five assisted browser runs. The last two also kept all five
casino staff in the correct area. The depot gun has a first-person sight,
touch and controllers can operate the magnet, and the pilot exits at
the handoff. [Architectural Espionage](../research/ARCHITECTURAL_ESPIONAGE.md)
passed with both a camera brought along and one picked up during the mission.

[A Home in the Hills](../research/MANSION_ROOF.md) passed the mansion
entrance, all 12 room stages and the getaway, then awarded 40 respect.
[Cut Throat Business](../research/CUT_THROAT_BUSINESS.md) passed the hovercraft
and kart chases and awarded 50 respect. Both replays used direct
launch and assisted travel. The mansion replay also assisted aim.

[All four first choices at Catalina’s contact](../research/COUNTRYSIDE_SAVES.md)
passed separate assisted runs. Each retained its reward through a save,
answered calls 24 and 15, saved again and entered Body Harvest after
reload. The [tanker continuation](../research/COUNTRYSIDE_RETURN.md)
passed Body Harvest, King in Exile, the other three jobs and both races
with assisted travel. After call 16 the save reopened TRUTH2. The
[Doherty continuation](../research/DOHERTY.md) cleared the field, reached
San Fierro and passed Wear Flowers in Your Hair. The reload kept 39 passes
and 37 progress points. The [next two jobs](../research/SAN_FIERRO_CALLS.md)
and calls 29 and 31 bring the campaign to Photo Opportunity with 41 passes.
The test recovers from a mid-call reload. The [rooftop replay](../research/PHOTO_OPPORTUNITY.md)
keeps one zoom setting through all four close-ups. The disc save reopens
with 42 passes and 40 progress points. The [Jizzy replay](../research/JIZZY.md)
saves between the two visits and reloads after the convoy with 43 passes
and 41 progress points. The timer and rescue failures restart at the club.
The [courier chase](../research/T_BONE_MENDEZ.md) and [airport rescue](../research/MIKE_TORENO.md#connected-replay)
reload at 44 and 45 passes. Touch Grab works on foot and on a bike.
The [garage escort](../research/OUTRIDER.md#connected-replay) and
[Snail Trail](../research/SNAIL_TRAIL.md#connected-replay) reload at 46 and 47 passes.
The next contact waits until night to start [Ice Cold Killa](../research/SYND4_VALIDATION.md#connected-replay).
The save at 48 passes starts [Pier 69](../research/PIER_69.md).
Ryder boards the Speeder, the boat changes waypoints and the next
save restores 49 passes. The helipad launcher brings down the
helicopter in Toreno’s Last Flight. At 50 passes call 34 opens
Woozie's marker, which starts [Mountain Cloud Boys](../research/MOUNTAIN_CLOUD_BOYS.md).
The passenger fires on the pursuers and the next save restores 51 passes.
[Ran Fa Li and Lure](../research/RAN_FA_LI_AND_LURE.md) restore 52 and 53 passes.
Swimming raised lung capacity to 100 and the night save opened Amphibious Assault.
The [ship and helicopter replays](../research/AMPHIBIOUS_ASSAULT.md)
check submerged and surface detection, planting the bug on touch, the
54-pass reload and the crash that leaves CJ swimming with a knife.
The [rescue and factory replays](../research/DA_NANG_THANG.md) reach
56 passes and launch Monster after the ranch save. Touch aim releases
targets behind solid mission objects and recognizes the target’s own colliders.
[Monster](../research/MONSTER.md) now builds opposite rear steering gradually.
The assisted course, timeout and restart tests cover mission 75. The next
ranch call unlocks Highjack and survives a reload with 57 passes.
The [Highjack campaign replay](../research/HIGHJACK.md#connected-replay)
continues through the $7,000 reward and call 43. Mission bikes now settle
on streamed roads before mounting. The ranch save opens Interdiction.
The [launcher replay](../research/INTERDICTION.md#connected-replay) uses
the mission pickups and reloads with 59 passes. The [airstrip purchase](../research/VERDANT_MEADOWS.md)
now waits for Action or Tab. The 60-pass slot opens flight school after reload.
[Learning to Fly](../research/FLIGHT_SCHOOL.md) now accepts touch menu
input and restores the HUD on exit. The ranch slot retains all ten
grades and 600 flying skill. After an assisted N.O.E. flight, the next
reload retained its $15,000 reward and launched [Stowaway](../research/STOWAWAY.md).
The connected route now includes the full runway pursuit, landing after
the escape, the Las Venturas call, the Black Project jetpack flight to
the canyon and the Green Goo payout. The ranch save retains two
permanent jetpack pickups and the airstrip business. Both circuit starts follow the direction
selected on touch. Both directions passed both circuit lessons and kept their grades after reload. The Los
Santos airport gate opened at 180 skill and stayed closed at 120 on entry.
Street bribes remove one star per visit
and slow pickups use the original five or six minute delays. Vehicle steering and camera movement now respond
to the field effect. The combine now cuts a marked crop and the script
removes its marker. Alternate orders remain open. Other checks cover a taken vehicle’s respawn timer and the first
player entry into an unowned vehicle.

[Tanker Commander](../research/TANKER_COMMANDER.md) now freezes the
cab at delivery while the trailer stays attached. Both assisted runs
paid $5,000 and started the trucking contact. Four runs of
[Against All Odds](../research/AGAINST_ALL_ODDS.md) opened the door and
safe separately, cleared four stars at the respray garage and paid
$2,000 at the cabin. A separate vehicle test confirmed that charges
follow a moving surface and explode at its new location.

[Deconstruction](../research/DECONSTRUCTION.md) passed two assisted
browser replays from outside San Fierro. The bulldozer can now move a
script-created portable toilet, and the pit opens even when its terrain
has yet to load. Both replays stage the second push on solid ground, then verify the filled model and mission progress.

[555 We Tip](../research/555_WE_TIP.md) passed assisted desktop and touch runs,
including a return to the garage after damage. Both front doors of the
Merit now have direct approaches on a clear pad. The desktop timer starts
when CJ takes the car. The touch timer starts after the garage as in
the Android script, and keeps counting during a repair trip.

[Snail Trail](../research/SNAIL_TRAIL.md) passed after the reporter
could leave carriage two at Market and cleanup could release unused
train slots. The run assisted CJ's travel and aim. The scheduled train,
reporter, taxi and mission timers ran under script control.

[Outrider](../research/OUTRIDER.md) passed with the driver and van
under script control. The phone task now reports the live call, so CJ
can hang up and collect the mission weapons. Distant drivers can coast
into their final approach when the road collision has unloaded. The
garage marker waits for CJ to lower his gun before launching a mission.

[Ice Cold Killa](../research/SYND4_VALIDATION.md) passed with both
the original car and the alternate delivery scooter. Drivers can flee at
the wheel. After a scripted exit, armed runners can fire while moving.
The scooter no longer strikes its own rider during the exit.

[Puncture Wounds](../research/PUNCTURE_WOUNDS.md) passed using keyboard
stinger input and assisted travel. The driver abandoned the disabled
target. The script repaired the tyres and created the Wang Cars income
pickup after delivery.

[Customs Fast Track](../research/CUSTOMS_FAST_TRACK.md) passed three
assisted runs. The magnet now swings back when the crane stops. Both
cars placed directly inside open containers kept all 1,000 health
on reveal in the final run. The Jester earned $10,000 at delivery.

[Fender Ketchup](../research/FENDER_KETCHUP.md) now lets CJ drive
out under script control. The door advances once per command. The
assisted handbrake turns filled the scare meter and the handoff paid
$5,000 and ten respect. A connected replay from Green Goo also
confirmed the 66-pass ranch save. Loading near a garage previously
let its temporary doors delete unrelated objects when CJ left the
area. The browser now resets those handles and recovers the missing
casino door and poster in affected saves. The next
[quarry replay](../research/OBJECT_DATA.md#detached-dynamite-in-explosive-situation)
retained 67 passes and the heist and quarry scripts after saving again.

[You've Had Your Chips](../research/CASINO3.md) passed twice on each
entry route. The guards now see CJ. Both routes broke nine machines
and paid $10,000 and 20 respect.

The [connected casino route](../research/CASINO_PROGRESSION.md) reached
72 passes through Fish in a Barrel and call 48. Slot machines could fill
all 96 scripts on reentry after Intensive Care. The browser now batches
distant starts. Two assisted replays completed The Meat Business with
the touch freezer switch. The [palace wall](../research/PALACE_WALL.md)
also checks the attacking vehicle, and [the carrier forklift](../research/VERTICAL_BIRD.md#the-last-three-metres)
keeps deck support until its driver reaches the destination.

[Freefall and Madd Dogg](../research/MADD_DOGG.md) reached 74 passes
from the 72-pass save with keyboard and mouse input. The jumper now reaches the script's
catch check before taking fall damage, stays down in the pickup and leaves
the vehicle when a failed rescue removes him. The hospital delivery
awarded one progress point and 10 respect.

[Misappropriation](../research/MISAPPROPRIATION.md) now lets a guard
recover the briefcase and fly away. When the script switches weapons and
assigns a movement task together, the guard uses the new aiming rules
even while the replacement model loads. A second approach recovered the
case and reached the airstrip save with 75 passes. Entering the airstrip
interior now suspends vehicles outside until their terrain is present.
[High Noon](../research/MISAPPROPRIATION.md#high-noon) brought the
connected run to 76 passes. Call 49 opened
[Saint Mark’s Bistro](../research/SAINT_MARKS_BISTRO.md). Forelli
retreated through the kitchen and the Shamal stopped in the runway
marker for pass 77.

The [mansion run](../research/MANSION_ROOF.md#from-the-roof-to-the-driveway)
used the same campaign save. After the casino scene, the new terrain
follower now requests the outstanding airport view. CJ landed on
the roof and reached the front door through all 12 room stages.
A rocket destroyed the getaway car. The mansion save restored 78
passes, 78 progress and 764 respect.

The [connected Vertical Bird run](../research/VERTICAL_BIRD.md#connected-campaign-from-the-mansion)
reached 79 passes. CJ swam to the carrier, disabled its defences,
rode the jet lift and cleared all seven targets. Delivering the Hydra
paid $50,000. The airstrip save restored 79 passes.
The [reward aircraft](../research/PLAYABLE_AIRCRAFT.md) spawned on
the hangar floors on reload.

[Home Coming](../research/STORY_TERRITORY.md#home-coming-from-the-mansion-save)
reached 80 passes and 804 respect. The player took the Vincent to
the station and returned to Ganton with Sweet. The territory capture
preceded the final two dealers. The hospital return during the next
mission kept all 80 passes. CJ saved at Toreno’s ranch.

[Cut Throat Business](../research/CUT_THROAT_BUSINESS.md#connected-campaign-after-home-coming)
reached 81 passes after the drive to the beach, the Vortex chase and
the kart pursuit. The $10,000 Jefferson safehouse added one progress
point. Its save restored 81 passes, 82 progress, full health and
armour, and 2,500 minigun rounds.

[Beat Down on B Dup](../research/STORY_TERRITORY.md#beat-down-on-b-dup-from-jefferson)
reached 82 passes after the three Glen Park waves and eight guards.
The Jefferson slot reloaded at 82 passes with 2,411 rounds and
80.2 armour.

[Grove 4 Life](../research/STORY_TERRITORY.md#the-greenwood-on-the-return-to-grove-street)
reached 83 passes and 934 respect. Sweet now remains available
for the closing scene when the script deletes the Greenwood.
The Johnson house restored both Idlewood districts.

[Riot and Los Desperados](../research/STORY_TERRITORY.md#riot-and-los-desperados-from-the-mansion-save)
reloaded at 84 and 85 passes with the riot active. Two calls unlocked
End of the Line. This run won five additional districts in free play.
The original save already had nine extra districts from an older
checkpoint, so the full territory grind from a fresh game remains open.

The 85-pass reload started End of the Line at Sweet’s marker. After
retries, one run completed [the palace](../research/PALACE_WALL.md#campaign-entry-after-los-desperados),
[the timed escape](../research/FINALE_ESCAPE.md#timed-escape-from-the-85-pass-campaign)
and [the final chase](../research/DOOR_ANGLE_AND_LADDER.md#catch-from-the-campaign-save)
without restarting between them. RIOT_4 registered after the credits.
The [Johnson house reload](../../tests/browser/finale-campaign.spec.ts)
kept all 86 passes, city level 4 and the end of the riot. Walking back
to Sweet’s marker left CJ in free roam.

The route from Freefall used automated keyboard and mouse input.
Read-only game state guided driving, flight and aiming. It included
ordinary pauses, scene skips, deaths and reloads. This verifies the
route from that save. Manual controls, other mission orders and a
fresh campaign still need their own runs.

[Vertical Bird](../research/VERTICAL_BIRD.md)
also passed three assisted replays through hangar delivery. Scripted pilots
can dismount, and the Hydra can lock on and fire guided missiles.
Each run earned $50,000. The flight tests assisted travel and aim.
Four follow-up runs of the [carrier approach](../research/VERTICAL_BIRD.md#carrier-approach-and-the-sam-panel)
passed without terrain warnings. All 80 monitored orders mapped to the
APK script. Of 32 sampled actions, eight were observed before actor removal.
A later assisted replay waited for both [forklift mechanics](../research/VERTICAL_BIRD.md#forklift-mechanics)
and verified that the upper forklift drove on the loaded deck. All 23 NPC
commands mapped and four of eight sampled actions were observed in
the trace. A [follow-up with the patrol boat fix](../research/VERTICAL_BIRD.md#patrol-boat-and-remote-walks)
confirmed all four first guard destinations on their assigned decks. The flight
passed with the opening intact and all 41 monitored commands mapped.
In the next [alert test](../research/VERTICAL_BIRD.md#alert-posts) both
guards reached their posts and received the turn orders after the SAM
sequence. All 49 NPC commands mapped. A [separate test](../research/VERTICAL_BIRD.md#driving-across-the-scene-boundary)
verified the upper forklift stayed on deck across the streaming boundary.
Enemy planes use the current vehicle
velocity to predict their target and run both terrain searches. The [reservoir test](../research/VERTICAL_BIRD.md#reservoir-pursuit)
now keeps the remote pilot above the ridge. A low pass can still cause
damage. [N.O.E. pilots](../research/AIRCRAFT_DOGFIGHT.md#close-passes-in-noe)
can make all four short maneuvers when CJ is flying behind them.

[Territory wars](../research/STORY_TERRITORY.md) now count qualifying
kills across the script's zone list, exclude the Families from enemy
strength and preserve the delay before a defensive attack. Assisted
replays passed Home Coming, Beat Down on B Dup and Grove 4 Life.
Two of the Grove 4 Life runs completed all six waves.
[Scripted car placement](../research/SCRIPT_ROAD_PLACEMENT.md) now
checks both axles after streaming. Home Coming’s police station and
Ganton transfers passed without terrain overrides in the browser test.

The 561-recording comparison includes passes for 98 of 98
fixed-key blocks. Of those, 93 cleared scene and order checks. These
counts combine direct launches, assisted play and older recordings.
Live Android timing remains unverified. Four [additional recordings](../research/MISSION_BRANCHES.md)
cover the five missing scene names separately. César's second race earned
RACE08 and BCES4_2. The WUZI2, MAF4 and DES10 alternates returned control
without a pass. These branches leave the single-run count unchanged.

| Evidence still needed | Blocks from the comparison |
| --- | --- |
| Repeat with the corrected post-Sabre territory count | 104 MANSIO3, 106 GROVE1, 107 GROVE2 and the 35% gate after 109 RIOT2 |
| Repeat tournament progression from a normal save with unassisted travel | 35 CPRACE. All [25 assisted wins](../research/MISSION_BRANCHES.md#tournament-controls-and-return) passed. The final prize and replay check seeded the other 24 flags. |
| Repeat the second César race from normal campaign entry | 48 BCESAR4 |

[César’s first race](../research/MISSION_BRANCHES.md#lowrider-grid-and-race-records)
now has a separate contact-to-save check. The seeded stage 11 run reached
all six starting positions, registered CESAR_1 in block 35 and kept the
record at Ganton. RACE01 also survived a later campaign reload with
all four contacts. Both runs assisted travel and the latter staged the unlock.

A stall may come from the driver or from the game. The other 37 web
blocks have no literal pass key. Their success conditions need individual
checks. The Android package is a modified build. Its scripts and arm64
library provide static references. The recordings show browser behavior.

[Breaking the Bank](../research/CASINO_ENTRY.md) completed HEIST9
and awarded $100,000 and 100 respect. The browser replay activates
both readers, throws the gas canister, raises the roller door with a
gamepad, detonates a charge and collects the rooftop parachute. Two
runs waited for all four crew members at the van. Travel,
aim and parking are assisted. The rooftop jumps and flight remain open.

[Cop Wheels](../research/COP_WHEELS.md) finished HEIST4 with four
distinct police motorcycles aboard. The Packer starts driving offscreen
and loaded bikes inherit its motion during dismounts.

On 2026-12-23 the [heist checks](../research/HEIST_APPROACHES.md) finished
Dam and Blast and Key to Her Heart with assisted travel. The Nevada now
holds CJ until the jump cue. The script observes his jump before he leaves
the seat, plays recording 805 and completes cleanup. Recording a casino
door preserves the outdoor sky. The target's last porch walk took 2.53
seconds on the repeat, down from 50.43 seconds.

On 2026-12-23 the assisted [Interdiction replay](../research/INTERDICTION.md)
finished DESERT3, defended the transport, picked up the drop on foot and
verified the $1,000 award. The station walk stays on the floor. Vehicle
impacts now respect collision protection and the source of damage.
The [driving school checks](../research/DRIVING_SCHOOL.md) cover first-visit
dialogue, second-visit lesson selection and the yard floor. Two assisted
graduations registered FAR_1 with earlier lessons and travel staged.

On 2026-12-23 the assisted [Highjack replay](../research/HIGHJACK.md)
finished DESERT2, confirmed Cesar drove the connected tanker after CJ
stepped out and checked the $7,000 payout. Separate regressions cover
trailer streaming, replacing and removing tow links, and CJ's FINALEC
seat-switch animation on the first frame of a ride.

On 2026-12-23 three assisted [Zeroing In replays](../research/ZEROING_IN.md)
registered `STEAL_1`. Two also verified the $5,000 payout and Wheel Arch
Angels unlock after a save and reload. Campaign saves now preserve garage
access, door state and respray settings.

On 2026-12-23 the assisted [Mike Toreno replay](../research/MIKE_TORENO.md)
finished both scenes, rescued both passengers and registered `FAR_3`. It checks
the respray, reward, respect and story progress. The historical sweep is unchanged.

On 2026-12-23 three assisted [Local Liquor Store replays](../research/QUAD_CHASE.md)
registered `CAT_1`. The last two checked the reward and Catalina’s three targets.
All three used direct launch and staged travel. The older sweep remains below.

The gameplay sweep ran on 2026-10-11 with 480 seconds per mission.
INTRO2 and SWEET4 were refreshed on 2026-12-03 with the [assisted replays](README.md).
The SWEET4 row uses the run without health or wanted overrides. A later
[staged pursuit-to-finale pass](ROADMAP.md#sweet4-verified-pursuit-to-finale-checkpoint) does not replace that sweep result.

On 2026-12-05, the browser connected both save-menu commands in MAIN to the
checkpoint dialog. The pinned iOS executable opens the frontend at
`0x1001dabbc` and checks both the queued and active screens at `0x1001da3fc`.
The browser holds `PSAVE1` while the dialog is open. Confirming writes the
selected production slot and applies the save effects after the write succeeds.
Production has eight manual slots. The title's Resume button compares the
[mission autosave](../research/MISSION_AUTOSAVE.md) at eligible `004E` exits
and a [separate checkpoint](../research/ACTIVITY_CHECKPOINTS.md) written
at 15 reachable Android `0A77` sites, 20 silent `09BD` entries, on
[boarding a train engine or Streak coach](../research/ACTIVITY_CHECKPOINTS.md#boarding-a-train)
and after clearing a doorway on either side of a successful transition. [Backgrounding the game](../research/ACTIVITY_CHECKPOINTS.md#backgrounding-the-game)
can also update this checkpoint once while the page is hidden. Both keep
the clock, health, hunger, armour and wanted state. A saved driver can
resume in the same vehicle. The activity path restarts the relevant streamed
scripts when the world loads. Load Game lists Autosave above the manual slots.
Early story snapshots retain the supported
Sweet, Smoke and Loc branch counters independently. Later free-roam saves
can resume MAIN threads and globals using a versioned snapshot. The menu
still warns when only location and stats can be saved.
Closing the dialog releases the script to recreate the pickup and restore
the player and camera.
[Pinned iOS package](https://github.com/Google61/gta3sa.app/tree/67f70cb72eb207aeca650ea9e8c10b0e7dda166a).

The iOS burglary access routine at `0x1001a9814` uses bit 12 to select doors
and sets or clears bit 14 on those doors. BURGJB now opens its 37 tagged doors
and closes them when time runs out. The browser regression starts the job
with the sub-mission key in a Boxville and checks all 376 door records.
POOL2's three co-op flag instructions now run in shared script state.
[Pool command evidence](../research/POOL_MATCH.md).

The published IDE room definitions now reach the streamed interior scene.
BURGJB's active-group query runs during entry, exit, and the indoor timer
expiry.
[Interior activation evidence](../research/CLOSEST_STEALABLE_OBJECT.md#burglary-interior-activation).

Per mission: what the static census flags, and what the headless sweep saw. **Reached** is the furthest instruction the mission thread was seen at, as a share of its block; **Skipped** counts the commands the census finds with no world member yet, which the game skips (a mission runs on without them); **Stops** counts those with no handler at all, where the thread would give up; **Stopped** names a command a mission thread gave up on or a page error; **Outcome** is the big message the mission printed (M_PASS* passed, M_FAIL failed); **Waiting** is where the autopilot could not take it further (a chase, a fight, a menu). See [the census](CENSUS.md) for every command and [README](README.md) for the pipeline.

| # | Mission | Authored | Silent | Skipped | Stops | Swept | Reached | Ended | Outcome | Stopped | Waiting on |
|---|---|---|---|---|---|---|---|---|---|---|---|
| MAIN | MAIN | 20 | 0 | 0 | 0 |  |  |  |  |  |  |
| player_parachute.scm | player_parachute.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| parachute.scm | parachute.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| bcesar2.scm | bcesar2.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| bcesar3.scm | bcesar3.scm | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| slot_machine.scm | slot_machine.scm | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| roulette.scm | roulette.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| otb_script.scm | otb_script.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| arcade.scm | arcade.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| vending_machine.scm | vending_machine.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| food_vendor.scm | food_vendor.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| gates_script.scm | gates_script.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| gymbike.scm | gymbike.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| gymbench.scm | gymbench.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| gymtread.scm | gymtread.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| gymdumb.scm | gymdumb.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| basketb.scm | basketb.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| vidpok.scm | vidpok.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| blackj.scm | blackj.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| wheelo.scm | wheelo.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| dealer.scm | dealer.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| home_brains.scm | home_brains.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| pool_script.scm | pool_script.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| lowr_cont.scm | lowr_cont.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| burg_brains.scm | burg_brains.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| gf_meeting.scm | gf_meeting.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| gf_date.scm | gf_date.scm | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| gf_sex.scm | gf_sex.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| casino_ambience.scm | casino_ambience.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| bar_ambience.scm | bar_ambience.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| foodbrains.scm | foodbrains.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| otb_ambience.scm | otb_ambience.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| strip_ambience.scm | strip_ambience.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| planes.scm | planes.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| trains.scm | trains.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| zero_ambience.scm | zero_ambience.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| dance.scm | dance.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| shopkeeper.scm | shopkeeper.scm | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| customer_panic.scm | customer_panic.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| bar_staff.scm | bar_staff.scm | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| bouncer.scm | bouncer.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| otb_staff.scm | otb_staff.scm | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| pchair.scm | pchair.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| pcustom.scm | pcustom.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| otbwtch.scm | otbwtch.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| otbslp.scm | otbslp.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| otbtill.scm | otbtill.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| fboothr.scm | fboothr.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| fboothl.scm | fboothl.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| barguy.scm | barguy.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| pedroul.scm | pedroul.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| pedcard.scm | pedcard.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| pedslot.scm | pedslot.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| dancer.scm | dancer.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| stripw.scm | stripw.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| stripm.scm | stripm.scm | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| browse.scm | browse.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| copsit.scm | copsit.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| coplook.scm | coplook.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| ticket.scm | ticket.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| shopper.scm | shopper.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| ammu.scm | ammu.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| tattoo.scm | tattoo.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| barber.scm | barber.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| wardrobe.scm | wardrobe.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| clothes.scm | clothes.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| junkfud.scm | junkfud.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| carmod1.scm | carmod1.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| crane1.scm | crane1.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| crane2.scm | crane2.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| crane3.scm | crane3.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| carpark1.scm | carpark1.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| impound.scm | impound.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| valet.scm | valet.scm | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| photo.scm | photo.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| prisonr.scm | prisonr.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| camera.scm | camera.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| debt.scm | debt.scm | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| hotdog.scm | hotdog.scm | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 0 | INITIAL | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 1 | INITIL2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 2 | INTRO | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 3 | NONE | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 4 | DUAL | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 5 | SHTR | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 6 | GRAV | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 7 | OTB | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 8 | POOL2 | 5 | 0 | 0 | 0 |  |  |  |  |  |  |
| 9 | LOWR | 5 | 0 | 0 | 0 |  |  |  |  |  |  |
| 10 | ZERO5 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 11 | INTRO1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 12 | INTRO2 | 0 | 0 | 0 | 0 | yes | 81.4% | yes | passed |  |  |
| 13 | SWEET1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 14 | SWEET1B | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 15 | SWEET3 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 16 | SWEET2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 17 | SWEET4 | 0 | 0 | 0 | 0 | yes | 43.4% | yes | failed |  |  |
| 18 | HOODS5 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 19 | SWEET6 | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 20 | SWEET7 | 8 | 0 | 0 | 0 |  |  |  |  |  |  |
| 21 | CRASH4 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 22 | CRASH1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 23 | DRUGS3 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 24 | GUNS1 | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 25 | RYDER3 | 5 | 0 | 0 | 0 |  |  |  |  |  |  |
| 26 | RYDER2 | 15 | 0 | 0 | 0 |  |  |  |  |  |  |
| 27 | TWAR7 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 28 | SMOKE2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 29 | SMOKE3 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 30 | DRUGS1 | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 31 | MUSIC1 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 32 | MUSIC2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 33 | MUSIC3 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 34 | MUSIC5 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 35 | CPRACE | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 36 | CESAR1 | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 37 | DRUGS4 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 38 | LA1FIN2 | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 39 | BCRASH1 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 40 | CATALIN | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 41 | CAT1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 42 | CAT2 | 10 | 0 | 0 | 0 |  |  |  |  |  |  |
| 43 | CAT3 | 7 | 0 | 0 | 0 |  |  |  |  |  |  |
| 44 | CAT4 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 45 | CATCUT | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 46 | TRUTH1 | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 47 | TRUTH2 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 48 | BCESAR4 | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 49 | GARAG1 | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 50 | DECON | 7 | 0 | 0 | 0 |  |  |  |  |  |  |
| 51 | SCRASH3 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 52 | SCRASH2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 53 | WUZI1 | 5 | 0 | 0 | 0 |  |  |  |  |  |  |
| 54 | FARLIE4 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 55 | DRIV6 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 56 | WUZI2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 57 | WUZI5 | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 58 | SYN1 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 59 | SYN2 | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 60 | SYN3 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 61 | SYND4 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 62 | SYN6 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 63 | SYN7 | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 64 | SYN5 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 65 | DRIV2 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 66 | DRIV3 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 67 | STEAL1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 68 | STEAL2 | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 69 | STEAL4 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 70 | STEAL5 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 71 | DSKOOL | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 72 | ZERO1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 73 | ZERO2 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 74 | ZERO4 | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 75 | TORENO1 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 76 | TORENO2 | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 77 | DES3 | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 78 | DESERT4 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 79 | DESERT6 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 80 | DESERT9 | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 81 | MAF4 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 82 | DES10 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 83 | DESERT5 | 16 | 0 | 0 | 0 |  |  |  |  |  |  |
| 84 | CASINO1 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 85 | CASINO2 | 9 | 0 | 0 | 0 |  |  |  |  |  |  |
| 86 | CASINO3 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 87 | CASINO7 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 88 | CASINO4 | 8 | 0 | 0 | 0 |  |  |  |  |  |  |
| 89 | CASINO5 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 90 | CASINO6 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 91 | CASINO9 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 92 | CASIN10 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 93 | VCRASH1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 94 | VCR2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 95 | DOC2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 96 | HEIST1 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 97 | HEIST3 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 98 | HEIST2 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 99 | HEIST4 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 100 | HEIST5 | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 101 | HEIST9 | 12 | 0 | 0 | 0 |  |  |  |  |  |  |
| 102 | MANSIO1 | 1 | 0 | 0 | 0 |  |  |  |  |  |  |
| 103 | MANSIO2 | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 104 | MANSIO3 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 105 | MANSON5 | 12 | 0 | 0 | 0 |  |  |  |  |  |  |
| 106 | GROVE1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 107 | GROVE2 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 108 | RIOT1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 109 | RIOT2 | 14 | 0 | 0 | 0 |  |  |  |  |  |  |
| 110 | FINALEA | 4 | 0 | 0 | 0 |  |  |  |  |  |  |
| 111 | FINALEB | 31 | 0 | 0 | 0 |  |  |  |  |  |  |
| 112 | FINALEC | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 113 | SHRANGE | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 114 | GYMLS | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 115 | GYMSF | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 116 | GYMLV | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 117 | TRUCK | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 118 | QUARRY | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 119 | BOAT | 6 | 0 | 0 | 0 |  |  |  |  |  |  |
| 120 | BSKOOL | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 121 | TAXIODD | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 122 | AMBULAN | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 123 | FIRETRU | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 124 | COPCAR | 3 | 0 | 0 | 0 |  |  |  |  |  |  |
| 125 | BURGJB | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 126 | FREIGHT | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 127 | PIMP | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 128 | BLOOD | 2 | 0 | 0 | 0 |  |  |  |  |  |  |
| 129 | KICKSTA | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 130 | TRIA | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 131 | BCOUR | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 132 | MTBIKER | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 133 | STUNT | 0 | 0 | 0 | 0 |  |  |  |  |  |  |
| 134 | BUYPRO1 | 0 | 0 | 0 | 0 |  |  |  |  |  |  |

## Next up

The [static queue](CENSUS.md) has no remaining commands with reversed handlers.
Exercise real late-game saves with persistent entity references, additional
population object classes and [train passengers](../../artifacts/apk-checks/train-turnover/README.md)
across save boundaries. Check the remaining 25 authored
handlers against executable evidence as it becomes available.
