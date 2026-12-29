# Driving school

The [introduction test](../../tests/browser/driving-school-intro.spec.ts)
launches block 71 twice in the same session. The first visit ends after
the instructor finishes speaking. The next opens The 360. The test waits
at the menu to check the yard underneath CJ, then presses F and verifies
the return to interior 3 without graduation credit.

## Touch lessons

The [touch regression](../../tests/browser/school-touch.spec.ts) stages access
to the driving, bike and boat schools. It browses lessons, starts the vehicle,
aborts the attempt and backs out without awarding progress. Mobile widgets
76 and 77 browse, 75 backs out and 78 selects. The driving direction question
accepts Back and the arrows. Only flight school reverses the arrow mapping.

Boat school briefly restores player control in the menu. Bike school keeps
the HUD hidden even during a ride. Its preview can wait for an unloaded
bike at block offset 22098, then resume without reading the pad. A short
tap stays available until the menu polls it, leaves the picker or the
500 ms button visibility window closes.

In The 180, the test uses Gas and H-brake to stop short, then taps
Select on the results screen and confirms a fresh timed attempt.
The zone and vehicle names stay hidden in school menus so they cannot
cover the score or the button labels. The navigation hint reads ARROWS
on touch and keyboard, and D-PAD with a controller.

The driving timer starts at 7 seconds for lesson IDs 5, 12 and 13 and
13 seconds for IDs 8 and 9 in touch mode. Bike lesson 2 starts at 16.
Touch mode advances from driving lesson 11 to 14. The script keeps the
preview and selected lesson in sync when browsing either way. An earlier
save whose last unlock is 13 can still finish that lesson. Both modes
use the same save slots.

On touch, the five cones around the turn in The 180 follow an 8.8 m arc
radius (Android block 71, +35401). The desktop radius is 6 m.

### Bike School graduation

On Android 2.11.311 the rider completes The 360, The 180, Wheelie and
Jump & Stop. Block 120 checks those four scores at +1559 and awards
completion at +10002. Back and Continue both work on the fourth result.
The three prize checks at +12157, +12268 and +12372 count the same four
medals. Desktop and saves that already unlocked Stoppie or Jump & Stoppie
keep the six-lesson path. The [riding tests](../../tests/browser/school-balance.spec.ts)
exercise both paths with touch controls.

## Yard placement

Leaving the interior puts CJ at the scripted foot height of 33.2 m.
The walkable surface is 34.167 m high, 33 mm below the native ped
origin. The old controller missed this surface while the menu hid the
player. The browser recorded a fall to −90 m and an automatic reset
about 38 m away. The visible menu still worked.

The [placement correction](../../src/simulation/characterMovement.ts)
allows the controller gap below a standing ped's origin in addition to
the contact tolerance. The incoming terrain preview and live controller
agree on the same floor. In the regression CJ stays at the scripted
horizontal coordinates, grounded with feet at 34.192 m. At
[the Interdiction station](INTERDICTION.md) the floor is exactly at
the ped origin. Neither case changes the walking step height.

## Air Raid rooftop

Air Raid places CJ's feet inside the roof on two occasions. The opening
uses a height of 56.422 m over a surface at 56.908 m (PC 1857547, Android
1914651). The second uses 56.598 m over 56.906 m (PC 1860925, Android
1918036). Both depths exceeded the normal step height and fell outside
the short check near the character origin.

[CPed::ProcessEntityCollision](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Peds/Ped.cpp#L2028-L2036)
tests from the origin down one metre. On Android the line ends at −1
at `0x58b964` and the collision query runs at `0x58ba0c`. The browser
now covers the full leg for a standing scripted placement. It retains
the short probe for shallow contacts and crouching, then checks headroom
before applying the shift. The [rooftop test](../../tests/browser/zero1-combat.spec.ts)
checks the height and both terrain transitions before the defense starts.

## Graduation

The separate [final lesson test](../../tests/browser/driving-school-final.spec.ts)
stages the introduction flag, access to lesson 16 and the earlier bronze
scores before launch. The desktop test supplies eleven earlier scores.
The touch test supplies ten and leaves global 92 at zero. The final
score and graduation flags start at zero.
The test selects City Slicking, accelerates with W, moves the Super GT
to the outbound and return markers and stops. The script grades the
attempt, registers FAR_1, unlocks the first reward car and returns CJ to
the school. The test checks both the mission counter and story progress.

The assisted journey takes about three seconds and produces an inflated
score. This verifies the two marker checks and the graduation branch.
A separate connected browser run used assisted travel to the school and
automated touch controls for the drive. The route followed the streets
north past the tram tracks, turned east at the top of the hill, crossed
the waterfront checkpoint and returned to the school. The script timed
116.424 seconds, applied no damage penalty and scored 76%. A fresh load
retained all eleven touch scores, the bronze certificate and FAR_1.

## Reference points

Absolute decimal offsets from PC `main.scm` and the supplied modified
Android 2.11.311 `mainv1.scm`. Android evidence is static.

| Event | PC | Android |
| --- | ---: | ---: |
| Check the introduction flag | 1810765 | 1869335 |
| Record the visit and exit | 1811236–1811274 | 1869806–1869844 |
| Place CJ in the yard | 1811497 | 1870067 |
| Advance after lesson 11 | 1826601, to 13 | 1885817, to 14 |
| Create car 506 | 1832672 | 1892077 |
| Check outbound and return markers | 1833144, 1833265 | 1892606, 1892727 |
| Check for stop | 1833321 | 1892783 |
| Update best final score | 1833827–1833850 | 1893289–1893312 |
| Require first graduation, lesson 16 and score above 69 | 1834010–1834046 | 1893470–1893506 |
| Register FAR_1 and mark graduation | 1834464–1834479 | 1893928–1893943 |
| Check scores of at least 70 and enable the first reward car | 1834510–1834722 | 1893974–1894168 |

The desktop reward branch checks 12 scores. The touch branch follows
the APK and checks 11, omitting PC global 92. The three reward checks
use 70, 85 and 100. The [script tests](../../tests/android-mission-orders.test.ts)
check each tier, repeated visits and the older lesson 13 unlock. The
browser tests verified graduation and the first reward in both modes.

```sh
SWEEP_VERIFY_DSKOOL=1 SWEEP_TOUCH=1 npx playwright test driving-school-final.spec.ts --workers=1
SWEEP_VERIFY_DSKOOL=1 SWEEP_TOUCH=0 npx playwright test driving-school-final.spec.ts --workers=1
```
