import {expect,test} from '@playwright/test';
import {endStoryMission,stopDrawing} from './freeRoam';

test('the Temple spray shop repairs a colour-locked Elegant',async({page})=>{
 test.setTimeout(95000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.traffic().noSpawn=()=>true;g.police().canSpawn=()=>false;
  g.placePlayer(1025,33,1037);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.state().player.grounded&&g.missionForProfiling().garageDoorsSnapshot().some((d:any)=>d.model==='lawnspraydoor1'&&d.taken);
 },undefined,{timeout:30000});
 // The neighbouring TransFender is closer to the spray shop's
 // centre than its own. Its door still belongs to the larger box.
 const doors=await page.evaluate(()=>(window as any).__game.missionForProfiling().garageDoorsSnapshot()
  .map((d:any)=>[d.model,d.garage]));
 expect(doors).toEqual(expect.arrayContaining([['lawnspraydoor1','sprLAe'],['garagdoor1_lawn','bodLAwN']]));
 const before=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,world}=m.runtime;
  const x=1024.95,y=-1036;
  world.clearExcitingStuffFromArea({x,y,z:32},15,true,true);
  const car=m.vehicles.create(507,{x,y,z:g.groundAt(x,-y,38)},0);
  await m.vehicles.whenSettled(car);
  world.setVehicleHeading(car,0);
  world.warpPedIntoCar(1,car);
  const entity=m.vehicles.entity(car);
  entity.health=675;
  game.money=100;
  game.resprayForbidden.add(car);
  return {car,resprays:game.stats.get(138),paint:[...entity.assets.colourIndices]};
 });
 await stopDrawing(page);
 const sample=()=>page.evaluate(car=>{
  const m=(window as any).__game.missionForProfiling(),{game,world}=m.runtime;
  const shops=game.garages.garages.filter((a:any)=>a.name==='sprLAe');
  const temple=shops.find((a:any)=>a.box.base[0]<1100),idlewood=shops.find((a:any)=>a.box.base[0]>2000);
  const entity=m.vehicles.entity(car);
  return {used:temple.usedRespray,other:idlewood.usedRespray,door:temple.doorState,health:entity.health,paint:[...entity.assets.colourIndices],
   money:game.money,resprays:game.stats.get(138),at:world.vehiclePosition(car),heading:world.vehicleHeading(car),speed:world.vehicleSpeed(car)};
 },before.car);
 try{
  await page.keyboard.down('KeyW');
  try{
   await expect.poll(async()=>(await sample()).at.y,{timeout:10000,intervals:[50]}).toBeGreaterThan(-1028.4);
  }finally{await page.keyboard.up('KeyW');}
  await page.keyboard.down('Space');
  try{
   await expect.poll(sample,{timeout:15000,intervals:[250]}).toMatchObject({
    used:true,other:false,door:4,health:1000,paint:before.paint,money:0,resprays:before.resprays+1,
   });
  }finally{await page.keyboard.up('Space');}
 }catch(error){console.log('Final shop state',await sample());throw error;}
});
