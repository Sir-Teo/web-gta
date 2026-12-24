import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_DEPOT_FROM;
test('Yay Ka-Boom-Boom arms the mission car on touch and returns to the garage',async({page},info)=>{
 test.skip(!resume,'Supply The Da Nang Thang save');
 test.setTimeout(390000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'WUZI_4',passes:55,wooStage:5,syndStage:9,syndContact:1});
 await visit(page,'SYN7',start.garageMarker!.position,63,'From the rescue save. Assist travel, combat aim, vehicle placement and re-entry.');
 let next=0,last='',tap=0,beforeReward=0;
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.depotRoute??={};
   const t=r.active.find(({thread}:any)=>thread.name==='SYN7')?.thread,ip=t&&t.ip-t.base;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),state=g.state(),p=w.pedPosition(1);
   const stage=i(48),car=w.pedVehicle(1),id=i(38),ride=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id);
   const control=m.playerControl,ready=!!t&&control&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   const cue=r.game.messages.briefs[0]?.key;
   const enemies=[42,43].map(n=>{
    const id=i(n);if(id>1&&m.peds.exists(id))return {id,...w.pedPosition(id),hp:m.peds.healthOf(id)};
   });
   let action='';
   const tag=(key:string)=>{action=key;h[key]=now;};
   const drive=(key:string,x:number,y:number,z:number,angle:number)=>{
    w.setVehicleForwardSpeed(car,0);w.setCarCoordinatesNoOffset(car,x,y,z);w.setVehicleHeading(car,angle);tag(key);
   };
   const walk=(key:string,x:number,y:number,z:number)=>{
    w.setPedCoordinatesNoOffset(1,x,y,z);tag(key);
   };
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   if(ready&&stage===0&&ride&&i(113)===8&&!h.meet)walk('meet',-1699.48,1030.65,44.22);
   if(ready&&stage===1&&ride){
    // Let the handoff from recording 483 settle before relocating the car.
    // Otherwise MAIN may count the whole trip from the garage as a jump.
    if(car===id&&!h.handoff)tag('handoff');
    if(car===id&&!h.gate&&now-h.handoff>1900)drive('gate',-2125,-67,35.25,180);
    else if(h.gate&&now-h.gate>1200){
     const target=enemies.find(e=>e&&e.hp>0);
     if(target&&car===id&&!h.out){w.warpPedFromCarToCoord(1,-2129,-68,34.32);tag('out');}
     else if(target&&!car&&now-h.out>450){
      if(w.pedHasWeapon(1,32)&&g.weapons().inventory.selected!==32)w.setPedCurrentWeapon(1,32);
      const b=m.pedByHandle(target.id)?.view?.bonePosition(5)??{x:target.x,y:target.z+.32,z:-target.y};
      if(g.fireAt(b.x,b.y,b.z))tag('shot');
     }else if(!target&&!car&&!h.take){w.warpPedIntoCar(1,id);tag('take');}
    }
   }
   if(ready&&stage===2&&ride){
    if(!car&&!h.take){w.warpPedIntoCar(1,id);tag('take');}
    if(car===id&&!h.ramp)drive('ramp',-2169.5,-192.7,35.4,180);
    else if(car===id&&!h.factory&&now-h.ramp>1700)drive('factory',-2181.76,-209.41,36.35,180);
   }
   if(ready&&stage===3&&car===id&&!h.tank)drive('tank',-2184.06,-263.42,36.35,180);
   if(ready&&stage===4&&!car&&!h.escape)walk('escape',-2186.16,-216.96,35.54);
   if(ready&&stage===5&&!car&&!h.exit)walk('exit',-2128.9,-91.7,34.65);
   if(ready&&stage===5&&now-h.exit>9000&&!h.street)walk('street',-2151,-72,34.6);
   if(ready&&stage===6&&!h.home)walk('home',-2029.6,156.72,27.85);
   return {now,cash:g.sim.money,jump:r.globals.getInt32(5208,true),active:!!t,ip,p,stage,action,ready,car,id,control,cue,enemies,hp:g.sim.player.health,armour:g.sim.player.armour,
    weapon:g.weapons().inventory.selected,ride:ride?{hp:w.vehicleHealth(id),...w.vehiclePosition(id)}:null,call:i(113),gate:i(79),
    countdown:r.globals.getInt32(29272,true),plant:i(73),zone:r.globals.getInt32(29276,true),
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.active,s.stage,s.car,s.cue,s.control,s.call,s.gate,s.plant].join('/');
  if(s.action||key!==last||s.now>next){console.log('DEPOT',JSON.stringify(s));last=key;next=s.now+1900;}
  if(s.action)seen.add(s.action);
  if(s.action==='escape'){
   expect(s.countdown).toBeGreaterThan(0);expect(s.countdown).toBeLessThan(40000);
  }
  if(s.action==='home'){
   expect(s.zone).toBe(0);
   // MAIN can also reward a vehicle jump during assisted travel.
   beforeReward=s.cash;
  }
  expect(s.faults).toEqual([]);expect(s.hp).toBeGreaterThan(0);
  if(s.stage===3&&seen.has('tank')&&s.ready&&s.now-tap>1000){
   await page.getByRole('button',{name:'Fire',exact:true}).tap({timeout:4000});tap=s.now;
  }
  return !s.active;
 },{timeout:330000,intervals:[130]}).toBe(true);
 await finishScenario(page);
 await expect.poll(()=>campaign(page)).toMatchObject({syndContact:0,busy:false,control:true});
 const after=await campaign(page);
 console.log('after',JSON.stringify(after));
 expect(tap).toBeGreaterThan(0);
 for(const action of ['meet','gate','shot','take','ramp','tank','escape','exit','street','home'])expect(seen.has(action),action).toBe(true);
 expect(after).toMatchObject({pass:'SYND_7',passes:56,respect:start.respect+60,progress:start.progress+1,
  cash:beforeReward+25000,maxWanted:5,syndStage:10,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'depot',after.doherty!);
 expect(errors).toEqual([]);
});
