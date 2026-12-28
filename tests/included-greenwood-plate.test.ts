import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {GREENWOOD_FILES,decodeIncludedGreenwood,type GreenwoodFiles} from '../src/assets/includedGreenwood';
import {decodeNamedTextures} from '../src/assets/modelTextures';
import {plateTextTexture} from '../src/vehicle/nativeCarPlates';

const files=Object.fromEntries(GREENWOOD_FILES.map(name=>[name,new Uint8Array(readFileSync('public/play/vehicles/greenwood/'+name))])) as GreenwoodFiles;

test('the bundled Grove Street Greenwood replaces both blank textures from its own vehicle dictionary',()=>{
 const assets=decodeIncludedGreenwood(files);
 expect(assets.textures).toHaveLength(15);
 const [front,back]=['carplate','carpback'].map(name=>assets.textures!.find(t=>t.name===name)!);
 expect(assets.plate).toEqual({text:expect.stringMatching(/^[A-W]{2}[0-8]{2} [0-8][A-W]{2}$/),design:2});
 const raw=decodeNamedTextures(['carplate','carpback','platecharset','plateback3'],files['vehicle.txd']);
 const raster=(name:string)=>raw.find(r=>r.name===name)!;
 for(const name of ['carplate','carpback'])expect(raster(name).mips[0].data.every(n=>n===255)).toBe(true);
 expect(front.mips).toEqual(plateTextTexture(assets.plate!.text,raster('platecharset')).mips);
 expect(front.mips[0].data.some(n=>n<100)).toBe(true);
 expect(back.mips).toEqual(raster('plateback3').mips);
 expect([front.filter,back.filter,back.addressU,back.addressV]).toEqual([1,2,3,3]);
 expect(assets.lightsOnTexture?.name).toBe('vehiclelightson128');
});
