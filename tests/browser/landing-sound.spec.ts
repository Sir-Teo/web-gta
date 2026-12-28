import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const masked of [false,true]){
 const level=masked?70:55;
 test(`a successful jump lands once at CJ’s final position (${level} dB${masked?' with balaclava':''})`,async({page})=>{
  test.setTimeout(120000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.state().pedestrians?.ready);
  await stageGroveStreet(page);
  const witness=await page.evaluate(masked=>{
   const {world,game}=(window as any).__game.missionForProfiling().runtime,p=world.pedPosition(1);
   if(masked){
    game.clothes.setTextureAndModel('balaclava','balaclava',17);
    world.buildPlayerModel(0);
   }
   return world.createChar(4,7,p.x+4,p.y,p.z);
  },masked);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),witness,{timeout:20000});
  await page.evaluate(h=>{
   const g=(window as any).__game,sim=g.sim,crowd=g.pedestrians(),runtime=g.missionForProfiling().runtime;
   const step=sim.step.bind(sim),hear=crowd.hearSoundQuiet.bind(crowd);
   const log=g.landingLog={heard:[] as unknown[],airborne:false,settled:0};
   crowd.hearSoundQuiet=(event:any)=>{
    if(event.source==='player')log.heard.push({level:event.level,position:{...event.position}});
    return hear(event);
   };
   // Read the contact after the actual kinematic move. A browser redraw
   // can contain several physics ticks, including both sides of touchdown.
   sim.step=(...args:any[])=>{
    const grounded=sim.player.grounded,result=step(...args);
    if(!sim.player.grounded&&sim.jumpLaunched)log.airborne=true;
    if(log.airborne&&!grounded&&sim.player.grounded&&!g.landingProbe){
     const {x,y,z}=sim.player.position;
     g.contact={x,y:-z,z:y+1};
     // 0855 reads CJ's global sound at contact before the world dispatch.
     // After WAIT 0 the sound has cleared and 080E sees the witness's event.
     const sound=(out:number)=>[0x55,8,4,1,3,1,0,3,2,0,3,3,0,3,out,0];
     const space=Uint8Array.from([...sound(4),1,0,4,0,...sound(5),0x0e,8,3,0,0,3,6,0,0x4e,0]);
     const {thread}=runtime.start(0,[h],{space});
     [x,-z,y+1].forEach((v,i)=>thread.locals.setFloat32((i+1)*4,v,true));
     g.landingProbe=thread.locals;
    }
    if(g.landingProbe&&sim.player.grounded)log.settled++;
    return result;
   };
  },witness);
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>(window as any).__game.landingLog.settled>=30,null,{timeout:15000});
  const result=await page.evaluate(()=>{
   const g=(window as any).__game,l=g.landingProbe;
   return {contact:g.contact,heard:g.landingLog.heard,at:l.getFloat32(16,true),next:l.getFloat32(20,true),event:l.getInt32(24,true)};
  });
  expect(result.heard).toEqual([{level,position:result.contact}]);
  expect(result.at).toBe(Math.fround(level-.01)); // Minimum one metre of attenuation.
  expect(result.next).toBe(0);
  expect(result.event).toBe(62);
 });
}
