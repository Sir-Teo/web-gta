import {pathDirection} from '../assets/pathDirection';
import type {PathAddress,PathArea,PathNode,NavigationNode} from '../assets/pathNodes';
import {oneWayLaneOffset,type TravelLink} from '../vehicle/nativeCarCtrl';
import {resolveSignalNavigation} from '../world/nativeSignalStop';
import {distToLineSqr,findNthNodeClosestToCoors} from './nativeScriptCarNodes';
export interface TrafficLink {from:PathNode;to:PathNode;navigation:NavigationNode;navigationAddress:PathAddress;start:{x:number;z:number};end:{x:number;z:number};length:number;dx:number;dz:number;}
/** `closed` also admits switched-off and don't-wander nodes, which only keep random traffic out (mission cars still use them). */
export function trafficLinks(areas:ReadonlyMap<number,PathArea>,from:PathNode,closed=false):TrafficLink[]{
 const area=areas.get(from.address.area);if(!area)return [];
 const allowed=(n:PathNode)=>n.kind==='vehicle'&&!n.water&&(closed||!n.switchedOff&&!n.dontWander);
 if(!allowed(from))return [];
 const links:TrafficLink[]=[];
 for(let slot=from.baseLink;slot<from.baseLink+from.linkCount;slot++){
  const address=area.links[slot],to=address&&areas.get(address.area)?.nodes[address.node],ref=area.navigationLinks[slot],navigation=ref&&areas.get(ref.area)?.navigation[ref.node];
  // Mission cars may also drive against one-way lanes, keeping to the road centre.
  if(!to||!allowed(to)||!ref||!navigation||!closed&&!pathDirection(from.address,to.address,navigation).lanes)continue;
  // DoPathSearch costs a link by its length alone and the random pick has no slope term: a link however short or
  // steep is a road (INTRO1's homies take a 2.5 unit link and a 1.5 grade down the bank into the flood channel at
  // Glen Park; random traffic is kept off such ramps by their switched-off nodes). Only a link of no length is left
  // out, having no direction.
  const length=Math.hypot(to.position[0]-from.position[0],to.position[1]-from.position[1]);if(length<1e-3)continue;
  links.push(makeTrafficLink(from,to,navigation,ref,length));
 }
 return links;
}
function makeTrafficLink(from:PathNode,to:PathNode,navigation:NavigationNode,navigationAddress:PathAddress,length:number):TrafficLink{
 const dx=(to.position[0]-from.position[0])/length,dz=-(to.position[1]-from.position[1])/length;
 // Browser policy: innermost right-hand lane, centered within a one-way carriageway.
 const direction=pathDirection(from.address,to.address,navigation),offset=!direction.lanes?0:direction.reverseLanes?1.6:-(direction.lanes-1)*1.6;
 const point=(n:PathNode)=>({x:n.position[0]-dz*offset,z:-n.position[1]+dx*offset});
 return {from,to,navigation,navigationAddress,start:point(from),end:point(to),length,dx,dz};
}
/** CPathFind::FindNodeClosestToCoorsFavourDirection (0x44FCE0, reversed): the car node with the least
 * |dx| + |dy| + 3|dz| from `position`, less 20 × (cos(angle to it from `forward`) − 1), so a node behind costs up to 40
 * more. Native coordinates. */
export function findNodeClosestToCoorsFavourDirection(areas:ReadonlyMap<number,PathArea>,position:{x:number;y:number;z:number},forward:{x:number;y:number}){
 const fl=Math.hypot(forward.x,forward.y)||1,fx=forward.x/fl,fy=forward.y/fl;
 let best:PathNode|undefined,score=Infinity;
 for(const area of areas.values())for(const node of area.nodes){
  if(node.kind!=='vehicle'||node.water||!node.linkCount)continue;
  const dx=node.position[0]-position.x,dy=node.position[1]-position.y,dz=node.position[2]-position.z,base=Math.abs(dx)+Math.abs(dy)+3*Math.abs(dz);
  if(base>=score)continue;
  const l=Math.hypot(dx,dy)||1,s=base-((fx*dx+fy*dy)/l-1)*20;
  if(s>score)continue;
  score=s;best=node;
 }
 return best;
}
/** CCarCtrl::JoinCarWithRoadSystem (SA's is a stub; Vice City's): the node FindNodeClosestToCoorsFavourDirection picks
 * and its nearest neighbour, ordered along the car's heading, as the link it drives. */
