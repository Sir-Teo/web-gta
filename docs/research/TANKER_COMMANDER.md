# Tanker Commander

Block 43 exposed a crash during the truck delivery. The browser could
back the cab under the trailer and cross the marker with both occupants
alive. On arrival the script froze the cab, leaving the trailer dynamic.
Each subsequent tow update threw an exception while sampling the cab.
The scene could no longer finish.

## Script evidence

These are decimal offsets in the packaged PC MAIN and the supplied
modified Android 2.11.311 mainv1.scm. The PC cab and trailer are locals
327 and 334. Android uses 335 and 342.

| Event | PC | Android |
| --- | ---: | ---: |
| Check for hitch contact | 1285846 | 1344334 |
| Release the parked trailer | 1285877 | 1344365 |
| Start the pursuing car's recording 188 | 1286675 | 1345159 |
| Check for a broken link | 1291229 | 1349713 |
| Test cab or trailer at the depot | 1291599, 1291630 | 1350083, 1350114 |
| Freeze the cab | 1291850 | 1350334 |
| Move Catalina and CJ to the handoff | 1291864, 1291894 | 1350348, 1350378 |
| Start Catalina's departure recording 189 | 1294697 | 1353181 |
| Release the cab for cleanup | 1296874 | 1355359 |
| Start the trucking contact | 1296891 | 1355376 |
| Register CAT_3 and pay the reward | 1296974, 1297008 | 1355459, 1355493 |

PC MAIN starts the TRUCKS thread at 75812. That contact can launch
block 117 at 75954. The separate flag $716 enables the TRUCK_H help
message at 95502. The browser regression checks both the live thread
and the flag.

## Tow physics

The PC gta-reversed entries for CVehicle::UpdateTrailerLink and
UpdateTractorLink delegate to 0x6DFC50 and 0x6E0050. Their Android
symbols begin at 0x6E5E0C and 0x6E61AC. The two halves of the link use
the bar and hitch positions, orientations and velocities. The browser
represents a script freeze with a kinematic body. The
[chassis sampler](../../src/simulation/nativeChassis.ts) accepts that
body for a read by the [tow link](../../src/simulation/WorldCar.ts).
The drive solver still requires a dynamic body and the link only applies
impulses to dynamic bodies. The existing break limits still apply.

The [isolated test](../../tests/browser/trailer-tow.spec.ts) displaces the
trailer by 35 cm, checks that it closes the gap while the cab stays
still, then releases the cab and checks that it tows the trailer forward.
The [chassis tests](../../tests/native-chassis.test.ts) check that a
fixed world body remains invalid and the driving guard is unchanged.

## Scope of the mission replay

The [mission test](../../tests/browser/cat3-tanker.spec.ts) launches the
block with city access. Travel to the cab, alignment in front of the
hitch and the long trip to the depot are assisted. Keyboard input
boards the cab, reverses onto the hitch, pulls away and drives the last
stretch through the delivery marker. The script supplies both vehicles,
seats Catalina, freezes the cab and plays the departure. The test
checks the $5,000 award, one pass, one unit of progress, the job counter,
player control, wanted level and the trucking contact.

A late departure can expose Catalina to lethal gunfire. The PC script
checks death or submersion at 1295519 and 1295524. A separate failure
sequence begins at 1291229 when the link breaks. Neither failure message
identifies the frozen-cab crash. The full road pursuit, campaign handoff
into the first trucking job and live Android timing remain open.
