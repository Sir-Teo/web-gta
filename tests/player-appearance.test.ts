import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {publishedArchiveEntry} from './publishedArchiveEntry';
import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {playerAppearance,PlayerAppearance} from '../src/assets/playerAppearance';
import {stylePlayerHair} from '../src/assets/playerHair';
import {PLAYER_CLASSIC_FILES,readPlayerBaseBody} from '../src/assets/readPlayerBaseBody';
import {nativeUppercaseKey} from '../src/engine/nativeKeyGen';
import {ScmClothes} from '../src/engine/ScmClothes';

const root='public/play/world/files';
const parts=()=>new Map<string,Uint8Array<ArrayBuffer>>(PLAYER_CLASSIC_FILES.map(name=>[name,new Uint8Array(readFileSync(root+'/player/'+name))]));
const items=readFileSync(root+'/data/shopping.dat','utf8').split('section Haircuts')[1].split(/\bend\b/)[0]
 .split('\n').map(line=>line.trim()).filter(line=>line&&!line.startsWith('#')).map(line=>line.split(/\s+/));
const hash=(b:ReturnType<typeof readPlayerBaseBody>)=>createHash('sha256')
 .update(b.model.geometries[1].positions).update(b.textures[1].mips[0].data).digest('hex');

beforeEach(()=>{
 vi.stubGlobal('fetch',async(url:string)=>{
  const file=url.split('/').pop()!;
  expect(['hair.bin','player_face.dxt1','torso.bin']).toContain(file);
  return new Response(readFileSync('public/play/uniforms/'+file));
 });
});
afterEach(()=>vi.unstubAllGlobals());

const haircut=(name:string,model='head')=>({hair:nativeUppercaseKey(name),hairModel:nativeUppercaseKey(model)});
const verticesByModel:Record<string,number>={head:581,highafro:639,wedge:635,slope:634,jheri:662,cornrows:734,
 tramline:654,groovecut:591,mohawk:612,afro:707,flattop:623,elvishair:620};

test.each([false,true])('every barber pair uses its own head and face without changing the base (cutscene %s)',async cutscene=>{
 const files=parts();
 if(cutscene){
  files.set('csplay.dff',await publishedArchiveEntry('csplay.dff'));
  for(const name of ['cs_head.dff','cs_hands.dff'])files.set(name,new Uint8Array(readFileSync(root+'/player/'+name)));
 }
 const base=readPlayerBaseBody(files,{normal:.65,fat:.2,ripped:.15},'classic',cutscene);
 const original=hash(base),seen=new Map<string,string>(),faces=new Map<string,string>();
 expect(items).toHaveLength(33);
 for(const [name,,model] of items){
  const item=await stylePlayerHair(base,haircut(name,model),cutscene),digest=hash(item);
  expect(seen.get(digest),name).toBeUndefined();
  seen.set(digest,name);
  const pixels=item.textures[1].mips[0].data;
  faces.set(name,createHash('sha256').update(pixels).digest('hex'));
  const head=item.model.geometries[1],vertices=head.positions.length/3;
  expect(vertices,name).toBe(cutscene&&model==='cornrows'?722:verticesByModel[model]);
  expect(head.skin!.boneCount).toBe(base.model.geometries[0].skin!.boneCount);
  expect(head.materials.every(m=>m.texture==='face')).toBe(true);
  expect(head.skin!.weights.length).toBe(vertices*4);
  expect(head.skin!.indices.length).toBe(vertices*4);
  expect(head.normals!.length).toBe(vertices*3);
  expect(head.uvs[0].length).toBe(vertices*2);
  expect(head.indices.every(i=>i<vertices)).toBe(true);
  expect(head.meshes!.reduce((n,s)=>n+s.count,0)).toBe(head.indices.length);
  expect(head.materialIds.length*3).toBe(head.indices.length);
  expect(head.positions.every(Number.isFinite)).toBe(true);
  expect(head.normals!.every(Number.isFinite)).toBe(true);
  expect(item.model.geometries[0]).toBe(base.model.geometries[0]);
  expect(item.textures[0]).toBe(base.textures[0]);
 }
 expect(hash(base)).toBe(original);
 expect(faces.get('wedge')).toBe(faces.get('player_face'));
 expect(faces.get('highafro')).toBe(faces.get('highfade'));
 expect(faces.get('afro')).toBe(faces.get('flattop'));
 expect(await stylePlayerHair(base,haircut('unknown'))).toBe(base);
});

