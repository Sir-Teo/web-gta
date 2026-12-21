import {BufferAttribute,BufferGeometry,Group,Matrix4,Mesh,Texture,Vector3,type Material,type MeshBasicMaterial,type WebGLRenderer} from 'three';
import {buildingBatch,type BuildingBatch} from '../assets/buildingMaterial';
import {TextureLayers,type Layer,type LayerPage} from './textureLayers';

/* A street is several hundred opaque building spans of sixty-odd triangles, and the call costs more than what it draws.
 * Nearly all of them share their render state and their texture's shape with others in view, so those are drawn together:
 * a span's texture becomes a layer of an array (textureLayers), its vertices are copied once, placed, into the buffers of
 * that array and state, and each frame's visible ones go to the driver as one multi-draw. The scene itself is not changed.
 * Which placements and spans are drawn stays with sceneVisibility and TerrainGroups, and a span that fades, glows with
 * scorching, reflects or moves is drawn by its own mesh as before. */

/** Vertices copied a frame at most, so a new window of streamed models does not cost one long frame. */
const VERTICES_A_FRAME=30000;
/** Frames a span is kept after it was last in view: a look over the shoulder does not copy the street again. */
const KEPT_FRAMES=1800,SWEEP_FRAMES=300;
/** Metres the camera goes from the point a batch's vertices are kept relative to before the batch is copied afresh: a
 * float's steps are 0.03 mm there, and 0.2 mm across the map, which shows as a crawl in a paving's texture. */
const REACH=512;

/** One span's copy: where its indices and vertices lie in its batch, and the last frame that drew it. */
interface Member {start:number;count:number;first:number;vertices:number;seen:number;dead:boolean;layer?:Layer}
/** One mesh slot as last looked at. Anything that changes underneath it makes it look again. */
interface SlotRecord {material:Material;version:number;order:number;batch?:Batch;building?:BuildingBatch;member?:Member;layer?:Layer}
interface MeshRecord {matrix:Matrix4;slots:SlotRecord[];fixed:boolean}
/** The visible spans that blend at one day/night balance. */
interface Run {balance:number;starts:Int32Array;counts:Int32Array;length:number}

type MultiDraw={multiDrawElementsWEBGL(mode:number,counts:Int32Array,countsOffset:number,type:number,offsets:Int32Array,offsetsOffset:number,drawCount:number):void};
const byteOffsets={array:new Int32Array(64)};
function drawRuns(this:BatchMesh,renderer:WebGLRenderer,_scene:unknown,_camera:unknown,_geometry:unknown,material:Material){
 // three.js has just drawn the first range, which leaves this batch's program, uniforms and buffers bound.
 const gl=renderer.getContext() as WebGL2RenderingContext,multi=renderer.extensions.get('WEBGL_multi_draw') as MultiDraw|null;
 const {runs,used}=this.batch;
 for(let r=0;r<used;r++){
  const run=runs[r],from=r?0:1,length=run.length-from;
  if(r&&this.batch.building.dayNight)(renderer.properties.get(material) as {currentProgram:{getUniforms():{setValue(gl:unknown,name:string,value:number):void}}}).currentProgram.getUniforms().setValue(gl,'buildingNight',run.balance);
  if(length<1)continue;
  if(byteOffsets.array.length<run.length)byteOffsets.array=new Int32Array(run.starts.length);
  let indices=0;
  for(let i=from;i<run.length;i++){byteOffsets.array[i]=run.starts[i]*4;indices+=run.counts[i];}
  if(multi)multi.multiDrawElementsWEBGL(gl.TRIANGLES,run.counts,from,gl.UNSIGNED_INT,byteOffsets.array,from,length);
  else for(let i=from;i<run.length;i++)gl.drawElements(gl.TRIANGLES,run.counts[i],gl.UNSIGNED_INT,byteOffsets.array[i]);
  renderer.info.render.calls+=multi?1:length;renderer.info.render.triangles+=indices/3;
 }
}
class BatchMesh extends Mesh<BufferGeometry,Material> {
 constructor(readonly batch:Batch,material:Material){
  super(new BufferGeometry(),material);
  this.frustumCulled=false;this.matrixAutoUpdate=this.matrixWorldAutoUpdate=false;
  this.onAfterRender=drawRuns as unknown as Mesh['onAfterRender'];
 }
 // The placements' own meshes answer ray tests.
 override raycast(){}
}

