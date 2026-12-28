import {test,expect} from '@playwright/test';
import {stagePassengers} from './trafficPassengers';

test('clearing and streaming out full traffic cars retires the exact four occupants before a new crew takes their place',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const runs=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),fleet=g.fleet(),traffic=g.traffic(),crowd=g.pedestrians();
  const w=m.runtime.world,view=crowd.playerPedScanner,frame=()=>new Promise(requestAnimationFrame);
  const retired=new Set<any>(),runs=[];
  const at=g.passengerCar.car.body.translation();
  const centre={x:at.x,y:-at.z,z:at.y};
  const nearby=()=>[...view.world.peds(centre,30)];
  // Publish each replacement through the normal traffic generator.
  const replacement=async()=>{
   const deadline=g.gameTimeMs()+15000;
   for(;;){
    const car=[...fleet.cars].find(c=>c.modelId===400&&c.trafficOrigin&&!c.missionCar&&!c.occupied&&
     c.autopilot&&!c.driverOut&&traffic.driverOf(c));
    if(car){
     const b=car.car.body;
     b.setTranslation(at,true);
     b.setRotation({x:0,y:0,z:0,w:1},true);
     b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true);
     m.world.setScriptVehicleFrozen(car,true);
     const start=g.gameFrame();
     while(g.gameFrame()-start<19)await frame();
     return car;
    }
    if(g.gameTimeMs()>deadline)throw Error('No replacement traffic car');
    traffic.nextCheck=0;
    await frame();
   }
  };
  for(const mode of ['box','stream','area']){
   const car=mode==='box'?g.passengerCar:await replacement();
   while(traffic.busy)await frame();
   for(const other of fleet.cars)if(other!==car&&other.trafficOrigin&&!other.occupied)fleet.removeTrafficCar(other);
   const handle=m.vehicles.handleFor(car,400),body=car.car.body,keys=[`driver:${body.handle}`,...[0,1,2].map(i=>`script:${body.handle}:${i}`)];
   const refs=view.references.filter((r:any)=>r?.body?.car===car),models=refs.map((r:any)=>crowd.modelNameForRef(r.body.model).toLowerCase());
   const census=()=>{const map=crowd.populationModelReferences();return models.map((id:string)=>map.get(id)??0);};
   const initial=census();
   // Alternate between borrowed and completely unqueried ambient occupants.
   const peds:number[]=mode==='stream'?[]:[w.vehicleDriver(handle),...[0,1,2].map(i=>w.pedInPassengerSeat(handle,i))];
   const before={crew:refs.length,sectors:nearby().filter(r=>r?.body?.car===car).length,
    distinct:new Set(models).size,count:w.vehiclePassengerCount(handle),fresh:refs.every((r:any)=>!retired.has(r)),
    stable:peds.every(h=>h>1&&refs.some((r:any)=>r.body===m.peds.entity(h)))&&census().every((n:number,i:number)=>n===initial[i]),
    reclaimed:mode!=='area'||[...retired].every(r=>m.peds.handleOf(r.body)===undefined)};
   for(const ref of refs)retired.add(ref);
   if(mode==='stream'){
    const far=[500,-500].map(dx=>({...at,x:at.x+dx})).find(p=>fleet.canChangePopulation(p,6));
    if(!far)throw Error('Could not place the vehicle out of view');
    body.setTranslation(far,true);
    traffic.nextCheck=0;traffic.update(g.gameTimeMs());
   }else if(mode==='box'){
    w.clearAreaOfVehicles({x:at.x-1,y:-at.z-1,z:at.y-1},{x:at.x+1,y:-at.z+1,z:at.y+1});
   }else w.clearExcitingStuffFromArea(centre,1,false);
   const released=census().map((n:number,i:number)=>initial[i]-n);
   const start=g.gameFrame();
   while(g.gameFrame()-start<2)await frame();
   const after={disposed:car.disposed&&!fleet.cars.has(car),released,
    handles:!m.vehicles.exists(handle)&&peds.every(h=>!m.peds.exists(h)),
    ghosts:[...view.references,...nearby()].filter(r=>retired.has(r)).length,
    poses:keys.filter(k=>g.occupants().positionOf(k)).length};
   runs.push({mode,before,after});
   if(!car.disposed)break;
  }
  return runs;
 });
 console.log('Disposal',JSON.stringify(runs));
 expect(runs.map(r=>r.mode)).toEqual(['box','stream','area']);
 for(const {before,after} of runs){
  expect(before).toEqual({crew:4,sectors:4,distinct:4,count:3,fresh:true,stable:true,reclaimed:true});
  expect(after).toEqual({disposed:true,released:[1,1,1,1],handles:true,ghosts:0,poses:0});
 }
});
