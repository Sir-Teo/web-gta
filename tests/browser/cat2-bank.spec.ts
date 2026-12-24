import {startCabinJob,saveCabinJob} from './catalinaCampaign';
import {startBankFromBadlands,saveBankResult} from './bankCampaign';
import {test,recordScenario} from './recordScenario';
import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const cabin=process.env.SWEEP_CABIN_FROM;
const campaign=!!cabin||process.env.SWEEP_BADLANDS==='1';
if(campaign)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
const complete=campaign||process.env.SWEEP_VERIFY_CAT2_END==='1';
const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};

async function launchBank(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await recordScenario(page,42,'city unlocked, aim assisted at guard and ATMs, travel staged at each ATM and cash pickup'+(complete?', assisted aim and travel through alley and motorcycle chase, remount on falls and staged return to cabin':', through bank collection only'));
 const start=await page.evaluate(({city,passes,progress})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const before={passes:r.game.stats.get(passes),progress:r.game.stats.get(progress),money:r.game.money};
  r.game.stats.set(city,1);r.loadAndLaunchMission(42);
  return before;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CAT2'));
 return start;
}

test(cabin?'Small Town Bank keeps the earlier jobs and saves at the cabin':campaign?'Badlands leads to Small Town Bank and keeps the reward at Angel Pine':complete?'CAT2 rescues Catalina, returns to the cabin and registers the bank robbery':'CAT2 breaks the three ATMs with the mission shotgun and collects each cash pickup',async({page},info)=>{
 test.skip(!complete&&process.env.SWEEP_VERIFY_CAT2_BANK!=='1','Includes the bank robbery intro and police response');
 test.setTimeout(campaign?1100000:complete?740000:340000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const fromCabin=cabin?await startCabinJob(page,cabin,42,info):undefined;
 const start=fromCabin??(campaign?await startBankFromBadlands(page,info):await launchBank(page));
 let guardDown=false,initial=0,remaining=0,last='';
 const broken=new Set<number>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const bank=l(41),guard=l(66),flags=[l(97),l(98),l(99)],shells=g.weapons().inventory.ammo.get(25);
   const active=r.active.some(({thread}:any)=>thread.name==='CAT2'),control=active&&m.playerControl;
   const hp=bank>=11&&bank<=13&&m.peds.exists(guard)?m.peds.healthOf(guard):undefined;
   const ammo=shells?shells.clip+shells.reserve:0;
   if(control&&bank===11&&hp>0){
    const p=w.pedPosition(guard);
    g.fireAt(p.x,p.z+.43,-p.y);
   }
   // CAT2 uses a hidden KMB_ATM3 collider behind each visible ATM. Leave the object swap,
   // cash creation, pickup detection and transition to the alley entirely to the script.
   if(control&&bank===27){
    const i=flags.findIndex(state=>state!==3),player=w.pedPosition(1);
    if(i>=0&&flags[i]===2){
     const pick=r.game.pickups.at(l(117+i))?.position;
     if(pick&&Math.hypot(pick.x-player.x,pick.y-player.y)>.4)w.setPedCoordinates(1,pick.x,pick.y,pick.z);
    }else if(i>=0){
     // Approach the third machine from the right to leave Catalina room.
     const p=r.game.objects.at(l(76+i)).position,x=p.x+(i===2?1.4:0),y=p.y+(i===2?-3.4:3.4);
     if(Math.hypot(player.x-x,player.y-y)>.5)w.setPedCoordinates(1,x,y,25.75);
     else if(g.sim.player.grounded)g.fireAt(p.x,p.z+.12,-p.y);
    }
   }
   return {active,control,bank,hp,ammo,flags,skipped:m.snapshot().skipped,failed:m.snapshot().gaveUp};
  });
  if(!s.active||s.failed.length||s.skipped.length||errors.length)throw Error(JSON.stringify({s,errors}));
  if(s.bank===11&&s.control&&!initial)initial=s.ammo;
  if(s.hp===0)guardDown=true;
  if(s.bank>=27&&s.control){
   const key=s.flags.join('');
   if(last!==key){
    console.log('CAT2',s.bank,key,'shells',s.ammo);
    if(s.flags.includes(2)||!last)await page.screenshot({path:info.outputPath('bank-'+key+'.png')});
    last=key;
   }
   s.flags.forEach((state,i)=>{if(state===2||state===3)broken.add(i);});
   remaining=s.ammo;
   if(!remaining)throw Error('Mission shotgun empty at '+key);
  }
  return s.bank>=28&&s.control&&s.flags.every(flag=>flag===3);
 },{timeout:180000,intervals:[150]}).toBe(true);
 expect(guardDown).toBe(true);expect(broken.size).toBe(3);
 expect(initial).toBe(48);expect(remaining).toBeLessThan(initial);
 expect(errors).toEqual([]);

 if(!complete)return;
 // Assist CJ only. Catalina has to break the window, complete the node route, take
 // the bike, stop at the roadblock and join the group under the original script.
 const shots:Record<number,number>={};
 let checkpoint='';
 await expect.poll(async()=>{
  const s=await page.evaluate(attempts=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const cat=r.globals.getInt32(147*4,true),bank=l(41),cp=w.pedPosition(cat),p=w.pedPosition(1);
   let shot:number|undefined;
   if(m.playerControl&&bank===29&&l(169)>=3){
    // Give the officer Catalina is engaging priority, then try a different angle
    // or another visible opponent if the first shot was obstructed.
    const cops=[];
    for(let i=0;i<9;i++){
     const h=l(298+i);
     if(!m.peds.exists(h)||m.peds.healthOf(h)<=0)continue;
     const u=w.pedPosition(h),d=Math.hypot(u.x-cp.x,u.y-cp.y),hits=attempts[h]??0;
     if(d<24)cops.push({h,hits,d,x:u.x,y:u.y,z:u.z,priority:d+6*hits-(i===l(346)?8:0)});
    }
    const q=cops.sort((a,b)=>a.priority-b.priority)[0];
    if(q){
     const d=Math.max(.01,q.d),dx=(q.x-cp.x)/d,dy=(q.y-cp.y)/d;
     const side=q.hits%2===0?1:-1,x=q.x-dx*2.8+dy*1.8*side,y=q.y-dy*2.8-dx*1.8*side;
     if(Math.hypot(x-p.x,y-p.y)>1.25)w.setPedCoordinates(1,x,y,25.5);
     else if(g.sim.player.grounded){
      const u=q.x-p.x,v=q.y-p.y,t=Math.max(0,Math.min(1,(u*(cp.x-p.x)+v*(cp.y-p.y))/(u*u+v*v)));
      const clear=Math.hypot(p.x+t*u-cp.x,p.y+t*v-cp.y)>.75;
      if(clear&&g.fireAt(q.x,q.z+[-.28,.38,-.5,.05][q.hits%4],-q.y))shot=q.h;
     }
    }else if(Math.hypot(cp.x-p.x,cp.y-p.y)>3.3)w.setPedCoordinates(1,cp.x,cp.y-1.5,25.5);
   }
   if(m.playerControl&&bank===31&&p.y<62.5)w.setPedCoordinates(1,2316,66,25.5);
   if(m.playerControl&&(bank===35||bank===36)){
    for(const officer of [l(89),l(87)]){
     if(!m.peds.exists(officer)||m.peds.healthOf(officer)<=0)continue;
     const q=w.pedPosition(officer);
     if(Math.hypot(q.x-p.x,q.y-p.y)>5)w.setPedCoordinates(1,q.x-3,q.y,25.6);
     else if(g.sim.player.grounded)g.fireAt(q.x,q.z+.37,-q.y);
     break;
    }
   }
   return {bank,shot,leg:l(344),control:m.playerControl,hp:g.sim.player.health,catalina:m.peds.healthOf(cat),
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },shots);
  if(s.shot!==undefined)shots[s.shot]=(shots[s.shot]??0)+1;
  if(s.hp<=0||s.catalina<=0||s.failed.length||s.skipped.length||errors.length)throw Error(JSON.stringify({s,errors}));
  const key=s.bank+'-'+s.leg;
  if(checkpoint!==key&&s.control){
   checkpoint=key;console.log('CAT2 alley',key);
   if(s.leg===4||s.bank===36)await page.screenshot({path:info.outputPath('alley-'+key+'.png')});
  }
  return s.bank>=39;
 },{timeout:220000,intervals:[120]}).toBe(true);

 let boarded=false,rescued=false,remounts=0;
 await expect.poll(async()=>{
  const s=await page.evaluate(({passes,progress})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const active=r.active.some(({thread}:any)=>thread.name==='CAT2'),cat=r.globals.getInt32(147*4,true);
   const leg=l(126),bike=l(88),other=l(86),v=w.pedVehicle(1),p=w.pedPosition(1),cv=m.peds.exists(cat)?w.pedVehicle(cat):undefined;
   let remount=false;
   if(active&&!g.state().terrainHold&&m.playerControl&&l(56)<9&&l(41)>=41&&leg>=1&&leg<=5){
    // Staged travel follows the moving recording with space for the two pursuit
    // bikes. If CJ falls, return him to his own motorcycle once he is grounded.
    if(!v&&g.sim.player.health>0&&g.sim.player.grounded&&m.vehicles.exists(bike)&&m.vehicles.entity(bike)){
     w.setCarCoordinatesNoOffset(bike,p.x,p.y,p.z+.3);w.setVehicleForwardSpeed(bike,0);
     w.warpPedIntoCar(1,bike);remount=true;
    }else if(leg===1&&v===bike&&m.vehicles.exists(other)&&m.vehicles.entity(other)){
     const pos=w.vehiclePosition(other),f=w.vehicleMatrix(other).forward,motion=m.vehicles.entity(other).car.body.linvel();
     const cops=[l(146),l(147)].filter(h=>m.vehicles.exists(h)).map(h=>w.vehiclePosition(h));
     const points=[4.5,8,12].flatMap(back=>[1.7,-1.7,0].map(side=>({x:pos.x-back*f.x+side*f.y,y:pos.y-back*f.y-side*f.x})));
     const {x,y}=points.find(q=>cops.every(c=>Math.hypot(q.x-c.x,q.y-c.y)>4))??points[6];
     if(Math.hypot(p.x-x,p.y-y)>1.8||Math.abs(p.z-pos.z)>4||cops.some(c=>Math.hypot(p.x-c.x,p.y-c.y)<3.5)){
      w.setCarCoordinatesNoOffset(bike,x,y,pos.z+.1);w.setVehicleHeading(bike,w.vehicleHeading(other));
      w.setVehicleForwardSpeed(bike,Math.hypot(motion.x,motion.z));
     }
    }else if(leg>=2&&v===bike&&cv!==bike&&Math.hypot(p.x-1286.969,p.y-247.197)>4){
     w.setCarCoordinatesNoOffset(bike,1286,244.8,19);w.setVehicleForwardSpeed(bike,0);
    }else if(leg===5&&v===bike&&cv===bike&&Math.hypot(p.x-863.67,p.y+30.85)>4){
     w.setCarCoordinatesNoOffset(bike,863.67,-30.85,62.7);w.setVehicleForwardSpeed(bike,0);
    }
   }
   return {active,leg,remount,boarded:leg===1&&v===bike&&cv===other,rescued:leg===5&&v===bike&&cv===bike,
    control:m.playerControl,pass:r.game.missionPassedKey,passes:r.game.stats.get(passes),progress:r.game.stats.get(progress),
    robbery:r.game.stats.get(315),money:r.game.money,failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  if(!s.active&&s.pass!=='CAT_2'||s.failed.length||s.skipped.length||errors.length)throw Error(JSON.stringify({s,errors}));
  if(s.remount)remounts++;
  if(!boarded&&s.boarded){boarded=true;await page.screenshot({path:info.outputPath('motorcycles.png')});}
  if(!rescued&&s.rescued){rescued=true;await page.screenshot({path:info.outputPath('rescue.png')});}
  if(s.active||!s.control)return false;
  console.log('CAT2 finish',JSON.stringify({s,remounts}));
  expect(s).toMatchObject({pass:'CAT_2',passes:start.passes+1,progress:start.progress+1,robbery:1});
  expect(s.money).toBeGreaterThanOrEqual(start.money+10000);
  return true;
 },{timeout:200000,intervals:[120]}).toBe(true);
 expect(boarded).toBe(true);expect(rescued).toBe(true);expect(errors).toEqual([]);
 await page.screenshot({path:info.outputPath('returned.png')});
 if(fromCabin)await saveCabinJob(page,info,42,fromCabin);
 else if(campaign)await saveBankResult(page,info);
});
