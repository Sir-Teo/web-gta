import type {WorldBoat} from './WorldBoat';
import {roadVehicleView} from './roadTraffic';
import {blendTrafficSpeedLimit,weaveForTraffic,type RoadTrafficStandoff,type SteeringHeading,type WeaveTraffic,shouldPickNextNode,slowCarDownForCars,steerFollowPath,type FollowPathCar,type Pedals} from '../vehicle/nativeCarCtrl';
import {joinCarWithRoadSystem,pickCruiseLink,travelLink,waterChaseLink,type TrafficLink} from './trafficRoute';
import type {PathArea} from '../assets/pathNodes';

type V3={x:number;y:number;z:number};

/** Use the same off-screen search annulus as road reinforcements. Sample the
 * actual links because offshore nodes can be farther apart than the annulus. */
export function policeBoatSpawns(areas:ReadonlyMap<number,PathArea>,player:V3,water:(x:number,y:number)=>number|undefined){
 const result:{position:V3;heading:number;distance:number}[]=[];
 for(const area of areas.values())for(const from of area.nodes){
  if(from.kind!=='vehicle'||!from.water||from.dontWander)continue;
  for(let i=from.baseLink;i<from.baseLink+from.linkCount;i++){
   const address=area.links[i],to=address&&areas.get(address.area)?.nodes[address.node];
   if(!to?.water||to.kind!=='vehicle')continue;
   const [x0,y0]=from.position,dx=to.position[0]-x0,dy=to.position[1]-y0;
   const count=Math.ceil(Math.hypot(dx,dy)/20);
   for(let j=0;j<count;j++){
    const x=x0+dx*j/count,y=y0+dy*j/count;
    const distance=Math.hypot(player.x-x,player.z+y);
    if(distance<60||distance>110)continue;
    const level=water(x,y);
    if(level===undefined)continue;
    const toward=dx*(player.x-x)-dy*(player.z+y)>=0?1:-1;
    result.push({position:{x,y:level+1,z:-y},heading:Math.atan2(-toward*dx,toward*dy),distance});
   }
  }
 }
 return result.sort((a,b)=>a.distance-b.distance);
}

export function boatPathState(position:V3,q:V3&{w:number},velocity:V3){
 const forward={x:-2*(q.x*q.z+q.w*q.y),y:1-2*(q.x*q.x+q.y*q.y)};
 return {position,forward,forward3:{...forward,z:2*(q.w*q.x-q.y*q.z)},
  moveSpeed:{x:velocity.x/50,y:-velocity.z/50,z:velocity.y/50}};
}
export function boatPathControls(pedals?:Pedals){
 return pedals?{gas:pedals.accel,steer:pedals.swerve,brake:pedals.brake,handbrake:pedals.handbrake}:
  {gas:0,steer:0,brake:.5,handbrake:true};
}
export interface MarineCruise {speed:number;link?:TrafficLink;next?:TrafficLink;avoidCars?:boolean}
type BoatTraffic={route:MarineCruise;clock:RoadTrafficStandoff;now:number};
/** PC carctrl.cpp:2621–2755. The first driver through a head-on
 * standoff can move. The other still sees the normal traffic cap. */
export function boatCruiseLimit(boat:WorldBoat,boats:ReadonlySet<WorldBoat>,speed:number,traffic?:BoatTraffic){
 if(!boats||!boats.size)return speed;
 const own=roadVehicleView(boat),others=[];
 for(const other of boats){
  if(other.disposed)continue;
  const view=other===boat?own:roadVehicleView(other);
  traffic?.clock.observe(other,view.moveSpeed,traffic.now);
  if(other!==boat)others.push(view);
 }
 if(!others.length)return speed;
 let escaped=false;
 const limit=slowCarDownForCars(own,others,speed,speed,(other,proximity,limit)=>{
  if(!traffic||other.vehicle.occupied||!traffic.clock.canProceed(own,other,proximity,traffic.now))return limit;
  traffic.route.avoidCars=escaped=true;
  return Math.max(limit,Math.fround(speed*Math.fround(.2)));
 }).speed;
 return escaped?blendTrafficSpeedLimit(limit,speed):limit;
}

