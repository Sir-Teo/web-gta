import {cemetery} from './sepulcros';
import {expect,test} from '@playwright/test';
import {enterContact,exitJohnsonHouse,loadDiscSave} from './crashDate';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Los Sepulcros recruits both of Sweet’s men with Aim and Recruit',async({page},info)=>{
 const mode=process.env.SWEEP_SWEET7;
 test.setTimeout(mode==='streets'?900000:mode==='return'?660000:mode?420000:180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const saved=process.env.SWEEP_SWEET7_LOAD;
 if(mode!==undefined&&mode!=='stage'&&mode!=='streets'&&mode!=='return')throw Error('Set SWEEP_SWEET7 to stage, return or streets');
 if(mode&&!saved)throw Error('Extended replay needs SWEEP_SWEET7_LOAD pointing to the Doberman disc save');
 if(saved)await loadDiscSave(page,saved);
 else await page.addInitScript(()=>{
  const intro={stage:10,smoke:1,loc:2,crash:1,tutorial:3,passes:14,progress:14,respect:86,streetRespect:54,lastPassed:'CRASH_2',
   flags:['crashContact','gymTour','cesarContact','call19','call9','girlfriendTutorial','dobermanCall'],
   territory:{zones:[['GLN1',0,0,40,0,0,0,0,0,0,0,0]],taken:1,lost:0,record:12}};
  localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true}));
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,money:500,savedLocation:{
   x:2495,y:-1680,z:13.3,heading:0,timeMinutes:690,intro,
  }}));
 });
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.state().player.grounded&&g.state().fadeAlpha===0&&g.missionForProfiling()?.playerControl;
 });
 if(saved){
  await page.waitForFunction(()=>(window as any).__game.state().lighting.area===3);
  await exitJohnsonHouse(page);
  const weapon=()=>page.evaluate(()=>(window as any).__game.weapons().inventory.selected as number);
  for(let i=0;i<13;i++){
   const current=await weapon();
   if(current===0)break;
   await page.locator('.weapon-slot').tap();
   await expect.poll(weapon).not.toBe(current);
  }
  expect(await weapon()).toBe(0);
 }
 const at=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,radar=r.game.radar;
  return radar.traces[radar.index(r.globals.getInt32(1740,true))]?.position;
 });
 expect(at).toMatchObject({x:expect.closeTo(2515.07,1),y:expect.closeTo(-1673.98,1)});
 await enterContact(page,info,at,'SWEET7');
 await page.getByRole('button',{name:'Skip',exact:true}).tap({timeout:30000});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,t=r.namedThread('SWEET7');
  const l=(i:number)=>t?.locals.getInt32(i*4,true);
  const vehicle=m.vehicles.entity(l(78)),sweet=r.globals.getInt32(524,true);
  return {closed:vehicle?.doors[3].closed,lock:vehicle&&m.vehicleDoorLock(vehicle),seated:vehicle&&sweet>0&&w.pedIsSittingInCar(sweet,l(78)),ip:t&&t.ip-t.base+645923,ready:m.playerControl&&!g.state().fadeAlpha,at:w.pedPosition(1),limit:l(301),
   help:r.game.help.message,brief:r.game.messages.briefs[0]?.key,count:l(261),phase:l(270),car:l(78),step:l(55),
   entry:g.carEntry().phase,driver:w.pedVehicle(1),sweet:w.pedVehicle(sweet),front:m.peds.rideOf(sweet)?.seat,clock:r.globals.getInt32(26772,true),
   men:[263,264].map(k=>l(k)&&m.peds.exists(l(k))?{id:l(k),order:m.peds.entity(l(k))?.order?.kind,seat:m.peds.rideOf(l(k))?.seat,
    member:m.playerGroup.isFollower(l(k)),at:w.pedPosition(l(k)),car:w.pedVehicle(l(k))}:null),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 let prev='';
 await expect.poll(async()=>{
  const s=await read();
  const key=[s.ip,s.phase,s.ready,s.brief,s.help].join(',');if(prev!==key){console.log('recruit',JSON.stringify(s));prev=key;}
  return s.ready&&s.phase===1;
 },{timeout:85000}).toBe(true);
 expect(await read()).toMatchObject({clock:270000,lock:3,step:4,limit:2,count:0});
 const walk=async(x:number,y:number,z=13.4,reach=.9)=>{
  await page.evaluate(at=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(1,
   {kind:'goStraightToCoord',...at,speed:4,time:-1},0x05d3),{x,y,z});
  await expect.poll(async()=>{
   const s=await read();return Math.hypot(s.at.x-x,s.at.y-y);
  },{timeout:15000,intervals:[300]}).toBeLessThan(reach);
 };
 const stop=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(1));
 const aim=page.getByRole('button',{name:'Aim',exact:true}),recruit=page.getByRole('button',{name:'Recruit',exact:true});
 for(const i of [0,1]){
  if(!i){
   await walk(2512,-1667);
   await walk(2509.4,-1665.4);
  }else{
   // PC 656178 checks Sweet's seat once. Walking around the car gives
   // him time to board. Warping across the street can miss the unlock.
   await walk(2505,-1666);
   await walk(2504.5,-1673.6);
  }
  await stop();
  if(i===1){
   await expect(page.locator('.help-box')).toContainText('Tap Recruit',{timeout:15000});
  }
  const before=await read(),target=before.men[i]!;
  console.log('offer',JSON.stringify(before));
  expect(target.member).toBe(false);
  await page.evaluate(({x,y})=>{
   const g=(window as any).__game,p=g.sim.player.position;
   g.turnPlayer(Math.atan2(x-p.x,-y-p.z));
  },target.at);
  await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
  await aim.tap();
  await expect(aim).toHaveClass(/\bon\b/);
  try{
   await expect(recruit).toBeVisible({timeout:5000});
   for(const name of ['Follow','Stay'])await expect(page.getByRole('button',{name,exact:true})).toBeHidden();
   await page.screenshot({path:info.outputPath('recruit-'+i+'.png')});
   await recruit.tap({timeout:3500});
   await expect.poll(async()=>(await read()).men[i]?.member).toBe(true);
  }finally{
   console.log('joined',JSON.stringify(await read()));
   await aim.tap();
  }
 }
 await expect.poll(read).toMatchObject({count:2,men:[{member:true},{member:true}],faults:[]});
 await expect.poll(async()=>(await read()).step,{timeout:20000}).toBe(10);
 const stage=await read(),car=stage.car;
 expect(stage).toMatchObject({closed:true,lock:1,seated:true,sweet:car});
 const door=await page.evaluate(async car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),entry=g.carEntry(),vehicle=m.vehicles.entity(car);
  await entry.clips.load(vehicle.animGroup);
  return vehicle.worldPoint(entry.seatDoorPoint(vehicle,'driver'));
 },car);
 await walk(door.x,-door.z,door.y,1);
 await stop();
 await page.screenshot({path:info.outputPath('door.png')});
 const enter=page.locator('.touch-button.enter:not([hidden])');
 await enter.tap({timeout:8000});
 await expect.poll(async()=>{
  const s=await read(),key=[s.step,s.entry,...s.men.map(man=>man?.seat)].join(',');
  if(key!==prev){console.log('boarding',JSON.stringify(s));prev=key;}
  return s;
 },{timeout:45000}).toMatchObject({step:20,driver:car,sweet:car,front:0,men:[{car},{car}],faults:[]});
 expect((await read()).men.map(man=>man?.seat).sort()).toEqual([1,2]);
 await expect.poll(async()=>(await read()).clock).toBeLessThan(270000);
 await page.screenshot({path:info.outputPath('boarded.png')});
 if(mode)await cemetery(page,info,car,mode);
 expect(errors).toEqual([]);
});
