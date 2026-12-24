import {expect} from '@playwright/test';
import {test} from './recordScenario';
import {campaign,checkpoint,loadCountryside,walk} from './countryside';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_SWIM_FROM;
test('Amphibious Assault checks lung capacity after actual swims and saved time at Doherty',async({page},info)=>{
 test.skip(!resume,'Supply the Lure save');
 test.setTimeout(670000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'FAR_5',wooStage:3,wooContact:1,passes:53});
 const marker=start.wooMarker!.position;
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,c=r.game.clock,p=g.sim.player;
  return {now:g.gameTimeMs(),minute:c.hours*60+c.minutes,lung:r.game.stats.get(225),breath:p.breath,cap:g.sim.playerLungCapacity(),
   hp:p.health,swim:p.swimming,mode:p.swimState,y:p.position.y,hold:g.state().terrainHold,control:m.playerControl,
   busy:r.playerOnAMission(),clip:r.game.cutscene.name,playing:r.game.cutscene.running,msg:r.game.messages.briefs[0]?.key,
   active:r.active.some(({thread}:any)=>thread.name==='WUZI2'),faults:g.state().subsystemFaults};
 });
 const denied=async()=>{
  await walk(page,marker);
  await expect.poll(state,{timeout:30000}).toMatchObject({active:true,clip:'W2_ALT',playing:true});
  console.log('short',JSON.stringify(await state()));
  await page.evaluate(()=>(window as any).__game.skipCutscene?.());
  await expect.poll(state,{timeout:25000}).toMatchObject({busy:false,active:false,control:true,hold:false});
  expect(await campaign(page)).toMatchObject({pass:'FAR_5',passes:53,wooStage:3,errors:[],skips:[],faults:[]});
 };
 console.log('loaded',JSON.stringify(await state()));
 expect((await state()).lung).toBe(0);
 await denied();
 for(const target of [50,100]){
  let next=0,deep=false;
  await expect.poll(async()=>{
   const s=await state();
   if(s.now>=next){console.log('swim',JSON.stringify(s));next=s.now+5000;}
   expect(s.hp).toBeGreaterThan(0);expect(s.faults).toEqual([]);
   if(s.hold)return false;
   if(s.lung>=target||s.breath<230&&deep){
    if(deep){await walk(page,{...marker,x:marker.x+7});deep=false;}
    return s.lung===target&&!s.swim&&s.breath>=s.cap-2;
   }
   if(!deep&&s.breath>=s.cap-2){
    await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,2600,-2600,-6));deep=true;
   }else if(deep&&s.mode!==4&&s.breath>=s.cap-2){
    await walk(page,{...marker,x:marker.x+7});deep=false;
   }
   return false;
  },{timeout:245000,intervals:[325]}).toBe(true);
  console.log('earned',JSON.stringify(await state()));
  if(target===50)await denied();
 }
 for(let n=0;n<4;n++){
  await checkpoint(page,info,'swim'+n,start.doherty!);
  const s=await state();
  expect(s.lung).toBe(100);console.log('restored',JSON.stringify(s));
  if(s.minute<350||s.minute>=1200)break;
  await walk(page,marker);
  await expect.poll(state,{timeout:15000}).toMatchObject({active:false,msg:'MTIME1'});
 }
 await walk(page,marker);
 await expect.poll(state,{timeout:30000}).toMatchObject({active:true,clip:'WOOZIE2',playing:true});
 console.log('accepted',JSON.stringify(await state()));
 expect(errors).toEqual([]);
});
