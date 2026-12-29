// Native script coordinates, Z up. CEventPotentialWalkIntoFire::AffectsPed
// tests the edge to the current go-to against a sphere selected by strength.
type Point={x:number;y:number;z:number};
export function fireAvoidanceRadius(strength:number){return strength<1?1.05:strength<2?1.35:1.85;}

/** CPedGeometryAnalyser::ComputeRouteRoundSphere (Android 0x59c010).
 * Recompute the point on the sphere facing the closest part of the approach line.
 * For an exactly centred approach either side works, so pick a consistent perpendicular. */
export function fireDetour(at:Point,to:Point,center:Point,radius:number){
 const dx=to.x-at.x,dy=to.y-at.y,dz=to.z-at.z,length2=dx*dx+dy*dy+dz*dz;
 if(length2<1e-8)return;
 const x=center.x-at.x,y=center.y-at.y,z=center.z-at.z;
 const t=(x*dx+y*dy+z*dz)/length2;
 if(t<=0)return;
 const end=Math.min(t,1);
 if((dx*end-x)**2+(dy*end-y)**2+(dz*end-z)**2>radius**2)return;
 const nx=dx*t-x,ny=dy*t-y,nz=dz*t-z;
 // A nearly vertical normal cannot steer an actor walking on the ground.
 if(nx*nx+ny*ny<1e-6){
  const l=Math.hypot(dx,dy);
  if(l<1e-4)return;
  return {x:center.x-dy*radius/l,y:center.y+dx*radius/l};
 }
 const scale=radius/Math.hypot(nx,ny,nz);
 return {x:center.x+nx*scale,y:center.y+ny*scale};
}
