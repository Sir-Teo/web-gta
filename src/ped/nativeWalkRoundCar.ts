/* CTaskComplexWalkRoundCar for a ped walking to a point with a car in the way. CTaskSimpleGoToPoint hands the ped this
 * task on EVENT_POTENTIAL_WALK_INTO_VEHICLE. As in CPedGeometryAnalyser::ComputeRouteRoundEntityBoundingBox,
 * keep to the car's padded corners and prefer the shorter clear side. Plane points are renderer x and z. */

export interface V2{x:number;z:number}
/** A collision box projected onto the walking plane. */
export interface BoxFootprint{center:V2;forward:V2;halfLength:number;halfWidth:number}
export type CarFootprint=BoxFootprint;

/** CPedGeometryAnalyser's ped radius about a box, plus room for the wheels and mirrors past the bounding box's sides. */
export const WALK_ROUND_PAD=.35+.4;

const local=(box:BoxFootprint,p:V2)=>{
 const dx=p.x-box.center.x,dz=p.z-box.center.z;
 // u along the car's forward, v across it (its right is the forward turned a quarter clockwise in the plane).
 return {u:dx*box.forward.x+dz*box.forward.z,v:dx*-box.forward.z+dz*box.forward.x};
};
const world=(box:BoxFootprint,u:number,v:number):V2=>({x:box.center.x+box.forward.x*u-box.forward.z*v,z:box.center.z+box.forward.z*u+box.forward.x*v});

/** Whether the segment a-b passes through the box's inside (half extents L and W, in the box's own axes). */
function segmentCrosses(a:{u:number;v:number},b:{u:number;v:number},L:number,W:number,minDistance=0,dy=0){
 let t0=0,t1=1;
 const du=b.u-a.u,dv=b.v-a.v;
 for(const [p,d,h] of [[a.u,du,L],[a.v,dv,W]] as const){
  if(Math.abs(d)<1e-9){if(p<=-h||p>=h)return false;continue;}
  let ta=(-h-p)/d,tb=(h-p)/d;if(ta>tb)[ta,tb]=[tb,ta];
  t0=Math.max(t0,ta);t1=Math.min(t1,tb);if(t0>=t1)return false;
 }
 return !minDistance||Math.fround((t1-t0)*Math.hypot(du,dv,dy))>minDistance;
}

/** CObjectPotentialCollisionScanner discards glancing paths crossing at most half a unit of the padded box. */
export function crossesObject(from:V2,to:V2,box:BoxFootprint,dy=0){
 return segmentCrosses(local(box,from),local(box,to),box.halfLength+.35,box.halfWidth+.35,.5,dy);
}

// CEventPotentialWalkIntoVehicle::AffectsPed, Android 0x4e8ab0. A walker
// going to another point on the same side of the car need not go around it.
export function changesVehicleSide(from:V2,to:V2,box:BoxFootprint){
 const a=local(box,from),b=local(box,to),L=box.halfLength+.35,W=box.halfWidth+.35;
 const side=({u,v}:typeof a)=>Math.abs(u)*W>Math.abs(v)*L?Math.sign(u):2*Math.sign(v);
 return side(a)!==side(b);
}
export function crossesVehicle(from:V2,to:V2,box:BoxFootprint,dy=0){
 return changesVehicleSide(from,to,box)&&crossesObject(from,to,box,dy);
}

/** How far inside the padded box still counts as on its edge, so a ped that has just reached a corner, or stands on a
 * side, routes along the box rather than stepping out of it again. */
const EDGE=.1;
type BlockedLeg=(from:V2,to:V2)=>boolean;

/** Walk-round tasks share the shortest path around the projected corners. Car steering checks its next leg;
 * an object response commits a point route and checks each leg, including the way back to the original target. */
