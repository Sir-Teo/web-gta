# Highjack road streaming

The published web script and the supplied Android 2.11.311 APK ask for the same strip of road data during Highjack (TORENO2). The browser used to discard the request on the assumption that every path file stayed in memory. Its traffic, police, pedestrian and script loaders actually evict files as the player moves.

## The three instructions

| Operation | Published main.scm | APK mainv1.scm |
| --- | ---: | ---: |
| LOAD_PATH_NODES_IN_AREA (0606) | 1926960 | 1979797 |
| RELEASE_PATH_NODES (0607) | 1932966 | 1985807 |
| RELEASE_PATH_NODES (0607) | 1936989 | 1989834 |

Both instruction sets use the same rectangle. The coordinates are approximately (−1695.1, 587.6) and (−1771.3, −1310). The ARM64 handler at `0x42c698–0x42c6d8` sorts X and Y separately. This matters because both corner pairs are reversed.

* `CPathFind::MakeRequestForNodesToBeLoaded` at `0x3fe488` stores a single active rectangle and immediately calls `UpdateStreaming(true)`.
* At `0x3fdf64–0x3fe068` the game adds 3000 to each single-precision coordinate, divides by 750, truncates and clamps to 0–7. It marks both ordinary and script streaming masks. The rectangle covers column 1, rows 2–4 inclusive. The next row starts at 750.
* The stream loop at `0x3fe260–0x3fe300` increments the model ID by eight per row. The files are **nodes17.dat, nodes25.dat and nodes33.dat**. The corresponding streaming IDs are 25528, 25536 and 25544.
* The command at `0x42bed4` and mission cleanup at `0x40e24c` both call `ReleaseRequestedNodes`, which clears the active flag at `0x3f8fa8`. Android updates residency on its next streaming pass.

## Browser behavior

The [path loader](../../src/assets/worldPaths.ts) starts independent reads for the script region. It preserves each loader's own player window and mission vehicle areas. An area also needed by the ordinary window keeps the same decoded nodes after release. The browser removes script-only residency immediately. Archive chunks may remain cached. A late read checks current ownership before publishing any nodes or applying road switches.

The [browser test](../../tests/browser/script-path-requests.spec.ts) runs the original instructions while CJ stays in Los Santos. Before the fix all four consumers kept the corridor empty. Now a remote nearest-node query resolves within 100 m, all three required files survive a local refresh and area 41 stays out. A road closure stored while the corridor is absent applies on load. Reopening it reaches all four maps. Both releases and an interrupted mission restore the original query and leave the local road data intact.

[Unit tests](../../tests/world-paths.test.ts) cover replacement, rounding, shared reads, mission vehicle ownership, late subscribers and a release during a delayed read. [Restart checks](../../tests/path-loader-disposal.test.ts) cover a pedestrian catalog that becomes ready before or after shutdown. Vehicle occupants use only the models and poses, so they release their path subscription as soon as the catalog arrives. Unfinished reads from a disposed loader cannot publish nodes into the next session.

The [Highjack scenario](../../tests/browser/toreno2-highjack.spec.ts) also passes through the motorcycle approach, passenger transfer and delivery. The scenario launches the mission directly and assists travel and speed matching. The APK comparison was static.
