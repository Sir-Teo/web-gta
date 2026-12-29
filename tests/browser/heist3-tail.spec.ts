import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

test('HEIST3 follows both routes without alerting the driver',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_HEIST3!=='1','Key to Her Heart');
 test.setTimeout(700000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await recordScenario(page,97,'Assisted travel and target tracking, equipment and encounter');
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
 const before=await page.evaluate(({city,pass,progress})=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime;
  b.__tail={};
  const state={cash:r.game.money,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),story:r.globals.getInt32(600*4,true)};
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,2030.103,1020.79,9.813);
  g.weapons().inventory.give(31,120);
  r.loadAndLaunchMission(97);return state;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='HEIST3'));
 let finish:any,porchStart=0,porchEnd=0,peakAlert=0;
 const routePoints=[new Set<number>(),new Set<number>()];
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,mem=b.__tail;
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST3')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const ms=g.gameTimeMs(),hold=g.state().terrainHold,p=w.pedPosition(1),v=w.pedVehicle(1),stage=i(47),step=i(35),control=m.playerControl;
   const h=i(65),e=h>0?m.vehicles.entity(h):null,who=i(56),runner=m.runners.get(who);
   const drive=runner?.step?.request,route=runner?.tasks[runner.progress]?.route;
   const leg=route&&drive?.kind==='carDriveToCoord'?1+route.findIndex((point:any)=>point.x===drive.x&&point.y===drive.y&&point.z===drive.z):undefined;
   const car=e?{pos:w.vehiclePosition(h),speed:w.vehicleSpeed(h),driver:w.vehicleDriver(h)}:undefined;
   const ped=(h:number)=>h>0&&m.peds.exists(h)?{h,p:w.pedPosition(h),seat:w.pedVehicle(h),hp:m.peds.healthOf(h)}:undefined;
   const actor=ped(who),visitor=ped(i(57)),q=actor?.p;
   const dist=q?Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z):undefined;
   let act='';
   const go=(k:string,x:number,y:number,z:number)=>{
    if(mem[k])return;
    mem[k]=1;w.setPedCoordinates(1,x,y,z);act=k;
   };
   const msg=r.game.messages;
   const cues=[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean);
   if(t&&!hold&&control){
    if(stage===0&&cues.includes('HEI3_33'))go('casino',2169,1662,9.83);
    // Follow the real driver's previous road positions. Staying too close for
    // several seconds fills the alert meter. Never retask or move her or the car.
    if((stage===2||stage===6)&&car&&q&&dist!==undefined){
     if(mem.stage!==stage){mem.trail=[];mem.stage=stage;}
     const trail=mem.trail,prev=trail[0];
     if(!prev||Math.hypot(q.x-prev.x,q.y-prev.y)>2)trail.unshift(q);
     if(trail.length>100)trail.length=100;
     const view=g.render();view.yaw=Math.atan2(p.x-q.x,q.y-p.y);view.pitch=.1;
     if(dist>75&&(!mem.last||ms-mem.last>450)){
      const spot=trail.find((f:any)=>Math.hypot(f.x-q.x,f.y-q.y)>=49);
      const k=1-49/dist;
      const x=spot?.x??p.x+(q.x-p.x)*k,y=spot?.y??p.y+(q.y-p.y)*k,z=g.groundAt(x,-y,(spot?.z??q.z)+1.1)??q.z-1;
      w.setPedCoordinates(1,x,y,z);act='tail';mem.last=ms;
     }
    }
    if(stage===3&&r.game.currentArea===0)go('shop',2086.726,2074.352,10.058);
    if(stage===3&&r.game.currentArea===3)go('marker',-109.776,-12.67,999.719);
    if(stage===4)go('pickup',-114.616,-8.631,999.72);
    if(stage===4&&cues.includes('HEI3_30'))go('out',-100.55,-24.11,999.79);
    if(stage===6&&i(55)===1)go('house',2037.891,2749.534,9.813);
    if(stage===8&&visitor&&visitor.hp>0){
     if(g.weapons().inventory.weapon?.id!==31)w.setPedCurrentWeapon(1,31);
     const v=visitor.p;if(g.fireAt(v.x,v.z,-v.y))act='fire';
    }
    if(stage===9)go('door',2037.307,2722.106,10.299);
   }
   return {active:!!t,ms,ip:t&&t.ip-t.base,control,area:r.game.currentArea,fade:g.state().fadeAlpha,hold,hp:g.sim.player.health,
    p,v,stage,step,act,actor,visitor,car,dist,seq:runner?.progress,route:leg,kind:runner?.step?.kind,alert:a(7801),ready:i(51),done:i(55),task:i(34),
    cues,wanted:r.game.wanted.level,pass:r.game.missionPassedKey,money:r.game.money,passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),
    story:a(600),key:a(2555),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
  },stats);
  if(s.stage===2||s.stage===6){
   peakAlert=Math.max(peakAlert,s.alert);
   if(s.route)routePoints[s.stage===2?0:1].add(s.route);
   if(s.stage===6&&!s.control&&s.seq===2&&!porchStart)porchStart=s.ms;
  }
  if(s.stage===8&&!porchEnd)porchEnd=s.ms;
  if(s.act!=='tail'&&(s.act||!s.active))console.log('HEIST3',s.ms,s.stage,s.act,s.pass,s.cues);
  if(s.area===0&&!s.hold&&s.fade===0&&s.stage<=2){
   const shot=s.stage===1?'approach':s.stage===2?'tail-'+s.seq+'-'+s.route:'';
   if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  }
  finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||s.faults.length||errors.length)||s.hp<=0||s.ms>630000;
 },{timeout:650000,intervals:[115]}).toBe(true);
 console.log('HEIST3 routes, alert and last walk (ms)',routePoints.map(points=>[...points]),peakAlert,porchEnd-porchStart);
 expect(errors).toEqual([]);
 expect(peakAlert).toBe(0);
 expect(routePoints[0].has(4)).toBe(true);
 expect(routePoints[1].has(8)).toBe(true);
 expect(porchStart).toBeGreaterThan(0);
 expect(porchEnd).toBeGreaterThan(porchStart);
 expect(porchEnd-porchStart).toBeLessThan(10000);
 expect(finish).toMatchObject({active:false,control:true,pass:'HEIST_3',passes:before.passes+1,progress:before.progress+1,story:before.story+1,key:1,failed:[],skipped:[],faults:[]});
});
