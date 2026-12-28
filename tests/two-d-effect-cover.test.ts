import {expect,test} from 'vitest';
import {readDff} from '../src/assets/dff';
import {EFFECT,readTwoDEffects} from '../src/assets/twoDEffect';
import {publishedArchiveEntry} from './publishedArchiveEntry';

test('Sunset building preserves all three cover types, local offsets and oblique directions',async()=>{
 const model=readDff(await publishedArchiveEntry('sunset07_law2.dff'));
 const cover=model.geometries.flatMap(g=>g.effects??[]).filter(e=>e.type===EFFECT.coverPoint);
 expect(cover.map(e=>e.coverPoint?.type)).toEqual([2,1,0]);
 expect(cover[0].position).toEqual([-13.668212890625,-42.388916015625,-25.337278366088867]);
 expect(cover[0].coverPoint?.direction).toEqual([-.13154274225234985,.9913102388381958]);
 expect(cover[2].coverPoint?.direction).toEqual([.9996820688247681,-.02521454729139805]);
});

test('the cover type is a single byte and malformed cover entries are rejected',()=>{
 const bytes=new Uint8Array(36),v=new DataView(bytes.buffer);
 v.setUint32(0,1,true);v.setUint32(16,EFFECT.coverPoint,true);v.setUint32(20,12,true);
 v.setFloat32(24,-1,true);bytes.set([1,255,255,255],32);
 expect(readTwoDEffects(bytes)[0].coverPoint).toEqual({direction:[-1,0],type:1});
 v.setUint32(20,8,true);
 expect(()=>readTwoDEffects(bytes.subarray(0,32))).toThrow(/cover point needs 12 bytes/);
 v.setUint32(20,12,true);v.setFloat32(28,NaN,true);
 expect(()=>readTwoDEffects(bytes)).toThrow(/Non-finite model coordinate/);
});
