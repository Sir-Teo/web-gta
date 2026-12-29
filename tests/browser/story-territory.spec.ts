import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION,taken:234};
for(const [id,name,objective] of [
 [104,'MANSIO3','picks up Sweet, clears six dealers and retakes Ganton'],
 [106,'GROVE1','takes Glen Park with Sweet, clears the guards and enters the house'],
 [107,'GROVE2','takes two Idlewood zones through six waves and brings Sweet home'],
] as const)test(name+' '+objective,async({page},info)=>{
 test.skip(process.env['SWEEP_VERIFY_'+name]!=='full','Full territory replay');
 test.setTimeout(540000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 if(id===104)page.on('console',m=>{if(m.text().includes('without support confirmation'))errors.push(m.text());});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,id,'Direct launch with city access. CJ travel, vehicle entry, minigun, armour and aim assisted. Unskipped scenes. Script and simulation control Sweet, gang spawns, waves, captures and rewards.');
 const initial=await page.evaluate(({stats,id})=>{
  const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
  const before={money:game.money,passes:game.stats.get(stats.passes),progress:game.stats.get(stats.progress),respect:game.stats.get(stats.respect),taken:game.stats.get(stats.taken)};
  game.stats.set(stats.city,3);r.loadAndLaunchMission(id);return before;
 },{stats,id});
 await page.waitForFunction(name=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name===name),name);
 let h={flat:0,door:0,guards:0,turn:0,ride:0,police:0,ganton:0,dealers:0,aim:0,since:0,gear:0,first:0,second:0,home:0,shots:0,waves:[] as string[],counterattack:false,sweet:0,
  remaining:0,lastChange:0};
 const read=()=>page.evaluate(({h,stats,id,name})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,game=r.game,war=g.gangWars(),state=g.state();
  const now=g.gameTimeMs(),active=r.active.some(({thread}:any)=>thread.name===name),control=m.playerControl;
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),phase=i(id===104?64:id===106?82:52),step=war.state;
  const ready=active&&control&&!state.terrainHold&&state.fadeAlpha===0;
  let pic='';
  const move=(x:number,y:number,z:number,heading=0)=>{
   w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
  };
  const ride=w.pedVehicle(1),sweetId=id===106?i(38):r.globals.getInt32(131*4,true);
  if(ready&&id===104){
   const drive=(x:number,y:number,z:number,heading:number)=>{
    w.setCarCoordinatesNoOffset(ride,x,y,z);w.setVehicleHeading(ride,heading);w.setVehicleForwardSpeed(ride,0);g.render().yaw=heading*Math.PI/180;
   };
   if(!phase&&!h.ride&&i(60)>1&&m.vehicles.exists(i(60))){w.warpPedIntoCar(1,i(60));h.ride=now;}
   if(!phase&&ride&&h.ride&&!h.police&&now-h.ride>1000){drive(1521.194,-1671.913,13.15,0);h.police=now;pic='station';}
   if(phase===1&&ride&&w.pedVehicle(sweetId)===ride&&!h.ganton){drive(2514.461,-1674.104,13.25,90);h.ganton=now;pic='sweet';}
  }
  if(ready&&id===106&&sweetId>1&&m.peds.exists(sweetId)&&!h.flat){
   move(2293.032,-1795.767,12.547);h.flat=now;pic='flat';
  }
  const dealersReady=id===104&&phase===4&&!h.first;
  const guardsReady=id===106&&phase===1&&i(42)>1&&!h.door;
  if(ready&&h.gear&&!step&&now-h.gear>700&&(dealersReady||guardsReady)){
    const p=w.pedPosition(1);
    const slots=dealersReady?[40,41,42,43,44,45]:[42,45,48,51,54,58,62,66];
    const enemies=slots.map(i).filter(n=>n>1&&m.peds.exists(n)&&m.peds.healthOf(n)>0);
    if(dealersReady)h.dealers=Math.max(h.dealers,enemies.length);
    else h.guards=Math.max(h.guards,enemies.length);
    const closest=enemies.map(n=>{
     const q=w.pedPosition(n);
     return {n,q,d:Math.hypot(q.x-p.x,q.y-p.y)};
    }).sort((a,b)=>a.d-b.d)[0];
    if(closest){
     const {n,q,d}=closest;
     if(w.pedActiveWeapon(1)?.type!==38)w.setPedCurrentWeapon(1,38);
     if(n!==h.aim){h.aim=n;h.since=now;}
     if(d>(guardsReady?54:22)||now-h.since>(guardsReady?700:2600)){
      if(guardsReady)move(q.x-8,q.y-4,q.z-1);
      else{
       // Six metres west of dealer 45 is inside a building. Pick a nearby
       // street-level surface with headroom before staging CJ for the shot.
       const z=q.z-1;
       for(const [dx,dy] of [[-6,0],[6,0],[0,-6],[0,6],[-3,0],[3,0],[0,-3],[0,3]]){
        const x=q.x+dx,y=q.y+dy,floor=g.groundAt(x,-y,z+2);
        if(floor==null||Math.abs(floor-z)>=.35)continue;
        move(x,y,floor+.01);break;
       }
      }
      h.since=now;
     }
     else{
      const angle=Math.atan2(p.x-q.x,q.y-p.y);
      w.setCharHeading(1,angle*180/Math.PI);g.render().yaw=angle;
      if(g.fireAt(q.x,q.z+(now%1000)/800-.45,-q.y))h.shots++;
     }
    }else if(guardsReady&&h.guards){
     move(2000.269,-1117.084,25.821);h.door=now;pic='door';
    }else if(dealersReady&&i(73)===1){move(2509,-1673,12.4);h.first=now;pic='ganton';}
  }
  if(ready&&!h.gear&&(id===104?phase===4:id===106?game.specificGangWarZones.length:i(39)>1&&m.vehicles.exists(i(39))&&i(40)===100)){
   w.givePedWeapon(1,38,4000);w.setPedCurrentWeapon(1,38);w.addArmourToPed(1,100);h.gear=now;
  }
  if(ready&&id===106&&h.gear&&!h.first&&now-h.gear>2000){move(2038.184,-1143.772,23.455);h.first=now;pic='park';}
  if(ready&&id===107&&h.gear&&!h.first&&now-h.gear>2000){move(2002.815,-1613.084,12.42);h.first=now;pic='idlewood';}
  if(ready&&(id===104?phase===4&&!i(74):id===106?phase===0:phase<2)&&(step||h.first&&now-h.first>2000)){
   h.sweet=m.peds.healthOf(sweetId);
   const p=w.pedPosition(1),people=g.pedestrians().people;
   const distance=(a:any)=>Math.hypot(a.x-p.x,a.z+p.y);
   const foes=people.filter((q:any)=>q.health>0&&!q.follow&&(q.attackWave||(q.gang===0&&(!step||id===107&&(q.turfFoe||q.warFoe||q.retaliate>0))&&distance(q.actor.player.position)<56)));
   foes.sort((a:any,b:any)=>distance(a.actor.player.position)-distance(b.actor.player.position));
   // Sweet follows close to CJ. Wait for a clear shot or take a different target.
   const sweet=w.pedPosition(sweetId);
   const clear=foes.filter((q:any)=>{
    const a=q.actor.player.position,dx=a.x-p.x,dy=-a.z-p.y;
    const t=((sweet.x-p.x)*dx+(sweet.y-p.y)*dy)/(dx*dx+dy*dy);
    return t<=0||t>=1||Math.hypot(p.x+t*dx-sweet.x,p.y+t*dy-sweet.y)>.8;
   });
   const visible=clear.find((q:any)=>{
    const to=q.view?.bonePosition(3);
    if(!to)return false;
    const hit=g.rayBetween({x:p.x,y:p.z+.3,z:-p.y},to);
    return !hit||hit.at>hit.of-1;
   });
   const target=visible??clear[0];
   if(foes.length!==h.remaining){h.remaining=foes.length;h.lastChange=now;}
   if(!target&&!step&&now-Math.max(h.since,h.first,h.second)>6500){
    // Search another street inside the same zone when the nearby patrol has dispersed.
    if(id===104)move(h.turn++%2?2509:2431,-1673,12.4);
    else if(id===106){
     // Glen Park rises to the west. Using the eastern height here puts CJ under the road.
     if(h.turn++%2)move(2038,-1144,23.45);
     else move(1970,-1144,24.82);
    }
    else if(h.second){
     if(h.turn++%2)move(1982,-1582,12.62);
     else move(2042,-1582,11.48);
    }
    else move(h.turn++%2?2002:2064,-1614,12.42);
    h.since=now;
   }else if(!target&&foes.length&&now-h.since>2000){move(p.x+4,p.y+1,p.z-1);h.since=now;}
   // Change the firing angle if the same opponent remains behind scenery.
   if(target&&h.aim!==target.id){h.aim=target.id;h.since=now;}
   // In Idlewood two consecutive fights share Sweet's health. Reposition
   // promptly if a wall blocks the shot, and cover him from local gang members too.
   const blocked=id===107&&!visible;
   if(target&&(now-h.since>(id===107?(blocked?310:700):1500)||now-h.lastChange>(id===107?1500:3500))){
    const a=target.actor.player.position;
    if(step){
     const [dx,dy]=[[-6,-2],[2,-6],[6,2],[-2,6]][h.turn++%4];
     const x=a.x+dx,y=-a.z+dy;
     if(id===107){
      const floor=g.groundAt(x,-y,a.y+2);
      if(floor!=null&&Math.abs(floor-a.y)<.8)move(x,y,floor+.015);
     }else move(x,y,a.y);
    }
    else if(id===107&&h.second){
     const x=Math.max(1815,Math.min(2122,a.x-6)),y=Math.max(-1599,Math.min(-1453,-a.z-2));
     if(h.turn++%2)move(1982,-1582,12.62);
     else move(x,y,a.y);
    }
    else if(id===104)move(h.turn++%2?2509:2482,-1673,12.4);
    else move(p.x+4,p.y-2,p.z-1);
    h.since=now;h.lastChange=now;
   }else if(target){
    const a=target.actor.player.position,b=target.view?.bonePosition(3),x=b?.x??a.x,y=b?.y??a.y+1.35,z=b?.z??a.z;
    const angle=Math.atan2(p.x-x,-z-p.y);
    w.setCharHeading(1,angle*180/Math.PI);g.render().yaw=angle;
    if((!blocked||now-h.since<220)&&g.fireAt(x,y,z))h.shots++;
    if(target.attackWave&&step&&step%2===0){
     const wave=war.zoneToFightOver.infoLabel+'-'+step/2;
     if(!h.waves.includes(wave)){h.waves.push(wave);pic=wave;}
    }
   }
   if(war.state2)h.counterattack=true;
  }
  if(ready&&id===107&&phase===1&&!step&&!h.second){
   // Restock CJ's body armour between fights. Sweet keeps his remaining health.
   w.addArmourToPed(1,100);
   move(1982,-1582,12.62,90);h.second=now;pic='first-capture';
  }
  if(ready&&id===107&&phase===2&&i(54)===1&&!h.home){
   h.sweet=m.peds.healthOf(r.globals.getInt32(131*4,true));move(2507.184,-1672.906,12.382);h.home=now;pic='second-capture';
  }
  return {h,pic,now,phase,step,active,control,health:g.sim.player.health,armour:w.pedArmour(1),pass:game.missionPassedKey,money:game.money,zones:game.specificGangWarZones.length,
   progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),taken:game.stats.get(stats.taken),
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{h,stats,id,name});
 // Street pickups can change CJ's balance before the mission pays out.
 let next=0,beforeReward=initial.money;
 await expect.poll(async()=>{
  const s=await read();h=s.h;
  if(s.passes===initial.passes)beforeReward=s.money;
  if(s.now>next){
   console.log(name,'progress',s.now,s.phase,s.step,{health:s.health,armour:s.armour,sweet:h.sweet,foes:h.remaining,shots:h.shots});
   next=s.now+15000;
  }
  if(s.pic){
   console.log(name,s.now,s.phase,s.step,s.pic);
   if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(s.pic+'.png')});
  }
  return !s.active||s.faults.length>0||s.now>430000;
 },{timeout:460000,intervals:[75]}).toBe(true);
 const finish=await read();
 console.log(name+' result',JSON.stringify(finish));
 if(id===104){
  expect(h.dealers).toBe(6);expect(h.ganton).toBeGreaterThan(h.police);
  expect(h.waves).toEqual(['GAN1-1','GAN1-2','GAN1-3']);
 }else if(id===106){
  expect(h.guards).toBe(8);expect(h.door).toBeGreaterThan(h.first);
  expect(h.waves).toEqual(['GLN1-1','GLN1-2','GLN1-3']);
 }else expect(h.waves).toEqual(['IWD4-1','IWD4-2','IWD4-3','IWD1-1','IWD1-2','IWD1-3']);
 expect(h.sweet).toBeGreaterThan(0);expect(h.counterattack).toBe(false);
 expect(finish).toMatchObject({active:false,control:true,pass:id===104?'MAN_3':id===106?'GROVE_1':'GROVE_2',progress:initial.progress+1,passes:initial.passes+1,
  money:beforeReward+(id===107?10000:0),respect:initial.respect+40,taken:initial.taken+(id===107?2:1),zones:0,faults:[]});
 expect(errors).toEqual([]);
});
