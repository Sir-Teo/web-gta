import {Quaternion,Vector3} from 'three';
import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a planted satchel follows a turning vehicle and detonates at its new location',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
 // Use a level stretch of the dock. Next to the starting house the car
 // can land across the stairs or an ambient vehicle during the throw.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return !g.state().terrainHold&&p.grounded&&Math.abs(p.position.x+1624)<1;
 });
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  w.givePedWeapon(1,39,2);w.setPedCurrentWeapon(1,39);
  w.setCharHeading(1,90);g.render().yaw=Math.PI/2;
  return m.vehicles.create(507,{x:p.x-3.3,y:-p.z,z:p.y},0);
 });
 await page.waitForFunction(car=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car);
  return v&&!v.waitingForCollision&&v.wheelsOnGround===4&&Math.abs(v.body.linvel().y)<.2&&g.weapons().inventory.selected===39;
 },car,{timeout:30000});
 await page.keyboard.press('ControlLeft',{delay:125});
 await page.waitForFunction(()=>(window as any).__game.weapons().projectiles.some((p:any)=>p.weapon===39&&p.stuck),undefined,{timeout:5000});
 const pose=()=>page.evaluate(car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(car),c=v.body.translation();
  const charge=g.weapons().projectiles.find((p:any)=>p.weapon===39),p=charge.position;
  return {x:p.x,y:-p.z,z:p.y,dx:p.x-c.x,dy:c.z-p.z,dz:p.y-c.y,q:{...v.body.rotation()},time:g.gameTimeMs()};
 },car);
 const planted=await pose();
 expect(planted.dx).toBeGreaterThan(.75);
 expect(planted.dx).toBeLessThan(1.4);
 // Sample during continuous movement too. A charge drawn from the previous
 // physics step can appear correct once the carrier has stopped.
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.setVehicleForwardSpeed(car,9),car);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+150,planted.time);
 const moving=await pose();
 const local=(s:typeof planted)=>new Vector3(s.dx,s.dz,-s.dy).applyQuaternion(new Quaternion().copy(s.q).invert());
 expect(Math.abs(moving.y-planted.y)).toBeGreaterThan(.5);
 expect(local(moving).distanceTo(local(planted))).toBeLessThan(.06);
 await page.evaluate(car=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.vehiclePosition(car);
  w.setVehicleForwardSpeed(car,0);
  w.setPedCurrentWeapon(1,40);w.setCarCoordinatesNoOffset(car,p.x-12,p.y,p.z);w.setVehicleHeading(car,180);
 },car);
 await page.waitForFunction(t=>{const g=(window as any).__game;return g.weapons().inventory.selected===40&&g.gameTimeMs()>t+200;},moving.time);
 const moved=await pose();
 expect(moved.x).toBeLessThan(planted.x-13);
 expect(local(moved).distanceTo(local(planted))).toBeLessThan(.06);
 await page.keyboard.press('ControlLeft',{delay:125});
 await expect.poll(()=>page.evaluate(({planted,moved})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const blast=({x,y,z}:typeof moved)=>w.explosionInArea(0,{x:x-.4,y:y-.4,z:z-.4},{x:x+.4,y:y+.4,z:z+.4});
  return [blast(planted),blast(moved),g.weapons().projectiles.some((p:any)=>p.weapon===39)];
 },{planted,moved})).toEqual([false,true,false]);
 expect(errors).toEqual([]);
});
