import {expect} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {test,recordScenario,finishScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const resume=process.env.SWEEP_DES3_FROM;
if(resume)test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('DES3 defends the transport, retrieves the contraband and returns to the hideout',async({page},info)=>{
 test.skip(!resume&&process.env.SWEEP_VERIFY_DES3!=='1','Interdiction');
 test.setTimeout(610000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='warning'&&m.text().startsWith('Terrain window'))console.log(m.text());});
 const start=resume?await loadCountryside(page,resume):undefined;
 if(start)expect(start).toMatchObject({pass:'DESERT2',passes:58,saves:17});
 else{
  await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await recordScenario(page,77,'city unlocked, 100 armour and M4 with 600 rounds at launch, assisted travel, aiming, package pickup and return');
 }
 const stats={city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
 const before=await page.evaluate(({city,pass,progress,connected})=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime;
  b.__interdict={};
  const state={cash:r.game.money,passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),story:r.globals.getInt32(593*4,true)};
  if(!connected){
   r.game.stats.set(city,3);r.world.setPedCoordinates(1,-705,922,11.3);
   g.sim.player.armour=100;
   g.weapons().inventory.give(31,600);
   r.loadAndLaunchMission(77);
  }
  return state;
 },{...stats,connected:!!resume});
 if(start){
  const marker=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,radar=r.game.radar;
   return radar.traces[radar.index(r.globals.getInt32(2320,true))].position;
  });
  await visit(page,'DES3',marker,77,'From the ranch after call 43. Assisted travel, aiming and firing the issued launcher.');
 }
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='DES3'));
 let last='',next=0,finish:any,aim=false;
 const seen=new Set<string>();
 let boarded=false,defended=false,landed=false,returning=false,shots=0,minHealth=5000;
 await expect.poll(async()=>{
  const s=await page.evaluate(({stats,weapon})=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,mem=b.__interdict;
   const t=r.active.find(({thread}:any)=>thread.name==='DES3')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const ms=g.gameTimeMs(),hold=g.state().terrainHold,p=w.pedPosition(1),v=w.pedVehicle(1),stage=i(34),step=i(35),control=m.playerControl;
   const plane=(n:number)=>{
    const h=i(n),e=h>0?m.vehicles.entity(h):null;if(!e?.helicopter)return;
    return {n,h,p:w.vehiclePosition(h),hp:w.vehicleHealth(h),dead:w.vehicleIsDeadForScript(h),
     protected:!!e.onlyDamagedByPlayer&&!!e.proofs?.collision,play:r.game.vehicleRecordings.isPlaybackGoingOn(h)};
   };
   const aircraft=[74,75,76,77].map(plane).filter(Boolean);
   if(!b.__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   let act='';
   const ammo=w.pedWeaponAmmo(1,weapon);
   const objects=r.game.objects;
   const cargo=t&&stage>=5&&objects.exists(i(96))?{...objects.at(i(96)).position}:undefined;
   if(t&&!hold&&control){
    if(stage===1&&step===1&&!mem.station){
     if(!mem.arrived){mem.arrived=ms;w.setPedCoordinates(1,-426.854,2213.783,41.430);act='approach';}
     else if(ms-mem.arrived>1000&&g.sim.player.grounded){
      mem.station=1;w.setPedCoordinates(1,-429,2226.2,41.43);act='station';
     }
    }
    if(stage===2&&step===1&&!mem.rpg){mem.rpg=1;w.setPedCoordinates(1,-431.372,2240.132,41.5);act='rpg';}
    if(stage===2&&step===2&&!mem.summit){mem.summit=1;w.setPedCoordinates(1,-804.588,2377.843,151.756);act='summit';}
    if(stage===4&&step===1&&weapon===35&&i(131)>=2&&!mem.cover){
     // Leave the first pair's crash site for the spare rockets on the summit.
     w.setPedCoordinates(1,-808.1523,2430.7883,156.99);act='resupply';mem.cover=ms;
    }else if(stage===4&&step===1&&mem.cover&&!mem.clear){
     // Step clear of the shelter's overhang before pointing the launcher up.
     if(ms-mem.cover>800){w.setPedCoordinates(1,-800.611,2404.788,155.168);mem.clear=true;act='clear';}
    }else if(stage===4&&step===1){
     if(g.weapons().inventory.weapon?.id!==weapon)w.setPedCurrentWeapon(1,weapon);
     const eye={x:p.x,y:p.y,z:p.z+.3},dist=(q:any)=>Math.hypot(q.x-eye.x,q.y-eye.y,q.z-eye.z);
     // Examine 75@ first. 74@ is the transport and 77@ is the camera aircraft.
     for(const e of aircraft){
      if(!e||(e.n!==75&&e.n!==76)||e.dead||e.hp<=250||dist(e.p)>88)continue;
      // After the fifth spawn the script switches 75@ to the landing approach.
      // Prioritize 75@ before then so a previous follow step cannot carry over.
      if(i(133)===4&&e.n===76&&(weapon===35||e.hp<=400))continue;
      const q={...e.p},tx=aircraft.find((e:any)=>e.n===74);
      if(tx){
       const rate=Math.min(1,dist(tx.p)/dist(q));
       if(Math.hypot(tx.p.x-eye.x-(q.x-eye.x)*rate,tx.p.y-eye.y-(q.y-eye.y)*rate,tx.p.z-eye.z-(q.z-eye.z)*rate)<5)continue;
      }
      if(weapon===35){
       if(!g.weapons().firstPerson||!g.weapons().ready||dist(q)<14)continue;
       // Lead with the observed speed. Rockets start at 20 m/s and gain 20 m/s each second.
       const v=w.getCarSpeedVector(e.h);
       if(Math.hypot(v.x,v.y,v.z)>38)continue;
       const t=Math.sqrt(1+dist(q)/10)-1;
       q.x+=v.x*t;q.y+=v.y*t;q.z+=v.z*t;
       const hit=g.rayBetween({x:eye.x,y:eye.z,z:-eye.y},{x:q.x,y:q.z,z:-q.y});
       if(dist(q)<20||hit&&hit.at<16)continue;
      }
      const view=g.render();
      view.yaw=Math.atan2(eye.x-q.x,q.y-eye.y);
      view.pitch=Math.atan2(eye.z-q.z,Math.hypot(q.x-eye.x,q.y-eye.y));
      if(g.fireAt(q.x,q.z,-q.y)){act='fire'+e.h;}
      break;
     }
    }
    if(stage===6&&step===1&&cargo&&i(226)===0&&!mem.collected){
     w.setPedCoordinates(1,cargo.x,cargo.y,cargo.z);mem.collected=true;act='package';
    }
    if(stage===6&&step===8&&!mem.home){
     w.setPedCoordinates(1,-394.846,2226.622,41.426);mem.home=true;act='home';
    }
   }
   const msg=r.game.messages;
   return {active:!!t,ms,ip:t&&t.ip-t.base,control,hold,fade:g.state().fadeAlpha,hp:g.sim.player.health,armour:g.sim.player.armour,p,v,stage,step,act,aircraft,ammo,cargo,dropped:i(226),
    lost:i(131),total:i(133),bar:a(7495),unlocked:r.game.stats.get(330),faults:g.state().subsystemFaults,
    cues:[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean),wanted:r.game.wanted.level,pass:r.game.missionPassedKey,money:r.game.money,
    passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),story:a(593),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },{stats,weapon:resume?35:31});
  if(s.stage===1&&s.step>=5&&s.step<=9){
   expect(s.p.z).toBeGreaterThan(41.3);
   expect(Math.hypot(s.p.x+432.306,s.p.y-2234.375)).toBeLessThan(6);
  }
  const transport=s.aircraft.find(e=>e?.n===74);
  if(s.stage===3&&s.v&&s.v===transport?.h&&transport?.play)boarded=true;
  if(s.stage===4&&s.step===1&&s.control&&transport){
   expect(transport.protected).toBe(true);
   if(s.act.startsWith('fire'))shots++;
   minHealth=Math.min(minHealth,transport.hp);
  }
  if(s.stage===4&&s.total===5&&s.lost===5&&transport&&!transport.dead)defended=true;
  if(s.stage===6&&s.step===1&&s.cargo&&s.dropped===0)landed=true;
  if(s.stage===6&&s.step===8&&!s.cargo)returning=true;
  const aiming=s.stage===4&&s.step===1&&s.control&&s.ammo>0;
  if(aiming!==aim){
   if(resume){
    if(aiming)await page.getByRole('button',{name:'Aim',exact:true}).tap({timeout:6000});
   }else if(aiming){await page.locator('canvas').first().hover();await page.mouse.down({button:'right'});}else await page.mouse.up({button:'right'});
   aim=aiming;
  }
  const key=[s.stage,s.step,s.v,s.control,s.cues,s.bar,s.lost,s.total,s.aircraft.map((e:any)=>e.dead)].join('-');
  if(s.hp<=0||last!==key||s.act&&(resume||!s.act.startsWith("fire"))||Date.now()>next||!s.active){console.log('INTERDICT',JSON.stringify(s));last=key;next=Date.now()+1600;}
  // Photograph settled scenes. Travel actions can still show the previous terrain window.
  const shot=!s.hold&&s.fade===0&&(
   s.stage===1&&s.step===7&&'station-scene'||
   s.stage===3&&s.step===15&&s.v&&'boarding'||
   s.act.startsWith('fire')&&'attack'+s.lost||
   s.stage===5&&s.step>=3&&'drop'||
   s.stage===6&&s.step===4&&'package');
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||s.hp<=0||!!(s.failed.length||s.skipped.length||errors.length)||s.ms>(process.env.SWEEP_SCENARIO_DIR?480000:360000);
 },{timeout:560000,intervals:[18]}).toBe(true);
 await page.screenshot({path:info.outputPath('result.png')});
 expect(errors).toEqual([]);
 console.log('INTERDICTION',JSON.stringify({boarded,defended,landed,returning,shots,minHealth,ammo:finish.ammo}));
 expect({boarded,defended,landed,returning}).toEqual({boarded:true,defended:true,landed:true,returning:true});
 expect(shots).toBeGreaterThan(0);
 if(!resume)expect(finish.ammo).toBeLessThan(600);
 // Success is legal below the emergency descent threshold if the last attacker falls before impact.
 expect(minHealth).toBeGreaterThan(0);
 expect(finish).toMatchObject({active:false,control:true,pass:'DESERT3',passes:before.passes+1,progress:before.progress+1,
  story:before.story+1,unlocked:1,money:before.cash+1000,wanted:0,failed:[],skipped:[],faults:[]});
 if(start){
  await finishScenario(page);
  expect(await campaign(page)).toMatchObject({passes:59,pass:'DESERT3',progress:start.progress+1,errors:[],skips:[],faults:[]});
  const disc=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.game.pickups.at(r.globals.getInt32(3524,true)).position;
  });
  await checkpoint(page,info,'des3',disc);
 }
});
