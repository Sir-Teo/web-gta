import {startRobbery,saveFirstChoice} from './catalinaCampaign';
import {test,recordScenario} from './recordScenario';
import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
async function launchTanker(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,43,'City access supplied. Assisted approach and alignment, long drive staged near the depot. Keyboard boarding, reversing to hitch, departure and final approach.');
 return page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const start={jobs:r.globals.getInt32(64*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),money:r.game.money};
  r.game.stats.set(stats.city,1);r.loadAndLaunchMission(43);
  return start;
 },stats);
}

const campaign=process.env.SWEEP_VERIFY_CAT3==='campaign';
if(campaign)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('CAT3 backs onto the tanker, delivers it with Catalina and opens the trucking jobs',async({page},info)=>{
 test.skip(!campaign&&process.env.SWEEP_VERIFY_CAT3!=='full','Plays the tanker pickup, pursuit and depot scenes');
 test.setTimeout(campaign?950000:320000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const before=campaign?await startRobbery(page,info,43):await launchTanker(page);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CAT3'));
 const read=()=>page.evaluate(stats=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
  const i=(n:number)=>r.missionLocals.getInt32(4*n,true),a=(n:number)=>r.globals.getInt32(4*n,true);
  const cab=i(327),tank=i(334),cat=a(147);
  const c=m.vehicles.exists(cab)&&m.vehicles.entity(cab),b=m.vehicles.exists(tank)&&m.vehicles.entity(tank);
  const hitch=c&&b&&b.towHitchPos(true,c),bar=c&&b&&c.towBarPos(true,b);
  return {now:g.gameTimeMs(),active:r.active.some(({thread}:any)=>thread.name==='CAT3'),step:i(35),scene:i(37),
   control:m.playerControl,ready:m.playerControl&&!state.terrainHold&&state.fadeAlpha===0,cue:r.game.messages.briefs[0]?.key,
   cab,tank,tractor:c?.modelId,trailer:b?.modelId,truck:c&&w.vehiclePosition(cab),cargo:b&&w.vehiclePosition(tank),
   linked:!!(b&&c&&w.trailerIsAttachedToCab(tank,cab)),gap:hitch&&bar?Math.hypot(hitch.x-bar.x,hitch.y-bar.y,hitch.z-bar.z):null,
   ride:w.pedVehicle(1),passenger:m.peds.exists(cat)?w.pedVehicle(cat):null,catHealth:m.peds.exists(cat)?m.peds.healthOf(cat):null,
   money:r.game.money,jobs:a(64),trucks:r.active.some(({thread}:any)=>thread.name==='TRUCKS'),help:a(716),wanted:r.game.wanted.level,pass:r.game.missionPassedKey,
   progress:r.game.stats.get(stats.progress),passes:r.game.stats.get(stats.passes),hp:g.sim.player.health,
   errors:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },stats);
 const startMs=(await read()).now;
 let stage=0,boarded=false,aligned=0,departure=0,yard=0,key='',last='',finish;
 const checks={entered:false,linked:false,pulled:false,approach:false,delivered:false,departure:false};
 try{
  await expect.poll(async()=>{
   const s=await read();
   const both=s.ride===s.cab&&s.passenger===s.cab&&s.catHealth>0;
   let press='';
   if(s.active&&s.ready&&s.step===1&&s.truck&&!s.ride){
    if(!stage){
     await page.evaluate(({x,y})=>{
      const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
      w.setPedCoordinates(1,x+2.3,y-.65,15.45);w.setCharHeading(1,90);g.render().yaw=Math.PI/2;
     },s.truck);
     stage=s.now;
    }else if(!boarded&&s.now-stage>700){
     await page.keyboard.press('KeyF',{delay:125});boarded=true;
    }
   }
   if(s.ready&&s.step===2&&both&&!aligned){
    checks.entered=s.tractor===514&&s.trailer===584&&!s.linked;
    await page.evaluate(({cab,tank,truck,cargo})=>{
     const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
     // Line up four metres clear of the hitch. Only the reverse input can make contact.
     w.requestCollision(-44,-1133);
     const deg=w.vehicleHeading(tank),a=deg*Math.PI/180;
     w.setVehicleForwardSpeed(cab,0);w.setVehicleHeading(cab,deg);
     w.setCarCoordinatesNoOffset(cab,cargo.x-14.25*Math.sin(a),cargo.y+14.25*Math.cos(a),truck.z);
     g.render().yaw=a;
    },s);
    aligned=s.now;
   }
   if(s.ready&&s.step===2&&both&&aligned&&s.now-aligned>900&&s.now-aligned<6800&&!s.linked)press='KeyS';
   if(s.step===3&&both&&s.linked&&s.gap!==null&&s.gap<.15)checks.linked=true;
   if(s.ready&&s.step===4&&both&&s.linked){
    if(!departure)departure=s.now;
    if(!yard&&s.now-departure>450){
     checks.pulled=s.cargo.y<-583.9&&s.truck.y<-594.2&&s.gap!==null&&s.gap<.3;
     // Move both halves together. Script placements level each body, so allow for the base heights.
     await page.evaluate(({cab,tank})=>{
      const w=(window as any).__game.missionForProfiling().runtime.world;
      w.setVehicleHeading(tank,244);w.setVehicleHeading(cab,244);
      w.setVehicleForwardSpeed(tank,0);w.setVehicleForwardSpeed(cab,0);
      w.setCarCoordinatesNoOffset(tank,-61.50,-1133.16,2.38);
      w.setCarCoordinatesNoOffset(cab,-52.20,-1137.70,1.78);
      (window as any).__game.render().yaw=244*Math.PI/180;
     },s);
     yard=s.now;
    }
    if(!yard||s.now-yard>1100&&s.now-yard<5000)press='KeyW';
    if(yard&&s.truck.x<-49)checks.approach=true;
   }
   if(key!==press){if(key)await page.keyboard.up(key);key=press;if(key)await page.keyboard.down(key);}
   if(s.step===5&&s.active&&!s.control){
    checks.delivered||=s.catHealth>0&&!s.ride&&!s.passenger;
    checks.departure||=s.scene===11;
   }
   const label=[s.step,s.scene,s.control,s.linked,s.active,key].join('/');
   if(label!==last){last=label;console.log('TANKER',JSON.stringify({s,checks,key}));}
   if(!s.active||s.errors.length||s.hp<=0||s.now-startMs>175000){finish=s;return true;}
   return false;
  },{timeout:280000,intervals:[100]}).toBe(true);
 }finally{if(key)await page.keyboard.up(key);}
 expect(checks).toEqual({entered:true,linked:true,pulled:true,approach:true,delivered:true,departure:true});
 expect(finish).toMatchObject({active:false,control:true,pass:'CAT_3',jobs:before.jobs+1,trucks:true,help:1,errors:[],
  wanted:0,money:before.money+5000,progress:before.progress+1,passes:before.passes+1});
 if(campaign)await saveFirstChoice(page,info,43);
 expect(errors).toEqual([]);
});
