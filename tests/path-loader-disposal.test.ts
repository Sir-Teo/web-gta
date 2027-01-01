import {Scene} from 'three';
import {expect,test,vi} from 'vitest';
import {openWorldPedestrians} from '../src/assets/worldPedestrians';
import {loadPathNodesInArea,pathAreaMaps,releasePathNodes} from '../src/assets/worldPaths';
import {VehicleOccupants} from '../src/render/VehicleOccupants';
import type {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:vi.fn()}));

test('leaving the title before starting gameplay never opens the driver catalog',async()=>{
 const open=vi.mocked(openWorldPedestrians);
 open.mockClear();
 let start!:()=>void;
 const ready=new Promise<void>(resolve=>{start=resolve;});
 const occupants=new VehicleOccupants(new Scene(),'',ready);
 expect(open).not.toHaveBeenCalled();
 occupants.dispose();
 start();
 await ready;
 expect(open).not.toHaveBeenCalled();
});

for(const owner of ['crowd','occupants'])for(const late of [true,false])
test(`${owner} drops its path loader when disposed ${late?'before':'after'} catalog readiness`,async()=>{
 type Catalog=Awaited<ReturnType<typeof openWorldPedestrians>>;
 let finish!:(catalog:Catalog)=>void;
 const pending=new Promise<Catalog>(resolve=>finish=resolve);
 vi.mocked(openWorldPedestrians).mockReturnValueOnce(pending);
 const scene=new Scene();
 const client=owner==='crowd'?new WorldPedestrians({} as Simulation,scene,'',()=>undefined):new VehicleOccupants(scene,'');
 const areas=new Map(),update=vi.fn();
 try{
  if(late)client.dispose();
  // openWorldPedestrians registers paths only after its asynchronous asset reads.
  pathAreaMaps.set(areas,update);
  finish({areas,animations:{car_sit:{},factalk:{}}} as unknown as Catalog);
  await pending;
  const ready=client instanceof WorldPedestrians?!!client.facialTalkClip:client.snapshot().ready;
  expect(ready).toBe(!late);
  if(!late){
   // Only the walking population uses a path window.
   expect(pathAreaMaps.has(areas)).toBe(owner==='crowd');
   client.dispose();
  }
  expect(pathAreaMaps.has(areas)).toBe(false);
  loadPathNodesInArea(0,0,25,25);
  expect(update).not.toHaveBeenCalled();
 }finally{
  pathAreaMaps.delete(areas);
  releasePathNodes();
 }
});
