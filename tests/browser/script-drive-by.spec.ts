import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
test('a script rider fires its Tec-9 at a car-relative point, spends its ammo, and ends the task outside abort range',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const made=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position,m=g.missionForProfiling();
  return {car:m.vehicles.create(596,{x:p.x+8,y:-p.z+8,z:-100},0),target:m.vehicles.create(596,{x:p.x+8,y:-p.z+22,z:-100},0),at:{x:p.x+8,y:-p.z+8}};});
 for(const h of [made.car,made.target])await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),h,{timeout:60000});
 const rider=await page.evaluate(c=>(window as any).__game.missionForProfiling().peds.createInCar(7,'MALE01',c,0),made.car);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),rider,{timeout:60000});
 const shooting=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedIsShooting(h),rider);
 expect(await shooting()).toBe(false);
 const DRIVE_BY=0x0713;
 const health=()=>page.evaluate(t=>(window as any).__game.missionForProfiling().vehicles.entity(t).health,made.target);
 const before=await health();
 const arm=await page.evaluate(({h,c,t,op})=>{
  const m=(window as any).__game.missionForProfiling(),{world:w}=m.runtime;
  w.freezeVehiclePosition(c,true);w.freezeVehiclePosition(t,true);
  const body=m.vehicles.entity(t).car.body,turn={x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2};
  body.setRotation(turn,true);body.setNextKinematicRotation(turn);
  const at=body.translation();
  w.givePedWeapon(h,32,3);w.setPedAccuracy(h,100);
  w.givePedScriptedTask(h,{kind:'driveBy',targetPed:-1,targetVehicle:t,x:.25,y:0,z:0,radius:25,type:0,rightHandCarSeat:true,fireRate:100},op);
  return {type:w.pedActiveWeapon(h).type,ammo:w.pedWeaponAmmo(h,32),aim:{x:at.x,y:at.y,z:at.z-.25}};
 },{h:rider,c:made.car,t:made.target,op:DRIVE_BY});
 expect(arm).toMatchObject({type:32,ammo:3});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedIsShooting(h),rider,{timeout:60000});
 const aim=await page.evaluate(h=>(window as any).__game.missionForProfiling().peds.entity(h).driveBy.aimPoint,rider);
 for(const axis of ['x','y','z'] as const)expect(aim[axis]).toBeCloseTo(arm.aim[axis],3);
 await expect.poll(health,{timeout:60000}).toBeLessThan(before);
 const firing=()=>page.evaluate(({h,t})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.peds.entity(h);
  return {shots:r.driveBy?.shots,ammo:m.runtime.world.pedWeaponAmmo(h,32),
   damageWeapon:m.vehicles.entity(t).lastWeaponDamage,modelReady:!!r.weapon?.asset};
 },{h:rider,t:made.target});
 const spent={shots:3,ammo:0,damageWeapon:32,modelReady:true};
 await expect.poll(firing,{timeout:20000}).toEqual(spent);
 await page.waitForTimeout(1000);
 expect(await firing()).toEqual(spent);
 await page.evaluate(t=>{
  const body=(window as any).__game.missionForProfiling().vehicles.entity(t).car.body,at=body.translation(),away={...at,z:at.z-50};
  body.setTranslation(away,true);body.setNextKinematicTranslation(away);
 },made.target);
 await expect.poll(()=>page.evaluate(h=>!!(window as any).__game.missionForProfiling().peds.entity(h).driveBy,rider)).toBe(false);
 expect(await shooting()).toBe(false);
 const faults:string[]=[];page.on('console',m=>{if(m.type()==='error'&&m.text().includes('scriptDriveBys'))faults.push(m.text());});
 const victim=await page.evaluate(({x,y})=>(window as any).__game.missionForProfiling().peds.create(4,'MALE01',{x:x+20,y,z:-100}),made.at);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),victim,{timeout:60000});
 const retasked=await page.evaluate(({h,t,car,op})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,r=m.peds.entity(h);
  const order=(targetPed:number,targetVehicle:number,radius:number)=>w.givePedScriptedTask(h,{
   kind:'driveBy',targetPed,targetVehicle,x:0,y:0,z:0,radius,type:0,rightHandCarSeat:true,fireRate:100,
  },op);
  w.setPedAmmo(h,32,3);
  order(-1,-1,50);const pointTask=r.driveBy;
  order(-1,-1,100);const keptPoint=r.driveBy===pointTask&&r.driveBy.radius===50;
  order(-1,car,50);const keptPointAgainstVehicle=r.driveBy===pointTask;
  w.clearPedTasks(h);const cleared=!r.driveBy;
  order(-1,car,50);const carTask=r.driveBy;
  order(-1,car,100);const replacedCar=r.driveBy!==carTask&&r.driveBy.radius===100;
  order(t,-1,60);const pedTask=r.driveBy;
  order(t,car,100);const keptPed=r.driveBy===pedTask&&r.driveBy.target.handle===t&&r.driveBy.radius===60;
  return {keptPoint,keptPointAgainstVehicle,cleared,replacedCar,keptPed};
 },{h:rider,t:victim,car:made.target,op:DRIVE_BY});
 expect(retasked).toEqual({keptPoint:true,keptPointAgainstVehicle:true,cleared:true,replacedCar:true,keptPed:true});
 await page.evaluate(t=>(window as any).__game.missionForProfiling().runtime.world.deletePed(t),victim);
 await page.waitForTimeout(1500);
 expect(faults).toEqual([]);
 expect(errors).toEqual([]);
});

