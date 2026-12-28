# CJ’s wardrobe

The web and Android 2.11.311 shopping tables agree on the texture, model and slot
of all 258 clothing entries. The regular outfit uses 151 of those entries.

| Part | Texture slot | Entries | Raster size |
| --- | ---: | ---: | ---: |
| Tops | 0 | 68 | 256 × 256 |
| Legwear | 2 | 45 | 128 × 256 |
| Footwear | 3 | 38 | 64 × 64 |

## Rebuilding from the supplied APK

Run `node scripts/content/player-wardrobe.mjs /path/to/local.apk` from the repository root.
The [archive reader](../../scripts/content/player-archive.mjs) verifies the player model
archive, texture database, index and dictionary. The [packer](../../scripts/content/player-wardrobe.mjs)
also checks the Android shopping table. It follows texture aliases and decodes the
run-length encoded mip chains. Each gzip pack contains keyed geometry and top-level
DXT1 or DXT5 rasters. The game loads each part on demand. The starting vest, jeans
and sneakers use the existing base files.

[Garment selection](../../src/assets/playerWardrobe.ts) preserves the saved keys.
The Android `clothes.dat` boot rule uses the `worktrboot` shape under biker or boxing
footwear while retaining the trousers' texture. Bare legs and short styles keep
their own cut. Skin and [tattoos](PLAYER_TATTOOS.md) sit under the garment alpha.
The same three body shapes blend for gameplay and cutscenes.

## Accessories

| Part | Texture slot | Entries |
| --- | ---: | ---: |
| Chains | 13 | 12 |
| Watches | 14 | 12 |
| Glasses and face coverings | 15 | 17 |
| Headwear | 16 | 57 |

The wardrobe packer also produces `accessories.bin`. It contains 98 keyed
textures and 48 models including the alternate fits, head shapes and cutscene
variants. Raster dimensions follow each alias to its source. Five orientations
of one cap can share the same texture. The `neck` and `cowboy` models store the
normal clump first, so the assembler reads each variant by frame name.

[Accessory selection](../../src/assets/playerAccessories.ts) keeps CJ’s saved
keys intact when a shirt changes his chain or watch shape. The motorcycle
helmet uses the flat-ear head and hides glasses. Removing it restores the
glasses and the hair shape. Covered hair retains the face texture.

The [asset tests](../../tests/player-accessories.test.ts) fit each entry
on both the 32-bone gameplay rig and the 61-bone cutscene rig. The [browser
sweep](../../tests/browser/player-accessories.spec.ts) checks a single
on-demand download, the live skeleton, combined outfits, cutscene textures
and graphics resource disposal. The Binco touch test cancels a dog-tag
preview, reopens it and checks the $10 charge. The safehouse test reloads
all four accessories with the medic uniform and removes the uniform to
check the underlying hoodie fit.

## Barber

The Android shopping table pairs 33 face keys with 12 head shapes. Some
styles share pixels. High Afro and High Fade, for instance, differ in shape.
The default head and its cutscene counterpart use the existing player files.
The packer stores the 128 × 128 Android face in `player_face.dxt1` (8 KiB).
`hair.bin` holds the remaining 32 texture entries and 11 pairs of gameplay
and cutscene models. The first non-default style triggers that download.

[The barber](../../src/assets/playerHair.ts) blends the selected head with the
same body ratios as the torso and remaps its weights to the current skeleton.
The [asset tests](../../tests/player-appearance.test.ts) check every pair on
both skeletons. The [browser tests](../../tests/browser/player-hair.spec.ts)
check all 33 live previews, cancel while the pack is in flight and reload
INTRO1A with three styles. Cornrows use 734 vertices in gameplay and 722 in
the cutscene. The face pixels stay the same across the transition.

## Special outfits

Run `node scripts/content/player-uniforms.mjs /path/to/local.apk` for slot 17 and
the tattoo overlays. Both packers check the hashes of the supplied shopping
table, clothing rules, model archive and player texture database. The [outfit
table](../../src/assets/playerUniform.ts) maps each special texture and model
to the pieces specified by `clothes.dat`.

| Saved texture | Model | Parts used |
| --- | --- | --- |
| `valet`, `croupier` | `valet` | Two jacket textures, black suit trousers and dress shoes |
| `policetr`, `medictr` | Same as texture | Shared shirt shape, separate shirt layers and trouser models, dress shoes |
| `garageleg` | `garagetr` | Mechanic top, work trousers and grey boots |
| `countrytr` | `countrytr` | Country shirt, overalls and grey boots |
| `pimptr` | `pimptr` | Matching jacket, trousers and shoes |
| `gimpleg` | `gimpleg` | Full suit with gloves and a separate cutscene mask |
| `balaclava` | `balaclava` | Replaces the head and preserves the regular outfit |

The [live outfit tests](../../tests/browser/player-uniform.spec.ts) compare draw
buffers while switching and removing these outfits. The full mask uses one draw
group and loads `cs_gimpmask.dff` on the cutscene skeleton. The regular head
regains its original two groups on removal. Police and medic trouser material
spans agree on both lighting coefficients used by the character shader.

### Wardrobe access after loading

In the bundled script, INITIAL clears 14 words starting at byte 10196.
WARROBE reads the first six for the stores and the last eight for the special
rewards. The balaclava is a mission item. Full campaign saves already capture
this script memory. Short saves now retain these flags alongside the shopping
record. An older short save without the flags still loads its outfit and
receipts. It cannot recover unlocks that were never recorded.

The [safehouse regression](../../tests/browser/safehouse-save-flow.spec.ts)
stages a medic unlock and ordinary clothes, saves at the disc, reloads the page
and checks both the uniform and the clothes underneath. A separate touch test
stages the medic reward alone and exercises preview, cancellation and confirmation
in the actual wardrobe menu. Neither test completes the reward mission.

## Paying once

The supplied `wardrobe.scm` sets the selected price to zero at offset 5290, buys
the item at 5297 and clears the modifier at 5323. Android's `CShopping::AddPriceModifier`
(arm64 0x44ef7c) changes the loaded price immediately. Removing the override at
0x44f17c affects the next catalog load. Updating only the stored override had charged
a second $45 when CJ put an owned green hoodie back on.

The [browser tests](../../tests/browser/player-wardrobe.spec.ts) stage the entrance
positions and unlocks, then tap the actual fitting room menus. Binco previews the hoodie
with $600 still in hand and charges $45 on confirmation. The home case starts with
a paid hoodie and a different shirt equipped. The wardrobe leaves $555 in hand and
$45 in clothing spending. A separate sweep changes all 151 entries and inspects the
rendered textures, draw groups and skeletons. The [cutscene check](../../tests/browser/player-tattoo.spec.ts)
compares the tattoo, shorts and boots on the two rigs.

Free-roaming customers can cross a scripted fitting room shot. The browser temporarily
hides customers between the lens and CJ during that draw, then restores visibility.
This is a browser adjustment for the local wandering behavior. It leaves the cashier
and other mission characters alone. On landscape touch screens the confirmation
instructions appear under the price panel so CJ’s face stays visible.

These checks used the supplied archive and Chromium touch emulation. They do not
establish frame-by-frame equivalence on an Android device.
