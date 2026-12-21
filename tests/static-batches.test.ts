import {expect,test,vi} from 'vitest';
import {BufferAttribute,BufferGeometry,CompressedTexture,DataTexture,Group,Matrix4,Mesh,MeshBasicMaterial,PerspectiveCamera,RepeatWrapping,RGB_S3TC_DXT1_Format,RGBA_S3TC_DXT1_Format,Vector3,type Texture,type WebGLRenderer} from 'three';
import {buildingLightingState,buildingMaterial} from '../src/assets/buildingMaterial';
import {TerrainGroups} from '../src/render/terrainGroups';
import {TextureLayers} from '../src/render/textureLayers';
import {placementFade} from '../src/render/placementFade';

/** The calls the array textures make, and nothing drawn. */
function fakeRenderer(){
 const calls:unknown[][]=[],names=['createTexture','texStorage3D','texParameteri','texSubImage3D','compressedTexSubImage3D','deleteTexture'];
 const gl:Record<string,unknown>={};
 for(const name of names)gl[name]=vi.fn((...args:unknown[])=>{calls.push([name,...args]);return {};});
 const listeners:Record<string,()=>void>={};
 const renderer={getContext:()=>gl,state:{bindTexture:vi.fn(),pixelStorei:vi.fn()},extensions:{get:()=>null},capabilities:{getMaxAnisotropy:()=>16},
  domElement:{addEventListener:(name:string,f:()=>void)=>{listeners[name]=f;}}} as unknown as WebGLRenderer;
 return {renderer,calls,listeners,count:(name:string)=>calls.filter(c=>c[0]===name).length};
}
function dxt(size=64){
 const texture=new CompressedTexture([{data:new Uint8Array(size*size/2),width:size,height:size}],size,size,RGBA_S3TC_DXT1_Format);
 texture.wrapS=texture.wrapT=RepeatWrapping;return texture;
}
const lighting=buildingLightingState();
function street(maps:Texture[],options:{balances?:{value:number}[]}={}){
 const {renderer,...gl}=fakeRenderer(),terrain=new TerrainGroups(renderer),root=new Group(),camera=new PerspectiveCamera(60,1,.1,2000);
 const meshes=maps.map((map,i)=>{
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array([9,9,9, -1,0,0, 1,0,0, 0,1,0]),3));
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array([9,9, 0,0, 1,0, 0,i]),2));
  for(const name of ['nativeDay','nativeNight'])geometry.setAttribute(name,new BufferAttribute(new Uint8Array(16).map((_,k)=>k+i),4,true));
  geometry.setIndex([1,2,3]);geometry.addGroup(0,3,0);
  const mesh=new Mesh(geometry,[buildingMaterial(new MeshBasicMaterial({map}),.5,lighting,true,false,options.balances?.[i])]);
  mesh.userData.nativeAtomic=0;mesh.matrixAutoUpdate=false;mesh.matrix.makeTranslation(i*2,0,-20);root.add(mesh);
  return mesh;
 });
 root.updateMatrixWorld(true);camera.updateMatrixWorld();
 /** What three.js would be handed: the batches, and the meshes left to draw themselves. */
 const draw=()=>{
  const out={batches:[] as any[],own:[] as Mesh[]};
  terrain.draw(root,camera,()=>{
   for(const child of root.children)if(child instanceof Mesh){if(child.visible)out.own.push(child);}else for(const mesh of child.children)
    out.batches.push({mesh,range:{...(mesh as Mesh).geometry.drawRange},runs:(mesh as any).batch.runs.slice(0,(mesh as any).batch.used).map((r:any)=>({balance:r.balance,spans:Array.from({length:r.length},(_,i)=>[r.starts[i],r.counts[i]])}))});
  });
  return out;
 };
 return {terrain,root,camera,meshes,draw,...gl};
}
/** The placed corners a batch draws, by its indices. */
function corners(mesh:Mesh){
 const {index,attributes:{position}}=mesh.geometry,{count}=mesh.geometry.drawRange,out:number[][]=[];
 for(let i=0;i<count;i++)out.push(new Vector3().fromBufferAttribute(position,index!.getX(i)).applyMatrix4(mesh.matrixWorld).toArray());
 return out;
}

