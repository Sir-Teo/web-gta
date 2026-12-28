import type {Page} from '@playwright/test';

/** Inspect the live draw buffers independently of the script's clothes keys. */
export const inspectOutfit=(page:Page,cutscene=false)=>page.evaluate(cutscene=>{
 const game=(window as any).__game,view=game.render().nativeCharacter;
 const hash=(array:ArrayBufferView)=>{
  let result=2166136261;
  for(const b of new Uint8Array(array.buffer,array.byteOffset,array.byteLength))result=Math.imul(result^b,16777619);
  return result>>>0;
 };
 const parts:{slot:number;skeleton:string;vertices:number;texture:string;image:number;triangles:number;geometry:number}[]=[];
 const root=cutscene?game.render().scene:view.owner.root;
 let playerRig:string|undefined;
 if(cutscene)root.traverse((mesh:any)=>{
  if(mesh.userData.nativeAtomic!==1||mesh.skeleton?.bones.length!==61)return;
  const mat=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
  if(mat?.map?.name==='face')playerRig=mesh.skeleton.bones[0].uuid;
 });
 root.traverse((mesh:any)=>{
  const slot=mesh.userData.nativeAtomic;
  if(!mesh.isSkinnedMesh||!Number.isInteger(slot)||cutscene&&mesh.skeleton.bones[0].uuid!==playerRig)return;
  const g=mesh.geometry,map=(Array.isArray(mesh.material)?mesh.material[0]:mesh.material).map;
  if(g.groups.reduce((n:number,group:any)=>n+group.count,0)!==g.index.count)throw Error('Incomplete clothing draw group');
  parts.push({slot,skeleton:mesh.skeleton.uuid,vertices:g.attributes.position.count,texture:map.name,
   image:hash(map.image.data),triangles:hash(g.index.array),geometry:hash(g.attributes.position.array)});
 });
 return parts.sort((a,b)=>a.slot-b.slot);
},cutscene);
