import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

test('TWAR7 follows Freddy with OG Loc, reaches the ambush and delivers Loc to Burger Shot',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_TWAR7!=='1','Full OG Loc mission including both scenes and all chase segments');
 test.setTimeout(790000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await recordScenario(page,27,'direct mission launch, staged travel to pickup and house, staged pursuit following Freddy and steering around recorded traffic on the ramp, assisted remounts and aim, staged replacement car and trip to Burger Shot');
 const stats={passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const start=await page.evaluate(({passes,progress,respect})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const before={passes:r.game.stats.get(passes),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),smoke:r.globals.getInt32(454*4,true)};
  r.loadAndLaunchMission(27);
  return before;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='TWAR7'));
 let last='',delivered=false,nextBoardingLog=0,lastBikeHealth:number|undefined;
 const legs=new Set<number>();
 let finish:any;
 await expect.poll(async()=>{
  const s=await page.evaluate(({passes,progress,respect})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,l=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true);
   const t=r.active.find(({thread}:any)=>thread.name==='TWAR7')?.thread,stage=l(67),phase=l(68),p=w.pedPosition(1),v=w.pedVehicle(1);
   const actors=[a(130),a(131),a(134),l(34)],loc=actors[2],target=actors[3],car=l(37),bike=l(36),other=l(35);
   const current=actors.map(h=>h&&m.peds.exists(h)?w.pedVehicle(h):undefined);
   const health=actors.map(h=>h&&m.peds.exists(h)?m.peds.healthOf(h):undefined);
   const at=(h:number)=>h&&m.peds.exists(h)?w.pedPosition(h):undefined,cp=at(loc),q=at(target);
   const valid=(h:number)=>h&&m.vehicles.exists(h)&&m.vehicles.entity(h);
   const d=(u:any)=>u?Math.hypot(p.x-u.x,p.y-u.y):0;
   const place=(h:number,x:number,y:number,z:number)=>{
    w.setCarCoordinatesNoOffset(h,x,y,z);w.setVehicleForwardSpeed(h,0);
   };
   let action='';
   if(t&&m.playerControl&&!g.state().terrainHold&&g.sim.player.health>0){
    if(stage===1&&valid(car)&&(phase===0||phase===2)){
     if(!v){w.warpPedIntoCar(1,car);action='enter';}
     else if(v===car&&current[0]===car&&current[1]===car&&(phase===0||current[2]===car)){
      const [x,y,z]=phase===0?[1532.8,-1672.9,13.4]:[2454.4,-1284.5,23.8];
      if(Math.hypot(x-p.x,y-p.y)>2){place(car,x,y,z);action='drive';}
     }
    }
    if(stage===3&&phase===0&&!v&&Math.hypot(p.x-2468.8,p.y+1278.2)>.7){
     w.setPedCoordinates(1,2468.8,-1278.2,29.1);action='door';
    }
    if(stage>=4&&stage<14&&valid(bike)&&valid(other)){
     const pos=w.vehiclePosition(other),motion=m.vehicles.entity(other).car.body.linvel();
     const speed=Math.hypot(motion.x,motion.z);
     const frame=w.vehicleMatrix(other);
     const trail:{x:number;y:number;z:number;heading:number;speed:number;right:{x:number;y:number}}[]=g.pursuitTrail??=[];
     const previous=trail.at(-1);
     if(!previous||Math.hypot(pos.x-previous.x,pos.y-previous.y)>1){
      trail.push({...pos,heading:w.vehicleHeading(other),speed,right:frame.right});
      if(trail.length>36)trail.shift();
     }
     if(!v&&g.sim.player.grounded){
      place(bike,p.x,p.y,p.z+.3);w.warpPedIntoCar(1,bike);action='remount';
     }else if(v===bike&&current[2]!==bike){
      w.setVehicleForwardSpeed(bike,0);
      if(cp&&d(cp)>7&&d(q)>65&&m.peds.entity(loc)?.down===0){w.warpPedIntoCarAsPassenger(loc,bike,0);action='remount Loc';}
     }else if(v===bike&&current[2]===bike){
      const f=frame.forward;
      const behind=[...trail].reverse().find(o=>Math.hypot(o.x-pos.x,o.y-pos.y)>8);
      const back=behind&&Math.hypot(behind.x-pos.x,behind.y-pos.y)<18?behind:
       {x:pos.x-9*f.x,y:pos.y-9*f.y,z:pos.z,heading:w.vehicleHeading(other),speed,right:frame.right};
      // The oncoming traffic in locals 42–51 crosses Freddy's trail after
      // he passes. Pick the smallest sidestep clear of each approaching lane.
      let pass=0;
      if(stage===8&&phase===1){
       const lanes:{dx:number;dy:number;right:{x:number;y:number}}[]=[];
       for(let i=42;i<=51;i++){
        const h=l(i),obstacle=valid(h);
        if(!obstacle||obstacle.recordingSlot<0)continue;
        const {position:o,forward,right}=w.vehicleMatrix(h);
        if(Math.abs(back.z-o.z)>3)continue;
        const dx=back.x-o.x,dy=back.y-o.y,ahead=dx*forward.x+dy*forward.y;
        if(ahead>=-5&&ahead<=18)lanes.push({dx,dy,right});
       }
       pass=[0,1,-1,2,-2,3,-3].find(offset=>lanes.every(({dx,dy,right})=>
        Math.abs((dx+offset*back.right.x)*right.x+(dy+offset*back.right.y)*right.y)>2))??0;
      }
      const x=back.x+pass*back.right.x,y=back.y+pass*back.right.y;
      if(Math.hypot(p.x-x,p.y-y)>(pass ? .5 : 2)||Math.abs(p.z-back.z)>3){
       w.setCarCoordinatesNoOffset(bike,x,y,back.z+.12);w.setVehicleHeading(bike,back.heading);
       w.setVehicleForwardSpeed(bike,Math.min(7,back.speed*.5));action='follow';
      }
     }
    }
    if(stage===14&&q&&health[3]>0&&!current[3]){
     if(v){w.warpPedFromCarToCoord(1,q.x-6,q.y,24.5);action='exit';}
     else if(d(q)>9){w.setPedCoordinates(1,q.x-5,q.y,q.z-1);action='approach';}
     else if(g.sim.player.grounded){g.fireAt(q.x,q.z+.35,-q.y);action='shoot';}
    }
    if(stage===16&&cp&&Math.hypot(p.x-783.2,p.y+1630.3)>3){
     // The script releases both bikes at 871062 and clears the alley at 871129.
     // The previous CJ-relative spot straddled a stairway post. Supply the
     // car on the flat landing with the passenger door facing Loc.
     // The group must still get Loc into the vehicle.
     if(!v&&!g.deliveryCar){
      g.deliveryCar=m.vehicles.create(400,{x:2298,y:-1501,z:-100},180);action='new car';
     }else if(!v&&valid(g.deliveryCar)){
      w.warpPedIntoCar(1,g.deliveryCar);action='ride';
     }else if(v&&current[2]===v){place(v,783.2,-1630.3,13.4);action='delivery';}
    }
   }
   const follower=stage===16?m.peds.entity(loc):undefined;
   const boarding=stage===16?{ms:g.gameTimeMs(),loc:cp,car:g.deliveryCar,ride:w.pedVehicle(loc),
    member:m.playerGroup.isMember(loc),following:m.playerGroup.followsLeader,allowed:m.playerGroup.membersEnterLeadersVehicle,
    script:m.hasActiveScriptTask(loc),order:follower?.order?.kind,seat:follower?.order?.seat,down:follower?.down}:undefined;
   const ride=valid(bike),hit=ride?.lastDamagedBy?.car;
   return {active:!!t,stage,phase,control:m.playerControl,action,p,v,car,bike,other,current,health,boarding,dist:Math.round(d(q)),loc:Math.round(d(cp)),q,hp:g.sim.player.health,task:m.peds.entity(loc)?.order?.kind,
    bikeHealth:ride?.health,burn:ride?.burnTimer,lastHit:hit?.modelId,lastRecording:r.game.vehicleRecordings.playbacks[hit?.recordingSlot]?.fileNumber,
    hold:g.state().terrainHold,ip:t?.ip,pass:r.game.missionPassedKey,passes:r.game.stats.get(passes),progress:r.game.stats.get(progress),respect:r.game.stats.get(respect),smoke:a(454),
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
  },stats);
  const key=s.stage+'-'+s.phase+'-'+Number(s.control);
  if(s.boarding&&s.boarding.ms>=nextBoardingLog){
   console.log('Boarding',JSON.stringify(s.boarding));nextBoardingLog=s.boarding.ms+5000;
  }
  if(s.action==='delivery'&&s.v&&s.v===s.current[2])delivered=true;
  if(key!==last||!s.active||s.bikeHealth!==lastBikeHealth||s.action.startsWith('remount')||s.action==='delivery'||s.action==='ride'){
   lastBikeHealth=s.bikeHealth;
   console.log('TWAR7',JSON.stringify(s));last=key;
   if([4,7,13,14,16].includes(s.stage)&&!legs.has(s.stage))await page.screenshot({path:info.outputPath('stage-'+s.stage+'.png')});
  }
  legs.add(s.stage);
  finish=s;
  return !s.active&&(s.control||s.pass!=='SMOKE_1')||!!(s.failed.length||s.skipped.length||errors.length);
 },{timeout:690000,intervals:[150]}).toBe(true);
 expect(errors).toEqual([]);
 expect(finish).toMatchObject({active:false,control:true,failed:[],skipped:[],
  pass:'SMOKE_1',passes:start.passes+1,progress:start.progress+1,respect:start.respect+5,smoke:start.smoke+1});
 expect([...legs]).toEqual(expect.arrayContaining([4,5,6,7,8,9,10,11,12,13,14,15,16,17]));
 expect(delivered).toBe(true);
 await page.screenshot({path:info.outputPath('delivery.png')});
});
