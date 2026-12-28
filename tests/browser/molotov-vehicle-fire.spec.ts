import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const via of ['projectile','020C'] as const)test(`Molotov ${via} ignites vehicles inside the open six-unit box and respects fire proofing`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async via=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,ws=g.weapons();
  // Hold the formation above the reach of AddExplosion's random ground fires. Otherwise
  // a secondary CFire spread roll could light a car outside the direct ignition box.
  const layout=[
   ['centre',0,0],['inside',6-1/64,5.75],['edge',6,0],['outside',0,-6-1/64],
   ['proof',-5.5,5.5],['immune',-5.5,0],['playerOnly',5.5,-5.5],
  ] as const;
  const cars=await Promise.all(layout.map(async([kind,x,y])=>{
   const id=m.vehicles.create(492,{x:2500+x,y:-1680+y,z:36},0);
   await m.vehicles.whenSettled(id);
   w.freezeVehiclePosition(id,true);
   if(kind==='proof')w.setVehicleProofs(id,{fire:true,bullet:false,explosion:false,collision:false,melee:false});
   if(kind==='immune')w.setVehicleCanBeDamaged(id,false);
   if(kind==='playerOnly')w.setVehicleOnlyDamagedByPlayer(id,true);
   const car=m.vehicles.entity(id);
   return {id,kind,car,body:car.car.body};
  }));
  const wait=async(ms:number)=>{
   const start=ws.nowMs;while(ws.nowMs-start<ms)await new Promise(requestAnimationFrame);
  };
  await wait(250);
  const p=cars[0].body.translation();
  let hit={x:p.x,y:p.y+1,z:p.z};
  if(via==='projectile'){
   // Stage only the airborne bottle. The live projectile ray hits the actual Greenwood roof.
   const bottle={id:9000,weapon:18,position:{...p,y:p.y+3},velocity:{x:0,y:-24,z:0},fuse:2,stuck:false,byPlayer:true};
   ws.projectiles.push(bottle);
   const start=ws.nowMs;
   while(ws.projectiles.includes(bottle)&&ws.nowMs-start<500)await new Promise(requestAnimationFrame);
   if(ws.projectiles.includes(bottle)||bottle.position.y<=p.y||bottle.position.y>=p.y+2)throw Error('Bottle missed the roof');
   hit=bottle.position;
  }else{
   // ADD_EXPLOSION x y z 1, then terminate this short non-mission thread.
   const bytes=[0x0c,0x02];
   for(const n of [hit.x,-hit.z,hit.y])bytes.push(6,...new Uint8Array(new Float32Array([n]).buffer));
   bytes.push(4,1,0x4e,0);
   const slot=r.start(0,[],{space:Uint8Array.from(bytes)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),8,1);
  }
  await wait(250);
  const vehicles=Object.fromEntries(cars.map(({kind,car,body})=>{
   const fire=ws.fires.fireOn(car),at=body.translation();
   return [kind,{dx:at.x-hit.x,dy:hit.z-at.z,dz:at.y-hit.y,lit:fire?.target?.kind==='vehicle',
    player:fire?.creator==='player',damaged:car.health<1000,engine:car.onFire}];
  }));
  const point={x:hit.x,y:-hit.z,z:hit.y};
  return {vehicles,burst:ws.explosionSlots.inArea(1,point,point),ground:ws.fires.active.some((f:any)=>!f.target)};
 },via);
 expect(result.burst).toBe(true);
 expect(result.ground).toBe(false);
 const {centre,inside,edge,outside,proof,immune,playerOnly}=result.vehicles;
 expect(inside).toMatchObject({dx:6-1/64,dy:5.75});
 expect(Math.abs(inside.dz)).toBeLessThan(5);
 expect(edge.dx).toBe(6);expect(outside.dy).toBe(-6-1/64);
 for(const hit of [centre,inside])expect(hit).toMatchObject({lit:true,player:via==='projectile',damaged:true,engine:false});
 for(const miss of [edge,outside,proof])expect(miss).toMatchObject({lit:false,damaged:false});
 expect(immune).toMatchObject({lit:true,damaged:false});
 expect(playerOnly).toMatchObject({lit:true,damaged:via==='projectile'});
});

test('a scripted Molotov over submerged sand leaves no slot, scorch or ignition',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(560,1,1906));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.following.pending===null&&g.sim.collisionLoaded(560,1911)&&g.sim.player.grounded;
 });
 const {wet,dry}=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,ws=g.weapons();
  // Both points share Santa Maria's water plane. CJ and the car are within both ignition boxes.
  const id=m.vehicles.create(492,{x:564,y:-1906,z:1.5},0);
  await m.vehicles.whenSettled(id);w.freezeVehiclePosition(id,true);
  const car=m.vehicles.entity(id),scorches:number[]=[],scorch=ws.onScorch;
  ws.onScorch=(at:{y:number})=>{scorches.push(at.y);scorch(at);};
  const burst=async(y:number)=>{
   const point={x:560,y,z:2.75},floor=g.groundAt(560,-y,14),water=ws.waterLevelNoWaves(560,y,floor);
   const before=scorches.length,start=ws.nowMs;
   w.addExplosion(point.x,point.y,point.z,1);
   while(ws.nowMs-start<300)await new Promise(requestAnimationFrame);
   return {floor,water,scorches:scorches.slice(before),slot:ws.explosionSlots.inArea(1,point,point),
    player:!!ws.fires.fireOn('player'),car:!!ws.fires.fireOn(car),health:car.health};
  };
  try{return {wet:await burst(-1911),dry:await burst(-1904)};}
  finally{ws.onScorch=scorch;}
 });
 expect(wet.floor).toBeLessThan(wet.water);
 expect(dry.floor).toBeGreaterThan(dry.water);
 expect(wet).toMatchObject({water:0,scorches:[],slot:false,player:false,car:false,health:1000});
 expect(dry).toMatchObject({water:0,slot:true,player:true,car:true});
 expect(dry.scorches).toHaveLength(1);
 expect(dry.scorches[0]).toBeCloseTo(dry.floor+5,3);
 expect(dry.health).toBeLessThan(1000);
});
