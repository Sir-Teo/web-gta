import {casino,visitFourDragons} from './fourDragons';
import {campaign,checkpoint,loadCountryside,walk} from './countryside';
import {test,finishScenario,recordScenario} from './recordScenario';
import {expect,type Page,type TestInfo} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
const route=process.env.SWEEP_VERIFY_CASINO3,spotted=route==='spotted';
test(`CASINO3 destroys nine machines and returns to the casino after a ${spotted?'detected':'quiet'} entry`,async({page},info)=>{
 test.skip(route!=='quiet'&&!spotted,'Choose the quiet or spotted approach to the factory');
 test.setTimeout(420000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,86,`Direct launch with city access, armour, M4 and combat shotgun. CJ travel and aim assisted. ${route} approach. No changes to guards, machines, mission state or rewards.`);
 const before=await page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
  const initial={progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money};
  game.stats.set(stats.city,3);r.loadAndLaunchMission(86);
  return initial;
 },stats);
 await playFactory(page,info,before,spotted,false);
 expect(errors).toEqual([]);
});

test.describe('the Four Dragons factory contact',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('the quarry save leads to the chip factory with the saved Uzi and an airport pickup',async({page},info)=>{
  const slot=process.env.SWEEP_CHIPS_FROM;
  test.skip(!slot,'Supply the Explosive Situation ranch save');
  test.setTimeout(480000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const before=await loadCountryside(page,slot!);
  expect(before.pass).toBe('CASEEN2');
  // INITIAL 243927 (APK 312044). The quarry save already has an Uzi,
  // and no shotgun. Collect the airport pickup with the normal pickup code.
  const pickup=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const h=r.globals.getInt32(12196,true);
   return {pickup:r.game.pickups.at(h),ammo:r.world.pedWeaponAmmo(1,27),uzi:r.world.pedWeaponAmmo(1,28)};
  });
  console.log('Supply',JSON.stringify(pickup));
  expect(pickup).toMatchObject({pickup:{model:351,type:15,ammo:50,collected:false},ammo:0});
  expect(pickup.uzi).toBeGreaterThan(0);
  await walk(page,pickup.pickup.position);
  await expect.poll(()=>page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.world.pedWeaponAmmo(1,27);
  }),{timeout:18000}).toBe(50);
  await visitFourDragons(page,86,'Quarry save with saved Uzi and airport combat shotgun pickup. Assisted travel, firing positions and aim. Quiet entry, factory combat and casino handoff.');
  await playFactory(page,info,{...before,money:before.cash},false,true);
  await finishScenario(page);
  await checkpoint(page,info,'chips',(await casino(page)).ranch);
  expect(await campaign(page)).toMatchObject({pass:'CASINO3',progress:before.progress+1,passes:before.passes+1,respect:before.respect+20,cash:before.cash+10000});
  expect(await casino(page)).toMatchObject({stage:3,marker:44,threads:[1,1]});
  expect(errors).toEqual([]);
 });
});