const LAYOUT=[['position',3,Float32Array,false],['uv',2,Float32Array,false],['nativeDay',4,Uint8Array,true],['nativeNight',4,Uint8Array,true],['nativeLayer',1,Float32Array,false]] as const;
/** Stands for a map in three.js's reckoning of the program (its uv and their transform); the layers are what is sampled. */
const layered=new Texture();
class Batch {
 readonly mesh:BatchMesh;
 readonly members=new Map<string,Member>();
 readonly runs:Run[]=[];
 used=0;
 /** The last frame a slot asked, and whether the batch has been let go since. */
 asked=0;gone=false;
 /** The balance the program blends the first run at. */
 private readonly balance={value:0};
 private vertices=0;private indices=0;
 constructor(source:MeshBasicMaterial,readonly building:BuildingBatch,order:number,readonly origin:Vector3,readonly page?:LayerPage){
  const material=source.clone(),{onBeforeCompile,customProgramCacheKey}=source,{balance}=this,layers={value:page?.texture};
  if(page)material.map=layered;
  material.onBeforeCompile=function(shader,renderer){
   onBeforeCompile.call(this,shader,renderer);
   shader.uniforms.buildingNight=balance;
   if(!page)return;
   shader.uniforms.nativeLayers=layers;
   shader.vertexShader='attribute float nativeLayer; flat varying float vNativeLayer;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vNativeLayer=nativeLayer;');
   shader.fragmentShader='uniform sampler2DArray nativeLayers; flat varying float vNativeLayer;\n'+shader.fragmentShader
    .replace('#include <map_pars_fragment>','').replace('#include <map_fragment>','diffuseColor *= texture( nativeLayers, vec3( vMapUv, vNativeLayer ) );');
  };
  material.customProgramCacheKey=function(){return `${customProgramCacheKey.call(this)}${page?'-layers':''}`;};material.onBeforeRender=source.onBeforeRender;
  this.mesh=new BatchMesh(this,material);this.mesh.renderOrder=order;this.mesh.matrixWorld.makeTranslation(origin);
 }
 begin(){this.used=0;for(const run of this.runs)run.length=0;}
 add(member:Member,balance:number){
  let r=0;while(r<this.used&&this.runs[r].balance!==balance)r++;
  const run=this.runs[r]??={balance,starts:new Int32Array(16),counts:new Int32Array(16),length:0};
  if(r===this.used){run.balance=balance;this.used++;}
  const last=run.length-1;
  // Neighbours in the buffer, copied one after the other, are one range.
  if(last>=0&&run.starts[last]+run.counts[last]===member.start){run.counts[last]+=member.count;return;}
  if(run.length===run.starts.length){
   const starts=new Int32Array(run.length*2),counts=new Int32Array(run.length*2);starts.set(run.starts);counts.set(run.counts);run.starts=starts;run.counts=counts;
  }
  run.starts[run.length]=member.start;run.counts[run.length++]=member.count;
 }
 ready(){
  const run=this.runs[0];
  this.balance.value=run.balance;this.mesh.geometry.setDrawRange(run.starts[0],run.counts[0]);
 }
 /** Copies one span of `mesh`, placed, at the end of the buffers. */
 copy(key:string,mesh:Mesh,start:number,count:number,frame:number,layer?:Layer):Member{
  const {geometry,matrixWorld:{elements:e}}=mesh,index=geometry.index!,seen=new Map<number,number>();
  for(let i=start;i<start+count;i++){const v=index.getX(i);if(!seen.has(v))seen.set(v,seen.size);}
  this.reserve(seen.size,count,frame);
  const {origin}=this,to=this.mesh.geometry,first=this.vertices,dn=this.building.dayNight;
  const p=geometry.attributes.position,uv=geometry.attributes.uv,day=geometry.attributes.nativeDay,night=geometry.attributes.nativeNight;
  const P=to.attributes.position.array,U=to.attributes.uv.array,D=to.attributes.nativeDay.array,N=to.attributes.nativeNight?.array,L=to.attributes.nativeLayer?.array;
  for(const [from,offset] of seen){
   const at=first+offset,x=p.getX(from),y=p.getY(from),z=p.getZ(from);
   P[at*3]=e[0]*x+e[4]*y+e[8]*z+(e[12]-origin.x);P[at*3+1]=e[1]*x+e[5]*y+e[9]*z+(e[13]-origin.y);P[at*3+2]=e[2]*x+e[6]*y+e[10]*z+(e[14]-origin.z);
   if(uv){U[at*2]=uv.getX(from);U[at*2+1]=uv.getY(from);}
   if(L)L[at]=layer!.index;
   for(let c=0;c<4;c++){D[at*4+c]=day.array[from*4+c];if(dn)N[at*4+c]=night.array[from*4+c];}
  }
  const I=to.index!.array,member:Member={start:this.indices,count,first,vertices:seen.size,seen:frame,dead:false,layer};
  for(let i=0;i<count;i++)I[member.start+i]=first+seen.get(index.getX(start+i))!;
  this.vertices+=seen.size;this.indices+=count;
  for(const attribute of Object.values(to.attributes) as BufferAttribute[]){attribute.addUpdateRange(first*attribute.itemSize,seen.size*attribute.itemSize);attribute.needsUpdate=true;}
  to.index!.addUpdateRange(member.start,count);to.index!.needsUpdate=true;
  this.members.set(key,member);
  return member;
 }
 /** Room for more: the spans long out of view make way first, and the buffers double when that is not enough. */
 private reserve(vertices:number,indices:number,frame:number){
  const old=this.mesh.geometry,held=old.attributes.position?.count??0,heldIndices=old.index?.count??0;
  if(this.vertices+vertices<=held&&this.indices+indices<=heldIndices)return;
  let live=0,liveIndices=0;
  for(const [key,member] of this.members){
   if(member.layer?.gone||frame-member.seen>KEPT_FRAMES){member.dead=true;this.members.delete(key);}
   else{live+=member.vertices;liveIndices+=member.count;}
  }
  const grown=(need:number,now:number)=>{let size=Math.max(now,256);while(size<need*4/3)size*=2;return size;};
  const next=new BufferGeometry(),size=grown(live+vertices,0),sizeIndices=grown(liveIndices+indices,0);
  for(const [name,items,Type,normalized] of LAYOUT)if(name==='nativeNight'?this.building.dayNight:name!=='nativeLayer'||this.page)next.setAttribute(name,new BufferAttribute(new Type(size*items),items,normalized));
  next.setIndex(new BufferAttribute(new Uint32Array(sizeIndices),1));
  let at=0,atIndex=0;
  for(const member of this.members.values()){
   for(const [name,items] of LAYOUT){const to=next.attributes[name];if(to)to.array.set(old.attributes[name].array.subarray(member.first*items,(member.first+member.vertices)*items),at*items);}
   const from=old.index!.array,to=next.index!.array;
   for(let i=0;i<member.count;i++)to[atIndex+i]=from[member.start+i]-member.first+at;
   member.first=at;member.start=atIndex;at+=member.vertices;atIndex+=member.count;
  }
  this.vertices=at;this.indices=atIndex;
  old.dispose();this.mesh.geometry=next;
 }
 get bytes(){const {attributes,index}=this.mesh.geometry;return Object.values(attributes).reduce((sum,a)=>sum+a.array.byteLength,index?.array.byteLength??0);}
 dispose(){this.gone=true;this.members.clear();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}

