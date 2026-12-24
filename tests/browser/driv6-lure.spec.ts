import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_LURE_FROM;
test('Lure follows the decoy checkpoints from the saved airport delivery',async({page},info)=>{
 test.skip(!resume,'Supply the Ran Fa Li save');
 test.setTimeout(460000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'FAR_4',passes:52,wooStage:2,wooMarker:{sprite:46},wooContact:1});
 await visit(page,'DRIV6',start.wooMarker!.position,55,'Ran Fa Li save. Assist entry and travel between the checkpoint boxes.');
 let next=0,last='';
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.lureRoute??={};
   const t=r.active.find(({thread}:any)=>thread.name==='DRIV6')?.thread,ip=t&&t.ip-t.base;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n,true),now=g.gameTimeMs(),state=g.state(),car=w.pedVehicle(1);
   const p=w.pedPosition(1),control=m.playerControl,ready=!!t&&control&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   const veh=(n:number)=>{
    const id=i(n);
    if(id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id))return {id,...w.vehiclePosition(id),hp:w.vehicleHealth(id),speed:w.vehicleSpeed(id)};
   };
   const ride=veh(34),meter=a(7744),cue=r.game.messages.briefs[0]?.key;
   let action='';
   const tag=(k:string)=>{h[k]=now;action=k;};
   const drive=(k:string,x:number,y:number,z:number,heading=270)=>{
     w.setVehicleForwardSpeed(car,0);w.setCarCoordinatesNoOffset(car,x,y,z+.8);w.setVehicleHeading(car,heading);tag(k);
   };
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   const flags=[i(253),a(29012),a(29016),i(254),i(255),a(29020),a(29024)],at=flags.filter(x=>x===1).length;
   const route:[number,number,number][]=
    [[-1867.14,-2442.39,31.24],[-1178.32,-2638.85,10.8],[-654.95,-2469.35,33.3],[-309.54,-2248.81,29.59],[-165.7,-2421.71,35.1],[-191.26,-2822.52,42.09],[-946.91,-2844.84,67.36],[-1571.4,-2742.09,47.57]];
   if(ready&&ride&&!car&&!h.take){w.warpPedIntoCar(1,ride.id);tag('take');}
   if(ready&&ride&&car===ride.id){
    if(!h.start&&now-h.take>1700)drive('start',-1963.84,-2441.49,30.78);
    else if(i(139)===1&&!h['gate'+at]&&now-(at?h['gate'+(at-1)]:h.start)>(at?2500:16500))drive('gate'+at,...route[at] as [number,number,number]);
   }
   const counter=r.game.onscreenTimer.counters.find((c:any)=>c.varId===7744);
   const rider=(n:number)=>{
    const id=i(n),e=id>1&&m.peds.exists(id)&&m.peds.entity(id);
    return e?{id,seat:e.seat,by:!!e.driveBy,shots:e.driveBy?.shots,ammo:e.weapon?.ammo,hp:e.health}:undefined;
   };
   const body=ride&&m.vehicles.entity(ride.id);
   return {bar:counter?.textKey,now,active:!!t,ip,car,action,p,hp:g.sim.player.health,ride,control,ready,cue,meter,sub:i(139),at,flags,dmg:i(100),doors:body?.damageState?.doors.slice(2,4),bikes:[52,53,54,55].map(veh),peds:Array.from({length:14},(_,k)=>rider(80+k)),money:g.sim.money,lung:r.game.stats.get(225),
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.ip,s.car,s.meter,s.control,s.cue,s.at,s.doors,s.peds.some(q=>q?.shots>0)].join('/');
  if(!s.active||s.action||key!==last||s.now>next){console.log('LURE',JSON.stringify(s));last=key;next=s.now+1750;}
  expect(s.faults).toEqual([]);
  expect(s.hp).toBeGreaterThan(0);
  if(s.action)seen.add(s.action);
  if(s.ride&&s.ready)expect(s.ride.z).toBeGreaterThan(0);
  if(!s.active)expect(s.bar).toBeUndefined();
  if(s.peds.some(q=>q?.shots>0))seen.add('gunfire');
  if(s.bar==='DRV6_18'&&s.meter===100&&s.ride?.hp===9000)seen.add('full');
  if(s.bar==='DRV6_18'&&s.meter<100&&s.ride?.hp<9000)seen.add('damage');
  if(s.at>0&&s.at<=7)seen.add('flag'+s.at);
  return !s.active;
 },{timeout:395000,intervals:[140]}).toBe(true);
 console.log('seen',[...seen].join(','));
 expect([...seen]).toEqual(expect.arrayContaining(['full','damage','gunfire','gate7',...Array.from({length:7},(_,i)=>'flag'+(i+1))]));
 await finishScenario(page);
 const after=await campaign(page);
 console.log('after',JSON.stringify(after));
 expect(after).toMatchObject({pass:'FAR_5',wooStage:3,wooContact:1,respect:start.respect+20,
  cash:start.cash+8000,passes:start.passes+1,progress:start.progress+1,control:true,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'lure',after.doherty!);
 expect(errors).toEqual([]);
});

