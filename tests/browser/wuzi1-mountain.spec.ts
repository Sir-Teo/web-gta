import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_MOUNTAIN_FROM;
test('Mountain Cloud Boys from the saved Chinatown call through Woozie firing and the Ran Fa Li unlock',async({page},info)=>{
 test.skip(!resume,'Supply the save after call 34');
 test.setTimeout(640000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'SYND_6',passes:50,wooStage:0,wooMarker:{sprite:46},wooContact:1});
 await visit(page,'WUZI1',start.wooMarker!.position,53,'After call 34. Assist CJ travel, Micro SMG selection and aim. Skip the intro outside recordings.');
 let next=0,last='',mostShots=0,boarded=false;
 const phases=new Set<number>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.alleyRun??={};
   const active=r.active.some(({thread}:any)=>thread.name==='WUZI1');
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),phase=i(71),step=i(42);
   const state=g.state(),p=w.pedPosition(1),car=w.pedVehicle(1);
   const ready=active&&m.playerControl&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   let action='';
   const move=(tag:string,x:number,y:number,z:number,heading=0)=>{
    w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
    h[tag]=now;action=tag;
   };
   const ped=(id:number)=>id>1&&m.peds.exists(id)?{id,...w.pedPosition(id),hp:m.peds.healthOf(id),car:w.pedVehicle(id)}:undefined;
   const woo=active?ped(i(35)):undefined;
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   // The street marker and the meeting box differ. Let Woozie finish the run along the alley.
   if(ready&&phase===2){
    if(!h.street)move('street',-2237.95,643,48.44);
    else if(!h.meet&&now-h.street>5900)move('meet',-2248,651,48.39,270);
    else if(i(38)===2&&!h.end&&woo&&woo.x>-2176)move('end',-2175,659,49.47);
   }
   if(ready&&phase>=4&&phase<=6){
    // 138@..155@ include the bikes, sniper, foot reinforcements and the last two men in the Sentinel.
    const guards=Array.from({length:18},(_,j)=>ped(i(j+138)));
    const distance=(q:NonNullable<ReturnType<typeof ped>>)=>Math.hypot(q.x-p.x,q.y-p.y);
    const live=guards.filter(q=>q&&q.hp>0);
    const target=live.sort((a,b)=>distance(a!)-distance(b!))[0];
    if(phase===4&&!h.first)move('first',-2176,675,52,180);
    else if(phase===4&&!h.bikes&&guards.slice(0,4).every(q=>!q||q.hp===0))move('bikes',-2176,655,48.45,180);
    else if(phase===4&&!target&&!h.corner)move('corner',-2175,651,48.45,90);
    else if(phase===6&&!h.second)move('second',-2185,643,48.45,90);
    else if(phase===6&&!h.advance&&guards.slice(9,12).every(q=>!q||q.hp===0))move('advance',-2209,642,48.45,90);
    else if(target&&now-h.first>170&&now-(h.last||0)>=85){
     if(w.pedActiveWeapon(1)?.type!==28)w.setPedCurrentWeapon(1,28);
     else{
      const b=m.pedByHandle(target.id)?.view?.bonePosition(5);
      const aim=b??{x:target.x,y:target.z+.28,z:-target.y};
      if(g.fireAt(aim.x,aim.y,aim.z)){h.last=now;action='shot';}
     }
    }
   }
   const passenger=phase===8&&woo&&woo.car===car&&car===i(104)&&car?m.peds.entity(woo.id):undefined;
   // Only move the escape car after the script clears both pursuing drivers and requests the drop-off.
   if(ready&&phase===8&&i(38)===2&&car&&!h.home){
    w.setVehicleForwardSpeed(car,0);w.setCarCoordinatesNoOffset(car,-2150.17,642.34,52);h.home=now;action='home';
   }
   return {now,active,phase,step,action,hp:g.sim.player.health,p,woo,car,smg:w.pedWeaponAmmo(1,28),
    seat:passenger?.seat,shots:passenger?.driveBy?.shots??0,range:passenger?.threat?.range,
    drivers:[i(81),i(82)],cue:r.game.messages.briefs[0]?.key,pass:r.game.missionPassedKey,
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.phase,s.step,s.cue,s.drivers,s.seat,s.shots>0].join('/');
  if(!s.active||s.action||key!==last||s.now>next){console.log('ALLEY',JSON.stringify(s));last=key;next=s.now+2500;}
  expect(s.faults).toEqual([]);
  expect(s.hp).toBeGreaterThan(0);
  if(s.active)phases.add(s.phase);
  if(s.seat===0){
   boarded=true;
   if(s.range===60)mostShots=Math.max(mostShots,s.shots);
  }
  if(s.action==='home')expect(s.drivers).toEqual([0,0]);
  return !s.active;
 },{timeout:580000,intervals:[40]}).toBe(true);
 expect([...phases]).toEqual(expect.arrayContaining([2,3,4,6,7,8,9]));
 expect(boarded).toBe(true);
 expect(mostShots).toBeGreaterThan(0);
 await finishScenario(page);
 const after=await campaign(page);
 expect(after).toMatchObject({pass:'WUZI_1',wooStage:1,wooMarker:start.wooMarker,wooContact:1,cash:start.cash+5000,
  respect:start.respect+10,passes:start.passes+1,progress:start.progress+1,control:true,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'mountain',after.doherty!);
 await visit(page,'FARLIE4',after.wooMarker!.position,54,'Saved after Mountain Cloud Boys. Assisted travel to Woozie.');
 expect(errors).toEqual([]);
});