export function joinCarWithRoadSystem(areas:ReadonlyMap<number,PathArea>,position:{x:number;y:number;z:number},forward:{x:number;y:number}):TrafficLink|undefined{
 const node=findNodeClosestToCoorsFavourDirection(areas,position,forward);if(!node)return undefined;
 const neighbours=trafficLinks(areas,node,true).map(l=>l.to);
 let prev:PathNode|undefined,best=Infinity;
 for(const n of neighbours){const d=Math.hypot(n.position[0]-node.position[0],n.position[1]-node.position[1]);if(d<best){best=d;prev=n;}}
 if(!prev)return undefined;
 const [from,to]=(node.position[0]-prev.position[0])*forward.x+(node.position[1]-prev.position[1])*forward.y<0?[node,prev]:[prev,node];
 return trafficLinks(areas,from,true).find(l=>l.to===to);
}
/** Pursuit route from a known link to the nearest goal node, weighted by height when supplied. */
export function findTrafficRoute(areas:ReadonlyMap<number,PathArea>,start:PathNode,goal:{x:number;y?:number;z:number},maxExpanded=4000,closedRoads=true):TrafficLink[]|undefined{
 let target:PathNode|undefined,best=Infinity;
 for(const area of areas.values())for(const node of area.nodes){if(node.kind!=='vehicle'||node.water||!closedRoads&&(node.switchedOff||node.dontWander)||!node.linkCount)continue;const d=Math.abs(node.position[0]-goal.x)+Math.abs(-node.position[1]-goal.z)+(goal.y===undefined?0:3*Math.abs(node.position[2]-goal.y));if(d<best){best=d;target=node;}}
 return target&&routeBetween(areas,start,target,maxExpanded,closedRoads);
}
/** JoinCarWithRoadSystemGotoCoors (0x42F870): search from both positions, then join the road at the first route node. */
export function findCoordinateTrafficJoin(areas:ReadonlyMap<number,PathArea>,position:{x:number;y:number;z:number},goal:{x:number;y:number;z:number}){
 const options={kind:'vehicle',maxDistance:999999.875} as const;
 const start=findNthNodeClosestToCoors(areas,position,0,options),target=findNthNodeClosestToCoors(areas,goal,0,options);
 if(!start||!target)return;
 const route=routeBetween(areas,start,target,4000,true);
 if(!route?.length)return;
 // RemoveBadStartNode (0x44E4F0): if the car is between the first two nodes, discard the first.
 const {from,to}=route[0],[x,y]=from.position,[nextX,nextY]=to.position;
 if((x-position.x)*(nextX-position.x)+(y-position.y)*(nextY-position.y)<0)route.shift();
 const next=route[0];if(!next)return;
 // FindLinksToGoWithTheseNodes: keep the route's outgoing link and approach it on the closest other connection.
 const adjacent=trafficLinks(areas,next.from,true);
 let incoming=adjacent[0]??next,best=Infinity;
 for(const candidate of adjacent){
  if(candidate.to===next.to)continue;
  const d=distToLineSqr(candidate.from.position,candidate.to.position,position);
  if(d<best){best=d;incoming=candidate;}
 }
 return {link:makeTrafficLink(incoming.to,incoming.from,incoming.navigation,incoming.navigationAddress,incoming.length),route};
}
/** The browser's A* stand-in for DoPathSearch over the loaded car nodes. */
function routeBetween(areas:ReadonlyMap<number,PathArea>,start:PathNode,target:PathNode,maxExpanded:number,closedRoads:boolean):TrafficLink[]|undefined{
 const key=(n:PathNode)=>n.address.area*65536+n.address.node;
 const h=(n:PathNode)=>Math.hypot(n.position[0]-target.position[0],n.position[1]-target.position[1]);
 const open:{node:PathNode;f:number}[]=[{node:start,f:h(start)}],g=new Map([[key(start),0]]),came=new Map<number,TrafficLink>(),closed=new Set<number>();
 let expanded=0;
 while(open.length&&expanded++<maxExpanded){
  let index=0;for(let i=1;i<open.length;i++)if(open[i].f<open[index].f)index=i;
  const {node}=open.splice(index,1)[0],k=key(node);if(closed.has(k))continue;closed.add(k);
  if(node===target){const route:TrafficLink[]=[];for(let at=k;came.has(at);){const link=came.get(at)!;route.unshift(link);at=key(link.from);}return route;}
  for(const link of trafficLinks(areas,node,closedRoads)){
   const nk=key(link.to),cost=g.get(k)!+link.length;if(closed.has(nk)||cost>=(g.get(nk)??Infinity))continue;
   g.set(nk,cost);came.set(nk,link);open.push({node:link.to,f:cost+h(link.to)});
  }
 }
 return undefined;
}
/** A traffic link as CCarCtrl travels it (native space; see nativeCarCtrl.ts): the navigation point, its direction
 * turned to the direction of travel from `from` to `to`, and its OneWayLaneOffset. */
export function travelLink(link:TrafficLink):TravelLink{
 const n=link.navigation,along=travelSign(link);
 return {position:{x:n.position[0],y:n.position[1]},forward:{x:n.direction[0]*along,y:n.direction[1]*along},laneOffset:oneWayLaneOffset(n)};
}
const travelSign=(link:TrafficLink)=>(link.to.position[0]-link.from.position[0])*link.navigation.direction[0]+(link.to.position[1]-link.from.position[1])*link.navigation.direction[1]>=0?1:-1;
export function trafficSignalApproach(areas:ReadonlyMap<number,PathArea>|undefined,link:TrafficLink|undefined){
 if(!link)return undefined;
 const navigation=resolveSignalNavigation(areas,link.navigationAddress);
 return navigation&&{navigation,routeAddress:link.to.address,travelSign:travelSign(link)};
}
