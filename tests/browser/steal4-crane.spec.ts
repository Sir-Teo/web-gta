import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
test('STEAL4 unloads the ship by keyboard and delivers the Jester with Cesar',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_STEAL4!=='full','Plays Customs Fast Track through delivery');
 test.setTimeout(660000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,69,'Direct launch with city access. CJ travel, car entry, M4 and aim assisted. Keyboard crane operation. The script handles the containers, ambush, passenger and reward.');
 const before=await page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
  const initial={progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money};
  game.stats.set(stats.city,2);r.loadAndLaunchMission(69);
  return initial;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='STEAL4'));
 const h={start:0,arrive:0,out:0,stand:0,enter:0,tag:'',begin:0,travel:0,lower:0,loads:[] as number[],
  unloaded:[] as number[],exit:0,kit:0,victim:0,since:0,aimPos:0,shot:0,beside:0,board:0,home:0,health:0,reward:0};
 const read=()=>page.evaluate(({h,stats})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects;
  const active=r.active.some(({thread}:any)=>thread.name==='STEAL4'),now=g.gameTimeMs(),state=g.state();
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
  const v=(n:number)=>r.globals.getInt32(n*4,true),b=(n:number)=>r.globals.getFloat32(n*4,true);
  const phase=i(34),step=i(35),ride=w.pedVehicle(1),ready=active&&m.playerControl&&!state.terrainHold&&state.fadeAlpha===0;
  let key='',press='',pic='';
  const walk=(x:number,y:number,z:number,heading:number)=>{
   w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
  };
  const move=(x:number,y:number,z:number)=>{
   w.setCarCoordinatesNoOffset(ride,x,y,z);w.setVehicleHeading(ride,90);w.setVehicleForwardSpeed(ride,0);g.render().yaw=Math.PI/2;
  };
  if(ready&&phase===1&&step===1&&!h.start&&m.vehicles.entity(i(82))){w.warpPedIntoCar(1,i(82));h.start=now;}
  if(ready&&phase===1&&step===3&&ride===i(82)&&!h.arrive){move(-1584,87,4.25);h.arrive=now;}
  if(ready&&phase===2&&h.arrive&&!v(1912)&&!v(1910)){
   if(ride&&now-h.out>3000){press='KeyF';h.out=now;}
   if(!ride&&o.exists(v(2727))&&!w.pedVehicle(i(68))){
    // CRANE2's entry marker is relative to the rotating crane base.
    if(!h.stand||(!v(10491)&&now-h.stand>2400)){
     const a=o.matrix(v(2727)),door=(k:string)=>a.position[k]-1.784*a.right[k]+2.47*a.forward[k]-24.152*a.up[k];
     walk(door('x'),door('y'),door('z')-.7,180);h.stand=now;
    }
    if(v(10491)&&now-h.enter>2000){press='KeyF';h.enter=now;}
   }
  }
  if(active&&phase>=3&&phase<=5&&!v(1912)&&v(1910)===2&&m.ropes.enable[0]){
   const rope=m.ropes.find(v(2729)),load=rope?.carried;
   const carrying=load?.kind==='object'&&load.handle===i(106);
   const pickup=phase===3?step===4:step===1,delivery=phase===3?step===5:step===2||step===3;
   if(rope?.hook&&(pickup||delivery&&carrying)){
    const q=o.at(carrying?load.handle:rope.hook.handle).position,top=rope.segments[0];
    const pad=156+4*(phase-3);
    const box=[92,93,94].map(i).filter(id=>o.exists(id)).map(id=>o.at(id).position).find(p=>p.x>-1600&&p.z>10);
    const target=carrying?{x:f(pad),y:f(pad+1)}:box;
    if(target){
     const tag=phase+(carrying?'drop':'ship');
     if(h.tag!==tag){
      h.tag=tag;h.begin=now;h.travel=h.lower=0;pic=tag;
      if(carrying&&!h.loads.includes(load.handle))h.loads.push(load.handle);
     }
     // Steer in the crane's local axes. Let the hook settle before lowering to the ship.
     const dx=target.x-top.x,dy=target.y-top.y,a=b(10506),c=b(10507),side=dx*c-dy*a,forward=dx*a+dy*c;
     const distance=Math.hypot(dx,dy),gap=Math.hypot(q.x-target.x,q.y-target.y),swing=Math.hypot(q.x-top.x,q.y-top.y);
     const speed=Math.hypot(rope.speeds[31].x,rope.speeds[31].y);
     if(rope.height>.745)h.travel=now;
     if(!h.travel)key='Space';
     else if(distance>(h.lower?2.25:1.2))key=Math.abs(side)>Math.abs(forward)?(side<0?'KeyA':'KeyD'):(forward<0?'KeyS':'KeyW');
     else if(!h.lower&&now-h.begin>1100&&(carrying?gap<1.95||swing<1.2:swing<.75&&speed<.04))h.lower=now;
     if(h.lower&&!key){
      if(carrying){
       if(q.z>6.6&&rope.height>.2)key='ShiftLeft';
       else if(q.z<=7&&gap<4.6&&m.ropes.enable[2])press='ControlLeft';
      }else if(now-h.lower>6100){h.lower=h.travel=0;h.begin=now;}
      else if(q.z>18.8&&rope.height>.502)key='ShiftLeft';
     }
    }
   }
  }
  // The third reveal soon sets the Jester's health to 2000. Check both
  // cars during the reveal, before the delivery or any combat damage.
  if(active&&(phase===4||phase===5)&&step>=5){
   const index=phase-4,id=i(85+index),car=m.vehicles.exists(id)&&m.vehicles.entity(id);
   if(car)h.unloaded[index]=Math.min(h.unloaded[index]??Infinity,car.health);
  }
  if(ready&&phase>=7&&phase<=9){
   if(v(1910)===2&&!v(1913)&&!v(1912)&&now-h.exit>2700){press='KeyF';h.exit=now;pic='ambush';}
   if(!v(1910)&&!ride&&h.exit&&now-h.exit>600){
    const p=w.pedPosition(1);
    const live=[70,71,72,73,74,75,80,81].map(i).filter(id=>id>1&&m.peds.exists(id)&&m.peds.healthOf(id)>0);
    const enemy=live.filter(id=>!w.pedVehicle(id)).map(id=>{
     const {x,y,z}=w.pedPosition(id);return {id,x,y,z,gap:Math.hypot(x-p.x,y-p.y)};
    }).sort((a,b)=>a.gap-b.gap)[0];
    if(!h.kit){
     if(!w.pedWeaponAmmo(1,31))w.givePedWeapon(1,31,250);
     w.setPedCurrentWeapon(1,31);h.kit=now;
    }else if(enemy){
     const {id,x,y,z,gap}=enemy;
     if((gap>25||h.victim===id&&now-h.since>3200)&&now-h.aimPos>1350){
      walk(x+10,y+6,z-1,120);h.aimPos=h.since=now;
     }else if(now-h.shot>110){
      if(h.victim!==id){h.victim=id;h.since=now;}
      if(w.pedActiveWeapon(1)?.type!==31)w.setPedCurrentWeapon(1,31);
      else if(g.fireAt(x,z+.23,-y))h.shot=now;
     }
    }else if(phase===9&&!live.length&&step>=3&&now-h.board>5000){
     if(now-h.beside>4500){
      const car=w.vehiclePosition(i(86)),angle=w.vehicleHeading(i(86)),a=angle*Math.PI/180;
      walk(car.x+1.85*Math.cos(a),car.y+1.85*Math.sin(a),car.z-.3,angle);h.beside=now;
     }else if(now-h.beside>480){w.warpPedIntoCar(1,i(86));h.board=now;}
    }
   }
  }
  if(ready&&phase===10&&ride===i(86)&&w.pedVehicle(i(68))===ride&&!h.home){
   h.health=m.vehicles.entity(ride).health;move(-2024.7,179.4,28.6);h.home=now;pic='delivery';
  }
  if(active&&h.home&&i(152)>0)h.reward=i(152);
  return {h,key,press,pic,phase,step,active,control:m.playerControl,pass:r.game.missionPassedKey,progress:r.game.stats.get(stats.progress),
   passes:r.game.stats.get(stats.passes),respect:r.game.stats.get(stats.respect),money:r.game.money,
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{h,stats});
 let held='';
 try{
  await expect.poll(async()=>{
   const s=await read();Object.assign(h,s.h);
   if(s.pic)console.log('STEAL4',s.pic,h.unloaded);
   if(s.key!==held){if(held)await page.keyboard.up(held);held=s.key;if(held)await page.keyboard.down(held);}
   if(s.press)await page.keyboard.press(s.press,{delay:95});
   if(s.pic&&process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(s.pic+'.png')});
   return !s.active||s.faults.length>0;
  },{timeout:540000,intervals:[75],message:'Waiting for STEAL4 to return after the garage handoff'}).toBe(true);
 }finally{if(held)await page.keyboard.up(held);}
 const finish=await read();
 console.log('STEAL4 result',JSON.stringify(finish));
 expect(h.loads).toHaveLength(3);
 expect(h.unloaded).toHaveLength(2);
 for(const health of h.unloaded)expect(health).toBeGreaterThanOrEqual(1000);
 expect(h.shot).toBeGreaterThan(0);
 expect(h.home).toBeGreaterThan(h.shot);
 expect(h.reward).toBe(Math.trunc(Math.fround(Math.fround(Math.trunc(h.health)/1000)*5000)));
 expect(h.reward).toBeGreaterThan(0);
 expect(finish).toMatchObject({active:false,control:true,pass:'STEAL_4',progress:before.progress+1,passes:before.passes+1,
  respect:before.respect+5,money:before.money+h.reward,faults:[]});
 expect(errors).toEqual([]);
});
