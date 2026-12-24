import {expect,type Page,type TestInfo} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {finishScenario,test} from './recordScenario';

const resume=process.env.SWEEP_CATALINA_FROM;
test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
async function harvest(page:Page,info:TestInfo){
 const before=await campaign(page);
 await visit(page,'TRUTH1',before.truthMarker!.position,46);
 let visited=false,boarded=false,delivered=false,last='',approach=0;
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,at=(i:number)=>r.missionLocals.getInt32(i*4,true);
   const t=r.active.find(({thread:t}:any)=>t.name==='TRUTH1')?.thread,h=at(34),driver=at(38);
   const v=h>0&&m.vehicles.exists(h)&&m.vehicles.entity(h),state=g.state();
   return {active:!!t,ip:t&&t.ip-t.base,scene:r.game.cutscene.name,ready:m.playerControl&&!state.terrainHold&&state.fadeAlpha===0,
    time:g.gameTimeMs(),pos:w.pedPosition(1),seat:w.pedVehicle(1),hp:g.sim.player.health,stage:at(117),farm:at(118),phase:at(129),taken:at(130),
    h,combine:v&&w.vehiclePosition(h),farmer:driver>0&&m.peds.exists(driver)&&w.pedVehicle(driver),model:v&&v.modelId,
    action:state.action,cue:r.game.messages.briefs[0]?.key,errors:m.gaveUp,skips:[...m.skipped.values()],faults:state.subsystemFaults};
  });
  const key=[s.active,s.ready,s.scene,s.stage,s.farm,s.phase,s.taken,s.seat,s.cue,Math.floor(s.time/7000)].join('/');
  if(key!==last){console.log('harvest',JSON.stringify(s));last=key;}
  if(s.errors.length||s.skips.length||s.faults.length||s.hp<=0)throw Error(JSON.stringify(s));
  if(!s.active)return true;
  if(s.scene==='TRUTH_1'&&s.time>3000)await page.evaluate(()=>{
   const g=(window as any).__game;
   if(g.missionForProfiling().runtime.game.cutscene.running)g.skipCutscene();
  });
  if(!s.ready)return false;
  if(!visited&&s.cue==='TRU1_1'){
   await walk(page,{x:-1047.59,y:-1347.25,z:129.39});visited=true;
  }else if(visited&&s.farm===1&&s.stage===5&&s.model===532&&!boarded){
   if(s.taken===1&&s.seat===s.h){
    boarded=true;await page.screenshot({path:info.outputPath('combine.png')});
   }else if(!approach||s.time-approach>9500){
    approach=s.time;
    await page.evaluate(()=>{
     const g=(window as any).__game,r=g.missionForProfiling().runtime,w=r.world,h=r.missionLocals.getInt32(136,true);
     const p=w.vehiclePosition(h),right=w.vehicleMatrix(h).right;
     w.setPedCoordinates(1,p.x-right.x*2.8,p.y-right.y*2.8,p.z+.1);
    });
    await page.waitForFunction(()=>{
     const g=(window as any).__game;
     return !g.state().terrainHold&&g.sim.player.grounded;
    },undefined,{timeout:20000});
    await page.keyboard.press('KeyF',{delay:150});
   }
  }else if(boarded&&!delivered&&s.seat===s.h){
   // The highlighted gate is 14 metres short of the barn radar blip.
   await page.evaluate(h=>{
    const w=(window as any).__game.missionForProfiling().runtime.world;
    w.setVehicleForwardSpeed(h,0);w.setVehicleHeading(h,90);w.setVehicleCoordinates(h,-1100,-1620.95,75.5);
   },s.h);
   delivered=true;
  }
  return false;
 },{timeout:420000,intervals:[250]}).toBe(true);
 await finishScenario(page);
 expect({visited,boarded,delivered}).toEqual({visited:true,boarded:true,delivered:true});
 const after=await campaign(page);console.log('delivery',JSON.stringify(after));
 expect(after).toMatchObject({pass:'TRUTH_1',passes:30,progress:30,respect:before.respect+5,jobs:1,truth:1,stage:1,cabin:0,
  combines:Array(8).fill(65535),busy:false,trucks:1,contact:1});
 expect(after.trailer?.position).toBeDefined();
 await checkpoint(page,info,'farm',after.angel!);
}

async function trailer(page:Page,info:TestInfo){
 const before=await campaign(page);
 await visit(page,'CATCUT',before.trailer!.position,45);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return !r.playerOnAMission()&&m.playerControl&&!r.active.some(({thread:t}:any)=>t.name==='CATCUT');
 },undefined,{timeout:160000});
 await finishScenario(page);
 const after=await campaign(page);console.log('trailer',JSON.stringify(after));
 expect(after).toMatchObject({pass:'TRUTH_1',passes:30,progress:30,respect:before.respect,jobs:1,truth:1,stage:2,cabin:1,saves:15,
  saveMarker:{sprite:35},combines:Array(8).fill(65535),busy:false,trucks:1,contact:1});
 expect(after.trailer).toBeUndefined();
 expect(after.cat?.position).toBeDefined();
 expect(after.hideout).toBeDefined();
 await checkpoint(page,info,'cabin',after.hideout!);
}

test('a tanker delivery leads through Body Harvest and King in Exile to the remaining cabin jobs',async({page},info)=>{
 test.skip(!resume,'Supply a saved tanker route from the campaign replay');
 test.setTimeout(750000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);console.log('starting',JSON.stringify(start));
 expect(start).toMatchObject({jobs:1,choices:[0,0,1,0],contact:1,trucks:1,busy:false,errors:[],skips:[],faults:[]});
 if(!start.truth)await harvest(page,info);
 if(!start.cabin)await trailer(page,info);
 const next=await campaign(page);
 await visit(page,'CATALIN',next.cat!.position,40);
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,t=r.active.find(({thread:t}:any)=>t.name==='CATALIN')?.thread;
  return m.playerControl&&t&&[238,239,240,241].map(i=>t.locals.getInt32(i*4,true)).join(',')==='1,1,0,1';
 },undefined,{timeout:150000});
 await page.screenshot({path:info.outputPath('remaining.png')});
 expect(await campaign(page)).toMatchObject({passes:30,progress:30,jobs:1,stage:2,errors:[],skips:[],faults:[]});
 expect(errors).toEqual([]);
});