async function playFactory(page:Page,info:TestInfo,before:{progress:number;passes:number;respect:number;money:number},spotted:boolean,connected:boolean){
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CASINO3'));
 const h={arrived:0,approach:0,alarm:false,warning:false,entry:0,alertAtEntry:-1,targets:0,
  enemy:0,since:0,ignore:[] as number[],shot:0,at:-1,setup:0,angle:0,partial:0,ammo:0,used:0,
  count:0,broken:0,home:0,handoff:false,closed:false};
 const read=()=>page.evaluate(({stats,h,spotted,connected})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,game=r.game;
  const active=r.active.some(({thread}:any)=>thread.name==='CASINO3'),now=g.gameTimeMs(),state=g.state();
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const phase=i(55),step=i(53),alarm=i(149),count=i(117),cue=game.messages.briefs[0]?.key;
  const ready=active&&m.playerControl&&!state.terrainHold&&state.fadeAlpha===0;
  let pic='';
  const move=(x:number,y:number,z:number,angle:number)=>{
   w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,angle);g.render().yaw=angle*Math.PI/180;
  };
  if(ready&&phase===0&&step===5&&!h.arrived){
   move(1015,2078,9.82,270);h.arrived=now;
   if(!connected){w.givePedWeapon(1,31,460);w.givePedWeapon(1,27,120);w.addArmourToPed(1,100);w.setPedCurrentWeapon(1,31);}
   h.ammo=w.pedWeaponAmmo(1,27);
  }
  // Enter the lookouts' angled area from the north, or stay south of it.
  // Neither route fires until the script has finished the entrance scene.
  if(ready&&phase===0&&step===10&&h.arrived&&!h.approach&&now-h.arrived>3100){
   if(spotted)move(1041,2104,9.82,270);else move(1047.5,2087.4,9.82,270);
   h.approach=now;pic='approach';
  }
  if(active&&phase===0&&alarm===1&&!m.playerControl&&!h.alarm){h.alarm=true;pic='alarm';}
  if(active&&cue==='CA3_8')h.warning=true;
  if(ready&&phase===0&&step===10&&h.approach&&!h.entry&&now-h.approach>1300&&(!spotted||alarm===99)){
   h.alertAtEntry=alarm;h.entry=now;move(1053.2,2087.4,9.82,270);pic='entrance';
  }
  if(active&&(phase===4||phase===9)&&!h.home){
   const parts=Array.from({length:9},(_,k)=>game.objects.at(i(257+k)));
   h.count=count;
   h.targets=Math.max(h.targets,parts.filter(q=>q.model==='CJ_CHIP_MAKER_BITS'&&q.targetable&&q.health===1000).length);
   h.broken=parts.filter((q,k)=>i(275+k)===1&&q.broken&&!q.targetable).length;
   if(count===0&&parts[0].lastWeaponDamage===(connected?28:31)&&parts[0].health>0&&parts[0].health<1000)h.partial=parts[0].health;
   if(ready&&phase===4){
    const p=w.pedPosition(1);
    const shoot=(type:number,q:typeof p)=>{
     if(w.pedActiveWeapon(1)?.type!==type){w.setPedCurrentWeapon(1,type);return;}
     if(now-h.shot>(type===27?480:80)&&g.fireAt(q.x,q.z+.25,-q.y))h.shot=now;
    };
    // Engage nearby guards on this floor. Stop aiming at an occluded guard.
    const enemies=[];
    for(const n of [71,72,74,75,80,81,82,83,87,88,89,172,173,174,178,180,181]){
     const id=i(n);
     if(id<=1||h.ignore.includes(n)||!m.peds.exists(id)||m.peds.healthOf(id)<=0||w.pedVehicle(id))continue;
     const q=w.pedPosition(id),distance=Math.hypot(q.x-p.x,q.y-p.y);
     if(distance<21&&Math.abs(q.z-p.z)<2)enemies.push({n,q,distance});
    }
    const enemy=enemies.sort((a,b)=>a.distance-b.distance)[0];
    const k=parts.findIndex((_,j)=>!i(275+j));
    if(enemy){
     if(h.enemy!==enemy.n){h.enemy=enemy.n;h.since=now;}
     if(now-h.since>2200)h.ignore.push(enemy.n);else shoot(connected?28:31,enemy.q);
    }else if(k>=0){
     const q=parts[k].position;
     if(h.at!==k){h.at=k;h.angle=k>=3&&k<=5?1:0;h.setup=0;}
     if(!h.setup||now-h.setup>4300){
      const [dx,dy]=[[0,-6],[-6,0],[6,0],[0,6]][h.angle++%4];
      move(q.x+dx,q.y+dy,q.z-.9,Math.atan2(dx,-dy)*180/Math.PI);
      h.setup=now;if(k===0||k===8)pic='machine'+k;
     }else if(now-h.setup>350)shoot(k===0?(connected?28:spotted?31:27):27,q);
    }
   }
   if(ready&&phase===9){
    h.used=h.ammo-w.pedWeaponAmmo(1,27);h.home=now;pic='return';
    move(1918.59,958.339,9.82,0);
   }
  }
  if(active&&h.home&&phase>=17&&phase<=37&&!m.playerControl){
   const door=r.globals.getInt32(2658*4,true),height=game.objects.at(door).position.z;
   if(!h.handoff&&height>15&&i(69)>1&&[67,68].every(n=>m.peds.exists(i(n))&&w.pedVehicle(i(n))===i(69))){
    h.handoff=true;pic='handoff';
   }
   if(h.handoff&&phase>=36&&height<11.5)h.closed=true;
  }
  return {hp:g.sim.player.health,ammo:w.pedWeaponAmmo(1,27),h,active,now,step,phase,cue,alarm,pic,control:m.playerControl,pass:game.missionPassedKey,
   progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),
   money:game.money,wanted:game.wanted.level,faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{stats,h,spotted,connected});
 await expect.poll(async()=>{
  const s=await read();Object.assign(h,s.h);
  if(s.pic){
   console.log('CASINO3',s.now,s.pic,s.cue,s.alarm,h.count);
   if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(s.pic+'.png')});
  }
  return !s.active||s.faults.length>0||(h.approach>0&&!h.entry&&s.now-h.approach>20000);
 },{timeout:connected?405000:340000,intervals:[connected?44:75]}).toBe(true);
 const finish=await read();
 console.log('CASINO3 result',JSON.stringify(finish));
 expect(h).toMatchObject({alarm:spotted,warning:spotted,alertAtEntry:spotted?99:0,targets:9,count:9,broken:9,handoff:true,closed:true});
 expect(h.home).toBeGreaterThan(h.entry);
 if(spotted||connected)expect(h.partial).toBeGreaterThan(0);
 expect(h.used).toBeGreaterThanOrEqual(spotted||connected?8:9);
 expect(finish).toMatchObject({active:false,control:true,pass:'CASINO3',progress:before.progress+1,passes:before.passes+1,
  respect:before.respect+20,money:before.money+10000,wanted:0,faults:[]});
}
