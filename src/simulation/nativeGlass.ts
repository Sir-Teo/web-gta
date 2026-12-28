/** CGlass and CFallingGlassPane (gta-reversed ead3051): the world's glass windows (IDE flags IS_GLASS_TYPE_1 0x200
 * and IS_GLASS_TYPE_2 0x400) crack when a bullet, a weapon or a soft blow marks them and shatter when a
 * later bullet (one in four), weapon strike, hard collision or nearby explosion breaks them altogether. Native coordinates
 * (x, y on the plane, z up). */
export const GLASS_TYPE_1=0x200,GLASS_TYPE_2=0x400;
export function isGlassDefinition(flags:number|undefined){return ((flags??0)&(GLASS_TYPE_1|GLASS_TYPE_2))!==0;}
export type Vec3=[number,number,number];
export type Vec2=[number,number];
/** Android 0x269ef8, CGlass::PanePolyPositions. Each section splits along two
 * off-centre points. Init stores the binary32 centroid of each triangle. */
const f32=Math.fround;
export const PANE_POLY_POSITIONS:readonly (readonly [Vec2,Vec2,Vec2])[]=[
 [[0,0],[0,1],[f32(.4),.5]],
 [[0,1],[1,1],[f32(.4),.5]],
 [[0,0],[f32(.4),.5],[f32(.7),0]],
 [[f32(.7),0],[f32(.4),.5],[1,1]],
 [[f32(.7),0],[1,1],[1,0]],
];
const centroid=(a:number,b:number,c:number)=>f32(f32(f32(a+b)+c)/3);
export const PANE_POLY_CENTERS:readonly Vec2[]=PANE_POLY_POSITIONS.map(([a,b,c])=>[centroid(a[0],b[0],c[0]),centroid(a[1],b[1],c[1])]);
export const MAX_PANES=45; // CGlass::FindFreePane, 0x5d91b8–dc
export const PANE_TYPE={default:0,delayed:1,car:2} as const;
export interface GlassPane {
 piece:number;
 /** CMatrix: right, up and forward axes (up runs along the window's height) and the piece centre. */
 right:Vec3;up:Vec3;forward:Vec3;position:Vec3;
 velocity:Vec3;random:Vec3;createdTime:number;groundZ:number;renderShatter:boolean;size:number;slow:boolean;
}
export interface GlassState {hasBrokenGlass:boolean;brokenAltogether:boolean}
export const newGlassState=():GlassState=>({hasBrokenGlass:false,brokenAltogether:false});
const norm=(v:Vec3):Vec3=>{const l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];};
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
// GeneratePanesForWindow and CalculateShatterPolyColor both accumulate y², x², z².
function paneDistance(a:Vec3,b:Vec3){
 const dx=f32(f32(a[0])-f32(b[0])),dy=f32(f32(a[1])-f32(b[1])),dz=f32(f32(a[2])-f32(b[2]));
 return f32(Math.sqrt(f32(dz*dz+f32(dx*dx+f32(dy*dy)))));
}
export class GlassPanes {
 readonly panes:GlassPane[]=[];
 constructor(private random:()=>number=Math.random){}
 private lastPhysicalHit=0;
 /** BreakGlassPhysically checks the shared time once before scanning the pool
  * (Android 0x5da674–688). A miss leaves it untouched. Rewinding the clock
  * permits another hit and every touched window can respond to this swing. */
 breakPhysically<T extends {state:GlassState}>(nowMs:number,windows:Iterable<T>,respond:(window:T,event:'hit'|'break')=>void){
  const now=nowMs>>>0,last=this.lastPhysicalHit;
  if(now>=last&&now<((last+1000)>>>0))return;
  for(const window of windows){
   const {state}=window;
   if(state.brokenAltogether)continue;
   this.lastPhysicalHit=now;
   if(state.hasBrokenGlass)respond(window,'break');
   else{state.hasBrokenGlass=true;respond(window,'hit');}
  }
 }
 /** CGlass::GeneratePanesForWindow: the window from `point` spanning `fwd` (its height) and `right` (its width) is
  * cut into up to 3 × 3 sections (one when `max1Section`), each into five pieces, every piece a pane thrown
  * with `velocity` plus a random spread, pushed away from `center` by `centerDrag`; delayed panes start later the
  * farther they sit from the centre (100 ms a unit). */
 generatePanesForWindow(type:number,point:Vec3,fwd:Vec3,right:Vec3,velocity:Vec3,center:Vec3,centerDrag:number,shatter:boolean,max1Section:boolean,sections:number,slow:boolean,nowMs:number,groundZ:number){
  const totalY=Math.hypot(...fwd),totalX=Math.hypot(...right);
  const countOf=(axis:number)=>Math.min(sections*Math.max(1,Math.trunc(f32(f32(axis)+.75))),max1Section?1:3);
  const countX=countOf(totalX),sizeX=totalX/Math.max(1,countX),countY=countOf(totalY),sizeY=totalY/Math.max(1,countY);
  if(!countX||!countY)return 0;
  const f=norm(fwd),r=norm(right);let made=0;
  for(let py=0;py<countY;py++)for(let px=0;px<countX;px++)for(let piece=0;piece<PANE_POLY_POSITIONS.length;piece++){
   if(this.panes.length>=MAX_PANES)return made;
   const paneRight=scale(r,sizeX),paneUp=scale(f,sizeY),paneForward=norm(cross(paneRight,paneUp));
   const c=PANE_POLY_CENTERS[piece],cx=(c[0]+px)*sizeX,cy=(c[1]+py)*sizeY;
   const position=add(add(point,scale(f,cy)),scale(r,cx));
   const spread=()=>((Math.floor(this.random()*128))-64)*0.0015;
   let vel:Vec3=[velocity[0]+spread(),velocity[1]+spread(),velocity[2]];
   if(centerDrag!==0){const away=norm([position[0]-center[0],position[1]-center[1],position[2]-center[2]]);vel=add(vel,scale(away,centerDrag));}
   const rnd=()=>((Math.floor(this.random()*128))-64)/500;
   // Android 0x5d9770 adds the timer before truncating the float to milliseconds.
   const createdTime=type===PANE_TYPE.delayed?Math.trunc(f32(f32(nowMs>>>0)+100*paneDistance(position,center))):nowMs;
   this.panes.push({piece,right:paneRight,up:paneUp,forward:paneForward,position,velocity:vel,random:[rnd(),rnd(),rnd()],
    createdTime,groundZ,renderShatter:shatter,size:sizeY,slow});
   made++;
  }
  return made;
 }
 /** CFallingGlassPane::Update over `timeStep` frames: fall (slower and lighter for the slow kind), tumble with the
  * random spin, and vanish at the ground (`onGround` gets the landing point). */
 update(timeStep:number,nowMs:number,onGround?:(at:Vec3,slow:boolean)=>void){
  for(let i=this.panes.length-1;i>=0;i--){
   const p=this.panes[i];if(nowMs<p.createdTime)continue;
   if(p.slow){p.position=add(p.position,scale(p.velocity,timeStep*0.35));p.velocity[2]-=timeStep/100;}
   else{p.position=add(p.position,scale(p.velocity,timeStep));p.velocity[2]-=timeStep/50;}
   p.right=add(p.right,cross(p.random,p.right));p.forward=add(p.forward,cross(p.random,p.forward));p.up=add(p.up,cross(p.random,p.up));
   if(p.position[2]<p.groundZ){this.panes.splice(i,1);onGround?.([p.position[0],p.position[1],p.groundZ],p.slow);}
  }
 }
 /** The three corners of a pane in native space (CFallingGlassPane::Render: piece corners less the piece centre,
  * mapped along right (x) and up (y)). */
 corners(p:GlassPane):[Vec3,Vec3,Vec3]{
  const c=PANE_POLY_CENTERS[p.piece];
  return PANE_POLY_POSITIONS[p.piece].map(([x,y])=>{const dx=x-c[0],dy=y-c[1];return [p.position[0]+p.right[0]*dx+p.up[0]*dy,p.position[1]+p.right[1]*dx+p.up[1]*dy,p.position[2]+p.right[2]*dx+p.up[2]*dy] as Vec3;}) as [Vec3,Vec3,Vec3];
 }
}
/** CGlass::CalcAlphaWithNormal: the specular highlight of the camera's reflection off the pane against the
 * (.57, .57, -.57) light. Android 0x5d8a18–ac0 truncates before the age ramp. */
