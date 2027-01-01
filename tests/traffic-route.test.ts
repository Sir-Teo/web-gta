import {expect,test} from 'vitest';
import {chaseRoadContinuation,farmTrafficLink,findCoordinateTrafficJoin,findRuralChaseRoute,findTrafficRoute,trafficLinks} from '../src/simulation/trafficRoute';
import {readPathNodes,type PathNode,type PathArea} from '../src/assets/pathNodes';
import {publishedArchiveEntry} from './publishedArchiveEntry';
const node=(id:number,x:number):PathNode=>({address:{area:0,node:id},position:[x,0,0],kind:'vehicle',baseLink:id,linkCount:1,width:5,floodFill:0,flags:0,deadEnd:false,switchedOff:false,switchedOffOriginal:false,water:false,dontWander:false,spawnProbability:15,behaviour:0});
function graph(){
 const nodes=[node(0,0),node(1,20)];
 const area:PathArea={area:0,nodes,vehicleCount:2,pedestrianCount:0,linkCount:2,navigation:[{position:[10,0],attachedTo:nodes[1].address,direction:[1,0],width:5,sameLanes:1,oppositeLanes:1,trafficLightDirection:false,trafficLightState:0,bridgeLights:false,flags:0}],links:[nodes[1].address,nodes[0].address],navigationLinks:[{area:0,node:0},{area:0,node:0}],lengths:new Uint8Array([20,20]),intersections:new Uint8Array(2),bytesRead:0};
 return new Map([[0,area]]);
}

function fork(longWayCost:number,shortWayCost:number){
 const areas=graph(),area=areas.get(0)!;
 const nodes=[node(0,0),node(1,20),node(2,20),node(3,40)];
 nodes[1].position[1]=30;
 const destinations=[[1,2],[0,3],[0,3],[1,2]];
 area.nodes=nodes;area.vehicleCount=nodes.length;area.linkCount=8;
 area.links=destinations.flatMap(row=>row.map(next=>nodes[next].address));
 area.lengths=new Uint8Array([longWayCost,shortWayCost,longWayCost,longWayCost,shortWayCost,shortWayCost,longWayCost,shortWayCost]);
 area.navigationLinks=Array.from({length:8},()=>({area:0,node:0}));
 nodes.forEach((n,index)=>{n.baseLink=index*2;n.linkCount=2;});
 return {areas,nodes};
}
test('a farm vehicle uses the first neighbour even on a closed road and cannot skip an unloaded one',()=>{
 const {areas,nodes}=fork(30,10),area=areas.get(0)!,point={x:0,y:0,z:0};
 nodes[0].switchedOff=true;
 expect(farmTrafficLink(areas,point)?.to).toBe(nodes[1]);
 area.links[0]={area:1,node:0};
 expect(farmTrafficLink(areas,point)).toBeUndefined();
});

test('the farm vehicle cutoff is a strict node score of 20',()=>{
 const areas=graph();
 // Beyond the end of this straight, both distance terms use the same gap.
 expect(farmTrafficLink(areas,{x:-39.99,y:0,z:0})?.from.address.node).toBe(0);
 expect(farmTrafficLink(areas,{x:-40,y:0,z:0})).toBeUndefined();
});

