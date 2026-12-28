# Madd Dogg after Freefall

## From the 72-pass save

I loaded the save after Fish in a Barrel and call 48. I flew the Dodo
north, turned back and intercepted the jet near (1465, 4843, 212). I
shot the four cabin guards and the pilot, lowered the landing gear and
landed at Las Venturas. The Shamal hit the perimeter fence and stopped
inside the airport near (1509, 1152) with 437 health. CASINO9 paid
$15,000 and added 30 respect and one progress point. I answered the calls
and saved at the Four Dragons with 73 passes and 72 progress.

This run used Playwright keyboard and mouse input, including the normal
pause menu. I read positions, camera direction and script state to guide
the inputs. The game handled movement, aim, damage, timers and rewards.
The aircraft instruments now disappear during the widescreen boarding
sequence. The [aircraft test](../../tests/browser/casino9-aircraft.spec.ts)
checks the return to flight as well.

The touch replay uses the APK's Freefall approach. In block 91 the APK
sets the jet's speed to 14 at +1209 and 28 at +11835. Its checkpoint
has radius 10 and accepts a 20-unit difference per axis at +1485. Any
heading works. Desktop keeps radius 3, a four-unit tolerance and the
southbound heading check. The stored checkpoint position now moves with
the drawn ring in both modes. The touch test stages the approach and
landing, assists aim and verifies the reward after reload.

After loading that slot I caught Madd Dogg. Traffic blocked the pickup
on the Strip near (2048, 1460). I reversed, changed lanes and arrived
at the hospital with about 12 of the 40 damage points left. DOC_2
raised the pass count to 74, progress to 73 and respect to 689.

## Separate rescue test

The first rescue test started with an older 73-pass save from the
[assisted Freefall replay](../../tests/browser/casino9-aircraft.spec.ts).
In a separate browser profile I drove from the ranch to the Four Dragons
Casino, answered the phone and used the save disc. The new
[rescue replay](../../tests/browser/doc2-campaign.spec.ts) starts with this
Four Dragons slot. It opens the load menu, drives up the Strip and walks
into the contact. It uses keyboard input for the game and reads the actor
and vehicle positions to steer. It uses the normal skip key for the opening
scene. It does not launch a script, move entities, grant health or write
mission progress.

The live drive reached the hospital with 33 of the 40 damage points
left. The closing scene ran through to `DOC_2`. Passes increased from 73
to 74, progress from 72 to 73 and mission respect from 679 to 689. The
script returned control with no faults, skipped commands or abandoned
threads. A second full keyboard run passed the same reward checks in
the replay test.

After the first pass I bought the $50,000 house in Prickle Pine and
saved inside. The purchase added its own progress point. Reloading the
disc gave 74 passes, 74 progress, 689 respect and $150,492. Walking out,
answering the phone and entering the next contact started VCRASH1.

## Why a good catch could fail

The PC script checks the landing volume at DOC2 offsets 8251 and 8284.
A recorded jump had the bed aligned within 0.14 units sideways. The
pedestrian still died before the script could see the catch. A physics
step could land him between two script updates. Applying the impact
immediately also switched the standing capsule to a low collider before
the pending movement was committed. The next script observation could
see the actor 0.6 units higher than the actual contact.

The pedestrian now publishes the contact position before the next
script check. The impact applies to the same living body after the script
runs. Attaching the jumper replaces the body, so that impact expires.
A miss still takes the fall damage. The [fall test](../../tests/browser/ped-fall.spec.ts)
covers both outcomes. The script still defines the catch volume,
the jumper's health and the 40 points available for damage on the drive.

## What happens in the truck

The script orders a held animation at 8377 and attaches the actor at
8417. It changes the attachment offset at 8619–8624. The browser used
to discard the animation on the first body replacement. The rider now
retains the pose and its playback time through both steps. A separate
failure run also showed the passenger still riding on the truck long
after the script removed him at 9980. The browser now retires mission
riders on elegant removal. A vehicle attachment has no population fade
in this renderer, so the removal is immediate. The
[rider test](../../tests/browser/script-rider-rescue.spec.ts) checks both
the offset change and removal for a rider and a seated passenger.

## Reproduce

Run the two focused browser tests with the local data installed. To
include the campaign replay, supply a slot saved at Four Dragons with
the parked car by the casino and the Madd Dogg contact still available.

```sh
npx playwright test ped-fall.spec.ts script-rider-rescue.spec.ts
CAMPAIGN_FOUR_DRAGONS=/path/to/dragons.json npx playwright test doc2-campaign.spec.ts
```

The route uses live traffic. A collision or a blocked street can still
cost the attempt.