function roundBoxRoute(from:V2,to:V2,box:BoxFootprint,pad:number,blocked:BlockedLeg|undefined,checkEntireRoute:boolean){
 const L=box.halfLength+pad,W=box.halfWidth+pad,a=local(box,from),b=local(box,to);
 // A projected exit point may land a few ulps inside after converting back to world coordinates.
 // Keep it on the padded edge so the route cannot cut across the car's corners.
 const goalInside=Math.abs(b.u)<L-1e-9&&Math.abs(b.v)<W-1e-9;
 if(Math.abs(a.u)<L-EDGE&&Math.abs(a.v)<W-EDGE&&!goalInside){
  const longSide=world(box,a.u,Math.sign(a.v||1)*(W+.05));
  const shortSide=world(box,Math.sign(a.u||1)*(L+.05),a.v);
  const nearer=L-Math.abs(a.u)>=W-Math.abs(a.v)?longSide:shortSide;
  const farther=nearer===longSide?shortSide:longSide;
  if(!checkEntireRoute)return [nearer];
  for(const exit of [nearer,farther]){
   if(blocked?.(from,exit))continue;
   const rest=routeFromBoxEdge(exit,to,box,L,W,L-EDGE,W-EDGE,blocked,true);
   if(rest)return [exit,...rest];
  }
  return undefined;
 }
 // A target in the padding (for example a car door) remains approachable outside the physical box.
 const [cl,cw]=goalInside?[box.halfLength,box.halfWidth]:[L-EDGE,W-EDGE];
 if(!segmentCrosses(a,b,cl,cw))return undefined;
 return routeFromBoxEdge(from,to,box,L,W,cl,cw,blocked,checkEntireRoute);
}

function routeFromBoxEdge(from:V2,to:V2,box:BoxFootprint,L:number,W:number,cl:number,cw:number,blocked:BlockedLeg|undefined,checkEntireRoute:boolean){
 const a=local(box,from),b=local(box,to);
 const nodes=[a,{u:L,v:W},{u:L,v:-W},{u:-L,v:-W},{u:-L,v:W},b],n=nodes.length,goal=n-1;
 const points=[from,...nodes.slice(1,goal).map(({u,v})=>world(box,u,v)),to];
 const clear=(i:number,j:number)=>!segmentCrosses(nodes[i],nodes[j],cl,cw)&&
  (!(i===0||checkEntireRoute)||!blocked?.(points[i],points[j]));
 if(clear(0,goal))return [to];
 const dist=new Array<number>(n).fill(Infinity),prev=new Array<number>(n).fill(-1),done=new Array<boolean>(n).fill(false);
 dist[0]=0;
 for(;;){
  let i=-1;
  for(let k=0;k<n;k++)if(!done[k]&&dist[k]<Infinity&&(i<0||dist[k]<dist[i]))i=k;
  if(i<0||i===goal)break;
  done[i]=true;
  for(let j=1;j<n;j++){
   if(done[j]||i===0&&j===goal||!clear(i,j))continue;
   const d=dist[i]+Math.hypot(nodes[j].u-nodes[i].u,nodes[j].v-nodes[i].v);
   if(d<dist[j]){dist[j]=d;prev[j]=i;}
  }
 }
 if(prev[goal]<0)return undefined;
 const route:V2[]=[];
 for(let k=goal;k>0;k=prev[k])route.push(points[k]);
 return route.reverse();
}

/** CTaskComplexWalkRoundObject's intermediate points. The original go-to task still owns the destination. */
export function routeRoundObject(from:V2,to:V2,box:BoxFootprint,pad:number,blocked?:BlockedLeg){
 const route=roundBoxRoute(from,to,box,pad,blocked,true);
 route?.pop();
 return route?.length?route:undefined;
}

/** A car can roll over a go-to point after its driver gets out. The native geometry analyser extends
 * the approach ray through the box to identify the exit face. Trace to that face with pedestrian
 * clearance. HasCircledTarget still tests the original point as the ped rounds the car. */
export function routePastCoveredPoint(from:V2,to:V2,box:CarFootprint,blocked?:BlockedLeg){
 const b=local(box,to);
 if(Math.abs(b.u)>=box.halfLength||Math.abs(b.v)>=box.halfWidth)return undefined;
 const a=local(box,from),du=b.u-a.u,dv=b.v-a.v;
 const exit=(at:number,d:number,extent:number)=>d===0?Infinity:((extent+WALK_ROUND_PAD)*Math.sign(d)-at)/d;
 const t=Math.min(exit(b.u,du,box.halfLength),exit(b.v,dv,box.halfWidth));
 if(!Number.isFinite(t))return undefined;
 const beyond=world(box,b.u+t*du,b.v+t*dv);
 return roundBoxRoute(from,beyond,box,WALK_ROUND_PAD,blocked,true);
}

export interface CarDoorRoute{door:V2;points:V2[];at:number}

