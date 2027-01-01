import {saveAtHome} from './crashDate';
import {expect,type Page,type TestInfo} from '@playwright/test';

export async function cemetery(page:Page,info:TestInfo,car:number,mode:'streets'|'stage'|'return'){
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,t=r.namedThread('SWEET7'),s=g.state();
  const l=(n:number)=>t?.locals.getInt32(n*4,true),i=(n:number)=>r.globals.getInt32(n,true);
  const pt=(p:any)=>[p.x,p.y,p.z].map(v=>Math.round(v*10)/10);
  const ped=(id:number)=>{
   if(!(id>1&&m.peds.exists(id)))return null;
   const actor=m.peds.entity(id),fire=actor?.driveBy;
   return {p:pt(w.pedPosition(id)),v:w.pedVehicle(id),o:actor?.order?.kind,h:m.peds.healthOf(id),
    seat:actor?.seat,side:fire?.side,aim:fire?.aimSide,threat:actor?.groupDriveBy};
  };
  const ride=w.pedVehicle(1),vehicle=ride&&m.vehicles.entity(ride);
  const getaway=t&&m.vehicles.entity(l(79));
  return {cash:r.game.money,sprays:r.game.stats.get(138),lock:getaway&&m.vehicleDoorLock(getaway),respect:r.game.stats.get(224),stage:i(1808),now:g.gameTimeMs(),ip:t&&t.ip-t.base+645923,step:l(55),phase:l(133),sub:l(53),intro:l(270),clock:i(26772),ready:m.playerControl&&!s.fadeAlpha&&!s.terrainHold,
   brief:r.game.messages.briefs[0]?.key,help:r.game.help.message,at:pt(w.pedPosition(1)),ride,stop:ride&&w.vehicleIsStopped(ride),
   health:vehicle?.health,drive:vehicle&&g.scriptCars().mission(vehicle),frozen:vehicle?.frozen,driving:vehicle?.scriptDriven,ground:g.sim.player.grounded,climb:g.sim.climbing,entry:g.carEntry().phase,
   hp:g.sim.player.health,wanted:r.game.wanted.level,sweet:ped(i(524)),crew:[ped(l(263)),ped(l(264))],kane:ped(l(98)),
   camera:pt(g.render().camera.position),visible:g.render().nativeCharacter.root.visible,climbed:g.sim.climbsFinished,
   foes:l(123),escape:l(71),admiral:l(79),passes:r.game.stats.get(147),last:r.game.missionPassedKey,faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
 const drive=(vehicle:number,x:number,y:number,z:number,stage:boolean)=>page.evaluate(({vehicle,x,y,z,stage})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  if(stage){
   w.setCarCoordinatesNoOffset(vehicle,x,y,z+.55);w.setVehicleHeading(vehicle,0);w.setVehicleForwardSpeed(vehicle,0);
  }else w.givePedScriptedTask(1,{kind:'carDriveToCoord',vehicle,x,y,z,speed:17,driveStyle:1,model:-1,drivingStyle:2},0x05d1);
 },{vehicle,x,y,z,stage});
 let last='',next=0;
 const sample=async()=>{
  const s=await read(),key=[s.lock,s.escape,s.step,s.phase,s.sub,s.ready,s.brief,s.ride,s.climb].join('/');
  if(s.now>=next||key!==last||s.faults.length){console.log('cemetery',JSON.stringify(s));last=key;next=s.now+4000;}
  expect(s.faults).toEqual([]);
  for(const man of s.crew)if(man?.threat&&[0,1,2].includes(man.seat))expect(man.side).toBe(man.seat===1?'left':'right');
  return s;
 };
 const streets=async(vehicle:number,goals:number[][])=>{
  for(const [x,y,z] of goals){
   await drive(vehicle,x,y,z,false);
   let progress=(await read()).now,best=Infinity;
   for(;;){
    await page.waitForTimeout(350);
    const s=await sample();
    expect(s.ride).toBe(vehicle);
    expect(s.ip).toBeDefined();
    const remaining=Math.hypot(s.at[0]-x,s.at[1]-y);
    if(remaining<24)break;
    // Police can pin the car temporarily. Measure lack of progress,
    // independent of the length of the road between two waypoints.
    if(remaining<best-10){progress=s.now;best=remaining;}
    if(s.now-progress>85000){
     await page.screenshot({path:info.outputPath('street-'+x+'.png')});
     throw Error('Drive stalled before '+[x,y]);
    }
   }
  }
 };
 if(mode==='streets')await streets(car,[[1822,-1732,12],[1360,-1732,12],[1357,-1143,23]]);
 await drive(car,799.01,-1074.03,23.01,mode!=='streets');
 // The original mission handles all exits and resets the crew at the wall.
 let wall=false,climbs=0,attempt=0,over=0,aim=0,shots=0;
 for(;;){
  await page.waitForTimeout(150);
  const s=await sample();
  expect(s.ip).toBeDefined();
  if(!wall&&s.phase>=1){
   expect(s.clock).toBeGreaterThan(0);
   wall=true;
   await page.screenshot({path:info.outputPath('arrival.png')});
  }
  if(wall&&s.ready&&!s.ride&&s.ground&&!attempt){
   expect(s).toMatchObject({phase:20,brief:'TWAR635'});
   climbs=s.climbed;
   await page.screenshot({path:info.outputPath('wall.png')});
   await page.evaluate(()=>(window as any).__game.turnPlayer(Math.PI/2));
   await page.getByRole('button',{name:'Jump',exact:true}).tap({timeout:5000});
   attempt=s.now;
  }
  if(attempt&&!over&&s.now-attempt>3200){
   await page.screenshot({path:info.outputPath('jump.png')});
   console.log('landed',JSON.stringify(s));
   expect(s.climbed).toBe(climbs+1);
   expect(s.at[0]).toBeGreaterThan(806);
   await page.evaluate(()=>{
    const w=(window as any).__game.missionForProfiling().runtime.world;
    w.givePedScriptedTask(1,{kind:'goStraightToCoord',x:818.4,y:-1076.6,z:24,speed:6,time:-1},0x05d3);
   });
   over=s.now;
  }
  if(s.ready&&s.sub>=15&&s.kane&&s.escape<4){
   if(!aim){
    aim=s.now;
    await page.screenshot({path:info.outputPath('kane.png')});
    await page.evaluate(()=>{
     const w=(window as any).__game.missionForProfiling().runtime.world;
     w.setPedCurrentWeapon(1,38);w.addArmourToPed(1,100);
    });
   }
   // Fire through gameplay with the weapon from the Doberman fixture.
   // Move CJ for obstructed shots. The script still tracks every opponent.
   const shot=await page.evaluate(elapsed=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,t=r.namedThread('SWEET7');
    if(!t)return;
    const p=w.pedPosition(1),d=(p:any,q:any)=>Math.hypot(p.x-q.x,p.y-q.y);
    const targets=[98,105,107,109,111,112,113,117,119].map(n=>t.locals.getInt32(n*4,true))
     .filter(id=>id>1&&m.peds.exists(id)&&!w.pedIsDeadForScript(id))
     .map(id=>({id,q:w.pedPosition(id)}));
    const visible=targets.filter(({q})=>{
     const ray=g.rayBetween({x:p.x,y:p.z+.3,z:-p.y},{x:q.x,y:q.z+.34,z:-q.y});
     return !ray||ray.at>ray.of-1;
    }).sort((a,b)=>d(p,a.q)-d(p,b.q));
    const target=visible[0]??targets[0];if(!target)return;
    const {q}=target;
    if(elapsed>1000&&(!visible.length||d(p,q)>48)){
     const [dx,dy]=[[-9,-4],[6,-8],[7,6],[-4,8]][Math.floor(elapsed/1000)%4];
     const x=q.x+dx,y=q.y+dy,floor=g.groundAt(x,-y,q.z+2);
     if(floor!==null&&Math.abs(floor-q.z)<2.5){w.setPedCoordinatesNoOffset(1,x,y,floor);return;}
    }
    g.turnPlayer(Math.atan2(q.x-p.x,p.y-q.y));
    return g.fireAt(q.x,q.z+.34,-q.y);
   },s.now-aim);
   if(shot)shots++;
  }
  if(s.escape>=4&&s.ready){
   console.log('escape',shots,JSON.stringify(s));
   await page.screenshot({path:info.outputPath('escape.png')});
   break;
  }
  if(over&&s.now-over>85000){
   await page.screenshot({path:info.outputPath('timeout.png')});
   throw Error('Still waiting for the getaway');
  }
 }

 const exit=await sample(),getaway=exit.admiral;
 expect(exit).toMatchObject({escape:4,lock:3});
 expect(exit.kane?.h).toBe(0);
 expect(exit.foes).toBe(0);
 expect(shots).toBeGreaterThan(0);
 const door=await page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(id),entry=g.carEntry();
  await entry.clips.load(car.animGroup);
  const pt=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  return {x:pt.x,y:-pt.z,z:pt.y};
 },getaway);
 await page.evaluate(at=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(1,
  {kind:'goStraightToCoord',...at,speed:6,time:-1},0x05d3),door);
 await expect.poll(async()=>{
  const s=await sample();
  return Math.hypot(s.at[0]-door.x,s.at[1]-door.y);
 },{timeout:30000}).toBeLessThan(1.4);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(1));
 await expect.poll(sample,{timeout:75000}).toMatchObject({lock:1,sweet:{v:getaway}});
 await page.screenshot({path:info.outputPath('hotwired.png')});
 await page.locator('.touch-button.enter:not([hidden])').tap({timeout:6000});
 await expect.poll(sample,{timeout:25000}).toMatchObject({escape:8,ride:getaway,entry:'seated',sweet:{v:getaway}});
 await page.screenshot({path:info.outputPath('return.png')});
 if(mode!=='stage'){
  // Drive to the nearby Pay 'n' Spray. Leave the
  // original wanted rules, cash, garage door and paint timer active.
  const before=await sample();
  await driveToSpray(page,getaway);
  await page.keyboard.down('Space');
  try{
   await expect.poll(sample,{timeout:20000}).toMatchObject({wanted:0,cash:before.cash-100,sprays:before.sprays+1,ride:getaway});
  }finally{await page.keyboard.up('Space');}
  await expect.poll(sample,{timeout:20000}).toMatchObject({ready:true,ride:getaway,health:1000});
  await page.screenshot({path:info.outputPath('respray.png')});
  await page.keyboard.down('KeyS');
  try{
   await expect.poll(async()=>(await sample()).at[1],{timeout:15000,intervals:[100]}).toBeLessThan(-1039);
  }finally{await page.keyboard.up('KeyS');}
  await page.keyboard.down('Space');
  try{await expect.poll(sample,{timeout:9000,intervals:[100]}).toMatchObject({stop:true});}
  finally{await page.keyboard.up('Space');}
  await streets(getaway,[[1357,-1143,23],[1360,-1732,12],[1822,-1732,12],[2220,-1740,12]]);
 }
 await drive(getaway,2501.63,-1674.13,12.37,mode==='stage');
 await expect.poll(sample,{timeout:150000}).toMatchObject({passes:15,last:'SWEET_7',respect:96,stage:9,wanted:0});
 await page.screenshot({path:info.outputPath('passed.png')});
 const street=await saveAtHome(page,info,'sepulcros');
 expect(street).toMatchObject({passes:15,last:'SWEET_7',rating:20,success:1,failed:0,faults:[]});
 if(process.env.SWEEP_SWEET7_SAVE)await page.context().storageState({path:info.outputPath('after-sepulcros.json')});
 expect(await sample()).toMatchObject({stage:9,respect:96,passes:15,last:'SWEET_7',faults:[]});
}

