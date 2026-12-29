import {startRobbery,saveFirstChoice,startCabinJob,saveCabinJob} from './catalinaCampaign';
import {expect,type Page} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const stats={pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
async function launch(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,41,'direct launch, assisted player quad positioning on nearby ground, pickups and return trip, Catalina fires under mission AI');
 return page.evaluate(({pass,progress})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const state={passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),robbery:r.globals.getInt32(1520*4,true)};
  r.loadAndLaunchMission(41);return state;
 },stats);
}

const cabin=process.env.SWEEP_CABIN_FROM;
const campaign=!!cabin||process.env.SWEEP_VERIFY_CAT1==='campaign';
if(campaign)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('CAT1 recovers the three couriers’ cases and brings Catalina home',async({page},info)=>{
 test.skip(!campaign&&process.env.SWEEP_VERIFY_CAT1!=='1','Local Liquor Store, quad chase and return trip');
 test.setTimeout(campaign?980000:510000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const fromCabin=cabin?await startCabinJob(page,cabin,41,info):undefined;
 const before=fromCabin??(campaign?await startRobbery(page,info,41):await launch(page));
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CAT1'));
 const captured=new Set<string>(),counts=new Set<number>(),targets=new Set<number>();
 let last='',next=0,finish:any,cashAtReturn:number|undefined;
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const t=r.active.find(({thread}:any)=>thread.name==='CAT1')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.globals.getFloat32(n*4,true);
   const state=g.state();
   if(state.subsystemFaults.length)throw Error(JSON.stringify(state.subsystemFaults));
   const now=g.gameTimeMs(),hold=state.terrainHold,cat=a(147),v=w.pedVehicle(1),p=w.pedPosition(1),n=a(6987);
   const hp=(h:number)=>h>0&&m.peds.exists(h)?m.peds.healthOf(h):undefined;
   const ready=(h:number)=>h>0&&m.vehicles.entity(h)&&!w.vehicleIsDeadForScript(h);
   const near=(x:number,y:number,z:number,d:number)=>Math.hypot(p.x-x,p.y-y,p.z-z)<d;
   const rider=cat>0&&m.peds.entity(cat),d=rider?.driveBy;
   const couriers=[72,73,74].map(k=>({h:i(k),hp:hp(i(k)),car:i(k+7),drop:i(k+49),bag:i(k+23)}));
   const home={x:f(506),y:f(512),z:f(518)};
   let action='',q,bag;
   if(t&&n===1&&v)g.chaseRide=v;
   const ride=g.chaseRide&&m.vehicles.entity(g.chaseRide);
   if(t&&ride&&!v&&n>=1&&m.playerControl&&!hold&&(n<4||!near(home.x,home.y,home.z,5))){
    g.onFootSince??=now;
    if(now-g.onFootSince>2500)action='unseated';
   }else g.onFootSince=undefined;
   if(t&&n>=1&&m.playerControl&&!hold&&g.sim.player.health>0&&now>=(g.quadNext??0)&&ready(v)){
    const move=(x:number,y:number,z:number,angle:number,speed:number)=>{
     w.setCarCoordinatesNoOffset(v,x,y,z);w.setVehicleHeading(v,angle);w.setVehicleForwardSpeed(v,speed);
    };
    const target=couriers.find(c=>c.hp>0&&ready(c.car));
    const pickup=couriers.find(c=>c.drop===1&&c.bag>0&&r.game.pickups.exists(c.bag));
    if(n===4&&home.x&&!near(home.x,home.y,home.z,2)){
     move(home.x,home.y,home.z+.5,0,0);action='home';
    }else if(pickup&&!target){
     // SET_CAR_COORDINATES_NO_OFFSET immediately snaps to the road,
     // sometimes inside the abandoned quad. Place the seated character
     // above the case within CAT1's 1 x 1 x 2 collection bounds instead.
     bag=r.game.pickups.at(pickup.bag).position;
     w.setPedCoordinates(1,bag.x,bag.y,bag.z+1.55-ride.scriptBaseOffset);
     w.setVehicleHeading(v,0);action='case';
    }else if(target){
     q=w.vehiclePosition(target.car);
     const angle=w.vehicleHeading(target.car),a=angle*Math.PI/180;
     // Match the ground in CJ's lane. The couriers travel beside banks
     // and ditches. Their altitude five metres away can put CJ underground.
     const speed=w.vehicleSpeed(target.car),dx=Math.cos(a),dy=Math.sin(a);
     for(const [side,behind] of [[-5,2],[5,2],[0,7]]){
      const x=q.x+side*dx+behind*dy,y=q.y+side*dy-behind*dx;
      const z=g.groundAt(x,-y,q.z+3),ahead=g.groundAt(x-speed*.4*dy,-y-speed*.4*dx,q.z+3);
      if(z===null||ahead===null||Math.abs(z-q.z)>1.8||Math.abs(ahead-z)>1.4)continue;
      // A lane on level ground may still contain a fence, a courier
      // or a wreck. Sweep the riding space before placing CJ at speed.
      const R=g.RAPIER,travel=Math.max(1,speed*.4);
      const obstacle=g.sim.world.castShape(
       {x,y:z+1,z:-y},{x:0,y:0,z:0,w:1},{x:-dy*travel,y:ahead-z,z:-dx*travel},
       new R.Capsule(.24,.62),.02,1,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,g.sim.playerCollider,ride.body);
      if(obstacle)continue;
      g.lastApproach={x,y,ground:z,courierZ:q.z,ahead,side,behind,speed};
      move(x,y,z+.8,angle,speed);action='pursue';break;
     }
    }
    if(action)g.quadNext=now+(action==='case'?120:400);
   }
   const msg=r.game.messages;
   const dismount=action==='unseated'?{last:g.lastApproach,vehicle:ride.body.translation(),rotation:ride.body.rotation(),collisionAge:ride.collisionAge}:undefined;
   return {dismount,body:ride&&{p:ride.body.translation(),active:ride.body.isEnabled(),occupied:ride.occupied},active:!!t,ip:t&&t.ip-t.base,ms:now,phase:i(34),stage:i(35),control:m.playerControl,hold,n,v,p,hp:g.sim.player.health,cat:hp(cat),seat:rider?.seat,shots:d?.shots,target:d?.target?.handle,weapon:g.weapons().inventory.selected,car:ready(v)?w.vehicleHealth(v):undefined,grounded:ready(v)&&w.vehicleIsOnAllWheels(v),couriers,action,q,bag,home,
    cues:[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean),pass:r.game.missionPassedKey,
    passes:r.game.stats.get(stats.pass),money:r.game.money,progress:r.game.stats.get(stats.progress),story:a(1520),flag:a(714),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  if(s.dismount){
   console.log('Dismount',JSON.stringify(s.dismount));
   throw Error('CJ left the quad during the assisted chase');
  }
  if(s.n===4&&s.pass!=='CAT_1')cashAtReturn=s.money;
  counts.add(s.n);
  if(s.shots&&s.target&&s.couriers.some(c=>c.h===s.target))targets.add(s.target);
  const key=[s.phase,s.stage,s.control,s.n,s.v,s.hp,s.cat,s.cues,...s.couriers.map(c=>c.hp)].join('-');
  if(last!==key||Date.now()>next||!s.active){console.log('QUAD',JSON.stringify(s));next=Date.now()+3000;last=key;}
  const shot=s.n===4?'return':s.action==='case'?'case':s.shots?'fire':s.n===1?'chase':'';
  if(shot&&!captured.has(shot)){captured.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||s.hp<=0||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:405000,intervals:[80]}).toBe(true);
 expect(errors).toEqual([]);
 expect(finish).toMatchObject({active:false,control:true,failed:[],skipped:[],pass:'CAT_1',flag:1,n:4,
  passes:before.passes+1,progress:before.progress+1,story:before.robbery+1});
 expect(cashAtReturn).toBeDefined();
 expect(finish.money).toBe(cashAtReturn!+1000);
 expect(targets.size).toBe(3);
 expect([...counts].filter(n=>n>0)).toEqual([1,2,3,4]);
 await page.waitForFunction(()=>(window as any).__game.state().fadeAlpha<.05);
 await page.screenshot({path:info.outputPath('passed.png')});
 if(fromCabin)await saveCabinJob(page,info,41,fromCabin);
 else if(campaign)await saveFirstChoice(page,info,41);
});
