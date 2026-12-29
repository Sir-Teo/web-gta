import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {stageTraffic} from './ambientDriver';

test('shots fired on foot reach seated listeners and report near misses separately',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),p=w.pedPosition(1);
  // The driven car is on the ray. A lone passenger and a short-range driver are to its sides.
  const cars=[0,7,-7].map(x=>m.vehicles.create(492,{x:p.x+x,y:p.y+10,z:p.z+3},0));
  await Promise.all(cars.map(v=>m.vehicles.whenSettled(v)));
  for(const v of cars)w.freezeVehiclePosition(v,true);
  const seat=(i:number,role:'driver'|0)=>m.peds.createInCar(4,'MALE01',cars[i],role) as number;
  const listeners=[seat(0,'driver'),seat(0,0),seat(1,0),seat(2,'driver')];
  while(!listeners.every(h=>m.peds.entity(h)))await new Promise(requestAnimationFrame);
  for(const [i,h] of listeners.entries())w.setPedSenseRange(h,i===3?4:30);
  const npc=m.peds.create(4,'MALE01',{x:p.x-4,y:p.y+18,z:p.z});
  w.givePedWeapon(1,22,60);w.setPedCurrentWeapon(1,22);
  const guns=g.weapons();
  while(!guns.ready||guns.inventory.selected!==22||!m.peds.entity(npc)?.actor)await new Promise(requestAnimationFrame);
  const shot=async(kind:'player'|'behind'|'ray'|'npc')=>{
   const deadline=g.gameTimeMs()+150;
   while(g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
   // Fire above the roofs to exercise the actual instant-hit path without striking either occupant.
   const from={x:p.x,y:p.z+10,z:-p.y};
   if(kind==='npc'){
    const at=w.pedPosition(npc);
    crowd.gunShot({x:at.x,y:at.z+2,z:-at.y},true,m.peds.entity(npc).id);
   }else if(kind==='behind')crowd.gunShot(from,true);
   else{
    const dir={x:0,y:0,z:kind==='ray'?-1:1};
    const spread=guns.aimSpread;
    guns.aimSpread=(v:unknown)=>v;
    try{
     guns.fireInstantHit(guns.inventory.weapon,guns.inventory.info(),from,dir,g.sim.playerBody,30,'onFoot',
      {start:from,front:dir,end:{...from,z:from.z+dir.z*30}});
    }finally{guns.aimSpread=spread;}
   }
   return listeners.map(h=>w.getCharHighestPriorityEvent(h));
  };
  const loud=await shot('player'),behind=await shot('behind'),front=await shot('npc');
  const group=w.createGroup();w.setGroupLeader(group,1);w.setGroupMember(group,listeners[0]);
  const grouped=await shot('player'),nearMiss=await shot('ray');
  w.removeGroup(group);
  const other=w.createGroup();w.setGroupLeader(other,npc);w.setGroupMember(other,listeners[0]);
  const npcGroup=await shot('npc');
  return {loud,behind,front,grouped,nearMiss,npcGroup};
 });
 expect(result).toEqual({loud:[15,0,15,0],behind:[0,0,0,0],front:[15,0,15,0],npcGroup:[0,0,15,0],grouped:[0,0,15,0],nearMiss:[49,49,15,0]});
});

test('a borrowed traffic driver keeps ambient hearing for shots fired by CJ',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=g.scanVehicle;
  const h=w.vehicleDriver(m.vehicles.handleFor(car,car.modelId));
  w.setPedSenseRange(h,1);
  const p=g.sim.player.position,q=car.body.translation();
  g.pedestrians().gunShot({...p,y:p.y+1},false);
  return {ambient:!m.peds.isMissionRider(h),distance:Math.hypot(p.x-q.x,p.z-q.z),heard:w.getCharHighestPriorityEvent(h)};
 });
 expect(result.distance).toBeGreaterThan(1);
 expect(result).toMatchObject({ambient:true,heard:15});
});
