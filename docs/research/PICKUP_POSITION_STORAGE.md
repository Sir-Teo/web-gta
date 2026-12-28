# Captured pickup position storage

CPickups::GenerateNewOne at iOS `0x1001c1be4` stores each coordinate in a signed
16-bit field at eight units per integer. Float32 input is scaled by eight and
truncated toward zero with FCVTZS, saturated to int32, then narrowed by STRH.
Reading the signed short and multiplying by 0.125 recovers the world coordinate.
The pinned reference identifies this field as `CompressedLargeVector<int16, 8>`.

`scripts/research/native-pickup-position.py` executes the native allocation,
conversion, writes and handle generation in Unicorn 2.1.4. It checks executable
SHA-256 `9bc5884cc0f671ad426b2d8143ec3db3a88c78ab756685ed4352af7a08471e78`.
The only intercepted call is the optional nearby render-object factory, which
returns no object. Sixteen fixtures cover fractions, signed zero, float32
boundaries, actual world/interior points, signed-short wrapping and int32
saturation. Native slot allocation is exercised by the capture but is not
reimplemented by this position correction.

Runtime script records and the initial pickup extraction now use this storage
rule. WorldPickups also applies it when deriving positions for drawing and reach,
covering host-created pickups. Existing persistent collection IDs still use the
source coordinates, preserving saved collection keys across this correction.
For example, Verdant's source point (416.9548, 2538.8127, 9.5077) becomes
(416.875, 2538.75, 9.5), while its existing collection ID remains unchanged.

Sixteen capture tests check both the helper and runtime pickup records. The
initial-data test checks Verdant's position and legacy ID. A live collection
boundary test distinguishes source coordinates from the compressed coordinates.
All 3,712 unit tests pass (51 skipped), the build passes and four pickup browsers
pass: drawing/collection/rewards/regeneration, repeated save-disc reporting,
coordinate/dead-ped drop queries, and collection reporting to a script.

This does not resolve Verdant's six-unit save-height discrepancy. Native
CREATE_PICKUP at `0x1001d45c0` only substitutes ground height when Z <= −100;
the supplied Z=9.5077 survives that branch and compresses to 9.5. The broader
pickup allocation/merge behavior is separate from this storage change. The later
[standard-command ground correction](PICKUP_GROUND.md) covers CREATE_PICKUP and
WITH_AMMO. Census classifications are unchanged.

## Dropped weapons and cash on Android

In the supplied Android 2.11.311 arm64 build, `GenerateNewOne` clamps the
truncated integers to signed 16-bit range before storing them
(`0x404f48–0x404fcc`). In normal map coordinates this agrees with the iOS
captures. The browser converts its Z axis to native Y before applying the
asymmetric limits. This Android rule applies to generated weapon and money
drops. Persistent map pickup IDs keep the existing encoding.

The weapon merge test at `0x4076c4–0x407724` uses the candidate before
compression. A new drop uses one stored point for its mesh, camera range,
script queries and collection. Both `GiveUsAPickUpObject` at `0x40337c`
and `CPickup::Update` at `0x4036c4` restore that point from the signed
eighths. Cash placement carries the uncompressed position forward to the
next ground probe.

The on-foot check at `0x403c38–0x403cc4` compares the pickup and pedestrian
origins. Vertical separation must be less than 2 metres and horizontal
squared distance less than float32 1.8. The browser tracks the feet, one
metre below the origin. The [slice tests](../../tests/weapon-drop-slices.test.ts)
check the shared position and the [weapon tests](../../tests/weapon-drops.test.ts)
cover the merge order and both vertical boundaries.

## Picking up a different weapon

Android compares the held weapon type first (`0x40431c`). Matching
ammunition can be collected on a jetpack even if the weapon normally
needs two hands. A different, loaded weapon prompts for confirmation.
An occupied melee slot prompts even with zero ammo, as do slots 3–5.
For those three gun slots, the ammo can transfer before a swap succeeds.
The exchange reloads the held clip at standard skill while preserving
its current weapon state (`0x404aa0–0x404ab0`, `0x6f9930–0x6f994c`).
Even on the refusal path, `ExtractAmmoFromPickup` checks for slots 3–5
(`0x405810–0x40581c`). Refusing a different pistol leaves its rounds in
the pickup.

`CPlayerPed::ProcessControl` (`0x5b7584–0x5b75b4`) samples the firing
state after the weapon update. It skips sniper mode. The last observed
firing frame starts a 1,500 ms delay on switching to a pickup.
An empty slot checks the time at `0x4047e4`. A swap checks it after
the prompt at `0x404ba0`. A pistol's normal on-foot shot has a zero
deadline and can clear before the next sample. A sawn-off with a shell
left stays in the firing state through its shot deadline. The browser
samples on game frames and uses its first-person and attachment state
for the sniper-mode exception.

The [weapon tests](../../tests/weapon-reload.test.ts) distinguish that
state from animation timing and reloading. The [collection tests](../../tests/pickup-collect.test.ts)
check the boundary, clock wrap and transfer order. The [browser tests](../../tests/browser/weapon-pickup-gates.spec.ts)
exercise the slot prompts and a rifle refill on the jetpack.

## Street pickups in campaign saves

Android saves the pickup pool after saving the game clock. Each slot
keeps its deadline, disabled flag, ammo extraction flag and help flag
(`0x56c4e4–0x56c534`, `0x56c5d0–0x56c610`). A pause save leaves the
clock alone. A manual save advances pickup timers by 360 seconds
(`0x606a48`, `0x3eb2d4–0x3eb2ec`).

The browser's full campaign checkpoint stores time relative to its own
clock. For type 2 and 15, the presence of `secondsLeft` means the street
pickup is disabled. Reaching zero or a negative value still requires the
next eligible check to find CJ more than 10 horizontal metres away and
the deadline strictly past. After rearming, the next checkpoint clears
the deadline. Timed one-off pickups keep their existing expiry rules.
An emptied gun can still be exchanged after Resume without granting its
rounds twice or repeating the help message.

Older saves without the flags remain readable. Location-only and short
intro checkpoints reconstruct the world without a saved pickup pool.
The [deadline tests](../../tests/script-pickup-expiry.test.ts) cover
clock changes and linked map placements. Browser checks exercise the
[airstrip jetpack](../../tests/browser/jetpack-pickup-resume.spec.ts)
and [shotgun exchange](../../tests/browser/weapon-pickup-resume.spec.ts)
through suspension, a page reload and Resume.
