import {expect,test} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import type {PathNode} from '../src/assets/pathNodes';

const vehicle={x:80,y:12,z:-40};
function nearest(...rows:[PathNode['kind'],PathNode['position'],Partial<PathNode>?][]){
 const nodes=rows.map(([kind,position,extra],node)=>({
  address:{area:0,node},kind,position,baseLink:0,linkCount:0,water:false,...extra,
 }));
 const areas=new Map([[0,{nodes,links:[{area:0,node:1}]}]]);
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{catalog:{areas}}) as WorldPedestrians;
 return crowd.nearestExitNode(vehicle);
}

test('an unloaded exit lookup or a boat-only network has no land fallback',()=>{
 const empty=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 expect(empty.nearestExitNode(vehicle)).toBeUndefined();
 expect(nearest(['vehicle',[80,40,12],{water:true}])).toBeUndefined();
});

test('forced exit accepts either path type including disabled land nodes and returns the raw renderer position',()=>{
 expect(nearest(['vehicle',[81,39,7],{switchedOff:true}])).toEqual({x:81,y:7,z:-39});
 expect(nearest(['pedestrian',[78,38,15],{dontWander:true}])).toEqual({x:78,y:15,z:-38});
});

test('each network first ranks nodes by height and link proximity',()=>{
 // The elevated path is closest in XY. The final unlinked path is level
 // and nearby, but only the first node has a loaded connecting segment.
 expect(nearest(['pedestrian',[76,40,12],{linkCount:1}],['pedestrian',[80,40,24]],['pedestrian',[79,40,12]]))
  .toEqual({x:76,y:12,z:-40});
 expect(nearest(['vehicle',[80,40,18]],['vehicle',[82,40,12]])).toEqual({x:82,y:12,z:-40});
});

test('the two winners compete in horizontal distance only, with the pedestrian winning ties',()=>{
 expect(nearest(['vehicle',[80,43,30]],['pedestrian',[76,40,12]])).toEqual({x:80,y:30,z:-43});
 expect(nearest(['vehicle',[80,43,12]],['pedestrian',[77,40,30]])).toEqual({x:77,y:30,z:-40});
});
