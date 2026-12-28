import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const opcode=scmOpcode('TASK_GO_TO_COORD_ANY_MEANS');
async function stage(page:Page,driving:boolean,cruise:number,locked=false){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(locked=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const z=locked?1725.5:1733.75;
  g.placePlayer(2485,g.groundAt(2485,z,20)+.025,z);
  // The locked SUV straddles the sidewalk route. Its driver door is east, opposite the goal.
  const spot=locked?{x:2478.5,y:-1724.8,z:-100}:{x:2481,y:-1732.25,z:-100};
  return m.vehicles.create(400,spot,locked?180:90) as number;
 },locked);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(h);
  return v?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(v)&&g.sim.player.grounded;
 },car);
 const goal={x:driving?2451:2423,y:-1732.25,z:13};
 await page.evaluate(({car,driving,goal,opcode,cruise})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=r.world;
  w.setPlayerControl(0,false);
  if(driving)w.warpPedIntoCar(1,car);
  w.setVehicleCruiseSpeed(car,cruise);
  w.setVehicleDrivingStyle(car,4);
  // 0603 CJ, target XYZ, PEDMOVE_WALK, no named vehicle. No separate drive or exit command.
  const bytes=new Uint8Array(34),v=new DataView(bytes.buffer);
  v.setUint16(0,opcode,true);
  [1,goal.x,goal.y,goal.z,4,-1].forEach((arg,i)=>{
   const at=2+5*i,point=i>=1&&i<=3;
   bytes[at]=point?6:1;
   if(point)v.setFloat32(at+1,arg,true);else v.setInt32(at+1,arg,true);
  });
  v.setUint16(32,0x004e,true);
  r.start(0,[],{space:bytes});
 },{car,driving,goal,opcode,cruise});
 if(!driving){
  // Keep the SUV mission-owned until the initial FollowNodeRoute has begun.
  await page.waitForFunction(op=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
   return w.scriptTaskStatus(1,op)===1&&w.pedIsOnFoot(1)&&g.sim.player.moveBlend===1;
  },opcode);
  await page.evaluate(({car,locked})=>{
   const m=(window as any).__game.missionForProfiling();
   if(locked)m.runtime.world.setVehicleDoorLock(car,2);
   m.vehicles.markNoLongerNeeded(car);
  },{car,locked});
 }
 return {car,goal,opcode};
}

