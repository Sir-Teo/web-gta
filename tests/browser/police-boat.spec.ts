import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a visible patrol follows a water link after stand-down and pursues again with the same crew',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game;
  g.placePlayer(2695,3,2745);
  (await g.fleet().spawnBoat(453,2695,2745,0)).finishEnter();
  g.setWantedLevel(2);
 });
 await page.waitForFunction(()=>[...(window as any).__game.police().marine.keys()].some(h=>h.pilot?.mission===21),undefined,{timeout:25000});
 const patrol=await page.evaluateHandle(()=>{
  const g=(window as any).__game,p=g.police(),h=[...p.marine.keys()].find(h=>h.pilot?.mission===21);
  const visible=p.canSpawn;
  p.canSpawn=()=>false;
  g.setWantedLevel(0);
  return {h,driver:p.marine.get(h),start:h.body.translation(),visible};
 });
 await page.waitForFunction(({h,driver,start})=>{
  const p=h.body.translation(),link=driver.cruise?.link;
  return h.pilot?.mission===1&&h.pilot.cruiseSpeed===8&&link?.from.water&&link.to.water&&
   driver.cruise.next?.to.water&&h.trafficControls?.gas>0&&!h.trafficControls.handbrake&&Math.hypot(p.x-start.x,p.z-start.z)>1;
 },patrol,{timeout:14000});
 await page.evaluate(()=> (window as any).__game.setWantedLevel(2));
 await page.waitForFunction(({h,driver})=>h.pilot?.mission===21&&h.pilot.cruiseSpeed===15&&
  (window as any).__game.police().marine.get(h)===driver&&!driver.cruise,patrol,{timeout:6000});
 await page.evaluate(()=> (window as any).__game.setWantedLevel(0));
 await page.waitForFunction(({h})=>h.pilot?.mission===1,patrol);
 const volleys=await page.evaluate(()=>{
  const g=(window as any).__game;
  g.setWantedLevel(1);
  return g.weapons().fixedGunVolleys;
 });
 await page.waitForFunction(({h,driver})=>h.pilot?.mission===4&&h.pilot.cruiseSpeed===25&&
  driver.block?.link?.from.water&&driver.block?.next?.to.water,patrol,{timeout:6000});
 expect(await page.evaluate(()=> (window as any).__game.weapons().fixedGunVolleys)).toBe(volleys);
 await page.evaluate(()=> (window as any).__game.setWantedLevel(0));
 await page.waitForFunction(({h})=>h.pilot?.mission===1,patrol);
 // Stage a diagonal encounter inside the 10 x/y limits, outside a
 // ten-metre circle. Distinct vitals identify the driver after release.
 await page.evaluate(({h,driver})=>{
  const g=(window as any).__game,p=g.fleet().occupiedBoat.body.translation();
  driver.health=83;driver.armour=17;
  h.body.setTranslation({x:p.x+8,y:h.body.translation().y,z:p.z+8},true);
  h.body.setLinvel({x:0,y:0,z:0},true);
  g.setWantedLevel(1);
 },patrol);
 await page.waitForFunction(({h})=>{
  const g=(window as any).__game;
  return !h.lawEnforcer&&!g.police().marine.has(h)&&
   g.pedestrians().scanPeds.some((p:any)=>p.officer&&p.health===83&&p.armour===17&&!p.patrolBoat);
 },patrol,{timeout:6000});
 await page.evaluate(({visible})=>{
  const g=(window as any).__game;
  g.police().canSpawn=visible;
  g.setWantedLevel(0);
  g.placePlayer(2460,3,2360);
 },patrol);
 await page.waitForFunction(()=>!(window as any).__game.police().marine.size);
});

