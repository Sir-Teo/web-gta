import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('0713 holds the pillion task through a Micro SMG reload, resumes and stops on empty',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const start=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,gun=g.weapons(),inv=gun.inventory;
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const deadline=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)){
   if(g.gameTimeMs()>deadline)throw Error('Missing bike or driver');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,true);
  w.removeAllPedWeapons(1);
  w.givePedWeapon(1,31,80);
  w.givePedWeapon(1,28,5);
  w.setPedCurrentWeapon(1,28);
  w.warpPedIntoCarAsPassenger(1,id,0);
  // SET_CHAR_AMMO caps the magazine, then only raises the total.
  w.setPedAmmo(1,28,1);
  w.setPedAmmo(1,28,5);
  w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
  const render=g.render();
  render.yaw=0;
  while(!gun.ready||render.vehiclePose?.pose?.clip!=='pass_driveby_fwd'){
   if(g.gameTimeMs()>deadline)throw Error('Pillion did not start aiming');
   await frame();
  }
  const traces:any[]=[],trace=gun.onTrace;
  gun.onTrace=(from:any,to:any,owner:string)=>{
   if(owner==='player')traces.push({at:g.gameTimeMs(),weapon:inv.selected,...inv.ammo.get(28),reload:inv.reloading,status:w.scriptTaskStatus(1,0x0713)});
   trace?.(from,to,owner);
  };
  g.pillionReload={traces,trace};
  const duration=g.carEntry().clips.peek('bike_dbz','pass_driveby_fwd').duration;
  return {driver,id,weapon:inv.selected,...inv.ammo.get(28),shots:inv.shots,status:w.scriptTaskStatus(1,0x0713),duration};
 });
 expect(start).toMatchObject({weapon:28,clip:1,reserve:4});
 await page.keyboard.down('ControlLeft');
 const result=await page.evaluate(async({id,driver,duration})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,gun=g.weapons(),inv=gun.inventory;
  const {traces,trace}=g.pillionReload;
  const status=()=>w.scriptTaskStatus(1,0x0713);
  const deadline=g.gameTimeMs()+6000,reloadStatuses=new Set<number>(),poses=new Set<string>();
  let maxTime=0,fade=false,seated=true,sameWeapon=true,dryAt:number|undefined;
  while(g.gameTimeMs()<deadline){
   await new Promise(requestAnimationFrame);
   seated&&=w.vehicleDriver(id)===driver&&w.pedInPassengerSeat(id,0)===1;
   sameWeapon&&=inv.selected===28&&w.pedActiveWeapon(1).type===28;
   if(inv.reloading>0){
    const pose=g.render().vehiclePose?.pose;
    poses.add(pose?.clip);
    if(pose?.clip==='pass_driveby_fwd'){
     maxTime=Math.max(maxTime,pose.seconds);
     fade||=pose.seconds>=duration&&pose.overlay?.clip==='bikes_passenger'&&pose.overlay.amount>0;
    }
    reloadStatuses.add(status());
   }
   if(w.pedWeaponAmmo(1,28)===0){
    const now:number=g.gameTimeMs();
    dryAt??=now;
    if(now-dryAt>600)break;
   }
  }
  gun.onTrace=trace;
  const dryStatus=status();
  w.clearPedTasks(1);
  await new Promise(requestAnimationFrame);
  return {traces,seated,sameWeapon,shots:inv.shots,...inv.ammo.get(28),rifle:w.pedWeaponAmmo(1,31),
   reloadStatuses:[...reloadStatuses],maxTime,fade,poses:[...poses],dryStatus,cleared:status(),faults:g.state().subsystemFaults};
 },start);
 await page.keyboard.up('ControlLeft');
 console.log('0713 reload',JSON.stringify({start,result}));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({seated:true,sameWeapon:true,shots:start.shots+5,clip:0,reserve:0,rifle:80,dryStatus:1,cleared:7,faults:[]});
 expect(result.traces).toHaveLength(5);
 expect(result.traces[0]).toMatchObject({weapon:28,clip:0,reserve:4,status:1});
 expect(result.traces[0].reload).toBeGreaterThan(0);
 expect(result.traces[1].at-result.traces[0].at).toBeGreaterThanOrEqual(result.traces[0].reload*1000-17);
 for(const [i,shot] of result.traces.slice(1).entries())
  expect(shot).toMatchObject({weapon:28,clip:3-i,reserve:0,reload:0,status:1});
 expect(start.status).toBe(1);
 expect(result.reloadStatuses).toEqual([1]);
 // A reload skips the .4333 rewind and plays the return to its authored end.
 expect(result.maxTime).toBeCloseTo(start.duration,4);
 expect(result.fade).toBe(true);
});
