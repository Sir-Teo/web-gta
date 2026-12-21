import {expect,test} from 'vitest';
import {dxt1ToAstc,opaqueDxt1} from '../src/assets/astc';
import {decodeDxt} from '../src/assets/dxt';

/** The specification's decoder, for the blocks the converter writes: 4×4 weights, one partition, RGB ends of 8 bits. */
function decodeAstc(blocks:Uint8Array,width:number,height:number){
 const out=new Uint8Array(width*height*4),blocksX=Math.ceil(width/4);
 for(let block=0;block*16<blocks.length;block++){
  const bit=(n:number)=>blocks[block*16+(n>>>3)]>>>(n&7)&1,bits=(at:number,count:number)=>{let v=0;for(let i=0;i<count;i++)v|=bit(at+i)<<i;return v;};
  const mode=bits(0,11);expect([0x42,0x51]).toContain(mode);expect(bits(11,2)).toBe(0);expect(bits(13,4)).toBe(8);
  const v=Array.from({length:6},(_,i)=>bits(17+i*8,8)),weightBit=(n:number)=>bit(127-n);
  // A darker second end would mean blue contraction, which the converter must never ask for.
  expect(v[1]+v[3]+v[5]).toBeGreaterThanOrEqual(v[0]+v[2]+v[4]);
  const weights:number[]=[];
  if(mode===0x42)for(let i=0;i<16;i++)weights.push([0,21,43,64][weightBit(i*2)|weightBit(i*2+1)<<1]);
  else for(let group=0;group<4;group++){
   let t=0;for(let i=0;i<(group===3?2:8);i++)t|=weightBit(group*8+i)<<i;
   const b=(high:number,low:number)=>t>>>low&(1<<high-low+1)-1;let c:number,trits:number[];
   if(b(4,2)===7){c=b(7,5)<<2|b(1,0);trits=[0,0,0,2,2];}
   else{c=b(4,0);trits=b(6,5)===3?[0,0,0,b(7,7),2]:[0,0,0,b(6,5),b(7,7)];}
   if((c&3)===3){trits[2]=2;trits[1]=c>>>4&1;trits[0]=(c>>>3&1)<<1|(c>>>2&1)&~(c>>>3&1);}
   else if((c>>>2&3)===3){trits[2]=2;trits[1]=2;trits[0]=c&3;}
   else{trits[2]=c>>>4&1;trits[1]=c>>>2&3;trits[0]=(c>>>1&1)<<1|(c&1)&~(c>>>1&1);}
   weights.push(...trits.slice(0,group===3?1:5).map(trit=>trit*32));
  }
  for(let i=0;i<16;i++){
   const x=block%blocksX*4+i%4,y=Math.floor(block/blocksX)*4+(i>>2);if(x>=width||y>=height)continue;
   for(let c=0;c<3;c++)out[(y*width+x)*4+c]=((v[c*2]*257*(64-weights[i])+v[c*2+1]*257*weights[i]+32)>>6)/257+.5;
   out[(y*width+x)*4+3]=255;
  }
 }
 return out;
}
function random(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>24;};}
/** Random blocks of every kind (four colours, three, alike ends), the transparent entry taken out of three-colour ones. */
function opaqueBlocks(count:number,next:()=>number){
 const bytes=Uint8Array.from({length:count*8},next);
 for(let at=0;at<bytes.length;at+=8){
  if(at%5===0)bytes.copyWithin(at+2,at,at+2);
  if((bytes[at]|bytes[at+1]<<8)<=(bytes[at+2]|bytes[at+3]<<8))for(let i=4;i<8;i++){const b=bytes[at+i];bytes[at+i]=b&~((b&b>>>1&0x55)*2);}
 }
 return bytes;
}

test('an opaque DXT1 raster keeps its end colours to the bit and the steps between within two 255ths',()=>{
 const next=random(5);
 for(const [w,h] of [[64,64],[4,4],[1,1],[2,2],[8,1],[13,7],[128,32]]){
  const bytes=opaqueBlocks(Math.ceil(w/4)*Math.ceil(h/4),next);
  expect(opaqueDxt1(bytes,w,h)).toBe(true);
  const expected=decodeDxt(bytes,w,h,'DXT1'),astc=dxt1ToAstc(bytes,w,h),actual=decodeAstc(astc,w,h);
  expect(astc).toHaveLength(bytes.length*2);
  const blocksX=Math.ceil(w/4);let worst=0,ends=0;
  for(let i=0;i<w*h;i++){
   const x=i%w,y=Math.floor(i/w),at=((y>>2)*blocksX+(x>>2))*8,entry=bytes[at+4+(y&3)]>>>(x&3)*2&3;
   let error=0;for(let c=0;c<4;c++)error=Math.max(error,Math.abs(expected[i*4+c]-actual[i*4+c]));
   if(entry<2)ends=Math.max(ends,error);worst=Math.max(worst,error);
  }
  expect(ends).toBe(0);expect(worst).toBeLessThanOrEqual(2);
 }
});

test('a transparent texel counts only inside the level',()=>{
 // Three-colour mode (the first end the lesser), the transparent entry in the last column of the first row.
 const block=Uint8Array.of(0,0,255,255,0b11000000,0,0,0);
 expect(opaqueDxt1(block,4,4)).toBe(false);expect(opaqueDxt1(block,3,4)).toBe(true);
 const below=Uint8Array.of(0,0,255,255,0,0b11,0,0);
 expect(opaqueDxt1(below,4,1)).toBe(true);expect(opaqueDxt1(below,1,2)).toBe(false);
 // The same entry is a colour in four-colour mode.
 expect(opaqueDxt1(Uint8Array.of(255,255,0,0,255,255,255,255),4,4)).toBe(true);
 expect(()=>dxt1ToAstc(block.subarray(1),4,4)).toThrow('mip');
});
