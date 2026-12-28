# CJ’s tattoo layers

The two shopping tables in the web game and Android 2.11.311 price 48 tattoos.
Their numeric slots agree. The player dictionary in the supplied APK also has
a texture for `4nation`, which has no price row. The game keeps that texture
available for existing clothes keys without adding a shop item.

| Slot | Body area |
| --- | --- |
| 4, 5 | Left upper and lower arm |
| 6, 7 | Right upper and lower arm |
| 8 | Upper back |
| 9, 10 | Left and right chest |
| 11 | Stomach |
| 12 | Lower back |

## Packaging and rendering

Run `node scripts/content/player-uniforms.mjs <local.apk>` to rebuild the
[pack](../../public/play/uniforms/tattoos.bin) and the uniforms. The extractor
checks the hashes of the player archive and texture database. It decodes each
complete mip chain because a run of transparent DXT5 blocks can span levels.
The gzip payload contains 49 records. Each starts with a little-endian
CKeyGen texture key followed by the 65,536 original bytes of the first
256 × 256 level.

The [renderer](../../src/assets/playerTattoos.ts) requests the pack on the
first equipped tattoo. Android's `CClothesBuilder::ConstructTextures`
(0x540850 in the supplied arm64 libGame.so) reads slots 4 through 12 in
order. A later nontransparent pixel replaces an earlier one.
`BlendTextures` (0x541580) interpolates from the blended body colour
toward the ink by its alpha divided by 255, then truncates each colour
channel. The skin keeps its original alpha. The vest covers the finished
skin. The gameplay and cutscene builders share this layer order.

## Shop and touch layout

Offsets below count bytes from the beginning of each streamed `tattoo.scm`.

| Action | Web | Android |
| --- | ---: | ---: |
| Clear torso for the chair | 2393 | 2646 |
| Restore the top | 4460 | 4757 |
| Buy the selected tattoo | 5361 | 5672 |
| Charge $400 for removal | 7182 | 7133 |
| Clear the selected slot | 7384 | 7335 |

Android reads widget 188 at +13299 and draws the border and preview at
+13356 and +13383. The [touch layout](../../src/ui/touchTattooPreview.ts)
uses the four `WIDGET_POSITION_TATTOO_PREVIEW` entries in the APK's
`assets/data/touchdefault*.cfg`. The web renderer limits horizontal
stretch and moves the frame inward on screens where it would clip.
Desktop retains the script’s original position and opacity.

The [shop tests](../../tests/browser/interior-shops.spec.ts) stage CJ at the
door and chair. They use the actual touch menu to buy Grave and remove a
tattoo in a separate visit. The [body tests](../../tests/browser/player-tattoo.spec.ts)
compare live torso pixels under the vest and on the 61-bone cutscene rig.
The [save test](../../tests/browser/safehouse-save-flow.spec.ts) checks the
restored texture while shopping data is delayed. These checks use Chromium.
A physical Android screen comparison remains open.
