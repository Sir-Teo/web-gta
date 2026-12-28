# Pedestrian searches and customer panic

The Android 2.11.311 and published web scripts each use `GET_RANDOM_CHAR_IN_SPHERE_NO_BRAIN`
(08E5) six times. A successful call hands the customer and the next ordinal to
`customer_panic.scm` (FFPNC, stream 37). The command previously always returned −1.
The comparison used packaged scripts and static ARM64 code from the supplied APK.
Gameplay checks ran in Chromium.

## What the scripts request

| Script | Web offset | Android offset | Radius | Search centre |
| --- | ---: | ---: | ---: | --- |
| casino_ambience | 2085 | 2085 | 50 m | Locals 27–29, written by later guard logic |
| bar_ambience | 2080 | 2084 | 50 m | Locals 12–14, initially zero |
| foodbrains | 814 | 814 | 20 m | CJ's coordinates |
| otb_ambience | 596 | 596 | 20 m | Locals 11–13, initially zero |
| strip_ambience | 2043 | 2045 | 50 m | Club-specific location in locals 19–21 |
| zero_ambience | 450 | 450 | 20 m | CJ's coordinates |

The [bytecode regression](../../tests/random-sphere-ped.test.ts) runs all six published
call sites with controlled coordinates. It checks the worker's actual handle and ordinal.
The bar and betting-shop scripts do not initialize their centres on launch. Their queries
can miss customers far from the origin. The casino's first call has a similar limitation.
The command preserves the input coordinates, including Z.

## Choosing an actor

[NativePedSlots](../../src/simulation/nativePedSlots.ts) follows the 140-slot pool's
allocation cursor (0x4b13cc, 0x58785c, 0x587810). Teleporting or changing from a seated
body to a walker preserves the slot. The browser assigns extra actors higher slots if
all 140 are in use. Script handles retain the browser's existing numbering.

[The five searches](../../src/simulation/ScmMission.ts) visit occupied slots from high to
low and skip mission actors, actors being removed, dying, dead or arrested actors and
group members. A fall alone leaves a pedestrian eligible. Sphere queries use the
pedestrian's origin, including the seat position in a vehicle.

| Command | Selection rule | Result |
| --- | --- | --- |
| 08E5 | No active pedestrian script brain. A pending allocation alone is eligible. | Claim |
| 089E | Model can buy drugs. | Claim |
| 073F | Closest actor of a requested type using a float32 distance limit. | Claim |
| 02DD | First matching walker in the navigation zone, within 5 m of player Z, with no roof, retained vehicle or match to the last zone selection. | Claim |
| 0A3E | First walker inside all six inclusive float32 box faces. A retained vehicle reference is allowed. | Reference only |

[Sphere distance](../../src/simulation/randomPedQueries.ts) must be strictly smaller than
both the radius and the previous limit. 08E5 and 089E truncate the best distance to an
integer after each success (0x442dbc–e18). A pedestrian 2.9 m away therefore keeps the
slot against one 2.1 m away. 073F keeps the fractional distance (0x439d18) and selects
the second actor. 02DD tests buildings and dummies between the root and absolute Z 1000.

The [pedestrian pool](../../src/simulation/ScmPedPool.ts) promotes an existing reference
in place. The script can claim an actor only once until release. Cleanup restores the
model decision maker and leaves the final sense range intact. An ordinary released
passenger leaves through the normal door and speed checks, then wanders. A retained task
or existing sequence prevents a second exit order.

## What was exercised

* [Cluckin’ Bell](../../tests/browser/customer-panic.spec.ts) uses the real interior door,
  shoppers, clerk and a pistol shot. Distinct workers put odd customers in `DUCK_cower`
  and even customers in `handsup`. Leaving releases the actors. A second case checks
  that a running pedestrian brain prevents selection until its thread ends.
* [Task tests](../../tests/customer-panic.test.ts) run FFPNC with the published model,
  animation and decision data. Duck duration −2 disables the timeout. Hands up −2 lasts
  999,999 ms. Both use 20 seconds for −1. Replacement and cleanup release each task's pose.
* [Traffic checks](../../tests/browser/customer-panic.spec.ts) cover a Greenwood passenger
  selected at the seat, a retained task, and an actor first named by 08E5 who walks away
  under the same handle and scanner reference. [Departing recruits](../../tests/browser/seated-group-cleanup.spec.ts)
  retain the occupied slot when CJ is put in the vehicle with passenger index −1.

These checks establish live customer panic in the restaurant. The five other interiors
have script-level coverage. Natural triggers in those venues and live Android gameplay
remain unverified.

## Porch steps and benches

A Grove Street sitter sometimes replaced the looping seat animation with
`XPRESSscratch` and then lost the pose. The pedestrian still had a pavement node,
so the wander logic counted the time sitting as time stuck. Android checks the
active movement task before advancing that counter (0x5b1fb8–2070). The browser
now suspends wander recovery while the attractor owns the task. Stationary waits
have zero target speed. Once the actor departs, a blocked route can trigger
[ordinary recovery](../../tests/ambient-wander-reclaim.test.ts) again.

Seats and steps share the random wait branch at 0x62ad24. Draws 0 through 40
select a [timed sit](../../tests/ped-seat-attractor.test.ts) of 15 to just under
60 seconds. The other draws keep the default 9,999,999 ms and consume no second
sample. The [browser test](../../tests/browser/ped-attractors.spec.ts) checks the
sitting loop, breaking the occupied effect, standing up and leaving the original
queue. A new query can register a fresh effect under the same placement key.
