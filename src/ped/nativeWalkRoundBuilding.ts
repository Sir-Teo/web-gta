/* CTaskComplexWalkRoundBuildingAttempt's route (TaskComplexWalkRoundBuildingAttempt.cpp, reversed: ComputeMoveDir
 * 0x654B80, ComputeCrapRoute 0x656F80, ComputeRoute 0x657BA0). A ped that walks into a building while seeking a
 * point or a ped gets a route of one or two points along the wall toward the side its target lies on (both sides
 * head on), each tried with growing reach, one attempt a frame. On attempt twenty, or when it cannot
 * even move along the wall on its first try, it takes the fallback route. Native axes
 * (x east, y north, z up). Sight lines start half a unit below the ped's origin. */
export interface V3 {x:number;y:number;z:number}
/** CPointRoute's capacity. */
export const POINT_ROUTE_CAPACITY=8;
/** The attempts before the crap route is taken. */
export const WALK_ROUND_ATTEMPTS=20;
/** CWorld::GetIsLineOfSightClear over buildings alone, and ProcessLineOfSight's hit point (undefined when clear). */
export type BuildingHit=(from:V3,to:V3)=>V3|undefined;
const add=(a:V3,b:V3):V3=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),sub=(a:V3,b:V3):V3=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const scale=(a:V3,k:number):V3=>({x:a.x*k,y:a.y*k,z:a.z*k}),length=(a:V3)=>Math.hypot(a.x,a.y,a.z);
const rangeOf=(random:()=>number,lo:number,hi:number)=>lo+random()*(hi-lo);

export class WalkRoundBuildingRoute {
 /** m_nAttempts. */
 attempts=0;
 /** m_route and m_crapRoute, with whether each has had points put in it. */
 readonly route:V3[]=[];readonly crap:V3[]=[];
 routeHasPoints=false;crapHasPoints=false;
 /** m_normal, flattened and normalised by the constructor. */
 readonly normal:V3;
 constructor(readonly impactPos:V3,normal:V3,readonly headOn:boolean){
  const l=Math.hypot(normal.x,normal.y)||1;this.normal={x:normal.x/l,y:normal.y/l,z:0};
 }
 /** Android 0x653b28. Project the destination from the walker onto the wall's tangent.
  * When the target is straight ahead the walker tries its own right first. */
 moveDir(origin:V3,target:V3,heading?:number):V3{
  const offset={x:target.x-origin.x,y:target.y-origin.y},along=offset.x*this.normal.x+offset.y*this.normal.y;
  const x=offset.x-this.normal.x*along,y=offset.y-this.normal.y*along,d=Math.hypot(x,y);
  if(d<.0001)return heading===undefined?{x:-this.normal.y,y:this.normal.x,z:0}:{x:-Math.cos(heading),y:-Math.sin(heading),z:0};
  return {x:x/d,y:y/d,z:0};
 }
 /** ComputeCrapRoute: a point one to two units off the wall and up to one to either side, short of whatever it
  * hits by 0.35; nothing when that is under 0.35 away. */
 computeCrapRoute(origin:V3,hit:BuildingHit,random=Math.random){
  if(this.crap.length<POINT_ROUTE_CAPACITY){
   const feet={x:origin.x,y:origin.y,z:origin.z-.5},right={x:this.normal.y,y:-this.normal.x,z:0};
   const target=add(add(feet,scale(right,rangeOf(random,-1,1))),scale(this.normal,rangeOf(random,1,2)));
   const at=hit(feet,target);
   if(at){
    const dir=sub(at,feet),mag=length(dir);
    if(mag<.35)return;
    this.crap.push(sub(at,scale(dir,.35/mag)));
   }else this.crap.push(target);
  }
  this.crapHasPoints=true;
 }
 /** ComputeRoute (Android 0x653c00): probe one metre farther along the wall
  * per attempt, from the impact point. Test the target side first, then the
  * opposite side on a head-on hit. A second point may be needed past a corner. */
 compute(origin:V3,target:V3,hit:BuildingHit,random=Math.random,heading?:number){
  this.attempts++;
  this.route.length=0;
  if(this.attempts>=WALK_ROUND_ATTEMPTS){
   if(!this.crapHasPoints)this.computeCrapRoute(origin,hit,random);
   this.route.push(...this.crap);this.routeHasPoints=true;
   return;
  }
  const clear=(a:V3,b:V3)=>!hit(a,b),normal2=scale(this.normal,2);
  const tangent=this.moveDir(origin,target,heading),feet={x:origin.x,y:origin.y,z:origin.z-.5};
  const impact={x:this.impactPos.x,y:this.impactPos.y,z:this.impactPos.z-.5};
  let blocked=0;
  for(let num=1;num>=-1;num-=this.headOn?2:3){
   const dir=add(scale(tangent,num*(this.attempts+rangeOf(random,-.2,.2))),scale(this.normal,.35));
   const point=add(impact,dir),behind=sub(point,scale(dir,.7/length(dir)));
   // Only failure of the approach (0x653e88) counts. A wall that
   // continues past this point is a reason to try farther next frame.
   if(!clear(feet,point)){blocked++;continue;}
   if(clear(point,target)){if(this.route.length<POINT_ROUTE_CAPACITY)this.route.push(point);this.routeHasPoints=true;return;}
   const round=sub(point,normal2);
   if(!clear(point,round))continue;
   if(!clear(behind,sub(behind,normal2)))continue;
   if(!this.crapHasPoints){if(this.crap.length+2<=POINT_ROUTE_CAPACITY)this.crap.push(point,round);this.crapHasPoints=true;}
   if(clear(round,target)){if(this.route.length+2<=POINT_ROUTE_CAPACITY)this.route.push(point,round);this.routeHasPoints=true;}
  }
  if(this.attempts===1&&blocked===(this.headOn?2:1))this.attempts=WALK_ROUND_ATTEMPTS;
 }
}

/** CEventBuildingCollision::AffectsPed's facing test and IsHeadOnCollision (both reversed), on the flattened normal
 * and the ped's forward. Android 0x4e54fc accepts initial contacts at -0.422.
 * The stricter -0.5 test at 0x4e5534 is for another contact with the same building during its response. */
export function buildingCollisionFacing(normal:{x:number;y:number},forward:{x:number;y:number},sameBuilding=false){
 const l=Math.hypot(normal.x,normal.y)||1,dot=(normal.x*forward.x+normal.y*forward.y)/l;
 return {affects:Math.fround(dot)<=(sameBuilding?-.5:Math.fround(-.422)),headOn:Math.fround(dot)<Math.fround(-.866)};
}
