import {expect,test,type Page} from '@playwright/test';
import {inspectOutfit} from './inspectOutfit';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

async function enterCasino(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,2033.974,1017.29,9.82);
  r.loadAndLaunchMission(101);
 },STAT_CITY_UNLOCKED);
 let finish:any;
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   if(r.game.cutscene.running)g.skipCutscene?.();
   const a=(n:number)=>r.globals.getInt32(n*4,true),i=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST9')?.thread;
   const state=g.state(),p=w.pedPosition(1),now=g.gameTimeMs(),area=r.game.currentArea;
   const cue=r.game.messages.briefs[0]?.key;
   if(t&&m.playerControl&&!b.__door&&i(38)===1&&i(290)>=6&&!state.terrainHold){
    const door=g.entryExits().pool.find((e:any)=>e.name==='MAFCAS'&&e.area===0);
    w.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
    b.__door=now;
   }
   return {now,ip:t&&t.ip-t.base,stage:i(38),chat:i(290),mark:i(44),entered:a(7935),clock:a(7934),intro:i(215),alarm:a(9470),shots:i(300),guards:[109,110,111].map(n=>m.peds.exists(i(n))&&!!m.peds.entity(i(n))?w.pedAreaCode(i(n)):-1),
    cue,area,door:w.getNameOfEntryExitCharUsed(1),p,grounded:g.sim.player.grounded,travel:b.__door,hold:state.terrainHold,loading:state.entryExits.loading,fade:state.fadeAlpha,
    control:m.playerControl,failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:state.subsystemFaults};
  });
  finish=s;
  return (s.stage===2&&s.clock<239000&&s.clock>0&&s.grounded&&!s.loading&&s.fade===0)||s.failed.length>0||s.skipped.length>0||s.faults.length>0||s.now>54000;
 },{timeout:108000,intervals:[128]}).toBe(true);
 return finish;
}

test('HEIST9 opening the main casino door starts the four-minute objective inside',async({page},info)=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const finish=await enterCasino(page);
 // The staff stairs and the generator room are over 100 m from MAFCAS.
 // Query from below the roof so the ceiling cannot hide missing floor collision.
 const floors=await page.evaluate(()=>{
  const g=(window as any).__game;
  return [g.groundAt(2147.863,-1599.649,1004),g.groundAt(2148.252,-1605.901,1001),g.groundAt(2143.7,-1618.3,1001)];
 });
 for(const [index,z] of [1003.54,1000.10,999.97].entries())expect(floors[index]).toBeCloseTo(z,1);
 const clothes=await inspectOutfit(page);
 expect(clothes[0]).toMatchObject({texture:'special',vertices:576});
 expect(clothes[2].texture).toBe('torso');
 await page.screenshot({path:info.outputPath('casino.png')});
 expect(finish).toMatchObject({stage:2,area:1,door:'MAFCAS',control:true,entered:1,grounded:true,loading:false,alarm:0,guards:[1,1,1],failed:[],skipped:[],faults:[]});
 expect(finish.clock).toBeGreaterThan(0);expect(finish.clock).toBeLessThan(240000);
 expect(finish.mark).toBeGreaterThan(0);expect(errors).toEqual([]);
});

test('a crew member walks to the vault and back over the same stairwell before the task timeout',async({page})=>{
 test.setTimeout(230000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const entry=await enterCasino(page);
 expect(entry).toMatchObject({stage:2,area:1,grounded:true});
 // HEIST9 at PC 2401916 and 2401939. The -1 timeout can warp an actor
 // after 50 seconds, so check each walk in half that time and observe a landing.
 const up={x:2157.872,y:1603.249,z:998.973},down={x:2144.301,y:1610.444,z:992.688};
 const handle=await page.evaluate(up=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const h=m.peds.create(8,'FAM1',up);
  m.runtime.world.setPedAreaVisible(h,1);
  return h;
 },up);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),handle);
 for(const point of [down,up]){
  const start=await page.evaluate(({point,handle})=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   m.runtime.world.givePedScriptedTask(handle,{kind:'followPathNodesToCoord',...point,speed:6,time:-1},0x05f5);
   return g.gameTimeMs();
  },{handle,point});
  let landing=false;
  await expect.poll(async()=>{
   const s=await page.evaluate(handle=>{
    const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
    return {now:g.gameTimeMs(),p:w.pedPosition(handle),done:w.scriptTaskStatus(handle,0x05f5)===7};
   },handle);
   landing||=s.p.y<1603&&s.p.z>995&&s.p.z<998;
   if(s.now-start>25000)throw new Error('Stalled at '+JSON.stringify(s.p));
   return s.done&&Math.hypot(s.p.x-point.x,s.p.y-point.y,s.p.z-point.z-1)<1.5;
  },{timeout:80000,intervals:[250]}).toBe(true);
  expect(landing).toBe(true);
 }
 expect(errors).toEqual([]);
});

test('the return path from the lower corridor reaches the upper hall after the second swipe',async({page})=>{
 test.setTimeout(150000);
 await enterCasino(page);
 // Recreate the street-side card door and corridor obstacle in their escape
 // positions (PC 2392981 and 2410800). The short stair test stops before both.
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.objects.setHeading(r.globals.getInt32(2703*4,true),180);
  r.game.objects.setPosition(r.missionLocals.getInt32(308*4,true),{x:2173.867,y:1619.415,z:999.3});
 });
 // The mission issues a long node route (PC 2414068) while a crew member
 // can still be below the hall. Check for a stair landing and the final point.
 await expect.poll(()=>page.evaluate(()=>{
  const crowd=(window as any).__game.pedestrians(),goal={x:2222.995,y:999.967,z:-1618.726};
  return [[2158.4,1616.9],[2147.2,1623]].every(([x,y])=>{
   const route=crowd.planNodeRouteFrom({x,y:992.68,z:-y},goal,{},1);
   const end=route.points.at(-1);
   return route.points.some((p:any)=>p.y>995&&p.y<998&&p.z>-1603)&&
    end?.x===goal.x&&end?.z===goal.z&&Math.abs(end.y-goal.y)<.01;
  });
 }),{intervals:[500],timeout:8000}).toBe(true);
});
