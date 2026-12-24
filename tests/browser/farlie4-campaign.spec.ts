import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_RAN_FROM;
test('Ran Fa Li takes the airport Manana through the roadblocks and the San Fierro respray',async({page},info)=>{
 test.skip(!resume,'Supply the Mountain Cloud Boys save');
 test.setTimeout(460000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'WUZI_1',passes:51,wooStage:1,wooMarker:{sprite:46},wooContact:1});
 await visit(page,'FARLIE4',start.wooMarker!.position,54,'Mountain Cloud Boys save. Assist travel, car positioning, entry and exit.');
 let next=0,last='';
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate((initialResprays:number)=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.ranRoute??={};
   const t=r.active.find(({thread}:any)=>thread.name==='FARLIE4')?.thread,ip=t&&t.ip-t.base;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),state=g.state(),car=w.pedVehicle(1);
   const p=w.pedPosition(1),control=m.playerControl,ready=!!t&&control&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   const veh=(n:number)=>{
    const id=i(n);
    if(id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id))return {id,...w.vehiclePosition(id),hp:w.vehicleHealth(id),speed:w.vehicleSpeed(id)};
   };
   const ride=veh(34),meter=r.globals.getInt32(29000,true),cue=r.game.messages.briefs[0]?.key;
   let action='';
   const tag=(k:string)=>{h[k]=now;action=k;};
   const drive=(k:string,x:number,y:number,z:number,heading=180)=>{
     w.setVehicleForwardSpeed(car,0);w.setCarCoordinatesNoOffset(car,x,y,z);w.setVehicleHeading(car,heading);tag(k);
   };
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   if(ready&&ip>550&&!h.airport){w.setPedCoordinates(1,-1409.9,-303.4,4.5);tag('airport');}
   else if(ready&&ride&&!h.park){w.setPedCoordinates(1,-1427,-24,5.01);tag('park');}
   else if(ready&&ride&&!car&&!h.take&&now-h.park>1200){w.warpPedIntoCar(1,ride.id);tag('take');}
   else if(ready&&ip>=1800&&ride&&car===ride.id){
    // Leave the marked car and check that the script requests it back.
    if(!h.exit&&now-h.take>4500){w.warpPedFromCarToCoord(1,-1426,-23,5.01);tag('exit');}
    if(h.retake&&now-h.retake>1300&&!h.alley)drive('alley',-1414,-65,5.85);
    else if(h.alley&&now-h.alley>2400&&!h.trucks)drive('trucks',-1421,-239,5.8);
    else if(h.trucks&&now-h.trucks>2800&&!h.ramp)drive('ramp',-1400,-205,6);
    else if(h.ramp&&now-h.ramp>1400&&!h.road)drive('road',-1570,-455,5.85,90);
    else if(h.road&&now-h.road>1800&&!h.ambush)drive('ambush',-1817,-565,15.85,180);
   }else if(ready&&ride&&h.exit&&!car&&!h.retake&&now-h.exit>1300){w.warpPedIntoCar(1,ride.id);tag('retake');}
   // After both passenger gunners spawn, allow an attack before visiting sprsfse.
   const bay=r.game.garages.garages.find((b:any)=>b.name==='sprsfse');
   if(ready&&ride&&car===ride.id&&h.ambush&&now-h.ambush>8100&&meter<100&&!h.shop)drive('shop',-1904.5,285.1,41.9,0);
   if(ready&&ride&&car===ride.id&&h.shop&&now-h.shop>5100&&r.game.stats.get(138)>initialResprays&&bay.doorState===4&&!h.north)drive('north',-1866,1096,45.2,270);
   if(ready&&ride&&car===ride.id&&h.north&&now-h.north>3600&&!h.wharf)drive('wharf',-1740,1392,7.1,0);
   if(ready&&ride&&car===ride.id&&h.wharf&&now-h.wharf>3700&&!h.home)drive('home',-1742.27,1422.63,7.15,0);
   const counter=r.game.onscreenTimer.counters.find((c:any)=>c.varId===29000);
   const rider=(n:number)=>{
    const id=i(n),e=id>1&&m.peds.exists(id)&&m.peds.entity(id);
    return e?{id,seat:e.seat,by:!!e.driveBy,shots:e.driveBy?.shots,ammo:e.weapon?.ammo,hp:e.health}:undefined;
   };
   return {door:bay.doorState,live:[163,164].map(veh),bar:counter?.textKey,now,active:!!t,ip,car,action,p,hp:g.sim.player.health,ride,control,ready,cue,meter,sub:i(40),trucks:[49,50,51,52].map(veh),bikes:[110,111].map(veh),peds:[121,122,123,124].map(rider),resprays:r.game.stats.get(138),money:g.sim.money,
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  },start.resprays);
  const key=[s.ip,s.car,s.meter,s.control,s.cue,s.door,s.peds.some(q=>q?.shots>0)].join('/');
  if(!s.active||s.action||key!==last||s.now>next){console.log('FAR',JSON.stringify(s));last=key;next=s.now+1750;}
  expect(s.faults).toEqual([]);
  expect(s.hp).toBeGreaterThan(0);
  if(s.action)seen.add(s.action);
  if(s.ride&&s.ready)expect(s.ride.z).toBeGreaterThan(0);
  if(!s.active)expect(s.bar).toBeUndefined();
  if(s.peds.some(q=>q?.shots>0))seen.add('gunfire');
  if(s.sub===0&&!s.car&&s.cue==='F4_T4')seen.add('recover');
  if(s.trucks[1]&&s.trucks[2]&&s.trucks[1].y<-132&&s.trucks[2].x>-1470)seen.add('blockade');
  if(s.bikes.every(Boolean)&&s.bar==='F4_D'&&s.meter<100&&s.meter>0)seen.add('damage');
  if(s.door===0)seen.add('closed');
  if(s.action==='north'){
   expect(s.ride?.hp).toBe(3000);expect(s.meter).toBe(100);
   expect(s.resprays).toBe(start.resprays+1);
  }
  if(s.live.every(Boolean))seen.add('pursuit');
  return !s.active;
 },{timeout:395000,intervals:[140]}).toBe(true);
 console.log('seen',[...seen].join(','));
 expect([...seen]).toEqual(expect.arrayContaining(['airport','take','recover','retake','blockade','gunfire','damage','closed','north','pursuit','home']));
 await finishScenario(page);
 const after=await campaign(page);
 console.log('after',JSON.stringify(after));
 expect(after).toMatchObject({pass:'FAR_4',wooStage:2,wooContact:1,respect:start.respect+15,
  cash:start.cash+6000,passes:start.passes+1,progress:start.progress+1,control:true,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'ran',after.doherty!);
 await visit(page,'DRIV6',after.wooMarker!.position,55,'Ran Fa Li save. Return to Woozie.');
 expect(errors).toEqual([]);
});