test('switching haircuts reuses one decoded body and retrying a rejected installation still works',async()=>{
 const files=[...parts()].map(([name,bytes])=>new File([bytes],name));
 const reads=vi.spyOn(files[0],'arrayBuffer');
 const model=new PlayerAppearance(files,{}),clothes=new ScmClothes();
 const look=(name:string,fat=200)=>{
  clothes.setTextureAndModel(name,'head',1);
  return playerAppearance(fat,50,clothes);
 };
 const install=vi.fn(()=>true);
 await model.update(look('player_face'),install);
 const normal=model.requested;
 expect(install).toHaveBeenLastCalledWith(expect.anything(),false);
 expect(reads).toHaveBeenCalledTimes(1);
 const first=look('tash');
 await model.update(first,()=>false);
 expect(model.requested).toBe(normal);
 await model.update(first,install);
 expect(model.requested).toBe(first);
 expect(install).toHaveBeenLastCalledWith(expect.anything(),true);
 await model.update(look('goatee'),install);
 expect(reads).toHaveBeenCalledTimes(1);
 await model.update(look('goatee',1000),install);
 expect(install).toHaveBeenLastCalledWith(expect.anything(),false);
 expect(reads).toHaveBeenCalledTimes(2);
});

test('a pending preview cannot replace the restored style after a slow file read',async()=>{
 const files=[...parts()].map(([name,bytes])=>new File([bytes],name));
 const model=new PlayerAppearance(files,{}),clothes=new ScmClothes();
 const original=model.requested,install=vi.fn(()=>true);
 const bytes=await files[0].arrayBuffer();
 let start!:()=>void,finish!:(data:ArrayBuffer)=>void;
 const started=new Promise<void>(resolve=>{start=resolve;});
 vi.spyOn(files[0],'arrayBuffer').mockImplementationOnce(()=>new Promise(resolve=>{
  finish=resolve;start();
 }));
 clothes.setTextureAndModel('afro','afro',1);
 const preview=model.update(playerAppearance(0,0,clothes),install);
 await started;
 await model.update(playerAppearance(0,0),install);
 expect(model.installed).toBe(true);
 finish(bytes);
 await preview;
 expect(model.requested).toBe(original);
 expect(install).not.toHaveBeenCalled();
});

test('black tank preview and cancel change only the garment, even with a haircut',async()=>{
 const files=[...parts()].map(([name,bytes])=>new File([bytes],name));
 const model=new PlayerAppearance(files,{}),clothes=new ScmClothes();
 clothes.setTextureAndModel('tash','head',1);
 const preview=async(name:string)=>{
  clothes.setTextureAndModel(name,'vest',0);
  const install=vi.fn((_body:ReturnType<typeof readPlayerBaseBody>,_headOnly:boolean)=>true);
  await model.update(playerAppearance(200,50,clothes),install);
  expect(install).toHaveBeenCalledWith(expect.anything(),false);
  return install.mock.calls[0][0];
 };
 const white=await preview('vest');
 const black=await preview('vestblack');
 const cancel=await preview('vest');
 const pixels=(b:typeof white)=>b.textures[0].mips[0].data;
 const a=pixels(white),b=pixels(black);
 let changed=0;
 for(let i=0;i<a.length;i+=4){
  if(a[i+3]!==b[i+3]||b[i]>a[i])throw Error('Invalid garment shading');
  if(a[i]!==b[i])changed++;
 }
 expect(changed).toBeGreaterThan(1000);
 expect(changed).toBeLessThan(a.length/4);
 expect(hash(black)).toBe(hash(white));
 expect(Buffer.compare(Buffer.from(pixels(cancel)),Buffer.from(a))).toBe(0);
});