test('opposing traffic uses separate right-hand lanes and respects one-way permissions',()=>{
 const areas=graph(),area=areas.get(0)!;
 expect(trafficLinks(areas,area.nodes[0])[0].start.z).toBe(1.6);
 expect(trafficLinks(areas,area.nodes[1])[0].start.z).toBe(-1.6);
 area.navigation[0].oppositeLanes=0;
 expect(trafficLinks(areas,area.nodes[0])[0].start.z).toBeCloseTo(0);
 expect(trafficLinks(areas,area.nodes[1])).toEqual([]);
});
test.each([0,2,99])('073B checks the reverse search slot for predecessor 2, with anchor %i',anchor=>{
 const {areas,nodes}=fork(30,10),area=areas.get(0)!;
 area.nodeBounds=[{min:[0,0,0],max:[40,30,0]}];
 const start={x:0,y:0,z:0},goal={x:40,y:0,z:0};
 // Mark only the 3→2 search slot as lacking forward lanes. The longer detour via
 // 1 is closed to ambient traffic but remains available for scripted driving.
 area.navigation.push({...area.navigation[0],attachedTo:{area:0,node:anchor},sameLanes:anchor===2?0:1,oppositeLanes:anchor===2?1:0});
 area.navigationLinks[7]={area:0,node:1};
 nodes[1].switchedOff=nodes[1].dontWander=true;
 const join=(restricted:boolean)=>findCoordinateTrafficJoin(areas,start,goal,7,restricted)?.route.map(link=>link.to.address.node);
 expect(join(false)).toEqual([2,3]);
 expect(join(true)).toEqual([1,3]);
 expect(findTrafficRoute(areas,nodes[0],goal)?.map(link=>link.to.address.node)).toEqual([2,3]);
 expect(join(false)).toEqual([2,3]);
});
test('073B disallows a one-way route in only the opposing direction',()=>{
 const areas=graph(),area=areas.get(0)!,start={x:0,y:0,z:0},end={x:20,y:0,z:0};
 area.navigation[0].sameLanes=0;
 expect(findCoordinateTrafficJoin(areas,end,start,7,true)).toBeUndefined();
 expect(findCoordinateTrafficJoin(areas,start,end,7,true)?.route[0].to).toBe(area.nodes[1]);
});
test('073B permits the southbound HEIST4 Packer leg on the published freeway',async()=>{
 const areas=new Map<number,PathArea>();
 for(const area of [47,55])areas.set(area,readPathNodes(await publishedArchiveEntry('nodes'+area+'.dat'),area));
 const start={x:2711.326,y:1567.045,z:6.2},goal={x:2710.623,y:1397.883,z:6};
 const join=findCoordinateTrafficJoin(areas,start,goal,7,true)!;
 expect(join.link.to.address).toEqual({area:55,node:325});
 expect(join.route.map(l=>l.to.address.node)).toEqual([324,323,322,421,420,408,412]);
 // From 325 the slot anchored at 324 uses bits 0–2. The reverse search
 // from 325 towards predecessor 324 would select bits 3–5 and reject.
 const lane=join.route[0].navigation;
 expect(lane.attachedTo).toEqual({area:55,node:324});
 expect(lane.flags&63).toBe(2);
});
test('missing navigation, water, closures and pedestrian links never become traffic routes',()=>{
 const areas=graph(),area=areas.get(0)!;
 for(const field of ['water','switchedOff','dontWander'] as const){area.nodes[1][field]=true;expect(trafficLinks(areas,area.nodes[0])).toEqual([]);area.nodes[1][field]=false;}
 area.nodes[1].kind='pedestrian';expect(trafficLinks(areas,area.nodes[0])).toEqual([]);area.nodes[1].kind='vehicle';
 area.navigationLinks[0]=null;expect(trafficLinks(areas,area.nodes[0])).toEqual([]);
});


test('a short or steep link is still a road: the bank down into the flood channel is a 1.5 grade',()=>{
 const areas=graph(),area=areas.get(0)!;
 area.nodes[1].position=[5,0,-7.3];expect(trafficLinks(areas,area.nodes[0],true).map(l=>l.to)).toEqual([area.nodes[1]]);
 area.nodes[1].position=[2.5,0,0];expect(trafficLinks(areas,area.nodes[0],true)[0].length).toBeCloseTo(2.5);
 area.nodes[1].position=[0,0,3];expect(trafficLinks(areas,area.nodes[0],true)).toEqual([]);
});

test('pursuit destination distinguishes an overpass from the nearby street below',()=>{
 const areas=graph(),area=areas.get(0)!,start=area.nodes[0],bridge=area.nodes[1],street=node(2,17);
 start.position=[-100,0,0];start.linkCount=2;bridge.position=[20,0,15];bridge.baseLink=2;street.baseLink=3;
 area.nodes.push(street);area.links=[bridge.address,street.address,start.address,start.address];area.navigationLinks=Array.from({length:4},()=>({area:0,node:0}));
 area.lengths=new Uint8Array([120,117,120,117]);
 expect(findTrafficRoute(areas,start,{x:20,z:0})?.at(-1)?.to).toBe(bridge);
 expect(findTrafficRoute(areas,start,{x:20,y:0,z:0})?.at(-1)?.to).toBe(street);
});

test('a pursuit on a dead end can take its only road back',()=>{
 const areas=graph(),[start,end]=areas.get(0)!.nodes;
 const arriving=trafficLinks(areas,start,true)[0];
 const returning=chaseRoadContinuation(areas,arriving,{x:15,y:0},{x:23,y:1});
 expect(returning?.from).toBe(end);
 expect(returning?.to).toBe(start);
});

test('the rural pursuit target must score strictly below 50',()=>{
 const areas=graph(),[start,end]=areas.get(0)!.nodes;
 const position={x:0,y:0};
 expect(findRuralChaseRoute(areas,start,position,{x:20,y:99.75,z:0})?.map(link=>link.to)).toEqual([end]);
 expect(findRuralChaseRoute(areas,start,position,{x:20,y:100,z:0})).toBeUndefined();
});

