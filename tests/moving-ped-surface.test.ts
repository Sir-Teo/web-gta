import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {applyMovingCollisionShapes,movingComponentCollision,movingComponentPivot} from '../src/simulation/nativeMovingComponent';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {poweredPedSurface} from '../src/simulation/movingPedSurface';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const handling=prepareHandling(readHandling('TEST 2000 4000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 1 12345 0 0 1 2 3').records[0],0);

async function vehicle(file:string){
 const model=readDff(await publishedArchiveEntry(file)),col=model.embeddedCollisions![0];
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 const position=new Vector3(2495,13.5,-1687),rotation=new Quaternion().setFromAxisAngle(new Vector3(1,2,3).normalize(),.72);
 const {sources}=installNativeVehicleBody(world,col,handling,{position,rotation},{friction:0,restitution:0},file==='forklift.dff');
 const frame={sources,velocityAt:()=>new Vector3()};
 const meshes=[...sources].flatMap(([handle,s])=>s.kind==='mesh'?[{...s,collider:world.getCollider(handle)}]:[]);
 // Use an actual contactShape point on the current face, not an assumed
 // point on the rest mesh. The caller gets no subshape ID from this API.
 const contact=(face:number,side=1)=>{
  const {collider,mesh}=meshes[0];
  const vertex=(i:number)=>{
   const v=new Vector3().fromArray(mesh.positions,3*mesh.indices[face*3+i]);
   return v.set(v.x,v.z,-v.y).applyQuaternion(rotation).add(position);
  };
  const a=vertex(0),b=vertex(1),c=vertex(2);
  const normal=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a)).normalize().multiplyScalar(side);
  const centroid=a.add(b).add(c).divideScalar(3);
  const center=centroid.clone().addScaledVector(normal,.97);
  const upright=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),normal);
  const point=collider.contactShape(new RAPIER.Capsule(.6,.42),center,upright,0)!.point1;
  expect(centroid.distanceTo(point),`contact on face ${face}`).toBeLessThan(.001);
  return point;
 };
 return {frame,meshes,contact,world,model,col};
}

test('the same Packer collider distinguishes a moving ramp from the fixed chassis at a rotated world pose',async()=>{
 const {frame,meshes,contact,world,col,model}=await vehicle('packer.dff');
 expect(meshes).toHaveLength(1);
 // Approach from above. Face 10's winding points down at the fixed deck.
 const {collider}=meshes[0],before=contact(10,-1);
 expect(poweredPedSurface(frame,collider,before)).toBe(true);
 expect(poweredPedSurface(frame,collider,contact(3,-1))).toBe(false);
 const raised=movingComponentCollision(col,443,-.2,movingComponentPivot(model,'misc_a')!);
 applyMovingCollisionShapes(world,frame.sources,raised);
 expect(poweredPedSurface(frame,collider,before)).toBe(false);
 expect(poweredPedSurface(frame,collider,contact(10,-1))).toBe(true);
 expect(poweredPedSurface(frame,collider,contact(3,-1))).toBe(false);
});

test('the dozer retains the first face material when two triangles coincide',async()=>{
 const {frame,meshes,contact}=await vehicle('dozer.dff');
 const {collider,mesh}=meshes[0];
 expect(mesh.indices.slice(30,33)).toEqual(mesh.indices.slice(33,36));
 expect([...mesh.materials.slice(10,12)]).toEqual([65,63]);
 const point=contact(10);
 expect(poweredPedSurface(frame,collider,point)).toBe(true);
 mesh.materials.set([63,65],10);
 expect(poweredPedSurface(frame,collider,point)).toBe(false);
});

test('split forks are powered independently of the chassis',async()=>{
 const {frame,meshes}=await vehicle('forklift.dff');
 expect(meshes.map(({component})=>component)).toEqual(['fixed','moving']);
 for(const {collider,component} of meshes)
  expect(poweredPedSurface(frame,collider,collider.translation())).toBe(component==='moving');
});

test('surface 65 primitives exclude wheel pieces 13 through 16 and unrelated colliders',async()=>{
 const {frame,world}=await vehicle('dozer.dff');
 const collider=world.createCollider(RAPIER.ColliderDesc.ball(.5));
 const powered=()=>poweredPedSurface(frame,collider,collider.translation());
 expect(powered()).toBe(false);
 const surface={material:65,flags:12,brightness:0,light:0};
 frame.sources.set(collider.handle,{kind:'sphere',index:0,surface});
 for(const flags of [12,13,14,15,16,17]){
  surface.flags=flags;
  expect(powered()).toBe(flags===12||flags===17);
 }
 surface.material=63;
 expect(powered()).toBe(false);
});
