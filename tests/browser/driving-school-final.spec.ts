import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const touch=process.env.SWEEP_TOUCH==='1';
if(touch)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

test('DSKOOL City Slicking checks both markers and graduates CJ',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_DSKOOL!=='1','Driving school graduation');
 test.setTimeout(130000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await recordScenario(page,71,'School introduction and '+(touch?'ten':'eleven')+' bronze scores staged before launch, final driving test with assisted checkpoint travel');
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
 const before=await page.evaluate(({city,pass,progress,touch})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const put=(n:number,v:number)=>r.globals.setInt32(n*4,v,true);
  r.game.stats.set(city,3);r.game.currentArea=3;r.world.setPedAreaVisible(1,3);
  r.world.setPedCoordinates(1,-2031.7,-116.4,1034.2);
  // PC 1811236, 1832359 and 1834510–1834708. Stage the earlier
  // lessons before launch, leaving the final score and graduation untouched.
  put(5187,1);put(53,16);
  for(const score of [107,105,98,96,94,103,91,101,102,100])put(score,70);
  put(92,touch?0:70);
  return {passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),final:r.globals.getInt32(97*4,true),graduated:r.globals.getInt32(86*4,true)};
 },{...stats,touch});
 expect(before).toMatchObject({final:0,graduated:0});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(71);});
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some((a:any)=>a.thread.name==='DSKOOL'));
 let key='',last='',next=0,finish:any,started=0,out=false,home=false,score=false;
 await expect.poll(async()=>{
  const s=await page.evaluate(({pass,progress})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,i=(n:number)=>r.globals.getInt32(4*n,true);
   const t=r.active.find((a:any)=>a.thread.name==='DSKOOL')?.thread,h=i(198),v=w.pedVehicle(1);
   return {active:!!t,ip:t&&t.ip-t.base,ms:g.gameTimeMs(),area:r.game.currentArea,control:m.playerControl,hold:g.state().terrainHold,fade:g.state().fadeAlpha,
    h,v,p:w.pedPosition(1),lesson:i(247),running:i(249),marker:i(254),time:i(253),grade:i(271),final:i(97),graduated:i(86),bronze:i(7417),extra:i(92),touch:r.touchControls,result:i(326),
    pass:r.game.missionPassedKey,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),fail:m.snapshot().gaveUp,skips:m.snapshot().skipped,faults:g.state().subsystemFaults};
  },stats);
  const phase=[s.ip,s.area,s.control,s.lesson,s.running,s.marker,s.final,s.v,s.result].join(',');
  if(phase!==last||s.ms>next){console.log('DS',JSON.stringify(s));last=phase;next=s.ms+1600;}
  finish=s;
  if(!s.active||s.ms>90000||s.fail.length||s.skips.length||errors.length)return true;
  let press='';
  if(!s.hold&&s.fade===0){
   if(s.ip===1811639-1809870&&s.lesson===1)press='KeyA';
   if(s.ip===1811639-1809870&&s.lesson===16)press='ShiftLeft';
   if(s.v===s.h&&s.v&&s.control&&s.lesson===16){
    if(s.running&&!started)started=s.ms;
    if(!s.running||s.ms-started<650)press='KeyW';
    else{
     // Assist long-distance travel to both authored markers. The elapsed
     // time and resulting grade are not measurements of driving skill.
     if(!out&&s.marker===0&&s.ms-started>1200){
      out=true;
      await page.evaluate(h=>{
       const w=(window as any).__game.missionForProfiling().runtime.world;
       w.setCarCoordinatesNoOffset(h,-1724.3,1294,7.3);w.setVehicleForwardSpeed(h,15);
      },s.v);
     }else if(!home&&s.marker===1&&s.ms-started>2700){
      home=true;
      await page.evaluate(h=>{
       const w=(window as any).__game.missionForProfiling().runtime.world;
       w.setCarCoordinatesNoOffset(h,-2046.7,-90.2,34.9);w.setVehicleForwardSpeed(h,0);
      },s.v);
     }
    }
   }
   if(s.final>=70&&!s.graduated){
    if(!score){score=true;await page.screenshot({path:info.outputPath('score.png')});}
    press='KeyF';
   }
  }
  if(press!==key){if(key)await page.keyboard.up(key);if(press)await page.keyboard.down(press);key=press;}
  return false;
 },{intervals:[90],timeout:103000}).toBe(true);
 if(key)await page.keyboard.up(key);
 await page.screenshot({path:info.outputPath('result.png')});
 expect(errors).toEqual([]);
 expect({out,home,score}).toEqual({out:true,home:true,score:true});
 expect(finish.time).toBeGreaterThan(0);
 expect(finish.final).toBeGreaterThanOrEqual(70);
 expect(finish).toMatchObject({active:false,area:3,control:true,graduated:1,bronze:1,extra:touch?0:70,touch,pass:'FAR_1',
  passes:before.passes+1,progress:before.progress+1,fail:[],skips:[],faults:[]});
});