test.each([30,45])('pursuit follows stored link costs and uses slot order on a tie (cost %i)',cost=>{
 const {areas,nodes}=fork(cost,45);
 const route=findTrafficRoute(areas,nodes[0],{x:40,y:0,z:0});
 expect(route?.map(link=>link.to)).toEqual([nodes[1],nodes[3]]);
});

test('road search rejects an endpoint in a different flood-fill group',()=>{
 const areas=graph(),[start,end]=areas.get(0)!.nodes;
 end.floodFill=2;
 expect(findTrafficRoute(areas,start,{x:20,y:0,z:0})).toBeUndefined();
});

test('a long connected road stays reachable past 4000 nodes',()=>{
 const areas=graph(),area=areas.get(0)!,count=4100;
 const nodes=Array.from({length:count},(_,id)=>node(id,id-2050));
 area.nodes=nodes;area.vehicleCount=count;
 area.links=[];
 for(const [i,current] of nodes.entries()){
  current.baseLink=area.links.length;
  if(i>0)area.links.push(nodes[i-1].address);
  if(i<count-1)area.links.push(nodes[i+1].address);
  current.linkCount=area.links.length-current.baseLink;
 }
 area.linkCount=area.links.length;
 area.lengths=new Uint8Array(area.linkCount).fill(1);
 area.navigationLinks=Array.from({length:area.linkCount},()=>({area:0,node:0}));
 const route=findTrafficRoute(areas,nodes[0],{x:2049,y:0,z:0});
 expect(route).toHaveLength(count-1);
 expect(route?.at(-1)?.to).toBe(nodes[count-1]);
});

test('road search respects the direction of a one-way link when asked',()=>{
 const areas=graph(),area=areas.get(0)!,[start,end]=area.nodes;
 area.navigation[0].oppositeLanes=0;
 expect(findTrafficRoute(areas,start,{x:20,y:0,z:0},100,false)?.[0].to).toBe(end);
 expect(findTrafficRoute(areas,end,{x:0,y:0,z:0},100,false)).toBeUndefined();
});

test('cached pursuit suffixes use fresh links and respect closures and search budgets',()=>{
 const {areas,nodes}=fork(45,45);
 areas.get(0)!.nodeBounds=[{min:[0,0,0],max:[40,30,0]}];
 const goal={x:40,y:0,z:0};
 const initial=findTrafficRoute(areas,nodes[0],goal)!;
 const expectedLength=initial[0].length;
 initial[0].length=Infinity;
 initial[0].start.x=Infinity;
 initial.shift();

 const repeated=findTrafficRoute(areas,nodes[0],goal)!;
 expect(repeated.map(link=>link.to)).toEqual([nodes[1],nodes[3]]);
 expect(repeated[0].length).toBe(expectedLength);
 expect(repeated[0].start.x).toBeLessThan(Infinity);
 expect(findTrafficRoute(areas,nodes[1],goal)?.map(link=>link.to)).toEqual([nodes[3]]);
 expect(findTrafficRoute(areas,nodes[0],goal,0)).toBeUndefined();

 nodes[1].switchedOff=true;
 expect(findTrafficRoute(areas,nodes[0],goal,Infinity,false)?.map(link=>link.to)).toEqual([nodes[2],nodes[3]]);
 expect(findTrafficRoute(areas,nodes[0],goal)?.map(link=>link.to)).toEqual([nodes[1],nodes[3]]);
});

test('pursuit invalidates cached links when a streamed area is replaced at the same index',()=>{
 const areas=graph(),area=areas.get(0)!,[start,end]=area.nodes;
 const middle=node(0,10);
 middle.address.area=1;middle.linkCount=2;
 area.nodeBounds=[{min:[0,0,0],max:[20,0,0]}];
 area.links=[middle.address,middle.address];
 area.lengths=new Uint8Array([10,10]);
 const connectingArea:PathArea={...area,area:1,nodes:[middle],vehicleCount:1,links:[start.address,end.address],
  nodeBounds:[{min:[10,0,0],max:[10,0,0]}]};
 areas.set(1,connectingArea);

 const goal={x:20,y:0,z:0};
 expect(findTrafficRoute(areas,start,goal)?.map(link=>link.to)).toEqual([middle,end]);
 areas.set(1,{...connectingArea,nodes:[{...middle,water:true}]});
 expect(findTrafficRoute(areas,start,goal)).toBeUndefined();
 const reloaded={...middle};
 areas.set(1,{...connectingArea,nodes:[reloaded]});
 expect(findTrafficRoute(areas,start,goal)?.[0].to).toBe(reloaded);
});
