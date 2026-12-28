# Fender Ketchup and sliding doors

Mission 84 (CASINO1) used to stall before returning control to CJ. The interpreter was waiting for the driver to reach a point outside the garage. Two browser replays showed CJ already seated, with the car pinned under the door. Correcting the movement distance in `SLIDE_OBJECT` let the scripted drive finish. The assisted browser replay then filled the scare meter, completed the handoff and registered `CASINO1` with $5,000, ten respect and one progress point.

## Finding the stall

The old recording ended at relative offset 2605. That is an instruction repeated throughout the opening conversation, walk, boarding and drive. The decisive state was local 35 at step 9. The drive task (1489) remained active, vehicle 533 stayed near Y 968.82, and the door reached Z 11.438. The target was Y 955.95.

Both scripts raise the door to 15.438 and then lower it by 0.05 on each call while the car drives out. The browser scaled that distance by 50/30, moving about 0.0833 per call. The car had only covered about 5.4 m when the door caught it. With the original 0.05 increment, the car passed Y 964.22 with the door still at 12.638. CJ remained under script control until the drive finished. Vehicle health stayed at 1,000.

## Evidence for the shared command

The Android 2.11.311 arm64 library implements opcode 034E in `CRunningScript::ProcessCommands800To899`. At 0x41BF4C the handler collects eight parameters. It reads the displacement operands directly at 0x41CA0C and 0x41CF9C. The branches through 0x41CFFC compare each remaining distance to the corresponding step and add, subtract or snap to the target. The optional obstruction check follows at 0x41D008. The earlier timing assumption came from Vice City. The pinned gta-reversed PC source still lacks this handler.

The [interpreter](../../src/engine/ScmGameCommands.ts) now applies a single float32 increment per invocation. The [command test](../../tests/scm-checkpoints-and-batch.test.ts) varies the physics timestep and checks positive and negative motion, obstruction and arrival. The [browser obstruction test](../../tests/browser/slide-object-blocked.spec.ts) checks collision with CJ. The change leaves the obstruction option, driving AI, garage model and mission timers intact.

A comparison of MAIN and the mission blocks found 73 calls in each build, across MAIN and 13 missions. Their negation flags and literal movement operands agree after accounting for variable and array references. This comparison excludes streamed programs. It cannot establish that every door opens at the right time in a live session.

| Script event | PC main.scm | APK mainv1.scm |
| --- | --- | --- |
| Attach Johnny and set his health | 2070441–2070473 | 2122384–2122416 |
| Open the door | 2073919 | 2125858 |
| Lower the door during departure | 2073974, 2074210 | 2125913, 2126149 |
| Drive to the street and poll the driving task | 2074338, 2074397 | 2126277, 2126336 |
| Return control | 2074588 | 2126527 |
| Check the bonnet with `09BB` | 2076382 | 2128321 |
| Check the scare meter and award handbrake points | 2076662, 2076991 | 2128601, 2128930 |
| Register the pass and award respect | 2089764–2089806 | 2141699–2141741 |

Offsets are decimal. Johnny has 300 health in the original PC script. The existing [mobile override](../../src/engine/androidMissionOrders.ts) applies the APK value of 600. This run kept that override in place.

## Reproduction and limits

The [browser scenario](../../tests/browser/casino1-garage.spec.ts) launches with city access and plays the opening scene without skipping. It checks that the car clears the moving door before any driving assistance. It stages each turn at a repeatable position and speed on the runway, uses keyboard handbrake and steering inputs and returns the car to the marker after dialogue. The script scores the turns, runs the handoff and awards the pass. No script variables, doors or passenger tasks are forced during play.

## Missing door after a campaign reload

A second fault occurred before the car could move. A 65-pass Green Goo save
still held handle 2 in global 10632. The object was absent, so instruction
2073919 stopped the mission. The same slot had also lost the poster at
handle 3. An isolated launch with a fresh object pool passed.

The first affected save in this route was the 39-pass save after Wear
Flowers in Your Hair. On the 38-pass reload, map doors near Doherty
already held temporary handles when the saved objects replaced the
pool. The old garage records kept those numbers. Leaving the garage
streaming radius removed the restored poster and casino door.

The [PC pool loader](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Pools.cpp#L171-L188)
converts an existing object at the saved reference back to a dummy
before constructing its replacement. In the supplied APK, arm64
`CPools::LoadObjectPool` calls `ConvertToDummyObject` at `0x5674d0`.
The web checkpoint replaces the entire pool. It now releases the old
garage, object-brain and SAM placements at restore time and scans again
with the new pool. Preparing a restore alone leaves the current map intact.

| Script action | PC | Android |
| --- | --- | --- |
| INITIAL creates the casino door | 212401, global 10632 | 280525, global 16180 |
| INITIAL creates the poster | 212438, global 10636 | 280562, global 16184 |
| Mission 37 recreates the poster | 1167725 | 1226211 |
| WUZI_1 deletes the Chinatown gate | 1455190 | 1513826 |

For affected saves the [loader](../../src/simulation/campaignCheckpoint.ts)
copies the two missing props from the current script's INITIAL objects.
It uses the saved handle only when free and below the saved allocator
cursor. It preserves moved objects, other occupants and intentional
deletions such as the Chinatown gate. The repair is written to storage
only when the player saves again.

[Pool regression](../../tests/script-camera-zone.test.ts) ·
[Older slots](../../tests/campaign-checkpoint.test.ts) ·
[Doherty replay](../../tests/browser/doherty.spec.ts) ·
[Four Dragons replay](../../tests/browser/las-venturas-call.spec.ts)

```sh
SWEEP_DOHERTY_FROM=/path/to/doherty.json npx playwright test doherty.spec.ts
SWEEP_DRAGONS_FROM=/path/to/goo.json npx playwright test las-venturas-call.spec.ts --workers=1
```

## Bonnet failure

The mission checks door 0 on the Feltzer. In the supplied Android ARM64 binary,
`09BB` calls `GetDoorStatus` at `0x4469e4` and compares its result with zero.
The getter at `0x6c4830` reads one of six status bytes and returns 4 for an
out-of-range index. An intact open bonnet (status 1) therefore triggers the
same branch as a crumpled or missing one. The hinge angle and vehicle health
do not enter this check. The [mission test](../../tests/script-door-angle.test.ts)
executes the original condition for all five states. The [browser test](../../tests/browser/script-car-components.spec.ts)
partially opens and repairs a real bonnet.

In two assisted Chromium runs we skipped the introduction and observed the
condition while Johnny still had 600 health. Opening the intact bonnet on a
1,000-health car used to leave the mission running. With the fix it immediately
triggered the failure. A separate 29 m/s impact with a staged barrier crumpled
the bonnet (status 2) and left the car at 814 health. In both runs the script
killed and detached Johnny, printed `CAS1_04` and `M_FAIL`, returned control
and awarded nothing. As a control we opened and closed the driver's door while
leaving the bonnet shut. All 105 bonnet checks stayed false and play continued.

Unassisted driving in traffic and live Android timing remain unverified.