export function glassAlphaWithNormal(normal:Vec3,cameraForward:Vec3){
 const [nx,ny,nz]=norm(normal).map(f32),[x,y,z]=cameraForward.map(f32);
 const twice=2*f32(nz*z+f32(nx*x+f32(ny*y)));
 const rx=f32(x-f32(nx*twice)),ry=f32(y-f32(ny*twice)),rz=f32(z-f32(nz*twice));
 const k=f32(.57),specular=f32(-rz*k+f32(rx*k+f32(ry*k)));
 let power=specular;
 for(let i=1;i<6;i++)power=f32(power*specular);
 return Math.min(255,Math.trunc(f32(power*235+20)));
}
/** CFallingGlassPane::CalculateHiLightPolyColor: the normal's alpha ramps up over the pane's first 500 ms (slow
 * panes never below 64). */
export function paneHighlightAlpha(p:GlassPane,nowMs:number,cameraForward:Vec3){
 const alpha=glassAlphaWithNormal(p.forward,cameraForward),delta=Math.max(0,Math.min(500,nowMs-p.createdTime));
 const scaled=Math.trunc(f32(alpha*f32(delta/500)));
 return p.slow?Math.max(64,scaled):scaled;
}
/** CFallingGlassPane::CalculateShatterPolyColor: 140 within 30 units of the camera, fading to 0 by 40. */
export function paneShatterAlpha(p:GlassPane,camera:Vec3){
 const d=paneDistance(p.position,camera);
 return d>30?Math.max(0,Math.trunc(f32(f32(1+f32((30-d)/10))*140))):140;
}
/** A window's quad from its collision (two triangles, four object-space vertices) placed in the world by `transform`:
 * CGlass::WindowRespondsToCollision's vert0 at the pane's lowest z, the corner farthest from it on the plane, and
 * the height maxZ - minZ. */
