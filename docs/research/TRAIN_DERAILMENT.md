# Freight derailment and HAS_TRAIN_DERAILED

Opcode `0981` already reads the selected carriage's `notOnARailRoad` flag through `ScmGameCommands`, `ScmMission` and the vehicle host. Android ARM64 `0x446108–446158` reads one vehicle handle, then `0x446d70–446d7c` tests bit 0 of byte `+0x771` and calls `UpdateCompareFlag` at `0x4470c8`. This is bit 8 of the train flags at `+0x770`. The local PC reference in `Control/script12.cpp` calls the field `bDerailed`.

## Two callers in each script set

The offsets below are decimal bytes from the start of each main script file. The global operands are byte offsets. Scanning the main code, 151 Android or 135 PC missions and 78 streamed scripts per version found no additional calls.

| Location | Supplied Android mainv1.scm | Published main.scm | Effect |
| --- | --- | --- | --- |
| MAIN | 85416, global 248 | 79344, global 252 | After the city and model 537/538 checks, require the vehicle to be out of water and **not** derailed to offer Freight. |
| FREIGHT, mission 126, +2105 | 2994423, global 188 | 2951798, global 192 | If derailed, jump to +2802 or +2819 respectively. Clear the timer and counters, reset the camera and display M_FAIL and FREI_06. |

## What triggers the flag

* Android `CTrain::ProcessControl` at `0x6d4b48–6d4cd0` tests the player engine's absolute speed after the controls and resistance update. Above 0.95 native units per step it triggers shake. Only above 1 (50 m/s) can the train derail. The dot product of the two normalized 3D segments ending at the previous rail index must be below 0.996.
* At `0x6d4cd8–6d4d34` each carriage gets a 100 m vertical probe from its origin **before** the rail pose advances. Only buildings count. One roof anywhere along the linked train suppresses derailment. The web probe uses the rail query's map classification and ignores sensors. Standalone physics scenes without a map registry use solid fixed geometry.
* At `0x6d4d38–6d4d7c` the game sets the bit for every linked carriage and restores physical motion. At `0x6d53a0–6d54e4` the engine derives velocity and the shortest signed yaw change from the next rail transform. The usual per-axis clamps of ±2 and ±0.1 apply only while staying on rails. The same sequence appears in the local PC `Vehicles/train.cpp` in `IsInTunnel` and `ProcessControl`.
* The browser transfers those speeds to dynamic Rapier bodies, starting from the previous pose. Following carriages keep their latest velocities. Rapier supplies subsequent motion and collision response, so exact crash trajectories may differ from Android.

## Browser checks

`tests/browser/train-derailment.spec.ts` uses the shipped track at bend 308 with a type 10 freight train and an overhead sensor. It starts the actual job and sets 60 m/s, then samples the fleet step before contact impulses. Both vehicles change from rail to dynamic, both handles report derailment, and the engine starts turning at approximately −1.0801 rad/s. The job fails and the touch prompt disappears.

The Unity Station case checks a terrain swap with the driver aboard, then a normal exit and grounded CJ. While the driver collider is disabled, rails establish height. A derailed train instead uses the vehicle hull clearance check. The browser formerly retried the swap against the hidden pedestrian and eventually forced installation.

For a rolled carriage the browser keeps the longitudinal door position and places CJ one metre beyond the hull, perpendicular to the horizontal forward direction. This includes the projected roof or floor as well as the width. The Rapier cases in `tests/native-train.test.ts` check both sides and a partial roll against a standing capsule. Exact Android exit placement remains unverified.

The supplied APK was inspected as data only. Local reproduction scripts and logs are under `artifacts/apk-checks/train-derailment/`. Run `python3 artifacts/apk-checks/train-derailment/verify.py` with Capstone and pyelftools, then `node artifacts/apk-checks/train-derailment/sites.mjs` from the project root. The library SHA-256 is `4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`.
