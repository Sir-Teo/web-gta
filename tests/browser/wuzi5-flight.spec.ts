import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_FLIGHT_FROM;
test('The Da Nang Thang flies recording 25 and leaves the player swimming with the knife',async({page})=>{
 test.skip(!resume,'Supply the Amphibious Assault save');
 test.setTimeout(280000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'WUZI_2',passes:54,wooStage:4,wooContact:1});
 await visit(page,'WUZI5',start.wooMarker!.position,57,'From the post-ship save. Let the chopper follow its recorded flight to the crash.');
 let next=0,last='';
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='WUZI5')?.thread,ip=t&&t.ip-t.base;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),state=g.state(),p=w.pedPosition(1);
   const id=i(34),heli=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id);
   const inv=g.weapons().inventory;
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   return {now,active:!!t,ip,p,car:w.pedVehicle(1),control:m.playerControl,hold:state.terrainHold,cue:r.game.messages.briefs[0]?.key,
    phase:i(91),leg:i(95),pilot:i(35),id,at:heli?w.vehiclePosition(id):null,health:heli?w.vehicleHealth(id):null,slot:heli?.recordingSlot,
    hp:g.sim.player.health,swim:g.sim.player.swimming,selected:inv.selected,knife:w.pedHasWeapon(1,4),gun:w.pedHasWeapon(1,38),
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.active,s.phase,s.leg,s.selected,s.cue,s.control,s.hold,s.swim,s.health].join('/');
  if(key!==last||s.now>next){console.log('CABIN',JSON.stringify(s));last=key;next=s.now+1750;}
  expect(s.faults).toEqual([]);expect(s.hp).toBeGreaterThan(0);
  if(s.selected===38&&s.control)seen.add('armed');
  if(s.at&&s.at.y>1450&&s.control&&s.slot>=0&&Math.hypot(s.at.x-s.p.x,s.at.y-s.p.y)<3)seen.add('pass');
  if(s.health===300)seen.add('hit');
  if(s.swim&&s.knife&&!s.gun&&s.selected===4&&s.control&&s.phase===6)seen.add('water');
  return !s.active||seen.has('water');
 },{timeout:235000,intervals:[150]}).toBe(true);
 await finishScenario(page);
 expect([...seen]).toEqual(expect.arrayContaining(['armed','pass','hit','water']));
 expect(errors).toEqual([]);
});
