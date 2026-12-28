# Population refresh at the mod shop

`MANAGE_ALL_POPULATION` (0A13) synchronously checks map objects at the current world focus. The name can be misleading. The full pass visits live objects and then map placeholders, called dummies. It does not replenish street traffic or pedestrians.

The supplied Android scripts and published browser scripts each contain one call, in the streamed `carmod1.scm` thread `CARMOD`. The offsets are decimal bytes from the beginning of that script.

| Command | Android `scriptv1.img` | Browser `script.img` |
| --- | ---: | ---: |
| MANAGE_ALL_POPULATION | 9993 | 9869 |
| RESTORE_CAMERA_JUMPCUT | 9995 | 9871 |
| CLEAR_LOADED_SHOP | 9997 | 9873 |
| SET_FADING_COLOUR 0 0 0 | 9999 | 9875 |
| DO_FADE 1000 1 | 10007 | 9883 |

The refresh happens after the script selects the car's heading and before the picture returns. It can restore the original door and its collision without waiting for a periodic map scan.

## Static Android evidence

Addresses refer to the supplied v2.11.311 ARM64 `libGame.so`, SHA-256 `4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`. The library was read as data.

- The 2500–2599 dispatcher at 0x4474cc–fc selects entry 79, which calls `CPopulation::ManageAllPopulation` at 0x448af0. Other callers include `CStreaming::LoadScene` at 0x3b352c and `CEntryExit::TransitionFinished` at 0x3e8c04. Normal population updates instead call the sliced routine at 0x5bf574. That path also manages pedestrians at 0x5bf9fc.
- The full pass samples `FindPlayerCentreOfWorld` once at 0x5c1b8c. Android checks the camera generation flag, remote vehicle, occupied vehicle and ped origin in that order at 0x4b0220–2d0. The remote vehicle check precedes the occupancy test in this build.
- The object pass skips the object in CJ's Hold task (0x5c1bb0–1c48). `ManageObject` checks `CanBeDeleted` at 0x5c1260 and handles temporary debris separately. A paired map object returns to its dummy only when **both** its current origin and the original placement are strictly beyond the model's radius (0x5c1364–1420).
- `ConvertToDummyObject` at 0x5c14e8–1564 first checks the original dummy's collision sphere for nearby vehicles and pedestrians. A nonzero count stops conversion. The test uses a strict 3D distance less than the sum of the two bounding radii (0x4cf1cc–218).
- The second pass considers visible dummies in the current area or area 13. It admits distances strictly below **80 m**, or **750 m** for `MI_SAMSITE` and `MI_SAMSITE2` (0x5c1c50–1d48). At exactly the threshold an existing live object stays live and a dummy stays a dummy.
- `ConvertToRealObject` calls `TestSafeForRealObject` and stops on unsafe placement or failed allocation (0x5c1714–24). This direction requires actual vehicle geometry overlap after a sphere check (0x5c2100–2184). `CDummyObject::CreateObject` asks for a script brain at 0x5387e4.

## Browser implementation and checks

The host already refreshed script-brain objects, SAM sites and garage doors. The command now requires its adapter. The three groups share one focus, release distant objects before allocating replacements, and skip creations when the pool is full. The garage test measures the actual door placement in 3D. A garage centre is used only to narrow the candidate search. The loaded scene supplies the original placement's sphere, visibility and collision model. A release blocked by a pedestrian or vehicle is retried on a later scan. The refresh does not advance SAM guidance or fire missiles.

Each adopted object inherits its IPL area. A nearby exterior door or launcher retained across an interior transition therefore stays hidden with its collision disabled in that interior. Shared placements keep area 13. When a streamed window brings back a visible copy of an active SAM site, the next scan hides that copy and retains the existing handle and heading. If the first transfer failed, the map still owns the mesh and collision until a retry succeeds.

The browser represents adopted map objects with temporary records tracked by placement key. This pass handles those three groups only. It does not model every Android pool slot, the unrelated temporary debris timers, or the camera generation override. Asynchronous scene preparation and the regular browser scan intervals remain separate. Contact uses available Rapier collision shapes, so a missing collision model or unsupported shape pair can miss a native contact.

`tests/manage-population.test.ts` checks strict distances, moved objects, mission ownership, a blocked release and allocation at capacity. `tests/browser/manage-population.spec.ts` replays the published instruction at Idlewood's open Pay 'n' Spray. It inspects the real map collider as a Premier obstructs the doorway, leaves, and returns, all within one script tick. This isolates the command from the rest of the mod shop transaction. The existing Transfender, respray, bomb shop and SAM tests exercise normal gameplay around the same objects.

`tests/browser/sam-site.spec.ts` explicitly restores the original Area 69 placement to simulate its reappearance. It checks that a refresh hides the duplicate, preserves the exterior launcher's handle and lets the same launcher turn toward CJ and fire. The test does not force a complete terrain reload.