/** A span's textures and everything three.js sets for its draw besides its place and its day/night balance. */
function stateKey(material:MeshBasicMaterial,building:BuildingBatch,order:number,page?:LayerPage){
 const {color,userData}=material;
 return [page?.id,color.getHex(),material.opacity,userData.nativeAlphaTest,userData.nativeDepthWrite,material.side,material.depthTest,material.depthFunc,material.colorWrite,material.fog,material.blending,
  material.polygonOffset&&[material.polygonOffsetFactor,material.polygonOffsetUnits],order,building.state,building.dayNight,building.surfaceAmbient].join();
}

export class StaticBatches {
 /** Off, every span is drawn by its own mesh: for comparing the two. */
 enabled=true;
 private readonly group=new Group();
 private readonly batches=new Map<string,Batch>();
 private meshes=new WeakMap<Mesh,MeshRecord>();
 private readonly drawn:Batch[]=[];
 private readonly eye=new Vector3();
 private frame=0;private budget=0;
 private readonly layers?:TextureLayers;
 /** Without a renderer (its tests), nothing is taken over. */
 constructor(renderer?:WebGLRenderer){
  if(renderer){
   this.layers=new TextureLayers(renderer);
   // The arrays died with the context; three.js rebuilds only what it made.
   renderer.domElement.addEventListener('webglcontextrestored',this.dispose);
  }
  this.group.matrixAutoUpdate=this.group.matrixWorldAutoUpdate=false;
 }
 get stats(){let members=0,bytes=0;for(const b of this.batches.values()){members+=b.members.size;bytes+=b.bytes;}return {batches:this.batches.size,members,bytes,layers:this.layers?.stats};}

