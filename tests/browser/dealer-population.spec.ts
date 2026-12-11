import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a previously streamed higher dealer slot still spawns and loiters after a regional change',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.pedestrians()?.catalog&&g.fleet()?.currentZone&&g.sim.player.grounded;
 });
 const start=await page.evaluate(()=>(window as any).__game.sim.player.position);
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(()=>page.evaluate(p=>{
   const q=(window as any).__game.sim.player.position;
   return Math.hypot(q.x-p.x,q.z-p.z);
  },start)).toBeGreaterThan(3);
 }finally{await page.keyboard.up('KeyW');}
 await page.evaluate(()=>{
  const g=(window as any).__game,fleet=g.fleet(),crowd=g.pedestrians(),targets=fleet.pedTargets.bind(fleet);
  fleet.pedTargets=()=>({...targets(),dealers:2});
  crowd.nextCheck=Infinity;
  g.missionForProfiling().runtime.game.zones.setPopulationRace(fleet.currentZone.infoLabel,0);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,c=g.pedestrians(),slot=g.fleet().dealerSlot();
  return slot===2&&!!c.catalog.loadedCharacter(c.catalog.dealers[slot])&&c.nextCheck===Infinity;
 },undefined,{timeout:15000});
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.game.zones.setPopulationRace(g.fleet().currentZone.infoLabel,1);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,c=g.pedestrians(),slot=g.fleet().dealerSlot();
  return slot===0&&!!c.catalog.loadedCharacter(c.catalog.dealers[slot])&&c.nextCheck===Infinity;
 },undefined,{timeout:15000});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,fleet=g.fleet(),crowd=g.pedestrians(),p=g.sim.worldFocus;
  const dealer=crowd.ambientDealerModel();
  const oldBand=crowd.populationSpawnInBand;
  crowd.populationSpawnInBand=()=>true;
  let spawned;
  try{
   for(let i=0;i<12&&!spawned;i++){
    const angle=i*Math.PI/6,x=p.x+20*Math.cos(angle),z=p.z+20*Math.sin(angle),first=crowd.nextId;
    crowd.spawnDealer({position:[x,-z,p.y]},p,dealer);
    spawned=crowd.people.find((ped:any)=>ped.id>=first&&ped.dealer);
   }
  }finally{crowd.populationSpawnInBand=oldBand;crowd.nextCheck=0;}
  return {requested:fleet.dealerSlot(),model:spawned?.modelRef,loiter:spawned?.loiter};
 });
 expect(result).toEqual({requested:0,model:'hmydrug',loiter:true});
});