test('Lure exposes the empty decoy after both doors come off, then allows a retry',async({page})=>{
 test.skip(!resume,'Supply the Ran Fa Li save');
 test.setTimeout(160000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'FAR_4',passes:52,wooStage:2});
 await visit(page,'DRIV6',start.wooMarker!.position,55,'Stage travel and Rancher health to check the decoy failure.');
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const t=r.active.find(({thread}:any)=>thread.name==='DRIV6')?.thread;
  const id=i(34),ride=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id),now=g.gameTimeMs();
  const h=g.decoyLoss??={},car=w.pedVehicle(1),s=g.state();
  if(r.game.cutscene.running)g.skipCutscene?.();
  if(t&&ride&&m.playerControl&&!s.terrainHold&&!s.entryExits.active&&s.fadeAlpha===0){
   if(!car&&!h.take){w.warpPedIntoCar(1,id);h.take=now;}
   if(car===id&&!h.start&&now-h.take>1700){
    w.setVehicleForwardSpeed(id,0);w.setCarCoordinatesNoOffset(id,-1963.84,-2441.49,31.58);
    w.setVehicleHeading(id,270);h.start=now;
   }
  }
  const bar=r.game.onscreenTimer.counters.some((c:any)=>c.varId===7744);
  const meter=r.globals.getInt32(7744,true),doors=ride?.damageState?.doors.slice(2,4);
  // Stage health only. The mission computes its own meter and controls both doors.
  if(t&&ride&&i(139)===1&&bar){
   if(!h.first&&meter===100){w.setVehicleHealth(id,5400);h.first=true;}
   else if(h.first&&!h.second&&doors?.every((v:number)=>v===2)){w.setVehicleHealth(id,3600);h.second=true;}
   else if(h.second&&!h.last&&doors?.every((v:number)=>v===3)){w.setVehicleHealth(id,3000);h.last=true;}
  }
  return {active:!!t,ip:t&&t.ip-t.base,bar,doors,meter,timer:i(32),exposed:i(257),cue:r.game.messages.briefs[0]?.key,
   control:m.playerControl,busy:r.playerOnAMission(),faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
 const states=new Set<number>();let prev='',exposed=false,failed=false;
 await expect.poll(async()=>{
  const s=await read(),key=[s.active,s.meter,s.doors,s.cue,Math.floor(s.timer/2000)].join('/');
  if(key!==prev){console.log('decoy',JSON.stringify(s));prev=key;}
  expect(s.faults).toEqual([]);
  if(s.doors&&s.doors[0]===s.doors[1])states.add(s.doors[0]);
  if(s.cue==='DRV6_16'&&s.exposed===1&&!s.bar&&s.meter===0)exposed=true;
  if(s.cue==='DRV6_7'&&s.timer>10000)failed=true;
  return !s.active&&!s.busy&&s.control&&!s.bar;
 },{timeout:100000,intervals:[120]}).toBe(true);
 expect([...states]).toEqual([0,2,3,4]);
 expect({exposed,failed}).toEqual({exposed:true,failed:true});
 await finishScenario(page);
 await expect.poll(()=>campaign(page)).toMatchObject({pass:'FAR_4',passes:52,wooStage:2,wooContact:1,
  cash:start.cash,respect:start.respect,progress:start.progress,wooMarker:{sprite:46},errors:[],skips:[],faults:[]});
 await visit(page,'DRIV6',(await campaign(page)).wooMarker!.position,55,'Retry after losing the decoy.');
 expect(errors).toEqual([]);
});
