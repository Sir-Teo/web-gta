import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {visitTournament} from './visitTournament';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

// Tournament selection is separate from the story launches of CPRACE.
const courses=Array.from({length:25},(_,race)=>({race,final:false}));
for(const {race,final} of [...courses,{race:1,final:true}]){
 const key='RACE'+String(race).padStart(2,'0');
 const title=final?'final win pays once across a replay':'awards the scripted prize and exits';
 test('tournament '+key+' '+title,async({page},info)=>{
  test.skip(process.env.SWEEP_TOURNAMENT!=='1','Full tournament course sweep');
  test.setTimeout(135000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  if(!final)await recordScenario(page,35,key+' staged unlock, TRACE contact, selection, checkpoint travel and aircraft height during fade',{raceIndex:race});
  await page.evaluate(({race,final})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   if(final){
    // Seed the other courses only. CPRACE must register this one and pay
    // the completion bonus, then leave both counters alone on a replay.
    for(let i=0;i<25;i++)if(i!==race)r.globals.setInt32(9200+4*i,1,true);
    r.globals.setInt32(9320,24,true);
   }
   // An ambient pickup can change the balance on the way through a gate.
   const store=r.game.moneyStore;
   g.racePayments=[];
   r.game.moneyStore={get:()=>store.get(),set:(value:number)=>{
    if(r.currentThread?.name==='CPRACE')g.racePayments.push(value-store.get());
    store.set(value);
   }};
  },{race,final});
  const entry=await visitTournament(page,race);
  const sample=()=>page.evaluate(({pass,progress})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='CPRACE')?.thread,l=(n:number)=>t?.locals.getInt32(n*4,true);
   const v=w.pedVehicle(1),cp=r.game.checkpoints.all[0],idx=r.globals.getInt32(1408,true),stage=l(49);
   const s={
    hp:w.pedHealth(1),paid:g.racePayments,ms:g.gameTimeMs(),idx,stage,mode:l(53),ip:t&&t.ip-t.base,
    flag:r.globals.getInt32(484,true),thread:r.active.filter(({thread:t}:any)=>t.base>0).map(({thread:t}:any)=>t.name),
    v,cp:cp?.position,pass:r.game.missionPassedKey,count:r.game.stats.get(pass),progress:r.game.stats.get(progress),
    won:r.globals.getInt32(9200+idx*4,true),wins:r.globals.getInt32(9320,true),bonus:r.globals.getInt32(9324,true),
    money:g.sim.money,ctrl:m.playerControl,me:w.pedPosition(1),faults:m.gaveUp,
    skips:[...m.skipped.values()].filter((e:any)=>e.thread==='CPRACE'),moves:g.raceMoves??0
   };
   if(v&&cp&&stage>=11&&stage<=12&&w.vehicleDriver(v)===1){
    const {x,y,z}=cp.position,k=[x,y,z].join(',');
    if(k!==g.raceLast||g.gameTimeMs()-g.raceAt>1600){
     g.raceLast=k;g.raceAt=g.gameTimeMs();g.raceMoves=(g.raceMoves??0)+1;
     w.setVehicleCoordinates(v,x,y,z);
    }
   }
   // Keep the aircraft airborne during the results fade.
   if(idx>=19&&v&&stage===14&&w.vehicleDriver(v)===1&&s.me.z<90)
    w.setVehicleCoordinates(v,s.me.x,s.me.y,110);
   return s;
  },{pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE});
  // PC 1093938 tests mode != 1. A win returns to the contact and Back
  // puts CJ four metres away. Require a complete results stage per start.
  let started=0,finished=0,last=-1,cancelled=false;
  const attempts=final?2:1;
  for(let i=0;i<700;i++){
   const s=await sample();
   if(i%60===0||s.stage!==last)console.log(key,JSON.stringify(s));
   if(s.stage===14&&last!==14)finished++;
   last=s.stage;
   if(s.faults.length||s.skips.length||errors.length||s.hp<=0)break;
   if(s.stage===1&&started===finished&&!cancelled){
    if(started<attempts){
     if(!started)await page.screenshot({path:info.outputPath('menu.png')});
     await page.keyboard.press('ShiftLeft',{delay:180});
     started++;
    }else{
     await page.keyboard.press('KeyF',{delay:220});
     cancelled=true;
    }
   }
   if(!s.thread.length&&cancelled){console.log('END',key,JSON.stringify(s));break;}
   await page.waitForTimeout(110);
  }
  const end=await sample();
  expect(errors).toEqual([]);
  expect(finished).toBe(attempts);
  const prize=final?1000000:race===0||race===8?0:race===7?5000:10000;
  expect(end).toMatchObject({idx:race,flag:1,pass:key,won:1,wins:final?25:1,bonus:final?1:0,count:1,progress:1,paid:prize?[prize]:[],ctrl:true,thread:[],faults:[],skips:[]});
  expect(cancelled).toBe(true);
  expect(end.hp).toBeGreaterThan(0);
  expect(end.me.x).toBeCloseTo(entry.pt[0]+(entry.a===0?0:4),0);
  expect(end.me.y).toBeCloseTo(entry.pt[1]+(entry.a===0?4:0),0);
  expect(end.moves).toBeGreaterThan(1);
 });
}
