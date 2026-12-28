import type {Page} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';

/** Use a loaded model on a real path node. The population manager checks
 * visibility, distance, available space and the local density limit. */
export async function spawnStreetDealer(page:Page){
 const spawned=await page.waitForFunction(()=>{
  const g=(window as any).__game,c=g.pedestrians(),p=g.sim.player.position;
  if(!c?.catalog?.areas.size||!g.fleet()?.currentZone)return;
  const resident=c.ambientDealerModel();
  if(!resident)return; // A dealer DFF can decode before its attached IFP.
  // The initial population can fill every civilian slot before the model loads.
  // Make room and spawn in the same frame so a random arrival cannot take it.
  if(!c.populationAllows('dealer')){
   const cap=c.limits(),ambient=c.people.filter((q:Pedestrian)=>!q.officer&&!q.mission);
   if(!cap.civilians||!cap.total||ambient.length<cap.civilians&&c.people.length<cap.total)return;
   const spare=ambient.find((q:Pedestrian)=>c.isDeletableCollider(q.collider.handle));
   if(!spare||!c.removeDeletableCollider(spare.collider.handle)||!c.populationAllows('dealer'))return;
  }
  // Stay inside the 25 m offscreen retention distance during the ten-second
  // greeting wait. A distant visible dealer can stream out as the camera settles.
  for(const area of c.catalog.areas.values())for(const node of area.nodes){
   if(node.kind!=='pedestrian'||Math.hypot(node.position[0]-p.x,node.position[1]+p.z)>25)continue;
   if(!c.spawnDealer(node,p,resident))continue;
   const {id,modelRef,loiter}=c.people.at(-1);
   return {id:id as number,model:modelRef as string,loiter:!!loiter,requested:g.fleet().dealerSlot()};
  }
  throw Error('No eligible pedestrian node for dealer');
 },undefined,{timeout:15000});
 return (await spawned.jsonValue())!;
}
