import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('remote Tiger reports gunfire and near misses around the firing vehicle, away from CJ',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const handles=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world;
  world.setEnableRcDetonate(false);world.setEnableRcDetonateOnContact(false);
  world.giveRemoteControlledModelToPlayer(0,2491,-1668,13.5,0,564);
  // Off-axis beside the tank, 1.25 m alongside its forward ray, beside CJ, and a civilian to release.
  return [[2486,1668],[2492.25,1664],[2507,1680],[2494,1671]].map(([x,z])=>{
   const floor=g.groundAt(x,z,20);if(floor===null)throw Error('Missing Grove Street terrain');
   return m.peds.create(4,'MALE01',{x,y:-z,z:floor+1}) as number;
  });
 });
 await page.waitForFunction(ids=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(m.runtime.world.getRemoteControlledCar(0));
  return car?.remoteControlled&&car.wheelsOnGround===4&&Math.abs(car.body.linvel().y)<.1&&!g.state().terrainHold&&ids.every(id=>m.peds.entity(id));
 },handles,{timeout:45000});
 const before=await page.evaluate(ids=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,weapons=g.weapons(),traffic=g.traffic();
  const car=m.vehicles.entity(w.getRemoteControlledCar(0)),listeners=ids.slice(0,3),ambient=m.peds.entity(ids[3]);
  w.setTimeScale(.2);w.setPlayerControl(0,true);
  for(const h of listeners)w.setPedSenseRange(h,10);
  w.markPedNoLongerNeeded(ids[3]);
  // Sample 080E in the real script pass. A page poll can miss the event before mission events clear.
  const program:number[]=[];
  for(let i=0;i<32;i++){
   program.push(1,0,4,0);
   for(let j=0;j<3;j++)program.push(0x0e,8,3,j,0,3,8+3*i+j,0);
  }
  const t=r.start(0,[],{space:Uint8Array.from([...program,0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;
  listeners.forEach((h,i)=>t.locals.setInt32(4*i,h,true));
  for(let slot=8;slot<104;slot++)t.locals.setInt32(4*slot,-1,true);
  const trace=weapons.onTrace,heard=traffic.gunShot;
  const rounds:{ms:number;muzzle:number[]}[]=[],reports:any[]=[];
  const point=(p:any)=>[p.x,p.y,p.z];
  weapons.onTrace=(a:any,b:any,source:string)=>{
   if(source==='aircraft')rounds.push({ms:g.gameTimeMs(),muzzle:point(a)});
   trace?.(a,b,source);
  };
  traffic.gunShot=(shot:any)=>{
   // The barrel stays at the original firing point. The queued source can move before service.
   const q=car.body.translation(),o=shot.origin;
   reports.push({vehicle:shot.sourceVehicle,active:shot.sourceBody===car.body&&car.body.isValid(),player:shot.byPlayer,type:shot.sourcePedType??null,
    silent:shot.silent,gap:Math.hypot(q.x-o.x,q.y-o.y,q.z-o.z),muzzle:point(shot.muzzle)});
   heard.call(traffic,shot);
  };
  g.finishHearing=()=>{
   weapons.onTrace=trace;traffic.gunShot=heard;w.setTimeScale(1);
   const events=Array.from({length:32},(_,i)=>listeners.map((_,j)=>t.locals.getInt32((8+3*i+j)*4,true))).filter(row=>row[0]!==-1);
   const result={rounds,reports,events,ambient:ambient.highestEvent?.type,live:g.pedestrians().people.includes(ambient),
    health:ids.slice(0,3).map(h=>m.peds.entity(h).health),faults:g.state().subsystemFaults};
   w.removeRCBuggy();return result;
  };
  const p=g.sim.player.position,q=car.body.translation();
  return {separation:Math.hypot(p.x-q.x,p.z-q.z),ambient:!ambient.mission,health:listeners.map(h=>m.peds.entity(h).health)};
 },handles);
 expect(before.separation).toBeGreaterThan(20);expect(before.ambient).toBe(true);
 await page.keyboard.down('ControlLeft');
 await page.evaluate(async()=>{
  const g=(window as any).__game,end=g.gameTimeMs()+190;
  while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
 });
 await page.keyboard.up('ControlLeft');
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,end=g.gameTimeMs()+200;
  while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  return g.finishHearing();
 });
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.world.isPlayerInRemoteMode(0));
 console.log('Tiger hearing',JSON.stringify(result));
 expect(errors).toEqual([]);expect(result.faults).toEqual([]);expect(result.health).toEqual(before.health);
 expect(result.rounds.length).toBeGreaterThanOrEqual(2);
 expect(result.events).toContainEqual([15,49,0]);
 expect(result.events.every((row:number[])=>![15,49].includes(row[2]))).toBe(true);
 const last=result.events.findLastIndex((row:number[])=>row.includes(15)||row.includes(49));
 expect(result.events.slice(last+1)).toContainEqual([0,0,0]);
 expect(result.live).toBe(true);expect(result.ambient).toBe(15);
 expect(result.reports).toHaveLength(result.rounds.length);
 for(const [i,round] of result.rounds.entries()){
  if(i)expect(round.ms-result.rounds[i-1].ms).toBeGreaterThan(60);
  expect(result.reports[i]).toEqual({vehicle:true,active:true,player:false,type:null,silent:false,
   gap:expect.closeTo(0,5),muzzle:round.muzzle});
 }
});