 begin(eye:Vector3){
  this.frame++;this.budget=VERTICES_A_FRAME;this.eye.copy(eye).round();
  for(const [key,batch] of this.batches)if(batch.origin.distanceTo(eye)>REACH){batch.dispose();this.batches.delete(key);break;}
  if(this.frame%SWEEP_FRAMES)return;
  const pages=this.layers?.sweep(this.frame-KEPT_FRAMES);
  for(const [key,batch] of this.batches)if(this.frame-batch.asked>KEPT_FRAMES||batch.page&&pages?.has(batch.page.id)){batch.dispose();this.batches.delete(key);}
 }
 private record(mesh:Mesh):MeshRecord|undefined{
  let record=this.meshes.get(mesh);
  if(!record){
   record={matrix:mesh.matrixWorld.clone(),slots:[],fixed:mesh.children.length===0&&mesh.matrixWorld.determinant()>0};
   this.meshes.set(mesh,record);
  }else if(record.fixed&&!record.matrix.equals(mesh.matrixWorld)){
   // A door or a knocked-over prop: its copies stay behind, unseen, and it draws itself from now on.
   record.fixed=false;record.slots.length=0;
  }
  return record.fixed?record:undefined;
 }
 /** Whether this frame's draw of the mesh's slot is taken over. */
 take(mesh:Mesh,slot:number,material:Material):boolean{
  if(!this.layers||!this.enabled||material.transparent)return false;
  const mine=this.record(mesh);if(!mine)return false;
  let record=mine.slots[slot];
  if(!record||record.material!==material||record.version!==material.version||record.order!==mesh.renderOrder||record.batch?.gone||record.layer?.gone)record=mine.slots[slot]=this.look(mesh,slot,material as MeshBasicMaterial);
  const {batch,building}=record;
  if(!batch)return false;
  batch.asked=this.frame;
  let member=record.member;
  if(!member||member.dead){
   const {geometry}=mesh,group=geometry.groups.find(g=>(g.materialIndex??0)===slot)!,key=`${geometry.id}/${slot}/${mesh.matrixWorld.elements.join()}`;
   // The next streamed window places the same models again, with meshes of their own.
   member=batch.members.get(key);
   if(!member||member.layer?.gone){
    if(this.budget<=0)return false;
    member=batch.copy(key,mesh,group.start,group.count,this.frame,record.layer);this.budget-=member.vertices;
   }
   record.member=member;
  }
  member.seen=this.frame;if(record.layer)record.layer.seen=this.frame;
  if(!batch.used)this.drawn.push(batch);
  batch.add(member,building!.dayNight?building!.balance.value:0);
  return true;
 }
 private look(mesh:Mesh,slot:number,material:MeshBasicMaterial):SlotRecord{
  const record:SlotRecord={material,version:material.version,order:mesh.renderOrder},building=buildingBatch(material);
  const {geometry}=mesh,{map}=material;
  if(!building||material.userData.nativeRenderScorched?.value||map&&(!map.matrixAutoUpdate||map.channel)||!geometry.attributes.nativeDay||
     geometry.groups.filter(g=>(g.materialIndex??0)===slot).length!==1)return record;
  const layer=map?this.layers!.layer(map,this.frame):undefined;
  if(map&&!layer)return record;
  const key=stateKey(material,building,mesh.renderOrder,layer?.page);
  let batch=this.batches.get(key);
  if(!batch)this.batches.set(key,batch=new Batch(material,building,mesh.renderOrder,this.eye.clone(),layer?.page));
  record.batch=batch;record.building=building;record.layer=layer;
  return record;
 }
 /** Draws the frame with the batches in the scene, and takes them out again. */
 draw(root:{children:unknown[]},render:()=>void){
  if(!this.drawn.length){render();return;}
  this.group.children=this.drawn.map(batch=>{batch.ready();return batch.mesh;});
  root.children.push(this.group);
  try{render();}
  finally{
   root.children.splice(root.children.indexOf(this.group),1);
   this.group.children=[];this.reset();
  }
 }
 /** Forgets the spans taken for a frame, drawn or not. */
 reset(){for(const batch of this.drawn)batch.begin();this.drawn.length=0;}
 dispose=()=>{for(const batch of this.batches.values())batch.dispose();this.batches.clear();this.layers?.dispose();this.meshes=new WeakMap();};
}