export function windowFrame(vertices:readonly Vec3[],transform:(v:Vec3)=>Vec3){
 if(vertices.length<4)return undefined;
 const v=vertices.slice(0,4);
 let minZ=Infinity,maxZ=-Infinity;for(const p of v){minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);}
 let far=v[0],best=-1;for(const p of v){const d=(p[0]-v[0][0])**2+(p[1]-v[0][1])**2;if(d>best){best=d;far=p;}}
 const vert0=transform([v[0][0],v[0][1],minZ]),farPos=transform([far[0],far[1],minZ]);
 return {vert0,fwd:[0,0,maxZ-minZ] as Vec3,right:[farPos[0]-vert0[0],farPos[1]-vert0[1],farPos[2]-vert0[2]] as Vec3};
}
/** CGlass::WindowRespondsToCollision: an unbroken window breaks altogether; with a two-triangle collision it also
 * throws panes (delayed under 300 damage intensity). Returns whether it broke now. */
export function windowRespondsToCollision(state:GlassState,panes:GlassPanes,frame:ReturnType<typeof windowFrame>,damageIntensity:number,moveSpeed:Vec3,point:Vec3,max1Section:boolean,nowMs:number,groundZ:number){
 if(state.brokenAltogether)return false;
 state.hasBrokenGlass=true;
 if(frame)panes.generatePanesForWindow(damageIntensity<=300?PANE_TYPE.delayed:PANE_TYPE.default,frame.vert0,frame.fwd,frame.right,moveSpeed,point,0.1,true,max1Section,1,false,nowMs,groundZ);
 state.brokenAltogether=true;
 return true;
}
/** CGlass::WasGlassHitByBullet: the first bullet cracks the window (hasBrokenGlass); later ones break it one time in
 * four. Returns 'crack', 'break' or undefined. */
export function wasGlassHitByBullet(state:GlassState,random:()=>number=Math.random):'crack'|'break'|undefined{
 if(state.brokenAltogether)return undefined;
 if(state.hasBrokenGlass)return Math.floor(random()*4)===2?'break':undefined;
 state.hasBrokenGlass=true;return 'crack';
}
/** FireInstantHit sends each contacting pellet then one centre impact (0x6fb020–7c).
 * WasGlassHitByBullet ignores all remaining hits once collision is disabled. */
export function glassBulletImpacts<T extends object>(state:GlassState,centre:T,pellets?:readonly T[],random:()=>number=Math.random){
 let count=0;
 if(!state.brokenAltogether){
  for(let i=0;i<=(pellets?.length??0);i++){
   count++;
   if(wasGlassHitByBullet(state,random)==='break')return {count,shatter:pellets?.[i]??centre};
  }
 }
 return {count,shatter:undefined};
}
/** CGlass::WindowRespondsToSoftCollision: a blow over 50 cracks an unbroken window (AE_GLASS_HIT). */
export function windowRespondsToSoftCollision(state:GlassState,damageIntensity:number){
 if(damageIntensity>50&&!state.hasBrokenGlass){state.hasBrokenGlass=true;return true;}
 return false;
}
/** CGlass::WindowRespondsToExplosion: within 10 units the window breaks (10000 damage, blown away from the blast
 * at 0.3 over the distance); within 30 it cracks. Returns the collision arguments to apply, 'crack', or undefined. */
