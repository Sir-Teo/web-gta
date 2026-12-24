import {expect,type Page} from '@playwright/test';

// Fly the Rustler using the same keyboard controls as the player. The mission
// owns its checkpoints, physics, grade, results screen and lesson progression.
function flightControls(page:Page){
 const aircraft=()=>page.evaluate(()=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),plane=g.fleet()?.occupiedPlane;
  return {plane:plane?.snapshot(),time:g.gameTimeMs(),control:mission.playerControl,
   scriptAir:plane&&mission.runtime.world.vehicleIsInAirProper(mission.vehicles.handleOf(plane)),
   playerAir:mission.world.playerPed().vehicle?.inAirProper(),
   checkpoint:mission.runtime.game.checkpoints.all[0]?.position};
 });
 const held=new Set<string>();
 const hold=async(key:string,on:boolean)=>{
  if(on===held.has(key))return;
  if(on){await page.keyboard.down(key);held.add(key);}
  else{await page.keyboard.up(key);held.delete(key);}
 };
 const release=async()=>{for(const key of held)await hold(key,false);};
 let previous:{pitch:number;time:number}|undefined;
 const steerPitch=async(q:{w:number;x:number;y:number;z:number},time:number,target:number,damping:number,enabled:boolean)=>{
  const pitch=Math.asin(Math.max(-1,Math.min(1,2*(q.w*q.x-q.y*q.z))));
  const rate=previous?(pitch-previous.pitch)*1000/Math.max(16,time-previous.time):0;
  previous={pitch,time};
  const error=target-pitch-rate*damping;
  await hold('ArrowDown',enabled&&error>.05);
  await hold('ArrowUp',enabled&&error<-.05);
 };
 return {aircraft,hold,release,steerPitch};
}

export async function flyTakeoff(page:Page){
 const {aircraft,hold,release,steerPitch}=flightControls(page);
 expect(await aircraft()).toMatchObject({plane:{grounded:true},scriptAir:false,playerAir:false});
 const seen=new Set<number>();
 let retracted=false,gearUp=false;
 await hold('KeyW',true);
 try{
  const deadline=Date.now()+75000;
  while(Date.now()<deadline){
   const sample=await aircraft(),{plane,time,checkpoint}=sample;
   if(!sample.control||!plane?.occupied)break;
   if(!retracted&&plane.position.y>=27){
    expect(sample).toMatchObject({plane:{grounded:false},scriptAir:true,playerAir:true});
    await page.keyboard.press('Digit2');retracted=true;
   }
   gearUp ||= plane.gearUp;
   if(checkpoint)seen.add(checkpoint.x);
   const target=checkpoint??{x:-383.79,y:2502.31,z:147.09};
   const distance=Math.hypot(target.x-plane.position.x,target.y+plane.position.z);
   const desired=Math.atan2(target.z+2-plane.position.y,Math.max(90,distance-130));
   const targetPitch=Math.max(-.34,Math.min(.48,desired+.06));
   await steerPitch(plane.rotation,time,targetPitch,.36,!plane.grounded||plane.airspeed>=24);
   await page.waitForTimeout(130);
  }
 }finally{await release();}
 expect(gearUp).toBe(true);
 expect(seen.size).toBe(3);
}

export async function flyLanding(page:Page){
 const {aircraft,hold,release,steerPitch}=flightControls(page);
 expect(await aircraft()).toMatchObject({plane:{gearUp:true,grounded:false},scriptAir:true,playerAir:true});

 let throttle=false,braking=false,seenApproach=false,landed=false;
 try{
  const deadline=Date.now()+65000;
  while(Date.now()<deadline){
   const sample=await aircraft(),{plane,time,checkpoint}=sample;
   if(process.env.SWEEP_LANDING_TRACE)console.log('APPROACH',JSON.stringify({time,control:sample.control,p:plane?.position,speed:plane?.airspeed,velocity:plane?.velocity,checkpoint,grounded:plane?.grounded}));
   if(!sample.control||!plane?.occupied)break;
   seenApproach ||= !!checkpoint;
   const approaching=!seenApproach||!!checkpoint;
   if(plane.grounded){
    expect(sample).toMatchObject({plane:{gearUp:false},scriptAir:false,playerAir:false});
    landed=true;
    braking ||= plane.position.x>289;
   }
   const target=approaching?(checkpoint??{x:-81.36,z:33.3}):{x:95,z:16.7};
   const desired=Math.atan2(target.z+2-plane.position.y,Math.max(75,target.x-plane.position.x-32));
   const lift=approaching?.12:plane.altitude<6&&plane.velocity.y< -4?.15:.01;
   const targetPitch=Math.max(-.29,Math.min(.21,desired+lift));
   await steerPitch(plane.rotation,time,targetPitch,.4,!plane.grounded);
   const approachSpeed=approaching?35:23;
   if(plane.grounded)throttle=!braking&&plane.airspeed<11;
   else if(plane.airspeed<approachSpeed-2)throttle=true;
   else if(plane.airspeed>approachSpeed+2)throttle=false;
   const brakingWithPedal=plane.grounded?(braking?plane.airspeed>3:plane.airspeed>13):!approaching&&plane.airspeed>27;
   await hold('KeyW',throttle);
   await hold('Space',plane.grounded&&braking);
   await hold('KeyS',brakingWithPedal);
   await page.waitForTimeout(130);
  }
 }finally{await release();}
 expect(landed).toBe(true);
}