// The nearest traffic link lies across the cemetery wall. Steer through
// the east gate before handing the car to the road-following task.
async function driveToSpray(page:Page,vehicle:number){
 const keys=new Set<string>();
 const release=async()=>{for(const key of keys)await page.keyboard.up(key);keys.clear();};
 try{
  for(const [x,y,reach,cruise=6] of [
   [937,-1104,4],[946,-1103,2],[956,-1103,3],[963,-1096,3],[964,-1052,5,12],
   [967,-1045,4],[1017,-1042,4,12],[1024.7,-1036,2.8],[1024.9,-1024,2.1],
  ]){
   const started=Date.now();
   let moving=started,reverseUntil=0;
   for(;;){
    const s=await page.evaluate(({vehicle,x,y})=>{
     const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(vehicle);
     const p=car.body.translation(),q=car.body.rotation(),v=car.body.linvel();
     const fx=-2*(q.x*q.z+q.w*q.y),fy=1-2*(q.x*q.x+q.y*q.y),dx=x-p.x,dy=y+p.z;
     const steer=Math.atan2(fx*dy-fy*dx,fx*dx+fy*dy)-car.body.angvel().y*.17;
     return {x:p.x,y:-p.z,steer,d:Math.hypot(dx,dy),speed:Math.hypot(v.x,v.z),hp:car.health,
      ride:m.runtime.world.pedVehicle(1),wanted:m.runtime.game.wanted.level,arrest:m.runtime.world.hasCharBeenArrested(1)};
    },{vehicle,x,y});
    expect(s).toMatchObject({ride:vehicle,arrest:false});
    if(s.d<reach){console.log('gate',x,y,s);break;}
    if(Date.now()-started>21000)throw Error('Missed gate waypoint '+[x,y]+' '+JSON.stringify(s));
    const hold=new Set<string>();
    const now=Date.now();
    if(s.speed>1)moving=now;
    if(now-moving>700&&now>=reverseUntil){
     console.log('blocked at gate',s);
     reverseUntil=now+800;moving=reverseUntil;
    }
    if(now<reverseUntil)hold.add('KeyS');
    else{
     if(s.steer>.1)hold.add('ArrowLeft');else if(s.steer<-.1)hold.add('ArrowRight');
     if(s.speed<(s.d<16?6:cruise))hold.add('KeyW');
    }
    for(const key of keys)if(!hold.has(key)){await page.keyboard.up(key);keys.delete(key);}
    for(const key of hold)if(!keys.has(key)){await page.keyboard.down(key);keys.add(key);}
    await page.waitForTimeout(65);
   }
  }
 }finally{await release();}
}