export function windowRespondsToExplosion(windowPos:Vec3,blast:Vec3){
 const dir:Vec3=[windowPos[0]-blast[0],windowPos[1]-blast[1],windowPos[2]-blast[2]],d=Math.hypot(...dir);
 if(d>=10)return d<30?'crack' as const:undefined;
 return {damageIntensity:10000,moveSpeed:scale(dir,0.3/Math.max(1e-6,d)),point:windowPos,max1Section:true};
}

type GlassMesh={positions:Float32Array;indices:Uint32Array;materials:Uint8Array};
function meshVertex(mesh:GlassMesh,corner:number):Vec3{
 const i=mesh.indices[corner]*3;
 return [mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2]];
}
const subtract=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** CheckForShootingVehicleOccupant (0x6fdfd4–6fe11c). The entire shot segment in
 * car space can cross any glass face, even if an occupant took the bullet. */
export function shotCrossesWindscreen(mesh:GlassMesh,isGlass:(material:number)=>boolean,start:Vec3,travel:Vec3,big:boolean){
 if(travel[1]>=0||travel[2]>0&&!big)return false;
 for(let i=0;i<mesh.materials.length;i++){
  if(!isGlass(mesh.materials[i]))continue;
  // Two-sided segment/triangle intersection. Edges shared by two faces still count once.
  const a=meshVertex(mesh,i*3),ab=subtract(meshVertex(mesh,i*3+1),a),ac=subtract(meshVertex(mesh,i*3+2),a);
  const p=cross(travel,ac),det=dot(ab,p);
  if(det===0)continue;
  const offset=subtract(start,a),u=dot(offset,p)/det;
  if(u<0||u>1)continue;
  const q=cross(offset,ab),v=dot(travel,q)/det;
  if(v<0||u+v>1)continue;
  const t=dot(ac,q)/det;
  if(t>=0&&t<=1)return true;
 }
 return false;
}

/** CarWindscreenShatters (0x5d9d98–5d9dd4) selects the first two glass faces,
 * even if another material lies between them. The first face supplies the plane normal. */
export function findGlassTriangles(mesh:GlassMesh,isGlass:(material:number)=>boolean){
 const vertices:Vec3[]=[];
 for(let i=0;i<mesh.materials.length&&vertices.length<6;i++){
  if(isGlass(mesh.materials[i]))for(let v=0;v<3;v++)vertices.push(meshVertex(mesh,i*3+v));
 }
 if(vertices.length<6)return undefined;
 const e1=subtract(vertices[1],vertices[0]),e2=subtract(vertices[2],vertices[0]);
 // CColTrianglePlane::Set (0x3c2fc4–2fe4) puts C−A before B−A.
 return {vertices,normal:norm(cross(e2,e1))};
}
/** CGlass::CarWindscreenShatters' frame: with the glass triangles' six world-space vertices, the pane's world
 * normal and the vehicle's right and up axes, the pane's forward runs along right × normal and its right along
 * normal × up. Each vertex projects onto both, the top right is the greatest of each, the bottom left the vertex
 * with the least sum, and the extents their differences. */
export function carWindscreenFrame(vertices:readonly Vec3[],normal:Vec3,vehicleRight:Vec3,vehicleUp:Vec3){
 if(vertices.length<6)return undefined;
 // The Patriot tags two horizontal faces first. CVector::Normalise
 // (0x52fb0c–30) returns the world X axis for a zero cross product.
 const axis=(v:Vec3):Vec3=>v[0]||v[1]||v[2]?norm(v):[1,0,0];
 const fwd=axis(cross(vehicleRight,normal)),right=axis(cross(normal,vehicleUp));
 const rightDots=vertices.map(v=>dot(v,right)),fwdDots=vertices.map(v=>dot(v,fwd));
 const maxFwd=Math.max(...fwdDots),maxRight=Math.max(...rightDots);
 let minSum=Infinity,minIdx=0;for(let i=0;i<vertices.length;i++){const s=rightDots[i]+fwdDots[i];if(s<minSum){minSum=s;minIdx=i;}}
 const extentRight=maxRight-rightDots[minIdx],extentFwd=maxFwd-fwdDots[minIdx],bl=vertices[minIdx];
 const fwdSpan=scale(fwd,extentFwd),rightSpan=scale(right,extentRight);
 return {point:bl,fwd:fwdSpan,right:rightSpan,center:add(add(bl,scale(fwdSpan,.5)),scale(rightSpan,.5)),extentFwd,extentRight};
}
