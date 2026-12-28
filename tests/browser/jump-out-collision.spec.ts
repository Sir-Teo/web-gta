import {expect,test,type Page} from '@playwright/test';

async function board(page:Page,model:number,passenger=false){
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:480},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:30000});
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const handle=await page.evaluate(async({model,passenger})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(model,{x:2499,y:-1662,z:-100},0);
  await m.vehicles.whenSettled(h);
  const v=m.vehicles.entity(h);
  if(passenger)w.warpPedIntoCarAsPassenger(1,h,0);
  else w.warpPedIntoCar(1,h);
  if(model===461||model===596)await (model===461?g.bikeMount():g.carEntry()).clips.load(v.assets.animGroup);
  g.weapons().inventory.clearWeapon(46);
  g.sim.playerCanBeDamaged=false;
  return h as number;
 },{model,passenger});
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling();
  return m.runtime.world.pedVehicle(1)===h&&m.vehicles.positionOf(h).z>0;
 },handle);
 return handle;
}

for(const [model,passenger,jump] of [
 [596,false,true],[596,true,true],[461,false,true],[461,true,true],[481,false,true],[596,false,false],
] as const)test(`${model} ${passenger?'passenger':'driver'} ${model===481?'retains ejection immunity until landing':jump?'retains jump immunity until landing':'ordinary exit leaves collision on'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const handle=await board(page,model,passenger);
 await page.evaluate(({handle,jump})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(handle),body=v.car.body;
  const sim=g.sim,heading=v.heading(),start=g.gameTimeMs();
  // Same airborne road setup as airborne-road-bailout: enough time to separate
  // completely before touchdown, with the real controller handling the exit.
  if(jump){
   const at=body.translation();
   body.setTranslation({...at,y:at.y+57},true);
   body.setLinvel({x:26*Math.sin(heading),y:0,z:26*Math.cos(heading)},true);
  }
  if(v.modelId===481&&!v.explosionKnockOff())throw new Error('No safe rider ejection');
  const samples:any[]=[];
  (window as any).__jumpPairs=samples;
  function sample(){
   const p=sim.player,now=g.gameTimeMs(),shape=sim.playerCollider;
   if(m.runtime.world.pedVehicle(1)==null&&now!==samples.at(-1)?.now){
    let contact=false;
    for(let i=0;i<body.numColliders();i++){
     const c=body.collider(i);
     if(!c.isSensor()&&c.intersectsShape(shape.shape,shape.translation(),shape.rotation()))contact=true;
    }
    // Hold the abandoned bike aloft after handoff so identical fall speeds
    // cannot keep the old occupant and both wheels together until landing.
    if(v.modelId!==596&&!samples.length)m.runtime.world.freezeVehiclePosition(handle,true);
    const render=g.render(),at=body.translation();
    samples.push({now,height:p.position.y,ground:p.grounded,contact,
     speed:Math.hypot(p.jumpMomentum.x+sim.collisionPush.x,p.jumpMomentum.z+sim.collisionPush.z,p.verticalSpeed),
     gap:Math.hypot(at.x-p.position.x,at.y-p.position.y-1,at.z-p.position.z),
     ignored:sim.ignoredExitVehicle===body,pair:sim.ignoresPair(sim.playerBody,body),
     clip:render.vehiclePose?.pose.clip??render.nativeCharacter?.reactionName});
   }
   if(now-start<12000)requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 },{handle,jump});
 if(model!==481)await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>{
  const rows=(window as any).__jumpPairs;
  // Wait across several native ticks: a render can already see touchdown
  // before the first grounded ProcessControl tests for release.
  return rows.length>=5&&rows.at(-1).now-rows[0].now>500&&
   rows.slice(-5).every((s:any)=>s.ground&&s.speed<5&&!s.contact);
 },undefined,{timeout:18000});
 const result=await page.evaluate(()=>{
  const rows=(window as any).__jumpPairs,air=rows.filter((s:any)=>!s.ground&&!s.contact&&s.gap>6&&s.speed>5);
  return {first:rows[0],jumped:rows.some((s:any)=>/rollout|getoffback|bike_fallr/.test(s.clip)),
   air:air.length,far:air.at(-1),lost:air.find((s:any)=>!s.pair),anyIgnored:rows.some((s:any)=>s.pair||s.ignored),last:rows.at(-1)};
 });
 console.log(model,passenger,JSON.stringify(result));
 if(jump){
  expect(result.jumped).toBe(true);
  expect(result.air).toBeGreaterThan(3);
  expect(result.lost).toBeUndefined();
  expect(result.far).toMatchObject({pair:true,ignored:false});
 }else expect(result.anyIgnored).toBe(false);
 expect(result.last).toMatchObject({ground:true,contact:false,pair:false,ignored:false});
 expect(errors).toEqual([]);
});

// 0818 can observe the ejection before CJ's next normal ground check.
// A knock-off starts SimpleFall, whereas a voluntary rollout is still JumpOut.
for(const model of [481,522])test(`0818 at the instant of a road-level ${model} knock-off`,async({page})=>{
 test.setTimeout(90000);
 const handle=await board(page,model);
 const result=await page.evaluate(async handle=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,sim=g.sim;
  const v=m.vehicles.entity(handle),body=v.car.body,frame=()=>new Promise(requestAnimationFrame);
  const deadline=g.gameTimeMs()+5000;
  while(!v.canStepOut()&&g.gameTimeMs()<deadline)await frame();
  if(!v.canStepOut()||sim.playerInAir||w.pedIsInAir(1))throw Error('Expected CJ on stationary ride');
  const sample=()=>({seated:w.pedVehicle(1)===handle,air:w.pedIsInAir(1),probe:sim.playerInAir,ground:sim.player.grounded,
   pair:sim.ignoresPair(sim.playerBody,body),knockedDown:sim.knockdown>0,clip:g.render().nativeCharacter?.reactionName,
   arrestable:g.pedestrians().playerCanBeArrestedOnFoot()});
  if(!v.explosionKnockOff())throw Error('Expected an unprotected rider and clear release position');
  const release=sample();
  // Move the now empty bike clear. A parked bike overlapping the landing
  // point legitimately retains the ignored pair after touchdown.
  const heading=v.heading();
  body.setLinvel({x:9*Math.sin(heading),y:0,z:9*Math.cos(heading)},true);
  const end=g.gameTimeMs()+5000;
  while((!sim.player.grounded||sim.ignoresPair(sim.playerBody,body))&&g.gameTimeMs()<end)await frame();
  return {release,landed:sample()};
 },handle);
 console.log(model,JSON.stringify(result));
 expect(result.release).toMatchObject({seated:false,air:true,probe:false,ground:false,pair:true,knockedDown:true,clip:'bike_fallr',arrestable:true});
 expect(result.landed).toMatchObject({air:false,ground:true,pair:false});
});

for(const passenger of [false,true])test(`596 ${passenger?'passenger':'driver'} road rollout carries car speed into the first grounded sweeps`,async({page})=>{
 test.setTimeout(90000);
 const handle=await board(page,596,passenger);
 await page.evaluate(async handle=>{
  const g=(window as any).__game,m=g.missionForProfiling(),sim=g.sim,p=sim.player;
  const car=m.vehicles.entity(handle),body=car.car.body,deadline=g.gameTimeMs()+5000;
  while((!car.canStepOut()||!car.wheelGround.some(Boolean))&&g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
  if(!car.canStepOut()||!car.wheelGround.some(Boolean))throw Error('Expected a stopped patrol car on the road');
  const ignore=sim.ignoreVehicleOnJump.bind(sim),step=sim.step.bind(sim);
  g.__rollout={sweeps:[]};
  const trace=g.__rollout;
  sim.ignoreVehicleOnJump=(ride:unknown)=>{
   ignore(ride);
   if(ride!==car)return;
   trace.release={car:{...body.linvel()},ped:{...p.jumpMomentum,y:p.verticalSpeed},pair:sim.ignoresPair(sim.playerBody,body),
    ground:p.grounded,air:m.runtime.world.pedIsInAir(1),probe:sim.playerInAir,fall:sim.knockdown>0};
   sim.ignoreVehicleOnJump=ignore;
  };
  sim.step=(dt:number,controls:unknown)=>{
   const grounded=p.grounded,before={...p.jumpMomentum,y:p.verticalSpeed};
   step(dt,controls);
   if(!trace.release)return;
   // Record what the controller asked for. Scenery can shorten the sweep.
   trace.sweeps.push({dt,grounded,before,...sim.lastMove.velocity,arrestable:g.pedestrians().playerCanBeArrestedOnFoot()});
   if(trace.sweeps.length===10)sim.step=step;
  };
  const heading=car.heading();
  body.setLinvel({x:22*Math.sin(heading),y:0,z:22*Math.cos(heading)},true);
 },handle);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>(window as any).__game.__rollout.sweeps.length===10,undefined,{timeout:8000});
 const {release,sweeps}=await page.evaluate(()=>(window as any).__game.__rollout);
 console.log(passenger,JSON.stringify({release,sweeps}));
 expect(release).toMatchObject({pair:true,ground:false,air:false,probe:false,fall:false});
 expect(release.ped).toEqual(release.car);
 expect(sweeps[0].grounded).toBe(false);
 expect(sweeps.some((s:{grounded:boolean})=>s.grounded)).toBe(true);
 expect(Math.hypot(release.car.x,release.car.z)).toBeGreaterThan(15);
 expect(sweeps[0].before).toEqual(release.car);
 for(const sweep of sweeps){
  // A passenger uses the same down timer as SimpleFall but JumpOut
  // alone must not let an officer arrest the occupant on foot.
  expect(sweep.arrestable).toBe(false);
  // Air resistance is speed²/175 in metres per second squared. Once
  // standing, the stride may additionally turn the velocity by 25 m/s².
  // Compare to this step's incoming velocity, after earlier contacts.
  const previous=sweep.before;
  const resistance=(previous.x**2+previous.z**2+previous.y**2)/175;
  const change=Math.hypot(sweep.x-previous.x,sweep.z-previous.z);
  expect(change).toBeLessThanOrEqual((resistance+(sweep.grounded?25:0))*sweep.dt+.01);
 }
});

for(const passenger of [false,true])test(`warping CJ into a ${passenger?'passenger':'driver'} seat cancels an airborne BMX ejection`,async({page})=>{
 test.setTimeout(90000);
 const bike=await board(page,481);
 const result=await page.evaluate(async({bike,passenger})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,sim=g.sim,p=sim.player;
  const car=m.vehicles.create(596,{x:2487,y:-1666,z:-100},0);
  await m.vehicles.whenSettled(car);
  const ride=m.vehicles.entity(bike),body=ride.car.body;
  const state=()=>({seated:w.pedVehicle(1)===car,air:w.pedIsInAir(1),ground:p.grounded,down:sim.knockdown>0,
   recovery:sim.knockdownGetUp>0,carrying:sim.exitCarriesSpeed,pair:sim.ignoresPair(sim.playerBody,body),
   speed:Math.hypot(p.jumpMomentum.x,p.jumpMomentum.z,p.verticalSpeed)});
  const at=body.translation();
  body.setTranslation({...at,y:at.y+30},true);
  body.setLinvel({x:0,y:7,z:-22},true);
  if(!ride.explosionKnockOff())throw Error('Expected a successful ejection');
  const released=state();
  // A direct warp can run before the next change of riding state.
  if(passenger)w.warpPedIntoCarAsPassenger(1,car,0);
  else w.warpPedIntoCar(1,car);
  const warped=state();
  const end=g.gameTimeMs()+200;
  while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  w.warpPedFromCarToCoord(1,2495,-1665,13.5);
  return {released,warped,out:state()};
 },{bike,passenger});
 console.log('reboard',passenger,JSON.stringify(result));
 expect(result.released).toMatchObject({seated:false,ground:false,down:true,recovery:true,carrying:true,pair:true});
 expect(result.released.speed).toBeGreaterThan(20);
 const cleared={down:false,recovery:false,carrying:false,pair:false,speed:0};
 expect(result.warped).toMatchObject({...cleared,seated:true,air:false});
 expect(result.out).toMatchObject({...cleared,seated:false});
});