for(const {driving,cruise,covered,from} of [
 {driving:true,cruise:15,covered:true,from:'the driver seat'},
 {driving:false,cruise:15,covered:true,from:'a walk near a released car'},
 {driving:true,cruise:4,covered:false,from:'a slow drive stopping short of a clear target'},
])test('CJ uses 0603 from '+from+' and finishes on foot',async({page})=>{
 test.setTimeout(90000);
 const args=await stage(page,driving,cruise);
 const read=()=>page.evaluate(({car,goal,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  const p=w.pedPosition(1),c=w.vehiclePosition(car),task=g.scriptCars().missions.get(v);
  // Project onto the SUV's actual horizontal basis and test the unpadded COL footprint.
  const {boundsMin:min,boundsMax:max}=v.nativeBody,f=v.worldPoint({x:0,y:1,z:0}).sub(v.car.body.translation());
  const length=Math.hypot(f.x,f.z),dx=goal.x-c.x,dz=c.y-goal.y;
  const localX=(dz*f.x-dx*f.z)/length,localY=(dx*f.x+dz*f.z)/length;
  const covered=min.x<localX&&localX<max.x&&min.y<localY&&localY<max.y;
  return {t:g.gameTimeMs(),status:w.scriptTaskStatus(1,opcode),phase:g.carEntry().phase,
   x:c.x,y:c.y,p,covered,foot:w.pedIsOnFoot(1),blend:g.sim.player.moveBlend,distance:Math.hypot(p.x-goal.x,p.y-goal.y),
   driving:w.pedVehicle(1)===car&&w.vehicleDriver(car)===1,scripted:v.scriptDriven,still:m.world.scriptVehicleStill(v),
   style:task?.style,cruise:task?.cruise,target:task?.goal.x,mode:task?.kind,
   errors:[...m.snapshot().skipped,...m.gaveUp,...g.state().subsystemFaults]};
 },args);
 let logAt=0,previous='',entry=driving,drove=false,exit=false,walk=false;
 let start:{x:number;y:number}|undefined;
 await expect.poll(async()=>{
  const s=await read();
  const key=JSON.stringify([s.status,s.phase,s.scripted,s.foot,s.mode]);
  if(previous!==key||s.t>=logAt){logAt=s.t+3000;console.log('CJ 0603',JSON.stringify(s));previous=key;}
  if(!driving&&s.phase==='getIn'&&s.status===1)entry=true;
  if(s.status===1&&s.driving&&s.scripted&&s.target===args.goal.x&&s.style===0&&s.cruise===cruise&&s.x<2475)drove=true;
  if(drove&&s.status===1&&s.phase==='getOut'&&s.still)exit=true;
  if(exit&&s.status===1&&s.foot){
   start??=s.p;
   if(s.blend===1)walk=true;
  }
  // HasCircledTarget can end a blocked walk after CJ passes both axes of the goal.
  const goal=args.goal,crossed=!!start&&(start.x-goal.x)*(s.p.x-goal.x)<0&&(start.y-goal.y)*(s.p.y-goal.y)<0;
  const arrived=s.covered?crossed&&Math.abs(s.p.z-goal.z)<2:s.distance<.6;
  return {entry,drove,exit,walk,status:s.status,foot:s.foot,arrived,covered:s.covered,scripted:s.scripted,errors:s.errors};
 },{timeout:45000,intervals:[100]}).toEqual({entry:true,drove:true,exit:true,walk:true,status:7,foot:true,arrived:true,covered,scripted:false,errors:[]});
 expect(await page.evaluate(car=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(car);
  return {...g.scriptCars().autopilotSettings(c),active:!!c.autopilot};
 },args.car)).toEqual({cruiseSpeed:cruise,drivingStyle:4,active:false});
});

test('CJ tries a locked car once under 0603 and completes the route on foot',async({page})=>{
 test.setTimeout(120000);
 const args=await stage(page,false,15,true);
 let logAt=0,previous='',locked=false,resumed=false,rounded=false,retried=false,rode=false;
 await expect.poll(async()=>{
  const s=await page.evaluate(({car,goal,opcode})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
   const v=m.vehicles.entity(car),c=w.vehiclePosition(car);
   return {t:g.gameTimeMs(),phase:g.carEntry().phase,status:w.scriptTaskStatus(1,opcode),
    p,distance:Math.hypot(p.x-goal.x,p.y-goal.y),walking:g.sim.player.moveBlend===1,
    beside:p.x-c.x>v.nativeBody.boundsMax.x,passing:Math.abs(p.x-c.x)<.75&&
     (c.y-p.y>v.nativeBody.boundsMax.y||c.y-p.y<v.nativeBody.boundsMin.y),
    onFoot:w.pedIsOnFoot(1),seated:w.pedVehicle(1)!==undefined,driven:v.scriptDriven,
    errors:[...m.snapshot().skipped,...m.gaveUp,...g.state().subsystemFaults]};
  },args);
  const key=JSON.stringify([s.status,s.phase,s.passing]);
  if(previous!==key||s.t>=logAt){logAt=s.t+3000;console.log('CJ locked',JSON.stringify(s));previous=key;}
  // 044B also excludes an active entry task (424ea0–c0). A try at
  // a locked door can clear it without ever occupying the driver seat.
  if(s.phase==='locked'&&s.status===1&&s.beside&&!s.onFoot)locked=true;
  if(locked&&!s.phase&&s.status===1&&s.onFoot&&s.walking&&s.distance>50)resumed=true;
  if(resumed&&s.passing)rounded=true;
  if(locked&&s.phase&&(s.phase!=='locked'||resumed))retried=true;
  if(s.seated||s.driven)rode=true;
  return {locked,resumed,rounded,retried,rode,arrived:s.distance<.6,status:s.status,errors:s.errors};
 },{timeout:90000,intervals:[150]}).toEqual({locked:true,resumed:true,rounded:true,retried:false,rode:false,arrived:true,status:7,errors:[]});
});
