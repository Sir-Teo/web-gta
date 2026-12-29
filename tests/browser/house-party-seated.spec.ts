import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet,stopDrawing} from './freeRoam';

test('House Party ally tracks the driver through dismount and never redirects to CJ',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await stopDrawing(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // MUSIC5 +5826 / +5846 and +6334 / +6354 on Grove Street. Select the
  // first matching models from the two script arrays. Keep background traffic out.
  const car=m.vehicles.create(566,{x:2453.1,y:-1663,z:12.3},0);
  await m.vehicles.whenSettled(car);
  w.setVehicleHeading(car,217.2);
  w.freezeVehiclePosition(car,true);
  w.setVehicleProofs(car,{bullet:true,fire:true,explosion:false,collision:false,melee:false});
  const driver=m.peds.createInCar(24,103,car,'driver');
  const leader=m.peds.create(26,107,{x:2465.3,y:-1654.6,z:12.2});
  const ally=m.peds.create(26,106,{x:2467.4,y:-1657.7,z:12.2});
  // CJ stands in the line of fire until the first shot.
  g.placePlayer(2460.495,g.groundAt(2460.495,1660.223,25)+.025,1660.223);
  w.setPedProofs(1,{bullet:true,fire:false,explosion:false,collision:false,melee:false});
  return {car,driver,leader,ally};
 });
 await page.waitForFunction(({driver,ally,leader})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.entity(driver)?.rider&&[ally,leader].every(h=>m.peds.entity(h)?.pedScanner&&!m.peds.entity(h).collisionWait);
 },ids);
 await page.evaluate(({driver,ally,leader})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // The two groups are independent of CJ's group. The driver has no attack
  // orders. Extra health allows a dismount after shots through the glass.
  const friends=w.createGroup(2),rivals=w.createGroup(2);
  w.setGroupLeader(friends,leader);w.setGroupMember(friends,ally);w.setGroupLeader(rivals,driver);
  w.setPedHealth(driver,500);
  w.setCharHeading(ally,107);w.givePedWeapon(ally,32,3000);
  w.setRelationship(0,26,0);w.setRelationship(0,26,26);
 },ids);
 await page.waitForFunction(({ally,driver})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(ally);
  return p?.weapon?.info.type===32&&m.world.scriptPedCarried(p).driveScan?.scan?.pedEntries.some((ref:any)=>ref?.body===m.peds.entity(driver));
 },ids);
 const result=await page.evaluate(async({ally,driver,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),p=m.peds.entity(ally);
  const frame=()=>new Promise(requestAnimationFrame),now=()=>g.gameTimeMs(),start=now();
  const shots:any[]=[],invalid:any[]=[],tracked:any[]=[],initialAmmo=w.pedWeaponAmmo(ally,32);
  const live=(ped:any)=>{const q=m.world.scriptPedMatrix(ped)?.position;return q?{x:q.x,y:q.z,z:-q.y}:ped.actor?.player.position;};
  const dist=(a:any,b:any)=>Math.hypot(a.x-b.x,a.z-b.z);
  let phase='seated';
  const oldShot=crowd.onShot,oldGun=crowd.stepPedGun;
  const health=g.sim.player.health,armour=g.sim.player.armour;
  const marker={mission:p.mission,gang:p.gang??null,follow:p.follow,busy:crowd.hasScriptTask(p),seat:live(m.peds.entity(driver)),
   allyAt:{...p.actor.player.position},playerAt:{...g.sim.player.position},sameGroup:crowd.sameScriptGroup(p,m.peds.entity(driver)),
   mounted:w.pedVehicle(driver)===car};
  // Passive observers only. No direct calls to the scanner, combat or shooting methods.
  crowd.stepPedGun=function(...args:any[]){
   if(args[0]===p&&args[6]&&(args[9]==='player'||dist(args[3],g.sim.player.position)<2))
    invalid.push([phase,now()-start,args[9],args[3]]);
   return oldGun.apply(this,args);
  };
  crowd.onShot=function(...args:any[]){
   if(args[4]?.id==='ped:'+p.id){
    const aim=args[4].pose.aim,target=m.peds.entity(driver),at=target&&live(target);
    const cj=dist(aim,g.sim.player.position);
    shots.push({phase,t:now()-start,weapon:args[2],toDriver:at&&dist(aim,at),toCJ:cj});
    if(cj<2)invalid.push(['shot',phase,cj]);
   }
   return oldShot?.apply(this,args);
  };
  const wait=async(ms:number,done:()=>boolean)=>{
   const end=now()+ms;
   while(now()<end&&!done()){await frame();}
  };
  try{
   const dm=m.runtime.game.decisionMakers.load(2,false,false);
   w.clearPedDecisionMakerEventResponse(dm,13);
   w.setPedDecisionMaker(ally,dm);
   w.setRelationship(4,26,24);
   await wait(6500,()=>shots.length>0);
   tracked.push({phase,retaliate:p.retaliate,event:p.event?.type,rider:!!p.event?.rider,driverHealth:m.peds.entity(driver)?.health,initialAmmo,playerHealth:g.sim.player.health,ammo:w.pedWeaponAmmo(ally,32),busy:crowd.hasScriptTask(p)});
   phase='dismount';
   g.placePlayer(2469.7,g.groundAt(2469.7,1657,25)+.025,1657);
   w.warpPedFromCarToCoord(driver,2456.5,-1662,-100);
   await wait(5000,()=>{const t=m.peds.entity(driver);return !!t&&!t.rider&&!t.collisionWait;});
   phase='walking';
   const walker=m.peds.entity(driver),exited=!!walker&&!walker.rider;
   if(exited)w.freezePedPosition(driver,true);
   await wait(7000,()=>shots.some(s=>s.phase==='walking'&&s.toDriver<2));
   tracked.push({phase,retaliate:p.retaliate,event:p.event?.type,foe:p.foe===walker,health:walker?.health});
   phase='deleted';
   w.deletePed(driver);
   await wait(1700,()=>false);
   return {marker,tracked,shots,invalid,exited,healthLoss:health-g.sim.player.health,armourLoss:armour-g.sim.player.armour,
    remaining:p.retaliate,elapsed:now()-start};
  }finally{
   crowd.onShot=oldShot;crowd.stepPedGun=oldGun;
  }
 },ids);
 await info.attach('house-party',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.marker).toMatchObject({mission:true,gang:null,follow:false,busy:false,sameGroup:false,mounted:true});
 expect(result.invalid).toEqual([]);
 expect(result.healthLoss).toBe(0);
 expect(result.armourLoss).toBe(0);
 expect(result.exited).toBe(true);
 for(const phase of ['seated','walking'])expect(result.shots.some(s=>s.phase===phase&&s.weapon===32&&s.toDriver<2&&s.toCJ>6),phase).toBe(true);
 expect(result.tracked[0]).toMatchObject({event:36,rider:true,initialAmmo:3000});
 expect(result.tracked[0].ammo).toBeLessThan(3000);
 expect(result.tracked[1]).toMatchObject({event:36,foe:true});
 expect(result.remaining).toBe(0);
});