test('a zero-offset drive-by traces through the live target spine, not its script origin',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position,R=g.RAPIER,ground=p.y+20;
  g.sim.world.createCollider(R.ColliderDesc.cuboid(18,.5,5).setTranslation(p.x+8,ground-.5,p.z));
  const car=m.vehicles.create(492,{x:p.x+4,y:-p.z,z:ground},90);
  const target=m.peds.create(7,'MALE01',{x:p.x+16,y:-p.z,z:ground});
  return {car,target};
 });
 await page.waitForFunction(({car,target})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(target);
  return m.vehicles.entity(car)?.car.body.isEnabled()&&p?.view.hasHitSpheres&&!p.collisionWait;
 },made,{timeout:30000});
 const rider=await page.evaluate(car=>(window as any).__game.missionForProfiling().peds.createInCar(8,'MALE01',car,0),made.car);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),rider,{timeout:20000});
 await page.evaluate(({car,target,rider})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{world}=m.runtime,w=g.weapons();
  world.freezeVehiclePosition(car,true);world.freezePedPosition(target,true);
  const body=m.vehicles.entity(car).car.body,old=w.npcBulletLine;
  w.npcBulletLine=function(...args:any[]){
   if(args[3]?.handle===body.handle){
    const p=m.peds.entity(target),spine=p.view.bonePosition(3),task=m.peds.entity(rider).driveBy;
    g.__targetedRound={from:{...args[0]},direction:{...args[1]},spine,origin:task.aimPoint};
    w.npcBulletLine=old;
   }
   return old.apply(this,args);
  };
  world.givePedWeapon(rider,32,1);world.setPedAccuracy(rider,100);
  world.givePedScriptedTask(rider,{kind:'driveBy',targetPed:target,targetVehicle:-1,x:0,y:0,z:0,radius:40,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
 },{...made,rider});
 const round=await (await page.waitForFunction(()=>(window as any).__game.__targetedRound,undefined,{timeout:15000})).jsonValue();
 const miss=({x,y,z}:{x:number;y:number;z:number})=>{
  const {from,direction}=round,dx=x-from.x,dy=y-from.y,dz=z-from.z;
  return Math.hypot(dy*direction.z-dz*direction.y,dz*direction.x-dx*direction.z,dx*direction.y-dy*direction.x);
 };
 expect(miss(round.spine)).toBeLessThan(.001);
 expect(miss(round.origin)).toBeGreaterThan(.1);
 expect(errors).toEqual([]);
});
