import {expect,test} from '@playwright/test';
import {STAT_PEOPLE_YOUVE_WASTED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test('a piloted rotor hits a mission attachment once and spares a protected attachment and passenger',async({page},info)=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const scene=await page.evaluateHandle(async stat=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const vehicle=m.vehicles.create(487,{...p,z:p.z+15},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);w.setHeliBladesFullSpeed(vehicle);
  const heli=m.vehicles.entity(vehicle);
  const attached=(x:number)=>m.peds.createOnCar(4,'MALE01',vehicle,{x,y:0,z:2.45});
  const victim=attached(4),protectedPed=attached(-4),passenger=m.peds.createInCar(4,'MALE01',vehicle,0);
  const targets=()=>g.weapons().attachedPeds();
  const kills=()=>m.runtime.game.stats.get(stat);
  const read=(handle:number)=>{
   const ped=m.peds.entity(handle),ride=m.peds.rideOf(handle);
   return {health:w.pedHealth(handle),dead:m.peds.isDead(handle),weapon:w.pedLastWeaponDamage(handle),
    aircraft:w.pedLastDamagedBy(handle)?.vehicle===vehicle,aboard:ride?.vehicle===vehicle,
    offset:ride?.offset?.x,seat:ride?.seat,held:!!ped?.diedInSeat,clip:ped?.clip?.name};
  };
  const sample=()=>({frame:g.gameFrame(),kills:kills(),pilot:heli.occupied,victim:read(victim),protectedPed:read(protectedPed),passenger:read(passenger)});
  return {g,m,w,vehicle,heli,victim,protectedPed,passenger,targets,sample};
 },STAT_PEOPLE_YOUVE_WASTED);
 // Both standing poses cross the 487 blade plane while the pilot seat is empty.
 await page.waitForFunction(({m,heli,victim,protectedPed,passenger,targets})=>{
  const blade=heli.body.translation().y+2.54979;
  return m.peds.entity(passenger)&&[victim,protectedPed].every(id=>targets().find((t:any)=>t.rider===m.peds.entity(id))
   ?.hitSpheres()?.some((s:any)=>Math.abs(s.center.y-blade)<s.radius));
 },scene,{timeout:30000});
 const start=await scene.evaluate(({w,vehicle,victim,protectedPed,sample})=>{
  w.setPedCollision(victim,false);
  w.setPedProofs(protectedPed,{collision:true,fire:false,bullet:false,explosion:false,melee:false});
  const before=sample();
  w.warpPedIntoCar(1,vehicle);w.setHeliBladesFullSpeed(vehicle);
  return before;
 });
 expect(start).toMatchObject({pilot:false,victim:{health:100,offset:4},protectedPed:{health:100,offset:-4},passenger:{health:100,seat:0}});
 await expect.poll(()=>scene.evaluate(({g})=>g.gameFrame())).toBeGreaterThan(start.frame+12);
 const disabled=await scene.evaluate(({sample,w,victim})=>{
  const before=sample();w.setPedCollision(victim,true);return before;
 });
 expect(disabled).toMatchObject({pilot:true,kills:start.kills,victim:{health:100,weapon:-1,aboard:true}});
 await expect.poll(()=>scene.evaluate(({g})=>g.gameFrame())).toBeGreaterThan(disabled.frame+12);
 const after=await scene.evaluate(({sample})=>sample());
 await info.attach('attachment.json',{body:JSON.stringify({start,disabled,after,errors}),contentType:'application/json'});
 expect(after).toMatchObject({pilot:true,kills:start.kills+1,
  victim:{health:0,dead:true,weapon:50,aircraft:true,aboard:true,offset:4,held:true,clip:'ko_shot_front'},
  protectedPed:{health:100,weapon:-1,aircraft:false,aboard:true,offset:-4},
  passenger:{health:100,weapon:-1,aircraft:false,aboard:true,seat:0}});
 await page.screenshot({path:info.outputPath('rotor-attachment.png')});
 expect(errors).toEqual([]);
});
