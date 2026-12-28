# Scripted traffic and one-way roads

`SET_CAR_CAN_GO_AGAINST_TRAFFIC` (`073B`) controls the next coordinate path search. With a zero operand the driver looks for a route that has lanes in the direction of travel. Enabling the command restores the default permission to use either direction. Changing the flag leaves the queued nodes alone.

## Android evidence

Static inspection used the supplied APK's `lib/arm64-v8a/libGame.so`, SHA-256 `4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`. Addresses below are ELF virtual addresses.

| Site | Observation |
| --- | --- |
| `0x6d8b40–bf8`, `0x6d8d14–d58` | The vehicle constructor clears both relevant bits in the halfword at vehicle + `0x50b`. |
| `0x439b94`, `0x43a488–49c`, `0x43a804–808` | The two-argument handler clears bit 6 on true and sets it on false. |
| `0x3d3c50–cf0` | `JoinCarWithRoadSystemGotoCoors` passes bit 6 as the first stack argument to `DoPathSearch`, requests eight nodes and then runs `RemoveBadStartNode`. |
| `0x3d21b8–1ec`, `0x3d22ec–3b0` | `PickNextNodeToFollowPath` uses buffered nodes until empty. The next search starts at the staged node, samples bit 6 and requests eight nodes including its origin. |
| `0x3d6c64–ce8`, `0x3de414–550` | Racing refills earlier, with at most three nodes left beyond the staged node. Racing and both searches in `ReconsiderRoute` pass bit 6. |
| `0x3d1ae4–ae8` | `PickNextNodeToChaseCar` passes zero. Target pursuit has its own refresh policy after a coordinate join. |

`DoPathSearch` reads this byte at `0x3f99a8`. Search expands backwards from the goal. At `0x3f9aac–b38` the engine compares the navigation anchor on the expanded slot with the linked node, the predecessor in the direction of travel. If both area and node match, `0x3f9af0` shifts the navigation byte at +11 by three. Either mismatch branches to `0x3f9b00` and leaves the byte unshifted. The mask at `0x3f9b04` therefore selects bits 3–5 on a match (`sameLanes` in [the decoder](../../src/assets/pathNodes.ts)) and bits 0–2 otherwise (`oppositeLanes`). Zero lanes reject the expansion when restricted. Reconstruction at `0x3f9d58–da4` still chooses the first authored link whose cost matches the decrease in distance.

The [scripted coordinate search](../../src/simulation/trafficRoute.ts) tests those fields directly on the expanded slot. The separate lane offset and ambient traffic logic still use `pathDirection`. Restricted searches bypass the unrestricted pursuit cache. Mission vehicles can still take roads closed to random drivers. The existing fallback to straight steering remains possible if no route is found. The browser requires loaded navigation data to construct a drivable link and retains its own graph search and off-road recovery logic.

## Level transitions and script sites

`SET_CAR_AVOID_LEVEL_TRANSITIONS` (`0428`) writes bit 2 directly at `0x424dec`, `0x425278–28c` and `0x4253b8–3bc`. The random, chase and route-following junction selectors read bits 3 and 4 for lane preferences at `0x3cb9ec`, `0x3d20a0` and `0x3d251c`. No bit 2 test was found in those selectors or the vehicle path-search calls. The browser keeps the field without inventing a geographical restriction.

The Android and published web script sets each contain 19 uses of `073B`, including 11 zero operands, and three uses of `0428`, all in `COPCAR`. For example, Android `SCRASH1` sets the restriction at script offset 2134 before `TASK_CAR_DRIVE_TO_COORD` at 2195. The corresponding web `SCRASH3` offsets are 2110 and 2171.

## Regression checks

A streamed area can unload and be decoded again while a car follows its buffered nodes. In that case the same junction has a new object identity. The [refill](../../src/simulation/ScriptCarMissions.ts) now resolves the previous endpoint by area and node number and reconnects the next link there. An absent junction leaves the driver free to steer directly until the next rejoin check. [Route tests](../../tests/script-car-missions.test.ts) reproduce the reload for ordinary, accurate and racing drivers and cover a missing junction.

The [Chromium fixture](../../tests/browser/traffic-path-flags.spec.ts) exercises both directions of the same Los Santos link in area 15. Its anchor is 261 and the raw byte is 2. With the restriction, 272→261 stays direct. For 261→272 both accurate and racing orders take the detour through 270, 269, 268, 267, 266, 265 and 264 after trimming node 261. A fresh unrestricted order takes the direct link again. Separate unit cases advance through the buffer and change the flag before the next search.

[Cop Wheels](COP_WHEELS.md) sets 073B to zero at web offset 2348111. The Packer starts facing south near node 325 in area 55 and the first destination is at y=1397.88. The same raw byte 2 with anchor 324 permits 325→324. Reversing the two fields sent the truck north on a detour before the first delivery. [The route test](../../tests/traffic-route.test.ts) checks the actual seven southbound links into area 47. The NODES15, NODES47 and NODES55 archive entries match the supplied Android files byte for byte.

```sh
npx vitest run tests/{script-car-missions,traffic-route,traffic-route-join,road-traffic}.test.ts
PW_PORT=56403 npx playwright test tests/browser/{traffic-path-flags,script-world-queries,vigilante-route-seed,script-car-drive}.spec.ts --workers=1 --retries=0
```
