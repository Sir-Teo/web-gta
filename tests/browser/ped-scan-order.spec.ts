import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CJ and a pedestrian keep sector tie order through a teleport, collision pass and deletion',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),x=2491,y=-1680,z=g.groundAt(x,-y,30);
  if(z===null)throw new Error('Missing Grove Street ground');
  const create=(dx:number,dy:number)=>m.peds.create(4,18,{x:x+dx,y:y+dy,z});
  return {x,y,z,observer:create(0,5),first:create(14,0),second:create(-14,0)};
 });
 await page.waitForFunction(({observer,first,second})=>{
  const m=(window as any).__game.missionForProfiling();
  return [observer,first,second].every(h=>m.peds.entity(h)?.pedScanner&&!m.peds.entity(h).collisionWait);
 },ids);
 const result=await page.evaluate(async({x,y,z,observer,first,second})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const observers=[1,observer],targets=[first,second],bodies=targets.map(h=>m.peds.entity(h));
  const scans=[crowd.playerPedScanner,m.peds.entity(observer).pedScanner];
  for(const h of [...observers,...targets])w.freezePedPosition(h,true);
  const move=(h:number,dx:number,dy=0)=>w.setPedCoordinates(h,x+dx,y+dy,z);
  move(1,0);move(observer,0,5);
  const orders=()=>scans.map(scan=>scan.entities.filter((p:unknown)=>bodies.includes(p)).map((p:unknown)=>bodies.indexOf(p)));
  const distances=(h:number,handles:number[])=>{
   const from=w.pedPosition(h);
   return handles.map(t=>{
    const at=w.pedPosition(t);
    // Teleports write feet through a float body transform. Compare the
    // squared distances at the native scanner's float precision.
    return Math.fround((at.x-from.x)**2+(at.y-from.y)**2+(at.z-from.z)**2);
   });
  };
  const sample=()=>({orders:orders(),distances:observers.map(h=>distances(h,targets))});
  // A scanner tick every 30 Hz game frame, one refresh per 17 ticks.
  const settle=async()=>{
   const start=g.gameTimeMs();
   while(g.gameTimeMs()<start+650)await new Promise(requestAnimationFrame);
  };
  // Run a full scanner period synchronously to see CWorld::Add's list
  // before the next collision pass reverses it.
  const refresh=()=>{for(let i=0;i<17;i++)crowd.stepPedScanners(g.fleet().cars);};
  move(first,14);move(second,-14);
  await settle();
  const across=sample(); // Native X 2477 is visited before 2505.
  move(first,6);move(second,-6);
  refresh();
  const immediate=sample();
  await settle();
  const settled=sample();
  move(first,6); // Teleporting even to the same point reinserts this body.
  refresh();
  const reinserted=sample();
  await settle();
  const again=sample();
  const indexes=scans.map(s=>[s.entities.indexOf(bodies[0]),s.entities.indexOf(bodies[1])]);
  w.deletePed(second);
  const holes=scans.map((scan,i)=>{
   const [a,b]=indexes[i];
   return a>=0&&b>=0&&scan.entities[a]===bodies[0]&&scan.entities[b]===undefined;
  });
  refresh();
  const remaining=orders(),compact=scans.every(s=>!s.entities.includes(undefined));

  // Put CJ in the same sector as a target. CJ's teleport adds him first
  // in the sector list until collision processing visits both bodies.
  move(observer,0);
  move(first,6);
  move(1,-6);
  const playerTarget=()=>{
   const order=scans[1].entities.filter((p:unknown)=>p==='player'||p===bodies[0])
    .map((p:unknown)=>p==='player'?'CJ':'ped');
   return {distances:distances(observer,[1,first]),order};
  };
  refresh();
  const playerImmediate=playerTarget();
  await settle();
  return {samples:{across,immediate,settled,reinserted,again},holes,remaining,compact,
   playerImmediate,playerSettled:playerTarget()};
 },ids);
 const body=JSON.stringify(result);
 console.log(body);
 await info.attach('ped-scans.json',{body,contentType:'application/json'});
 const {across,immediate,settled,reinserted,again}=result.samples;
 for(const sample of Object.values(result.samples)){
  for(const [a,b] of sample.distances)expect(a).toBe(b);
 }
 expect(across.orders).toEqual([[1,0],[1,0]]);
 expect(immediate.orders).toEqual([[1,0],[1,0]]);
 expect(settled.orders).toEqual([[0,1],[0,1]]);
 expect(reinserted.orders).toEqual([[0,1],[0,1]]);
 expect(again.orders).toEqual([[1,0],[1,0]]);
 expect(result.holes).toEqual([true,true]);
 expect(result.remaining).toEqual([[0],[0]]);
 expect(result.compact).toBe(true);
 expect(result.playerImmediate).toEqual({distances:[36,36],order:['CJ','ped']});
 expect(result.playerSettled).toEqual({distances:[36,36],order:['ped','CJ']});
});
