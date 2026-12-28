import RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import type {Simulation} from './Simulation';

const identity={x:0,y:0,z:0,w:1}, stationary={x:0,y:0,z:0};
const fixedSolids=RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
const f=Math.fround;

/** CCam::Process_Fixed (0x45cb3c). Called only when 09EC enables collision.
 * Both points are in render axes. Leave the script's requested source untouched. */
export function fixedCameraPosition(sim:Simulation,source:Vec3,target:Vec3):Vec3 {
  const x=f(target.x),y=f(target.y),z=f(target.z);
  const dx=f(f(source.x)-x),dy=f(f(source.y)-y),dz=f(f(source.z)-z);
  if(dx===0&&dy===0&&dz===0)return source;

  const {world}=sim,ignore=sim.cameraCollisionFilter?.();
  const own=sim.playerVehicleBody?sim.playerVehicleBody():sim.cameraExcludedBody;
  const skipFixed=ignore?.fixed,keepFixed=skipFixed?(c:RAPIER.Collider)=>!skipFixed(c):undefined;
  const ball=new RAPIER.Ball(2),delta={x:dx,y:dy,z:dz};
  // Use the scenery index and current actor poses as in currentShapeCast. A
  // vehicle can have been teleported since the last physics broad-phase update.
  const fixedHit=()=>world.castShape(target,identity,delta,ball,0,1,true,fixedSolids,
    undefined,sim.playerCollider,own,keepFixed)!==null;
  const actorHit=(c:RAPIER.Collider)=>c.castShape(stationary,ball,target,identity,delta,0,1,true)!==null;
  const actors:RAPIER.Collider[]=[];
  // Include the 20 m actor bound from currentShapeCast and the initial sphere.
  const reachSq=(Math.hypot(dx,dy,dz)+22)**2;
  for(const body of world.movableBodies){
    if(body===sim.playerBody||body.handle===own?.handle||!body.isEnabled())continue;
    const p=body.translation();
    if((p.x-x)**2+(p.y-y)**2+(p.z-z)**2>reachSq||ignore?.body?.(body))continue;
    for(let i=0;i<body.numColliders();i++){
      const c=body.collider(i);
      if(c.isEnabled()&&!c.isSensor()&&actorHit(c))actors.push(c);
    }
  }
  let scenery=fixedHit();
  if(!scenery&&!actors.length)return source;

  // CameraConeCastVsWorldCollision (0x3bef10–ff8). Both radius and length
  // scale with the fraction. Return the last tested point after ten halvings.
  let lo=f(.1),hi=1;
  do {
    const m=f(lo+f(hi-lo)*.5);
    ball.radius=2*m;
    delta.x=f(dx*m); delta.y=f(dy*m); delta.z=f(dz*m);
    const fixed=scenery&&fixedHit();
    if(fixed||actors.some(actorHit)){
      hi=m;
      scenery=fixed;
    }else lo=m;
  }while(f(hi-lo)>f(.001));
  return {x:f(x+delta.x),y:f(y+delta.y),z:f(z+delta.z)};
}
