import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const [model,seat,role] of [[416,2,'medic'],[407,1,'firefighter']] as const){
 test(`an unqueried ${role} stays in the same scan reference when leaving the vehicle`,async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.emergency()?.snapshot().ready&&g.pedestrians()?.catalog&&g.sim.player.grounded;
  });
  await page.evaluate(async model=>{
   const g=(window as any).__game,e=g.emergency(),x=2480,z=1668,y=g.groundAt(x,z,50)+.55;
   g.placePlayer(x+8,g.groundAt(x+8,z+5,50)+.025,z+5);
   const placement=e.emergencyPlacement;
   e.emergencyPlacement=()=>({position:{x,y,z},heading:0});
   try{
    e.scriptGenerate(model,{x:x+100,y:-z,z:y});
    const frame=()=>new Promise(requestAnimationFrame);
    const list=model===407?e.trucks:e.units;
    while(!list.length)await frame();
    const crew=list.at(-1),car=crew.car;
    g.missionForProfiling().world.setScriptVehicleFrozen(car,true);
    await e.clips.load(car.animGroup);
    g.serviceScan=crew;
   }finally{e.emergencyPlacement=placement;}
  },model);
  await page.waitForFunction(()=>{
   const g=(window as any).__game,view=g.pedestrians().playerPedScanner;
   return view.references.filter((ref:any)=>ref?.body?.car===g.serviceScan.car).length===2;
  });
  const result=await page.evaluate(async({model,seat})=>{
   const g=(window as any).__game,crowd=g.pedestrians(),view=crowd.playerPedScanner,e=g.emergency();
   const m=g.missionForProfiling(),crew=g.serviceScan,car=crew.car;
   const first=view.references.filter((ref:any)=>ref?.body?.car===car);
   const driver=first.find((ref:any)=>ref.body.seat==='driver');
   const passenger=first.find((ref:any)=>ref.body.seat===seat-1);
   if(!driver||!passenger)throw Error('Wrong emergency seats');
   const unqueried=(ref:any)=>m.peds.handleOf(ref.body)===undefined;
   const hidden=(ref:any)=>view.references.includes(ref)&&!view.entities[view.references.indexOf(ref)];
   const initial={seats:first.map((ref:any)=>ref.body.populationSeat.seat).sort(),
    hidden:first.every(hidden),unqueried:first.every(unqueried),passive:!crew.scriptDriver};
   // Start the normal door task without requiring a nearby accident or fire.
   if(model===416){crew.mission='crewOut';e.beginExit(crew,crew.medics[1]);}
   else e.beginTruckExit(crew,1,false);
   const refresh=async()=>{
    const slots=view.references;
    while(view.references===slots)await new Promise(requestAnimationFrame);
   };
   const start=g.gameTimeMs();
   while(!passenger.body.actor&&g.gameTimeMs()-start<6000)await new Promise(requestAnimationFrame);
   await refresh();
   const walker=passenger.body;
   const foot={same:crowd.hasPed(walker)&&view.entities[view.references.indexOf(passenger)]===walker,
    count:view.references.filter((ref:any)=>ref?.body===walker).length,
    driver:hidden(driver),unqueried:unqueried(passenger),passive:!crew.scriptDriver};
   if(model===407)return {initial,foot};
   // Skip the ten-second stand but use the regular walk, board and door clips.
   const partner=crew.medics[1];
   e.returnToCar(crew,partner);
   while(partner.state!=='seated'&&g.gameTimeMs()-start<18000)await new Promise(requestAnimationFrame);
   await refresh();
   return {initial,foot,back:{seated:partner.state==='seated',same:passenger.body.car===car&&hidden(passenger),
    unqueried:unqueried(passenger),passive:!crew.scriptDriver&&!crew.passengerEntry,
    count:view.references.filter((ref:any)=>ref?.body?.car===car).length}};
  },{model,seat});
  console.log('SERVICE',model,JSON.stringify(result));
  expect(result.initial).toEqual({seats:[0,seat],hidden:true,unqueried:true,passive:true});
  expect(result.foot).toEqual({same:true,count:1,driver:true,unqueried:true,passive:true});
  if(model===416)expect(result.back).toEqual({seated:true,same:true,unqueried:true,passive:true,count:2});
 });
}