test('a marine patrol follows the occupied boat, circles CJ in the water and stands down',async({page})=>{
 test.setTimeout(115000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(()=>page.evaluate(()=>!!(window as any).__game.police()?.paths),{timeout:30000}).toBe(true);
 await page.evaluate(async()=>{
  const g=(window as any).__game;
  g.placePlayer(2695,3,2745);
  const boat=await g.fleet().spawnBoat(453,2695,2745,0);
  boat.finishEnter();
  g.setWantedLevel(2);
 });
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,p=g.police(),h=[...p.marine.keys()][0] as any;
  const views=[...g.occupants().views.keys()].filter((k:string)=>k.startsWith('marine-'));
  const crowd=g.pedestrians(),crew=crowd.scanPeds.filter((person:any)=>person.patrolBoat);
  const officer=h&&crew.find((person:any)=>person.patrolBoat===h);
  const position=officer?.actor.player.position,deck=officer&&crowd.boatOfficerFeet(h);
  return {model:h?.modelId,mission:h?.pilot?.mission,speed:h?.pilot?.cruiseSpeed,active:h?.lawEnforcer,
   driver:h&&views.includes(`marine-driver:${h.body.handle}`),views:views.length,volleys:g.weapons().fixedGunVolleys,officers:crew.length,
   supported:!!officer&&p.sim.ignoresPair(officer.body,h.body),
   aboard:!!deck&&Math.hypot(position.x-deck.x,position.y-deck.y,position.z-deck.z)<.55,
   pistol:officer?.copWeapon,fired:Number.isFinite(officer?.gunFight?.lastAttack),swimming:p.sim.player.swimming,count:p.marine.size,error:p.error};
 });
 await expect.poll(state,{timeout:22000}).toMatchObject({model:430,mission:21,speed:15,active:true,driver:true,aboard:true,supported:true,pistol:'pistol'});
 await expect.poll(async()=>(await state()).volleys,{timeout:22000}).toBeGreaterThan(0);
 await expect.poll(state,{timeout:16000}).toMatchObject({fired:true,aboard:true});
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.fleet().occupiedBoat.finishExit({x:2704,y:.05,z:2745});
 });
 await expect.poll(state,{timeout:12000}).toMatchObject({swimming:true,mission:64,speed:10,aboard:true});
 // Reboard to end the swim task, then leave on a dry firing frame.
 await page.evaluate(()=>{
  const g=(window as any).__game;
  [...g.fleet().boats].find(boat=>boat.modelId===453).finishEnter();
 });
 await page.waitForFunction(()=>!(window as any).__game.sim.player.swimming,undefined,{timeout:6000});
 // Sample the rendered driver's head. A real hull contact must precede
 // the seated hit query. Use a controlled muzzle and no random spread.
 const hit=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.police(),weapons=g.weapons();
  const [boat,unit]=[...p.marine.entries()][0] as any;
  const driver=()=>weapons.seatedPeds(false,boat.body.handle).find((s:any)=>s.car===boat&&s.kind==='police'&&s.seat===0);
  const target=driver();
  if(!target?.head)throw Error('Missing rendered pilot');
  const before=unit.health+unit.armour;
  const wound=weapons.onSeatedShot(target,10,22,3,'ped',10);
  const loss=before-unit.health-unit.armour;
  const head={...target.head,y:target.head.y+.1};
  const lines=[0,.25,.5].flatMap(slope=>Array.from({length:12},(_,i)=>{
   const scale=1/Math.hypot(1,slope),a=i*Math.PI/6;
   const direction={x:Math.cos(a)*scale,y:-slope*scale,z:Math.sin(a)*scale};
   const origin={x:head.x-8*direction.x,y:head.y-8*direction.y,z:head.z-8*direction.z};
   return {origin,direction};
  }));
  const ray=lines.find(({origin,direction})=>{
   const first=weapons.ray(origin,direction,25,g.sim.playerBody);
   const victim=weapons.seatedHit(origin,direction,25,first?.collider.parent(),g.sim.playerBody);
   return victim?.target.car===boat&&victim.target.seat===0;
  });
  if(!ray)throw Error('No hull contact aligned with the helm');
  const oldMuzzle=weapons.muzzle,oldSpread=weapons.aimSpread;
  try{
   g.fleet().occupiedBoat.finishExit({...ray.origin,y:ray.origin.y-1.3});
   weapons.inventory.give(22,40);weapons.inventory.select(22);
   weapons.aiming=true;weapons.muzzle=()=>ray.origin;weapons.aimSpread=(direction:unknown)=>direction;
   if(!weapons.fire(ray))throw Error('Pistol did not fire');
  }finally{weapons.muzzle=oldMuzzle;weapons.aimSpread=oldSpread;weapons.aiming=false;}
  return {wound,loss,health:unit.health,duty:boat.lawEnforcer,steering:boat.physicsControlled,stillTarget:!!driver()};
 });
 expect(hit).toEqual({wound:'hit',loss:10,health:0,duty:false,steering:false,stillTarget:false});
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.setWantedLevel(0);
  g.placePlayer(2460,3,2360);
 });
 await expect.poll(state,{timeout:12000}).toMatchObject({count:0,views:0,officers:0});
 expect(errors).toEqual([]);
});
