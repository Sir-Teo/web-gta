import { requireAsset } from './binary';
/* A DXT1 raster as ASTC 4×4, for a GPU that samples ASTC and not S3TC: an iPhone's, an iPad's, and most Android phones'
 * of the last ten years. An opaque DXT1 block is two colours and sixteen steps between them, which an ASTC block says as
 * well, so nothing is searched for or fitted: the end colours are kept to the bit and the steps between are within two
 * 255ths (ASTC's weights are 64ths). That is one byte a texel where the 5551 decode takes two, with no colour narrowed to
 * five bits, and the GPU's texture cache holds twice as much of the scene. A block with transparent texels has no such
 * twin (its black would bleed into the filtered edge differently), so a raster with one keeps the 5551 decode. */

/** Block mode, one partition, RGB end colours at eight bits: the first word's low bits, by the weights' range. */
const HEADER_4 = 0x42 | 8 << 13, HEADER_3 = 0x51 | 8 << 13;
const LOW_BITS = 0x55555555;
const expand5 = (v: number) => (v << 3) | (v >>> 2), expand6 = (v: number) => (v << 2) | (v >>> 4);
function reverse32(v: number) {
  v = (v >>> 1 & 0x55555555) | (v & 0x55555555) << 1;
  v = (v >>> 2 & 0x33333333) | (v & 0x33333333) << 2;
  v = (v >>> 4 & 0x0f0f0f0f) | (v & 0x0f0f0f0f) << 4;
  v = (v >>> 8 & 0x00ff00ff) | (v & 0x00ff00ff) << 8;
  return v >>> 16 | v << 16;
}
/** The byte that packs five base-3 digits (ASTC's integer sequence encoding), by their value with the first digit
 * lowest: the specification's decoder, turned round. */
const TRITS = (() => {
  const table = new Uint8Array(243);
  for (let t = 255; t >= 0; t--) {
    const bit = (n: number) => t >>> n & 1, bits = (high: number, low: number) => t >>> low & (1 << high - low + 1) - 1;
    let c: number, t0: number, t1: number, t2: number, t3: number, t4: number;
    if (bits(4, 2) === 7) { c = bits(7, 5) << 2 | bits(1, 0); t4 = t3 = 2; }
    else { c = bits(4, 0); if (bits(6, 5) === 3) { t4 = 2; t3 = bit(7); } else { t4 = bit(7); t3 = bits(6, 5); } }
    const at = (n: number) => c >>> n & 1;
    if ((c & 3) === 3) { t2 = 2; t1 = at(4); t0 = at(3) << 1 | at(2) & ~at(3); }
    else if ((c >>> 2 & 3) === 3) { t2 = 2; t1 = 2; t0 = c & 3; }
    else { t2 = at(4); t1 = c >>> 2 & 3; t0 = at(1) << 1 | at(0) & ~at(1); }
    table[t0 + 3 * t1 + 9 * t2 + 27 * t3 + 81 * t4] = t;
  }
  return table;
})();
/** The two-bit entries of a block's indices that fall inside a level narrower or shorter than its blocks. */
function insideMask(columns: number, rows: number) {
  const row = columns >= 4 ? 0xff : (1 << columns * 2) - 1;
  let mask = 0;
  for (let y = 0; y < Math.min(4, rows); y++) mask |= row << y * 8;
  return mask;
}
/** Whether every texel of a DXT1 level is opaque: no block in three-colour mode uses its transparent entry. */
export function opaqueDxt1(bytes: Uint8Array, width: number, height: number) {
  const blocksX = Math.ceil(width / 4);
  for (let offset = 0, block = 0; offset < bytes.length; offset += 8, block++) {
    if ((bytes[offset] | bytes[offset + 1] << 8) > (bytes[offset + 2] | bytes[offset + 3] << 8)) continue;
    const indices = bytes[offset + 4] | bytes[offset + 5] << 8 | bytes[offset + 6] << 16 | bytes[offset + 7] << 24;
    const transparent = indices & indices >>> 1 & LOW_BITS;
    if (transparent && transparent & insideMask(width - block % blocksX * 4, height - Math.floor(block / blocksX) * 4)) return false;
  }
  return true;
}
/** An opaque DXT1 level (opaqueDxt1) as ASTC 4×4 blocks. */
export function dxt1ToAstc(bytes: Uint8Array, width: number, height: number) {
  requireAsset(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && bytes.length === Math.ceil(width / 4) * Math.ceil(height / 4) * 8, 'Incorrect compressed mip size.');
  const out = new Uint32Array(bytes.length / 2);
  for (let offset = 0, word = 0; offset < bytes.length; offset += 8, word += 4) {
    const c0 = bytes[offset] | bytes[offset + 1] << 8, c1 = bytes[offset + 2] | bytes[offset + 3] << 8;
    const indices = bytes[offset + 4] | bytes[offset + 5] << 8 | bytes[offset + 6] << 16 | bytes[offset + 7] << 24;
    let r0 = expand5(c0 >>> 11), g0 = expand6(c0 >>> 5 & 63), b0 = expand5(c0 & 31), r1 = expand5(c1 >>> 11), g1 = expand6(c1 >>> 5 & 63), b1 = expand5(c1 & 31);
    // The brighter end comes second: the other way round, ASTC reads the pair as blue-contracted.
    const swapped = r1 + g1 + b1 < r0 + g0 + b0;
    if (swapped) { let t = r0; r0 = r1; r1 = t; t = g0; g0 = g1; g1 = t; t = b0; b0 = b1; b1 = t; }
    let header = HEADER_4, weights: number;
    if (c0 >= c1) {
      // DXT1's entries 0, 1, 2, 3 stand 0, 3, 1 and 2 thirds along. (Alike ends are one colour, whatever the entry.)
      const low = indices & LOW_BITS, high = indices >>> 1 & LOW_BITS;
      weights = low << 1 | (low ^ high);
      if (swapped) weights = ~weights;
      weights = reverse32(weights);
    } else {
      // Three colours: 0, 1, 2 stand 0, 2 and 1 halves along, base-3 digits packed five to a byte.
      header = HEADER_3;
      let stream = 0;
      for (let group = 0; group < 4; group++) {
        let value = 0;
        for (let digit = Math.min(4, 15 - group * 5); digit >= 0; digit--) {
          const entry = indices >>> (group * 5 + digit) * 2 & 3, step = entry === 1 ? 2 : entry === 2 ? 1 : 0;
          value = value * 3 + (swapped ? 2 - step : step);
        }
        stream |= (group === 3 ? value : TRITS[value]) << group * 8;
      }
      weights = reverse32(stream);
    }
    // Bits 17 to 64 hold r0 r1 g0 g1 b0 b1, a byte each; the weights fill the block from its last bit backwards.
    out[word] = header | r0 << 17 | r1 << 25;
    out[word + 1] = r1 >>> 7 | g0 << 1 | g1 << 9 | b0 << 17 | b1 << 25;
    out[word + 2] = b1 >>> 7;
    out[word + 3] = weights;
  }
  return new Uint8Array(out.buffer);
}