/** As on the road, the transition frame finishes the STOPFORCARS
 * scan. From the next frame the driver weaves around the obstruction. */
export function cruiseBoat(areas:ReadonlyMap<number,PathArea>,route:MarineCruise,body:FollowPathCar&{position:V3},
 random:()=>number,boat:WorldBoat,boats:ReadonlySet<WorldBoat>,clock:RoadTrafficStandoff,now:number,traffic?:()=>WeaveTraffic){
 let weave:SteeringHeading|undefined;
 if(route.avoidCars&&traffic){
  const own=roadVehicleView(boat);
  weave=(target,heading)=>weaveForTraffic(target,heading,own,traffic(),{vehicle:boat});
 }
 const limit=route.avoidCars?route.speed:boatCruiseLimit(boat,boats,route.speed,{route,clock,now});
 return steerBoatCruise(areas,route,body,random,limit,undefined,weave);
}

/** MISSION_CRUISE uses SteerAICarWithPhysicsFollowPath (PC carctrl.cpp:5596).
 * Water links use the same navigation records as roads. Rejoin after streaming
 * replaces either endpoint. Hold a partial route until its neighbours load. */
export function steerBoatCruise(areas:ReadonlyMap<number,PathArea>,route:MarineCruise,body:FollowPathCar&{position:V3},random:()=>number,trafficSpeed:number,target?:V3,weave?:SteeringHeading){
 const loaded=(link:TrafficLink)=>[link.from,link.to].every(n=>areas.get(n.address.area)?.nodes[n.address.node]===n);
 const next=(link:TrafficLink)=>(target&&waterChaseLink(areas,link.to,target))??pickCruiseLink(areas,link,0,random).choice?.value;
 if(!route.link||!loaded(route.link)){
  route.link=joinCarWithRoadSystem(areas,body.position,body.forward,true);
  route.next=undefined;
 }
 if(!route.link)return;
 if(!route.next||!loaded(route.next))route.next=next(route.link);
 if(!route.next)return;
 let current=travelLink(route.link),ahead=travelLink(route.next);
 const advanced=shouldPickNextNode(body,current,0,ahead,0);
 if(advanced){
  route.link=route.next;
  route.next=next(route.link);
  if(!route.next)return;
  current=ahead;ahead=travelLink(route.next);
 }
 return steerFollowPath(body,current,0,ahead,{cruiseSpeed:route.speed,trafficSpeed,stop:false,advanced,weave});
}

/** PC carctrl.cpp:932–944 writes the random float into a byte. */
export function boatTrafficSpeed(model:number,draw:number){
 return Math.trunc(model===446||model===452||model===493?25+10*draw:15+9*draw);
}

/** Logical streaming roster for cargrp.dat group 29. StreamVehiclesAndPeds
 * keeps two boats, sometimes a third. Only a published hull increments
 * usage. PickLeastUsedModel(1) checks the limit AFTER selecting by refs. */
export class BoatRoster {
 private loaded=new Map<number,number>();
 used(id:number){this.loaded.set(id,(this.loaded.get(id)??0)+1);}
 pick(models:readonly number[],refs:ReadonlyMap<number,number>,random:()=>number){
  for(const id of this.loaded.keys())if(!models.includes(id))this.loaded.delete(id);
  const count=this.loaded.size===2&&Math.floor(random()*8)===3?3:2;
  const remaining=models.filter(id=>!this.loaded.has(id));
  while(this.loaded.size<count&&remaining.length){
   const [id]=remaining.splice(Math.floor(random()*remaining.length),1);
   this.loaded.set(id,0);
  }
  let winner:number|undefined,min=Infinity,uses=Infinity;
  for(const [id,used] of this.loaded){
   const n=refs.get(id)??0;
   if(n<min||n===min&&used<uses){winner=id;min=n;uses=used;}
  }
  if(uses<=1)return winner;
  // An unreferenced hull that exhausted its uses can stream out.
  if(winner!==undefined&&min===0)this.loaded.delete(winner);
 }
}
