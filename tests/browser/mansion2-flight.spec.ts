import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
test('MANSIO2 disables the carrier SAM, fights the jets and ships, and parks the Hydra',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_MANSIO2!=='flight','Full Vertical Bird replay');
 test.setTimeout(540000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const misses:string[]=[];
 page.on('console',msg=>{if(msg.type()==='warning'&&msg.text().includes('Terrain window installed without support confirmation'))misses.push(msg.text());});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,103,'Direct launch with city access. CJ travel, vehicle entry, flight, aim and parking assisted. Driven carrier approach. Wait for both mechanics and four guards before walking to the SAM panel. Wait in the stolen Hydra for both alert responses. Unskipped opening. The script controls the pilots, SAM, targets and reward.');
 const initial=await page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
  const before={money:game.money,passes:game.stats.get(stats.passes),progress:game.stats.get(stats.progress)};
  game.stats.set(stats.city,3);r.loadAndLaunchMission(103);return before;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='MANSIO2'));
 let aim=false,held='';
 let h={boat:0,port:0,sailed:0,walked:0,dock:0,pilot:0,deck:0,lower:0,upper:0,panel:0,sam:false,jet:0,lift:false,away:0,help:false,lock:false,guided:false,
  alerts:{} as Record<number,{at:number;dx:number;dy:number;dz:number;action:number}>,
  guards:{} as Record<number,{at:number;distance:number;height:number}>,patrolOffDeck:false,
  targeted:0,since:0,ships:false,jets:false,runway:0,landed:false,hangar:0};
 // Observe the exact script tick of each turn. A runner can leave the
 // two-metre trigger before the next assisted-input poll.
 const turns=await page.evaluateHandle(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,step=m.step;
  const alerts:Record<number,{at:number;dx:number;dy:number;dz:number;action:number}>={};
  const posts=[[131,-1324.158447265625,508.45721435546875],[135,-1409.1536865234375,506.4637145996094]];
  const local=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const post={at:0,distance:0,height:0};
  return {alerts,post,watch(){
   m.step=function(now:number,dt:number){
    const result=step.call(this,now,dt);
    // Guard 136 can turn to patrol before the end of his walk. Web +28184
    // and Android +28248 set action 16 within this box for one script tick.
    if(!post.at&&local(188)===16&&m.peds.exists(local(136))){
     const p=r.world.pedPosition(local(136)),feet=m.peds.entity(local(136))?.actor?.player.position;
     const dx=p.x+1435.72021484375,dy=p.y-501.0617980957031,z=17.226600646972656;
     if(feet&&Math.max(Math.abs(dx),Math.abs(dy))<=1.2&&Math.abs(p.z-z)<=2&&Math.abs(feet.y-z)<1){
      post.at=now;post.distance=Math.hypot(dx,dy);post.height=Math.abs(feet.y-z);
     }
    }
    // PC 2502885 and 2503360, Android 2554712 and 2555187.
    for(const [slot,x,y] of posts){
     const action=local(slot+52),handle=local(slot);
     if(alerts[slot]||action!==21&&action!==22||!m.peds.exists(handle))continue;
     const p=r.world.pedPosition(handle),dx=Math.abs(p.x-x),dy=Math.abs(p.y-y),dz=Math.abs(p.z-10.195300102233887);
     if(Math.max(dx,dy,dz)<=2)alerts[slot]={at:now,dx,dy,dz,action};
    }
    if(alerts[131]&&alerts[135])m.step=step;
    return result;
   };
  },stop(){m.step=step;}};
 });
 const read=()=>page.evaluate(({h,stats,turns})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,game=r.game;
  const now=g.gameTimeMs(),state=g.state(),control=m.playerControl;
  const active=r.active.some(({thread}:any)=>thread.name==='MANSIO2');
  // PC MANSIO2 local slots. Read them without advancing the thread or writing any mission state.
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
  const phase=i(34),step=i(35),ride=w.pedVehicle(1),ready=active&&control&&!state.terrainHold&&state.fadeAlpha===0;
  const vehicle=(n:number)=>m.vehicles.exists(i(n))?m.vehicles.entity(i(n)):undefined;
  let key='',aim=false,pic='';
  const place=(x:number,y:number,z:number,heading:number,speed:number)=>{
   w.setCarCoordinatesNoOffset(ride,x,y,z);w.setVehicleHeading(ride,heading);w.setVehicleForwardSpeed(ride,speed);
   g.render().yaw=heading*Math.PI/180;
  };
  if(ready&&phase===3&&step===1&&!h.boat&&vehicle(140)){
   w.warpPedIntoCar(1,i(140));h.boat=now;pic='speedboat';
  }
  if(ready&&phase===3&&ride===i(140)&&h.boat&&!h.port&&now-h.boat>1300){
   // Approach from the open channel north of the ship. PC 2479426 and
   // Android 2531222 start the scene at the north edge of the box (y=662).
   place(-1295,695,.3,180,0);h.port=now;pic='carrier';
  }
  if(h.port&&!h.dock&&ride===i(140)&&phase===3){
   h.sailed=Math.max(h.sailed,695-w.pedPosition(1).y);
   if(ready&&step===1&&h.sailed<37)key='KeyW';
  }
  if(ready&&phase===4&&step===1&&!h.dock){
   w.warpPedFromCarToCoord(1,-1459.143,501.094,1.732);w.setCharHeading(1,270);h.dock=now;
  }
  if(phase===4&&step>=4&&!h.pilot&&i(135)>1&&m.peds.exists(i(135))&&!w.pedVehicle(i(135))){
   h.pilot=w.pedPosition(i(135)).z;pic='pilot-out';
  }
  if(ready&&phase===5&&step===1&&!h.panel){
   // PC 2499236–2499398. Check the feet on the assigned deck as well as
   // horizontal arrival. The patrol boat (153) must remain in the water.
   if(vehicle(153)){
    const boat=w.vehiclePosition(i(153));
    h.patrolOffDeck=boat.x<-1440&&boat.z<1.5;
   }
   if(!h.deck)turns.watch();
   if(turns.post.at)h.guards[136]=turns.post;
   for(const [slot,x,y,z] of [[131,-1348.171,498.999,10.195],[132,-1340.658,500.823,17.227],
     [133,-1289.705,489.190,10.203]]){
    if(h.guards[slot]||!m.peds.exists(i(slot)))continue;
    const feet=m.peds.entity(i(slot))?.actor?.player.position;
    if(!feet)continue;
    const distance=Math.hypot(feet.x-x,-feet.z-y),height=Math.abs(feet.y-z);
    if(distance<=1.5&&height<1)h.guards[slot]={at:now,distance,height};
   }
   // The mechanics use opposite vehicle slots (PC 2512134 and 2512175).
   // Give both walks time to finish before leaving the collision stream.
   h.deck ||= now;
   if(!h.upper&&i(137)>1&&vehicle(155)&&w.vehicleDriver(i(155))===i(137)){
    const truck=w.vehiclePosition(i(155));
    if(truck.z>10&&truck.z<12&&Math.hypot(truck.x+1312.89,truck.y-503.502)>2)h.upper=now;
   }
   if(!h.lower&&i(138)>1&&vehicle(154)&&w.vehicleDriver(i(154))===i(138))h.lower=now;
  }
  if(ready&&phase===5&&step===1&&!h.panel&&((h.upper&&h.lower&&Object.keys(h.guards).length===4)||now-h.deck>110000)){
   // Walk into the trigger at PC 2485303. The script uses the deck height
   // directly for SET_CHAR_COORDINATES (2484247) once it takes control.
   w.setPedCoordinates(1,f(220)-4,f(221),f(222));w.setCharHeading(1,270);g.render().yaw=-Math.PI/2;
   h.panel=now;pic='panel';
  }
  if(h.panel&&ready&&phase===5&&step===1&&!i(238)){
   h.walked=Math.max(h.walked,w.pedPosition(1).x-(f(220)-4));
   if(h.walked<3.6)key='KeyW';
  }
  if(ready&&phase===5&&step===6&&!ride&&!h.jet){
   const n=[144,142,143,141].find(n=>vehicle(n)?.health>0&&!(w.vehicleDriver(i(n))>0));
   if(n){h.sam=game.aircraftCarrierSamSite===false;w.warpPedIntoCar(1,i(n));h.jet=now;pic='hydra';}
  }
  h.alerts=turns.alerts;
  // The ship stops running its guard logic on departure. Stay aboard until both
  // turn orders have been observed, with a deadline so a missed response fails.
  if(ready&&phase===5&&ride&&h.jet&&(Object.keys(h.alerts).length===2||now-h.jet>30000))key='KeyW';
  if(active&&ride&&h.jet&&m.vehicles.exists(ride)){
   const plane=m.vehicles.entity(ride),body=plane.body,zero={x:0,y:0,z:0};
   const reset=()=>{body.setRotation({...zero,w:1},true);body.setAngvel(zero,true);};
   const help=document.querySelector<HTMLElement>('.help-box:not([hidden])');
   if(help?.textContent?.includes('Press T to switch')){
    const instruments=document.querySelector<HTMLElement>('.flight-instruments:not([hidden])');
    if(instruments){
     const a=help.getBoundingClientRect(),b=instruments.getBoundingClientRect();
     h.help=a.right<=b.left||a.bottom<=b.top;
    }
   }
   if(ready&&phase===6&&step===1&&(!h.away||w.pedPosition(1).z<90&&now-h.away>1500)){
    h.lift=i(248)===1&&ride===i(145);reset();place(-1250,910,138,0,30);h.away=now;pic='away';
   }
   if(phase===6&&step>=7&&step<=10&&control){
    h.ships=i(256)===1;h.jets=i(257)===1;
    const n=[149,150,151,152].find(n=>i(252+n-149)&&vehicle(n)?.health>0);
    if(n!==undefined){
     const {x,y,z}=w.vehiclePosition(i(n)),pitch=-Math.atan2(18,60);
     // Hold the player in a steady dive with the starboard pod on the target.
     w.setCarCoordinatesNoOffset(ride,x-3.7,y-60,Math.max(z,0)+19);
     body.setRotation({x:Math.sin(pitch/2),y:0,z:0,w:Math.cos(pitch/2)},true);
     body.setAngvel(zero,true);body.setLinvel(zero,true);g.render().yaw=0;
     if(h.targeted!==n){h.targeted=n;h.since=now;pic='ship-'+n;}
     aim=true;
     const locked=state.weapons.aircraftLock?.locked;
     if(locked&&!h.lock&&document.querySelector('.flight-target.locked:not([hidden])')){h.lock=true;pic='locked';}
     if(ready&&now-h.since>1800&&(locked||now-h.since>5500))key='KeyB';
     if(!h.guided&&g.weapons().projectiles.some((p:any)=>p.byPlayer&&p.weapon===36&&p.target===vehicle(n).body.handle)){
      h.guided=true;pic='guided';
     }
    }else if(ready&&h.ships&&!h.jets){
     const jet=[146,147,148].find(n=>vehicle(n)?.health>0&&!w.vehicleIsDeadForScript(i(n)));
     if(jet!==undefined){
      // Follow a moving opponent with CJ's gun aligned to its path.
      const {x,y,z}=w.vehiclePosition(i(jet)),v=vehicle(jet).body.linvel(),speed=Math.hypot(v.x,v.y,v.z)||1;
      // Backing up 40 m along a jet's steep climb can place CJ underwater.
      // Keep the assisted firing position clear of the sea and terrain,
      // then aim down from there. The opponent keeps its actual flight path.
      const yaw=Math.atan2(-v.x,-v.z),range=Math.max(30,40*Math.hypot(v.x,v.z)/speed);
      const px=x+range*Math.sin(yaw)-1.48*Math.cos(yaw),py=y-range*Math.cos(yaw)-1.48*Math.sin(yaw);
      const floor=Math.max(0,g.groundAt(px,-py,z+50)??0);
      const height=Math.max(floor+20,z-40*v.y/speed+.52);
      const pitch=Math.atan2(z+.52-height,range);
      const sy=Math.sin(yaw/2),cy=Math.cos(yaw/2),sp=Math.sin(pitch/2),cp=Math.cos(pitch/2);
      w.setCarCoordinatesNoOffset(ride,px,py,height);
      body.setRotation({x:cy*sp,y:sy*cp,z:-sy*sp,w:cy*cp},true);
      body.setAngvel(zero,true);body.setLinvel(v,true);g.render().yaw=yaw;
      key='ControlLeft';if(h.targeted!==jet){h.targeted=jet;pic='intercept-'+jet;}
     }else{
      // PC 2491762 waits for IS_CAR_DEAD. While an enemy at zero
      // health is still in mission 57, stop matching its dive speed.
      const p=body.translation();
      reset();body.setLinvel(zero,true);
      const height=Math.max(0,g.groundAt(p.x,p.z,p.y+50)??0)+25;
      if(p.y<height)w.setCarCoordinatesNoOffset(ride,p.x,-p.z,height);
     }
    }
   }
   if(phase===7&&control){
    // The script waits for the stolen plane to stop on the runway, then in the hangar.
    h.ships=i(256)===1;h.jets=i(257)===1;
    if(step<=3&&(!h.runway||w.pedPosition(1).z<12)){
     reset();place(178.613,2502.149,17.3,0,0);h.runway=now;pic='runway';
    }
    if(step===5&&!h.hangar){h.landed=plane.grounded;reset();place(291.315,2535.249,17.4,0,0);h.hangar=now;pic='hangar';}
   }
  }
  return {h,key,aim,pic,now,phase,step,active,control,pass:game.missionPassedKey,money:game.money,
   progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),wanted:game.wanted.level,
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{h,stats,turns});
 try{
  await expect.poll(async()=>{
   const s=await read();h=s.h;
   if(s.aim!==aim){aim=s.aim;if(aim)await page.mouse.down({button:'right'});else await page.mouse.up({button:'right'});}
   // CPad::UseRocket consumes an edge. Tap for each shot and hold only the guns.
   const hold=s.key==='KeyB'?'':s.key;
   if(hold!==held){if(held)await page.keyboard.up(held);held=hold;if(held)await page.keyboard.down(held);}
   if(s.key==='KeyB')await page.keyboard.press('KeyB');
   if(s.pic){
    console.log('MANSIO2',s.now,s.phase,s.step,s.pic);
    if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(s.pic+'.png')});
   }
   return !s.active||s.faults.length>0||s.now>415000;
  },{timeout:460000,intervals:[75]}).toBe(true);
 }finally{await turns.evaluate(t=>t.stop());if(held)await page.keyboard.up(held);if(aim)await page.mouse.up({button:'right'});}
 const finish=await read();
 console.log('MANSIO2 result',JSON.stringify(finish));
 expect(h.sailed).toBeGreaterThan(32);expect(h.walked).toBeGreaterThan(2);
 expect(misses).toEqual([]);
 expect(h.pilot).toBeGreaterThan(0);
 expect(h.upper).toBeGreaterThan(0);
 expect(h.lower).toBeGreaterThan(0);
 expect(h.patrolOffDeck).toBe(true);
 expect(Object.keys(h.guards)).toEqual(['131','132','133','136']);
 expect(Object.keys(h.alerts)).toEqual(['131','135']);
 expect(h).toMatchObject({sam:true,lift:true,help:true,lock:true,guided:true,ships:true,jets:true,landed:true});
 expect(h.hangar).toBeGreaterThan(h.runway);
 expect(finish).toMatchObject({active:false,control:true,pass:'MAN_2',progress:initial.progress+1,passes:initial.passes+1,
  money:initial.money+50000,wanted:0,faults:[]});
 expect(errors).toEqual([]);
});