test('spans with different textures of one shape are one draw, placed, on a layer each, and the scene is left as it was',()=>{
 const {root,meshes,draw,count}=street([dxt(),dxt(),dxt()]),materials=meshes.map(m=>m.material);
 const {batches,own}=draw();
 expect(own).toEqual([]);expect(batches).toHaveLength(1);
 // Copied one after the other, the three are one range; the corner no index names is not copied.
 expect(batches[0].runs).toEqual([{balance:0,spans:[[0,9]]}]);
 expect(corners(batches[0].mesh)).toEqual([0,2,4].flatMap(x=>[[x-1,0,-20],[x+1,0,-20],[x,1,-20]]));
 const {nativeLayer,nativeDay,uv}=batches[0].mesh.geometry.attributes;
 expect([0,3,6].map(i=>nativeLayer.getX(i))).toEqual([0,1,2]);
 expect([...nativeDay.array.slice(12,16)]).toEqual([5,6,7,8]);expect(uv.getY(5)).toBe(1);
 expect(count('texStorage3D')).toBe(1);expect(count('compressedTexSubImage3D')).toBe(3);
 expect(root.children).toEqual(meshes);expect(meshes.every((m,i)=>m.visible&&m.material===materials[i])).toBe(true);
 // Nothing is copied or uploaded twice.
 draw();expect(count('compressedTexSubImage3D')).toBe(3);
});

test('shapes and render states keep apart, and a texture that cannot be a layer leaves its mesh to draw itself',()=>{
 const flipped=dxt();flipped.flipY=true;
 const odd=new CompressedTexture([{data:new Uint8Array(2048),width:64,height:64}],64,64,RGB_S3TC_DXT1_Format);
 const {meshes,draw}=street([dxt(),dxt(32),dxt(),flipped,odd]);
 (meshes[2].material as MeshBasicMaterial[])[0].polygonOffset=true;
 const {batches,own}=draw();
 expect(batches).toHaveLength(3);expect(own).toEqual([meshes[3],meshes[4]]);
});

test('fading, scorched and moved placements draw themselves, and a faded one comes back to its copy',()=>{
 const {root,meshes,draw,terrain}=street([dxt(),dxt(),dxt()]);
 const fade=placementFade(meshes[0],0,0,true);
 draw();const {members}=terrain.batches.stats;expect(members).toBe(3);
 fade.setAlpha(100,true);expect(draw().own).toEqual([meshes[0]]);
 fade.setAlpha(255,false);expect(draw().own).toEqual([]);expect(terrain.batches.stats.members).toBe(members);
 fade.setScorched(true);expect(draw().own).toEqual([meshes[0]]);
 fade.setScorched(false);expect(draw().own).toEqual([]);
 meshes[1].matrix.makeTranslation(3,0,-20);root.updateMatrixWorld(true);
 expect(draw().own).toEqual([meshes[1]]);
 // It keeps moving, or may: it is not copied at every place it passes.
 expect(draw().own).toEqual([meshes[1]]);expect(terrain.batches.stats.members).toBe(members);
});

test('spans blending at their own day/night balance are runs of one batch, following the balance as it changes',()=>{
 const balances=[{value:0},{value:.5},{value:0}],{draw}=street([dxt(),dxt(),dxt()],{balances});
 expect(draw().batches[0].runs).toEqual([{balance:0,spans:[[0,3],[6,3]]},{balance:.5,spans:[[3,3]]}]);
 balances[0].value=balances[2].value=.5;
 expect(draw().batches[0].runs).toEqual([{balance:.5,spans:[[0,9]]}]);
});

test('a new window places the same models again without copying them, and what is long unseen is let go',()=>{
 const {root,meshes,draw,terrain,count}=street([dxt(),dxt()]);
 draw();
 root.remove(meshes[0]);const again=new Mesh(meshes[0].geometry,meshes[0].material);
 again.userData.nativeAtomic=0;again.matrixAutoUpdate=false;again.matrix.copy(meshes[0].matrix);root.add(again);root.updateMatrixWorld(true);
 expect(draw().own).toEqual([]);expect(terrain.batches.stats.members).toBe(2);
 root.remove(again,meshes[1]);
 for(let i=0;i<2400;i++)draw();
 expect(terrain.batches.stats).toMatchObject({batches:0,members:0,layers:{pages:0,layers:0}});expect(count('deleteTexture')).toBe(1);
 root.add(again);root.updateMatrixWorld(true);
 const {batches,own}=draw();expect(own).toEqual([]);expect(corners(batches[0].mesh)[0]).toEqual([-1,0,-20]);
});

