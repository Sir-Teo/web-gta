import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_ASSAULT_FROM;
test('Amphibious Assault boards the ship and plants the bug using the touch controls',async({page},info)=>{
 test.skip(!resume,'Supply a trained night save after Lure');
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'FAR_5',passes:53,wooStage:3,wooContact:1});
 await visit(page,'WUZI2',start.wooMarker!.position,56,'Assisted travel to the pier, water approach, ship and shore. Touch interaction at the plant marker.');
 let next=0,last='',tapped=false,diving=false;
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.assaultRoute??={};
   const t=r.active.find(({thread}:any)=>thread.name==='WUZI2')?.thread,ip=t&&t.ip-t.base;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),state=g.state(),p=w.pedPosition(1);
   const control=m.playerControl,ready=!!t&&control&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   const cue=r.game.messages.briefs[0]?.key,step=i(283),bug=i(48),swim=g.sim.player.swimming;
   let action='';
   const move=(key:string,x:number,y:number,z:number)=>{
    w.setPedCoordinatesNoOffset(1,x,y,z);h[key]=now;action=key;
   };
   // Use the live second searchlight so the underwater and surface cases
   // exercise the same moving footprint without changing the script state.
   const lights=r.game.searchlights,light=i(384),beam=lights.lights[lights.slotOf(light)],spot=beam?.spot;
   const lit=w.charInAnySearchlight(1),patrol=i(423),dive=i(287),guard=i(373),sector=r.globals.getInt32(29088,true);
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   if(ready&&ip>=2454&&!h.pier)move('pier',-1641.99,1309.22,6.25);
   else if(ready&&ip>=4057&&h.pier&&!h.start)move('start',-1613,1332,-1.5);
   else if(ready&&h.start&&now-h.start>2300&&!h.exit)move('exit',-1549.13,1339.96,-.35);
   else if(ready&&h.exit&&swim&&now-h.exit>2300&&spot&&!h.deep&&!dive)action='dive';
   else if(ready&&h.exit&&dive&&spot&&!h.deep)move('deep',spot.x,spot.y,-5);
   else if(ready&&h.deep&&now-h.deep>1600&&spot&&!h.surface)move('surface',spot.x,spot.y,1.2);
   else if(ready&&h.surface&&now-h.surface>2300&&step<2&&(!h.buoy||now-h.buoy>2500))move('buoy',-1449.64,1501.14,-.4);
   else if(ready&&step===2&&bug===0&&(!h.ship||now-h.ship>2800&&Math.hypot(p.x+1372.73,p.y-1495.55)>1.1))move('ship',-1372.73,1495.55,.85);
   else if(ready&&bug===1&&h.ship&&!h.shore)move('shore',-1508.56,1296.07,.4);
   const buttons=[...document.querySelectorAll<HTMLButtonElement>('.touch-button:not([hidden])')].filter(b=>b.getBoundingClientRect().width).map(b=>b.getAttribute('aria-label'));
   return {now,lit,light,spot,sector,patrol,dive,guard,active:!!t,ip,action,p,control,ready,cue,step,bug,alarm:i(522),guards:i(531),swim,mode:g.sim.player.swimState,
    hp:g.sim.player.health,breath:g.sim.player.breath,buttons,clip:r.game.cutscene.name,faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.active,s.step,s.bug,s.cue,s.patrol,s.dive,s.lit,s.alarm,s.control,s.swim,s.clip].join('/');
  if(s.action||key!==last||s.now>next){console.log('SHIP',JSON.stringify(s));last=key;next=s.now+950;}
  if(s.action)seen.add(s.action);
  if(s.lit===s.light&&s.sector>35&&s.swim){
   if(s.dive===1&&s.mode===4&&s.patrol===0)seen.add('concealed');
   if(s.dive===0&&s.patrol===1)seen.add('spotted');
  }
  if(s.step===2&&s.bug===1&&s.cue==='WZI2_32')seen.add('planted');
  if(s.action==='dive'&&!diving){
   await page.getByRole('button',{name:'Dive',exact:true}).tap({timeout:3000});
   diving=true;
  }
  expect(s.faults).toEqual([]);
  expect(s.hp).toBeGreaterThan(0);
  if(s.cue==='WZI2_30'&&!tapped){
   const enter=page.locator('.touch-button.enter:not([hidden])');
   await enter.tap({timeout:3500});tapped=true;
  }
  return !s.active;
 },{timeout:183000,intervals:[150]}).toBe(true);
 await finishScenario(page);
 console.log('seen',Array.from(seen));
 const after=await campaign(page);
 console.log('after',JSON.stringify(after));
 expect(tapped).toBe(true);
 expect([...seen]).toEqual(expect.arrayContaining(['pier','dive','concealed','spotted','buoy','ship','planted','shore']));
 expect(after).toMatchObject({pass:'WUZI_2',wooStage:4,respect:start.respect+25,cash:start.cash+11000,
  passes:54,progress:start.progress+1,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'ship',after.doherty!);
 await visit(page,'WUZI5',after.wooMarker!.position,57,'After the night swim. Return to Chinatown.');
 expect(errors).toEqual([]);
});
