import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 492 Greenwood mass 1600, collision multiplier .675. The strike meets COL
// piece 5 (driver's front door) on its hit frame, after the animation step.
for(const {weapon,proof,health,initial=1000} of [
 {weapon:0,proof:'none',health:997.6061401367188},
 {weapon:5,proof:'none',health:991.1326293945312},
 {weapon:5,proof:'none',initial:1,health:1},
 {weapon:0,proof:'melee',health:1000},
 {weapon:5,proof:'collision',health:991.1326293945312},
])test(`CJ hits the Greenwood's driver door with a ${weapon?'bat':'fist'}${initial===1?' at 1 HP':proof==='none'?'':' against '+proof+' proof'}`,async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const handle=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(492,{x:2501,y:-1680,z:-100},0));
 await page.waitForFunction(h=>{
  const g=(window as any).__game,car=g.missionForProfiling().vehicles.entity(h);
  if(car?.wheelsOnGround!==4)return false;
  const v=car.body.linvel();
  return Math.hypot(v.x,v.y,v.z)<.1;
 },handle,{timeout:20000});
 await page.evaluate(async({handle,weapon,proof})=>{
  const {meleeStrikeProbes,meleeColliderContact}=await import('/src/combat/meleeContact.ts' as string);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=g.weapons(),car=m.vehicles.entity(handle);
  // Bat_1 advances farther than the bare-handed jab. Start clear of the door.
  const t=car.body.translation(),x=t.x-(weapon?2.10:1.94),z=t.z-.25;
  g.placePlayer(x,g.groundAt(x,z,16)+.025,z);g.turnPlayer(Math.PI/2);
  r.game.stats.set(21,200);r.game.stats.set(23,50);
  r.world.givePedWeapon(1,weapon,1);r.world.setPedCurrentWeapon(1,weapon);
  r.world.setVehicleProofs(handle,{melee:proof==='melee',bullet:false,fire:false,explosion:false,collision:proof==='collision'});
  const swing=w.onMeleeSwing,resolve=w.resolveStrike,crime=w.onCrime,crimes:number[]=[];
  const sample=()=>({health:car.health,doors:[...car.damageState.doors],last:r.world.vehicleLastWeaponDamage(handle),
   byCJ:r.world.vehicleWasDamagedByPed(handle,1),wrecked:car.wrecked,occupied:car.occupied});
  w.onCrime=function(id:number,...args:unknown[]){crimes.push(id);return crime?.call(this,id,...args);};
  w.onMeleeSwing=function(...args:unknown[]){g.carSwing=w.nowMs;return swing.apply(this,args);};
  w.resolveStrike=function(strike:any){
   const {player,world,playerBody}=g.sim,v=car.body.linvel(),before=sample();
   // Read the intersected piece from the live COL before the game applies damage.
   const probe=meleeStrikeProbes(player.position,player.heading,strike.stage)[0];
   const hit=meleeColliderContact(world,probe,strike.stage.radius,playerBody,(c:any)=>c.parent()?.handle===car.body.handle);
   const piece=hit&&car.pieceOf(hit.collider.handle);
   const result=resolve.call(this,strike);
   g.carContact={elapsed:w.nowMs-g.carSwing,combo:strike.combo,move:strike.move,piece,before,after:sample(),crimes:[...crimes],
    speed:Math.hypot(v.x,v.y,v.z)};
   return result;
  };
 },{handle,weapon,proof});
 // Placement can precede the next 17-tick vehicle scan. Start the swing
 // once the live scanner has actually seen the parked car.
 await page.waitForFunction(({handle,weapon})=>{
  const g=(window as any).__game,w=g.weapons(),car=g.missionForProfiling().vehicles.entity(handle);
  return w.ready&&w.inventory.selected===weapon&&g.sim.player.grounded&&car&&w.meleeVehicles().includes(car);
 },{handle,weapon});
 // Set the low-health car up immediately before the swing. It can still burn
 // down later, but the hit itself must leave it alive and unattributed.
 if(initial===1)await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setVehicleHealth(h,1),handle);
 await page.keyboard.press('ControlLeft');
 const hit=await (await page.waitForFunction(()=>(window as any).__game.carContact,undefined,{timeout:5000})).jsonValue();
 expect(hit.speed).toBeLessThan(.1);
 expect(hit).toMatchObject({combo:weapon?'BBALLBAT':'UNARMED',move:0,piece:5});
 expect(hit.elapsed).toBeCloseTo((weapon?11:5)*1000/30,0);
 expect(hit.before).toMatchObject({health:initial,occupied:false,wrecked:false,last:-1,byCJ:false});
 expect(hit.before.doors[2]).toBe(0);
 const credited=health<initial;
 expect.soft(hit.after.health).toBeCloseTo(health,4);
 expect.soft(hit.after).toMatchObject({occupied:false,wrecked:false,last:credited?weapon:-1,byCJ:credited});
 expect.soft(hit.after.doors).toEqual([0,0,proof==='melee'?0:2,0,0,0]);
 expect.soft(hit.crimes.filter((id:number)=>id===21)).toHaveLength(1);
 expect.soft(hit.crimes).not.toContain(20);
});