test('a batch keeps near the camera, so that a drive across the map does not round its vertices',()=>{
 const {root,meshes,camera,draw}=street([dxt(),dxt()]);
 draw();
 const far=new Matrix4().makeTranslation(2900.1,10.3,-2900.7);
 for(const mesh of meshes){mesh.matrix.premultiply(far);mesh.matrixWorldNeedsUpdate=true;}
 const moved=meshes.map(m=>{const copy=new Mesh(m.geometry,m.material);copy.userData.nativeAtomic=0;copy.matrixAutoUpdate=false;copy.matrix.copy(m.matrix);return copy;});
 root.clear();root.add(...moved);root.updateMatrixWorld(true);
 camera.position.set(2900,10,-2900);camera.updateMatrixWorld();
 const {batches}=draw();
 expect(batches).toHaveLength(1);expect(batches[0].mesh.matrixWorld.elements.slice(12,15)).toEqual([2900,10,-2900]);
 expect(corners(batches[0].mesh)[0][0]).toBeCloseTo(2899.1,5);
});

test('a growing batch keeps every span it holds',()=>{
 const maps=Array.from({length:120},()=>dxt(32)),{draw}=street(maps);
 const {batches,own}=draw();
 expect(own).toEqual([]);
 const drawn=batches.flatMap(b=>{const g=b.mesh.geometry;return b.runs[0].spans.flatMap(([start,count]:number[])=>Array.from({length:count},(_,i)=>new Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(start+i)).applyMatrix4(b.mesh.matrixWorld).x));});
 // Those in view (a 60 degree camera sees about 11 m each side at 20 m) in order.
 expect(drawn.length%3).toBe(0);expect(drawn.slice(0,6)).toEqual([-1,1,0,1,3,2]);
});

test('a failed draw and a lost context leave nothing behind',()=>{
 const {terrain,root,camera,meshes,draw,listeners,count}=street([dxt(),dxt()]);
 expect(()=>terrain.draw(root,camera,()=>{throw Error('Interrupted');})).toThrow('Interrupted');
 expect(root.children).toEqual(meshes);expect(meshes.every(m=>m.visible)).toBe(true);
 expect(draw().batches[0].runs[0].spans).toEqual([[0,6]]);
 const before=count('compressedTexSubImage3D');
 listeners.webglcontextrestored();
 expect(terrain.batches.stats).toMatchObject({batches:0,members:0});
 expect(draw().own).toEqual([]);expect(count('compressedTexSubImage3D')).toBe(before+2);
});

test('switched off, or without a renderer, every mesh draws itself',()=>{
 const {terrain,draw,meshes}=street([dxt(),dxt()]);
 terrain.batches.enabled=false;
 expect(draw()).toEqual({batches:[],own:meshes});
});

test('layers take a texture once, in pages by shape, with its own levels, and convert lazily made ones',()=>{
 const {renderer,calls,count}=fakeRenderer(),layers=new TextureLayers(renderer);
 const released=vi.fn(),lazy=dxt();(lazy.mipmaps as any)[0]={width:64,height:64,data:new Uint8Array(2048),release:released};
 const a=layers.layer(lazy,1)!,b=layers.layer(dxt(),1)!;
 expect(released).toHaveBeenCalledOnce();expect(a.page).toBe(b.page);expect([a.index,b.index]).toEqual([0,1]);
 expect(layers.layer(lazy,5)).toBe(a);expect(a.seen).toBe(5);
 // A 5551 raster with two levels, two bytes a pixel.
 const packed=new DataTexture(new Uint16Array(4) as never,2,2);packed.type=1018 as never;packed.mipmaps=[{data:new Uint16Array(4),width:2,height:2},{data:new Uint16Array(1),width:1,height:1}] as never;
 const c=layers.layer(packed,1)!;expect(c.page).not.toBe(a.page);
 expect(calls.filter(x=>x[0]==='texSubImage3D').map(x=>[x[2],x[6],x[7],x[10]])).toEqual([[0,2,2,0x8034],[1,1,1,0x8034]]);
 // The sweep frees a layer for the next texture, and says which pages went.
 expect([...layers.sweep(3)]).toEqual([c.page.id]);expect(b.gone).toBe(true);expect(a.gone).toBe(false);
 expect(layers.layer(dxt(),6)!.index).toBe(1);expect(count('texStorage3D')).toBe(2);
});
