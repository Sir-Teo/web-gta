import {expect,type Page,type TestInfo} from '@playwright/test';
import {casino,visitFourDragons} from './fourDragons';
import {campaign,checkpoint,loadCountryside} from './countryside';
import {test,recordScenario,finishScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};

test('CASINO2 breaks all four crates with the quarry truck and delivers the dynamite',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_CASINO2!=='1','Quarry mission including the timed objective, bike escape and handoff');
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,85,'direct launch, staged quarry approach, truck entry, crate approaches, truck parking, dismount, pickup positions, bike entry, six checkpoints and delivery');
 const before=await page.evaluate(({pass,progress,respect})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const state={passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),casino:r.globals.getInt32(597*4,true)};
  r.loadAndLaunchMission(85);return state;
 },stats);
 await playQuarry(page,info,before,errors);
});

test.describe('the casino contact after Fender Ketchup',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('the ranch reload leads to Explosive Situation and saves its reward',async({page},info)=>{
  const slot=process.env.SWEEP_QUARRY_FROM;
  test.skip(!slot,'Supply the Fender Ketchup save');
  test.setTimeout(450000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const before=await loadCountryside(page,slot!);
  expect(before.pass).toBe('CASINO1');
  await visitFourDragons(page,85,'Fender Ketchup reload. Assisted travel, quarry truck and bike entry, positioning for crates, pickups, six checkpoints and delivery.');
  const money=await playQuarry(page,info,{...before,casino:1},errors);
  await finishScenario(page);
  await checkpoint(page,info,'quarry',(await casino(page)).ranch);
  expect(await campaign(page)).toMatchObject({pass:'CASEEN2',progress:before.progress+1,passes:before.passes+1,respect:before.respect+15,cash:money});
  expect(await casino(page)).toMatchObject({marker:44,stage:2,threads:[1,1]});
 });
});

async function playQuarry(page:Page,info:TestInfo,before:{passes:number;progress:number;respect:number;casino:number},errors:string[]){
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CASINO2'));
 const shots=new Set<string>(),checkpoints=new Set<number>();
 let last='',next=0,finish:any,cashBeforeReward:number|undefined;
 const pickups=new Set<number>();
 await expect.poll(async()=>{
  const s=await page.evaluate(({pass,progress,respect})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='CASINO2')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const stage=i(79),truck=i(254),bike=i(82),cp=a(7532),timer=a(7531),v=w.pedVehicle(1),p=w.pedPosition(1);
   const flags=(n:number)=>[0,1,2,3].map(j=>i(n+j)),broken=flags(117),taken=flags(105);
   const state=g.state(),now=g.gameTimeMs();
   const close=(x:number,y:number,z:number,d:number)=>Math.hypot(p.x-x,p.y-y,p.z-z)<d;
   let action='',floor:number|null=null,pickup:number|undefined;
   const travel=(h:number,x:number,y:number,z:number)=>{
    w.setCarCoordinatesNoOffset(h,x,y,z);w.setVehicleForwardSpeed(h,0);
   };
   const ready=(h:number)=>h>0&&m.vehicles.entity(h)&&!w.vehicleIsDeadForScript(h);
   if(t&&m.playerControl&&!state.terrainHold&&g.sim.player.health>0&&now>=(g.quarryNext??0)){
    if(!truck&&i(186)&&close(2028.93,1023.29,10,4)){
     w.setPedCoordinates(1,811.182,843.973,8.986);action='quarry';
    }else if(!stage&&timer>0&&ready(truck)){
     const j=broken.indexOf(0),k=taken.indexOf(0);
     if(j>=0&&!v){w.warpPedIntoCar(1,truck);action='truck';}
     else if(j>=0&&v===truck&&i(196)){
      travel(truck,f(84+j),f(88+j),f(92+j)+1.6);action='break'+j;
     }else if(j<0&&v===truck&&!close(684.158,899.401,-41.382,8)){
      // Return to the Dumper spawn (2091733). Leaving it on the fork
      // puts CJ and the camera under its wheels on the last approach.
      travel(truck,684.158,899.401,-38.15);action='park';
     }else if(j<0&&k>=0){
      // Use the surface, not a potentially falling object's own Z coordinate.
      const x=f(84+k),y=f(88+k);
      floor=g.groundAt(x,-y,-35);
      if(floor!==null){
       if(v===truck)w.warpPedFromCarToCoord(1,x,y,floor);
       else w.setPedCoordinates(1,x,y,floor);
       pickup=k;action='take'+k;
      }
     }
    }else if(stage===3&&cp<6&&ready(bike)){
     if(!v){w.warpPedIntoCar(1,bike);action='bike';}
     else if(v===bike&&i(216)){
      travel(bike,f(138+cp),f(144+cp),f(150+cp)+.6);action='gate'+cp;
     }
    }else if(stage===3&&cp===6&&!close(1030.157,744.347,9.792,2)){
     if(v)travel(v,1030.157,744.347,10.15);
     else w.setPedCoordinates(1,1030.157,744.347,9.792);
     action='deliver';
    }
    if(action)g.quarryNext=now+400;
   }
   return {active:!!t,ip:t?.ip,action,stage,control:m.playerControl,hold:state.terrainHold,p,hp:g.sim.player.health,v,truck,bike,cp,timer,
    broken,taken,floor,pickup,count:i(34),mode:i(196),fork:[f(87),f(91),f(95)],hit:i(194),pass:r.game.missionPassedKey,
    passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),money:r.game.money,casino:a(597),
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  const key=[s.stage,s.control,s.v,s.cp,s.broken,s.taken,s.mode,!!s.timer].join('-');
  if(last!==key||s.action||Date.now()>next||!s.active){console.log('QUARRY',JSON.stringify(s));next=Date.now()+5000;last=key;}
  if(s.action.startsWith('gate'))checkpoints.add(s.cp);
  if(s.pickup!==undefined){
   pickups.add(s.pickup);
   if(s.pickup===3){
    expect(s.hit,'the truck must damage the forklift and release the fourth bundle').toBe(1);
    expect(Math.abs(s.fork[2]-(s.floor!+1))).toBeLessThan(1.5);
   }
  }
  if(s.stage===4&&s.active)cashBeforeReward=s.money;
  const shot=s.stage===4?'handoff':s.stage===3&&s.cp>0?'escape':s.count===4?'collected':s.broken.every(Boolean)?'crushed':s.mode?'truck':s.timer>0?'quarry':'';
  if(shot&&!shots.has(shot)){shots.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:330000,intervals:[150]}).toBe(true);
 expect(errors).toEqual([]);
 expect(cashBeforeReward).toBeDefined();
 expect(finish).toMatchObject({active:false,control:true,failed:[],skipped:[],pass:'CASEEN2',
  broken:[1,1,1,1],taken:[1,1,1,1],count:4,passes:before.passes+1,progress:before.progress+1,
  respect:before.respect+15,money:cashBeforeReward!+7000,casino:before.casino+1});
 expect([...pickups]).toEqual([0,1,2,3]);
 expect([...checkpoints]).toEqual([0,1,2,3,4,5]);
 await page.screenshot({path:info.outputPath('delivered.png')});
 return finish.money;
}
