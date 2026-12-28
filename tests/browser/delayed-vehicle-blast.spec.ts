import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {EXPLOSION} from '../../src/combat/nativeExplosion';
import {MISSION_HELI_CRASH_AND_BURN} from '../../src/simulation/nativeHeliAI';
import {endStoryMission} from './freeRoam';

test('delayed blasts keep their creator through expiry and a Maverick ground fire has a separate source',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const base=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,p=w.pedPosition(1),base={x:p.x,y:p.y,z:p.z+20};w.setPedCoordinates(1,base.x,base.y,base.z);w.freezePedPosition(1,true);
  return base;
 });
 const results:any[]=[];
 for(const [model,type] of [[461,EXPLOSION.car],[454,EXPLOSION.boat],[464,EXPLOSION.rcVehicle],[487,EXPLOSION.aircraft]] as const)for(const byPlayer of[false,true]){
  const fixture=await page.evaluateHandle(async({model,base,type,byPlayer})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapons=g.weapons();
   // A boat blast reaches 25 m. Keep CJ outside it so a hospital respawn
   // cannot stream out a later fixture while the timers are running.
   // Stagger the heights so the previous blast's live slot cannot match this one.
   const h=m.vehicles.create(model,{x:base.x+32,y:base.y,z:base.z+(byPlayer?3:1)},0);
   await m.vehicles.whenSettled(h);
   w.freezeVehiclePosition(h,true);
   const v=m.vehicles.entity(h),prior=weapons.onExplosion,start=g.gameTimeMs();
   // Keep the independent, random burning-aircraft rocket effect out of this sequence.
   if(model===487)v.random=()=>.5;
   const trace:{position:{x:number;y:number;z:number};byPlayer:boolean;vehicleBlast:boolean}[]=[];
   const read=()=>({timer:v.bombTimerMs,creator:v.explosionByPlayer,crashing:!!v.crashing,mission:v.heliPilot?.mission??v.planePilot?.mission??0,
    height:v.car.body.translation().y,wrecked:v.wrecked,dead:w.vehicleIsDeadForScript(h),trace:trace.slice()});
   return {ready:()=>g.gameTimeMs()>=start+600&&v.car.body.isEnabled(),read,release:()=>w.freezeVehiclePosition(h,false),arm:()=>{
    if(!v.car.body.isEnabled())throw new Error(`Collision disabled for model ${model}`);
    if(g.sim.player.health<=0)throw new Error(`CJ died before model ${model}`);
    weapons.onExplosion=(position:any,params:any,creator:boolean)=>{
     const point={x:position.x,y:-position.z,z:position.y};
     trace.push({position:{...position},byPlayer:creator,vehicleBlast:weapons.explosionSlots.inArea(type,point,point)});
     prior?.(position,params,creator);
    };
    // The live game loop handles the countdown and vehicle destruction.
    weapons.explode(v.car.body.translation(),2,undefined,byPlayer);
    return {health:v.health,timer:v.bombTimerMs,creator:v.bombDetonatedByPlayer};
   },dispose:()=>{weapons.onExplosion=prior;m.vehicles.delete(h);}};
  },{model,base,type,byPlayer});
  await page.waitForFunction(({ready})=>ready(),fixture,{timeout:12000});
  const armed=await fixture.evaluate(({arm})=>arm());
  expect(armed.health).toBe(0);expect(armed.timer).toBeGreaterThanOrEqual(1000);expect(armed.timer).toBeLessThanOrEqual(3047);expect(armed.creator).toBe(byPlayer);
  await page.waitForFunction(({read})=>read().timer===0,fixture,{timeout:12000});
  const expiry=await fixture.evaluate(({read})=>read());
  expect(expiry.creator).toBe(byPlayer);
  expect(expiry.trace[0]).toMatchObject({byPlayer,vehicleBlast:false});
  if(model===487){
   // CHeli::BlowUpCar starts mission 58. Ground impact later uses the fire
   // creator at +0xb58, which the timed blast did not set.
   expect(expiry).toMatchObject({mission:MISSION_HELI_CRASH_AND_BURN,crashing:true,wrecked:false,dead:false});
   expect(expiry.trace).toHaveLength(1);
   await fixture.evaluate(({release})=>release());
   await page.waitForFunction(({read})=>read().wrecked,fixture,{timeout:15000});
  }else{
   expect(expiry).toMatchObject({mission:0,crashing:false,wrecked:true,dead:true});
   expect(expiry.trace.length).toBeGreaterThan(1);
  }
  const result=await fixture.evaluate(({read})=>read()),finalCreator=model===487?false:byPlayer;
  expect(result).toMatchObject({timer:0,creator:finalCreator,wrecked:true,dead:true,crashing:false});
  if(model===487)expect(result.height).toBeLessThan(expiry.height-10);
  expect(result.trace[1]).toMatchObject({byPlayer:finalCreator,vehicleBlast:true});
  expect(result.trace.slice(1).every(e=>e.byPlayer===finalCreator)).toBe(true);
  results.push({model,byPlayer,armed,expiry,...result});
  await fixture.evaluate(({dispose})=>dispose());await fixture.dispose();
 }
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.freezePedPosition(1,false));
 writeFileSync('artifacts/delayed-vehicle-blast.json',JSON.stringify(results,null,2));expect(errors).toEqual([]);
});
