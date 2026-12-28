import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a dead guard drops a reachable parachute from his ped origin',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 expect(await page.evaluate(()=>(window as any).__game.weapons().inventory.owned.has(46))).toBe(false);
 const guard=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  return m.peds.create(26,'MALE01',{x:p.x+6,y:-p.z,z:p.y}) as number;
 });
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.view.hasHitSpheres&&!p.collisionWait&&p.actor.player.grounded;
 },guard,{timeout:30000});
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // DESERT9 issues one persistent parachute to the guard in the cargo bay.
  w.givePedWeapon(h,46,1);
  w.setPedDeathWeaponsPersist(h,true);
  const original=m.deadPedPickupCoordsAt;
  type Point={x:number;y:number;z:number};
  let sample:{at:Point;origin:Point;spot:Point}|undefined;
  m.deadPedPickupCoordsAt=(at:Point,command?:string)=>{
   const spot=original.call(m,at,command);
   if(!command||command==='CreateDeadPedWeaponPickups')sample={at,origin:w.pedPosition(h),spot};
   return spot;
  };
  try{
   w.killPed(h);
   const until=g.gameTimeMs()+5000;
   while(g.gameTimeMs()<until){
    const drop=g.state().drops.find((d:any)=>d.weapon===46);
    if(sample&&drop){
     const {spot,origin}=sample;
     return {...sample,drop:drop.position as Point,ground:w.groundZFor3DCoord(spot.x,spot.y,origin.z) as number};
    }
    await new Promise(requestAnimationFrame);
   }
   throw new Error('No parachute drop after the guard died');
  }finally{m.deadPedPickupCoordsAt=original;}
 },guard);
 const {at,origin,spot,drop,ground}=result;
 expect(at).toEqual(origin);
 expect(Math.hypot(spot.x-at.x,spot.y-at.y)).toBeCloseTo(1.5,3);
 expect(spot.z).toBeCloseTo(ground+.5,3);
 // CPickups::GenerateNewOne stores each coordinate in eighths of a metre.
 const compressed=(v:number)=>Math.trunc(Math.fround(v)*8)/8;
 expect(drop).toEqual({x:compressed(spot.x),y:compressed(spot.z+.3),z:compressed(-spot.y)});
 await page.evaluate(({drop,ground})=>(window as any).__game.placePlayer(drop.x,ground+.025,drop.z),{drop,ground});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.weapons().inventory.owned.has(46)&&!g.state().drops.some((d:any)=>d.weapon===46);
 },undefined,{timeout:10000});
 const equipment=await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  // The drop carries half the street total rounded down (zero). Collection
  // supplies one parachute, which counts even though it has no magazine.
  const pickup=w.pedWeaponInSlot(1,11);
  w.givePedWeapon(1,46,1);
  const repeated=w.pedWeaponAmmo(1,46);
  w.givePedWeapon(1,44,300);
  return {pickup,repeated,old:w.pedWeaponAmmo(1,46),goggles:w.pedWeaponAmmo(1,44)};
 });
 expect(equipment).toEqual({pickup:{type:46,ammo:1,model:371},repeated:2,old:0,goggles:300});
 expect(errors).toEqual([]);
});
