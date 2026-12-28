# Stowaway and script weapon selection

## What the weapon command changes

Giving CJ a weapon from a mission script used to leave the previous weapon
selected if he was already armed. The [PC command](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script2.cpp#L574-L591)
calls GiveWeapon and writes the returned slot to the player's chosen
weapon. Android arm64 does the same. The call at 0x418420 returns a slot
and the player branch writes its low byte at 0x41843c. The other
[PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Scripts/Commands/CharacterCommands.cpp#L3516-L3529)
leaves this opcode unimplemented.

The mission adapter now uses the same player selection path as
[SET_CURRENT_CHAR_WEAPON](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script2.cpp#L609-L631).
It adds the weapon immediately. While CJ drives or rides as a passenger,
the game records the chosen slot and keeps the active weapon in hand.
Shopping and world pickups keep their own selection rules.

The [vehicle entry and exit routines](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L3338-L3405)
save the earlier weapon only when the player has a usable drive-by gun.
[The second PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Ped/Ped.cpp#L2742-L2810)
and Android agree on when to restore the saved weapon. On Android the
entry routine stores the weapon at 0x58e02c. The exit routine checks
the saved value at 0x58e100, selects at 0x58e14c and clears it at
0x58e154. The passenger and driver entry paths call the same routine
at 0x646624 and 0x646e84. The saved slot takes precedence over a later
script choice, even if a different weapon now occupies the slot.
GetOut restores the selection at clip start (0x64728c). A jumping
occupant keeps the drive-by weapon until set-out (0x647948).
A warp or immediate task clear also runs SetPedOut, which calls the
restore routine at 0x646998 on both the driver and passenger paths.

| Player transition | Expected result with a newly issued satchel |
| --- | --- |
| Armed on foot | The satchel is selected and the earlier gun stays in inventory. |
| Enter with a loaded SMG and a pistol selected, receive and warp out in one tick | The pistol returns. The satchel stays in inventory. |
| Driving with an SMG, then warped out | The SMG stays active during the ride. The saved weapon returns at set-out. |
| Normal exit after the SMG replaced a pistol | The pistol returns. |
| Normal exit without a drive-by weapon | The satchel is selected. |

The [browser tests](../../tests/browser/script-player-weapon.spec.ts)
exercise these transitions. [Passenger tests](../../tests/browser/passenger-weapon.spec.ts)
also cover empty magazines with no reserve, disabled drive-bys, immediate
task clearing and replacing a saved M4 with an AK-47 while aboard. The
replacement rifle and all 165 rounds remain available on exit.

## Boarding the Andromada

The [campaign replay](../../tests/browser/desert9-opening.spec.ts) starts
with the ranch save after N.O.E. A driver uses the throttle and steers
south of the rolling barrels before aligning with the ramp. The test
reads the position and angular velocity of the bike to decide when to
countersteer. It never moves the bike into place. A separate staged
test retains the short approach for recording handoff coverage.

| Mission operation | PC script offset | Android script offset |
| --- | ---: | ---: |
| Attach the ramp marker 15.223 units behind and 1.489 below the aircraft | 1987634 | 2039824 |
| Give a satchel when the ammo check reads zero | 1987700 | 2039890 |
| Scale bike drag by distance from the runway line | 1988059 | 2040249 |
| Check a box extending 4, 1 and 1 units from the marker | 1988868 | 2041058 |
| Ask the player to dismount | 1990261 | 2042447 |
| Warp out if still aboard | 1991839 | 2044025 |
| Check the three cargo models for gunfire | 1992752–1992768 | 2044938–2044954 |
| Award $20,000 and one point of progress | 2003492–2003500 | 2055741–2055749 |

The script scales the [handling-based drag coefficient](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/script11.cpp#L1371-L1387).
The connected runs began at 0.004 and reached 0.0004 near the centre.
The ramp crossing took about ten game seconds. The loaded campaign had
a Tec-9, so the normal dismount restored it in the cargo bay. The
staged run had no SMG and reached the bay holding the satchel. The
test cycles through the player's inventory before throwing the charge.

The fight uses assisted heading and keyboard movement, charge placement
and melee attacks. It checks that a barrel knocks CJ down, that he gets
up and that the guard drops a usable parachute. The connected route
free-falls before deploying the canopy near 210 units above terrain.
An immediate opening at the escape altitude takes longer than the
original test's landing timeout.

### The guard's parachute

The cargo deck slopes. Starting a downward ground query at the guard's
feet can miss a nearby section of deck that sits higher. On Android
2.11.311, `CreateDeadPedWeaponPickups` (`0x40763c–0x40768c`) starts from
the pedestrian's matrix origin, one metre above the feet. A successful
probe places the candidate half a metre above ground and the weapon path
adds 0.3 metres before [coordinate storage](PICKUP_POSITION_STORAGE.md#dropped-weapons-and-cash-on-android).
The [guard test](../../tests/browser/dead-ped-drop-height.spec.ts) compares
the starting point with the live guard's origin, checks the ground and
stored coordinates, then collects the parachute.

The replay steers around the cargo rows using the opening at Y=976.1
and the forward passage near X=315.9. In a movement probe toward
(316, 977), a direct approach stopped against cargo 1.61 metres from
the target. The cross aisle brought CJ within 1.11 metres. The test
waits for the script to equip the parachute and advance its own stage
before the escape.

Weapon 46 shares slot 11 with night vision and thermal goggles. The
guard's half street allowance rounds down to zero. The fresh pickup
therefore grants the street default of one (`0x40445c–0x404478`).
The [inventory](../../tests/weapon-equipment-ammo.test.ts) retains the
total with an empty clip, as in `CWeapon::Initialise` at `0x6f9a00`.
This lets script queries read the count and prompts CJ to confirm
when exchanging equipped goggles for a parachute.

## Las Venturas call

After graduation, call 35 can become due while CJ is away on another
mission. The [interruption test](../../tests/browser/las-venturas-call.spec.ts)
reloads the N.O.E. save while the first conversation is in progress.
The phone rings again. Completing the call opens the casino contact,
activates VECMOD, adds save point 18 and sets stat 327. The ranch reload
checks for a single CASINO thread and a single MOB_VEG thread.
The call starts at PC 184878 and Android 196762. The stat writes are
at 185104 and 196988.

## Campaign replays

The [Black Project test](../../tests/browser/black-project.spec.ts) uses the
ranch disc to advance the time after the daytime refusal. It skips the
briefing, assists travel to the base and between bunker objectives, then
flies the jetpack from the underground pickup to the canyon. The test
adjusts camera heading and uses keyboard thrust, steering and braking.
The [Green Goo test](../../tests/browser/green-goo-resume.spec.ts) checks
the phone gate, uses assisted travel to the train, aims at the moving
crates and returns to the airstrip. It leaves the later casino prerequisites
unchanged in the connected campaign.

| Operation | PC | Android |
| --- | ---: | ---: |
| Check the 20:00–05:59 window | 71488–71538 | 78699–78725 |
| Print MTIME1 outside that window | 71564 | 78775 |
| Issue the underground jetpack | 2029220 | 2081522 |
| Check the three-unit canyon trigger | 2032805 | 2085163 |
| Award stat 332 and create the permanent bunker pickup | 2034181, 2034215 | 2086583, 2086617 |
| Offer call 17 and set its completion flag | 185345, 185409 | 197229, 197293 |
| Start the jetpack task and give the Micro SMG | 2035634, 2035639 | 2088022, 2088027 |
| Create the airstrip jetpack and business pickup | 2039109, 2039134 | 2091522, 2091547 |
| Award stat 333 and pay $20,000 | 2039412, 2039447 | 2091825, 2091860 |

The references above use byte offsets from the start of the matching
script file. The Android comparison uses the supplied modified APK.
Browser runs use the PC script and a touch viewport with keyboard input.

Use each new JSON file in the Playwright output directory as the input
for the next route. The interrupt test is a separate branch. The main
Stowaway run answers the same call after landing.

```sh
SWEEP_VENTURAS_FROM=/path/to/noe.json npx playwright test las-venturas-call.spec.ts -g 'interrupted' --output=interrupt
SWEEP_STOWAWAY_FROM=/path/to/noe.json npx playwright test desert9-opening.spec.ts -g 'from the N.O.E.' --output=stowaway
SWEEP_BLACK_FROM=/path/to/stowaway.json npx playwright test black-project.spec.ts -g 'from the Stowaway' --output=project
SWEEP_GOO_FROM=/path/to/project.json npx playwright test green-goo-resume.spec.ts -g 'from Black Project' --output=goo
SWEEP_DRAGONS_FROM=/path/to/goo.json npx playwright test las-venturas-call.spec.ts -g 'opens Fender' --output=dragons
```

After Stowaway the campaign had 63 passes, 62 progress and $130,492.
Black Project raised the counts to 64 and 63. Call 17 then reopened the
airstrip contact without changing cash or progress. The Green Goo
reload had 65 passes, 64 progress and $150,492. The saved pickup list
contained both permanent jetpacks and an airstrip business with a
$10,000 daily rate and $10,000 cap. The original DESERT contact thread
had ended. The next [casino replay](FENDER_KETCHUP.md) uses this save.
It returns to the ranch with 66 passes, 65 progress and $155,492.
The [object table repair](FENDER_KETCHUP.md#missing-door-after-a-campaign-reload)
is needed for earlier saves that lost the casino door near Doherty.