/** GoToCarDoorAndStandStill uses a point route when the car blocks its door. Keep the corner order while the vehicle
 * stays put. Choosing the next corner from scratch on every step can send a turning ped back to the corner it left.
 * The first test in `blocked` that leaves a way round decides it. With none, the ped goes round regardless: something
 * in the way may give, and the car it would otherwise walk into will not. */
export function stepCarDoorRoute(from:V2,door:V2,box:CarFootprint,route?:CarDoorRoute,blocked:readonly BlockedLeg[]=[]):CarDoorRoute|undefined{
 if(route&&(door.x-route.door.x)**2+(door.z-route.door.z)**2>=.01)route=undefined;
 // ControlSubTask (Android 0x643278) abandons the route once the door path
 // clears the vehicle. A centre line can clear a bumper while the browser's
 // pedestrian capsule still catches on it. Include its radius and controller
 // offset when deciding whether to leave an existing approach early.
 const radius=.3+.025,p=local(box,door),a=local(box,from);
 const endGap=Math.abs(p.u)-box.halfLength,sideGap=Math.abs(p.v)-box.halfWidth;
 const gap=Math.max(endGap,sideGap);
 // Wide attachments can put the authored door inside the projected
 // bounds. Route to the nearest face, then walk inward to the real
 // door. A path ending inside the box fails every segment test.
 if(gap<0){
  const side=sideGap>endGap,along=side?a.u-p.u:a.v-p.v;
  const outward=side?Math.sign(p.v)*(a.v-p.v):Math.sign(p.u)*(a.u-p.u);
  if(Math.abs(along)<=.5&&outward>=-.5)return;
  const face=side?world(box,p.u,Math.sign(p.v)*(box.halfWidth+WALK_ROUND_PAD)):
   world(box,Math.sign(p.u)*(box.halfLength+WALK_ROUND_PAD),p.v);
  route??=doorRouteVia(from,face,door,box,WALK_ROUND_PAD,blocked);
  return advanceDoorRoute(from,route);
 }
 // Some door points (the Ranger's front passenger and Enforcer's back
 // doors) are closer than one capsule radius to the body. Approach along
 // its edge. Arrival still uses the authored door and its 0.5 m radius.
 let approach:CarDoorRoute|undefined;
 if(gap>=0&&gap<radius&&Math.abs(sideGap>endGap?a.u-p.u:a.v-p.v)>.5){
  const extra=radius-gap;
  const point=sideGap>endGap?world(box,p.u,p.v+Math.sign(p.v)*extra):world(box,p.u+Math.sign(p.u)*extra,p.v);
  approach={door:{x:door.x,z:door.z},points:[point],at:0};
 }
 const clearance=route?radius:approach?gap:0;
 if(!segmentCrosses(a,p,box.halfLength+clearance,box.halfWidth+clearance))return approach;
 if(!route){
  // Test a close-fitting door against its face without moving the corner waypoints.
  if(approach)box={...box,halfWidth:box.halfWidth+gap,halfLength:box.halfLength+gap};
  route=doorRouteVia(from,door,door,box,WALK_ROUND_PAD-clearance,blocked);
 }
 return advanceDoorRoute(from,route)??approach;
}

function doorRouteVia(from:V2,via:V2,door:V2,box:CarFootprint,pad:number,blocked:readonly BlockedLeg[]):CarDoorRoute{
 let points:V2[]|undefined;
 for(const test of [...blocked,undefined])if(points=routeRoundObject(from,via,box,pad,test))break;
 points??=[];
 if(via!==door)points.push(via);
 return {door:{x:door.x,z:door.z},points,at:0};
}

function advanceDoorRoute(from:V2,route:CarDoorRoute){
 while(route.at<route.points.length){
  const point=route.points[route.at];
  if((point.x-from.x)**2+(point.z-from.z)**2>.25)return route;
  route.at++;
 }
}
/** The next corner of the shortest clear route around the padded obstacle, when it blocks the straight path.
 * A ped inside the padding steps out across the nearest side before following the corners. */
export function walkRoundFootprint(from:V2,to:V2,box:BoxFootprint,pad=WALK_ROUND_PAD,blocked?:BlockedLeg):V2|undefined{
 const route=roundBoxRoute(from,to,box,pad,blocked,false);
 if(!route)return undefined;
 const [first,second]=route;
 const next=first!==to&&second&&Math.hypot(first.x-from.x,first.z-from.z)<.3?second:first;
 return next===to?undefined:next;
}
export {walkRoundFootprint as walkRoundCar};
