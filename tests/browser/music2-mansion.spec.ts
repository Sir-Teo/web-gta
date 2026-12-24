import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

test('MUSIC2 enters the mansion, takes the rhyme book, exits and returns it to Loc',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_MUSIC2!=='1','Full mansion mission including the interior and both conversations');
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await recordScenario(page,32,'direct launch, staged movement to entrance, through the guard sequences, pickup, exit and return, real entry and exit markers');
 const stats={pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const before=await page.evaluate(({pass,progress,respect})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const start={passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),loc:r.globals.getInt32(455*4,true)};
  r.loadAndLaunchMission(32);
  return start;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='MUSIC2'));
 let last='',next=0,finish:any;
 const stages=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(({pass,progress,respect})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,game=r.game;
   const t=r.active.find(({thread}:any)=>thread.name==='MUSIC2')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const stage=i(70),area=game.currentArea,p=w.pedPosition(1),state=g.state(),door=state.entryExits;
   const markers=g.entryExits().pool.filter((e:any)=>e.name==='MDDOGS');
   let action='';
   const go=(x:number,y:number,z:number,name:string)=>{
    if(Math.hypot(p.x-x,p.y-y)>.35){w.setPedCoordinates(1,x,y,z);action=name;}
   };
   if(t&&m.playerControl&&!state.terrainHold&&!door.loading&&door.state===0&&g.sim.player.health>0){
    if(stage===0&&Math.hypot(p.x-790,p.y+1626)<6)go(1242.659,-748.503,94.33,'hills');
    if(stage===1&&area===0||stage===3&&area===5){
     const e=markers.find((o:any)=>o.area===area);
     if(e)go((e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-.95,area?'exit':'enter');
    }
    if(stage===2&&area===5){
     if(!i(72))go(1290.907,-781.423,1083.59,'hall');
     else if(!i(73))go(1260.104,-769.51,1083.06,'pool');
     else if(!i(74))go(1249.466,-789.487,1083.063,'guard');
     else go(1256.871,-801.048,1083.063,'book');
    }
    if(stage===5&&area===0)go(788.05,-1630.31,12.42,'loc');
   }
   return {active:!!t,stage,area,control:m.playerControl,hold:state.terrainHold,action,p,hp:g.sim.player.health,ip:t?.ip,
    phases:[i(71),i(72),i(73),i(74),i(85),i(95)],door:[door.state,door.loading,door.stack],pickup:i(59),
    passed:game.missionPassedKey,passes:game.stats.get(pass),progress:game.stats.get(progress),respect:game.stats.get(respect),loc:a(455),
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  const phase=s.stage+'-'+s.area,key=phase+'-'+s.phases+'-'+s.control;
  if(last!==key||Date.now()>next||!s.active){console.log('MUSIC2',JSON.stringify(s));last=key;next=Date.now()+5000;}
  if(!stages.has(phase)&&[2,3,5,7].includes(s.stage))await page.screenshot({path:info.outputPath(phase+'.png')});
  stages.add(phase);finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:330000,intervals:[180]}).toBe(true);
 expect(errors).toEqual([]);
 expect(finish).toMatchObject({active:false,control:true,area:0,door:[0,false,[]],failed:[],skipped:[],passed:'STRAP_2',
  passes:before.passes+1,progress:before.progress+1,respect:before.respect+4,loc:before.loc+1});
 expect([...stages]).toEqual(expect.arrayContaining(['2-5','3-5','5-0','7-0']));
 await page.screenshot({path:info.outputPath('returned.png')});
});
