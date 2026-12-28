import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {MISSION_HELI_CRASH_AND_BURN} from '../../src/simulation/nativeHeliAI';
import {MISSION_PLANE_CRASH_AND_BURN} from '../../src/simulation/nativePlaneAI';
import {endStoryMission} from './freeRoam';

test('armed bike, boat and aircraft timers respect immunity and destroy healed vehicles when damage is restored',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const base=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1),base={x:p.x,y:p.y,z:p.z+20},path='/src/engine/scmOpcodes.ts',{scmOpcode}=await import(/* @vite-ignore */ path),op=scmOpcode('SET_ALL_CARS_CAN_BE_DAMAGED'),win=window as any;
  w.setPedCoordinates(1,base.x,base.y,base.z);w.freezePedPosition(1,true);win.__immunityTrace=[];win.__immunityPrior=g.weapons().onExplosion;g.weapons().onExplosion=(position:any,params:any,byPlayer:boolean)=>{win.__immunityTrace.push({position:{...position},byPlayer});win.__immunityPrior?.(position,params,byPlayer);};
  win.__immunityToggle=(enabled:boolean)=>{const code=new Uint8Array([op&255,op>>8,4,enabled?1:0,78,0]),slot=m.runtime.start(0,[],{space:code});slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),20,1);};return base;
 });
 const results:any[]=[];
 for(const model of[461,454,487,476])for(const protection of['global','individual','restored']as const){
  const protectedNow=protection!=='restored';
  const crashMission=model===487?MISSION_HELI_CRASH_AND_BURN:model===476?MISSION_PLANE_CRASH_AND_BURN:undefined;
  const fixture=await page.evaluateHandle(async({model,base,aircraft})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   // Keep CJ outside the 25 m boat and aircraft blasts between runs.
   const h=m.vehicles.create(model,{x:base.x+32,y:base.y,z:base.z+1},0);
   await m.vehicles.whenSettled(h);
   // Freeze before the first physics step. Airborne aircraft must sample the ground
   // while held or their initial grounded flag can turn expiry into an instant wreck.
   w.freezeVehiclePosition(h,true);
   const v=m.vehicles.entity(h),start=g.gameTimeMs();
   const read=()=>({health:v.health,wrecked:v.wrecked,dead:w.vehicleIsDeadForScript(h),armed:v.bombTimerMs,creator:v.explosionByPlayer,
    mission:v.heliPilot?.mission??v.planePilot?.mission??0,crashing:!!v.crashing,height:v.car.body.translation().y,
    trace:(window as any).__immunityTrace.slice()});
   let first:{grounded:boolean;altitude:number}|undefined;
   if(aircraft){
    // Exclude the independent burning-aircraft rocket effect when the timer starts a descent.
    v.random=()=>.5;
    const after=v.afterStep;
    v.afterStep=function(){
     const result=after.call(this);
     first={grounded:v.grounded,altitude:v.altitude};
     v.afterStep=after;
     return result;
    };
   }
   return {h,read,first:()=>first,ready:()=>g.gameTimeMs()>=start+600&&v.car.body.isEnabled()&&(!aircraft||!!first)};
  },{model,base,aircraft:crashMission!==undefined});
  await page.waitForFunction(({ready})=>ready(),fixture,{timeout:12000});
  const {h,first}=await fixture.evaluate(({h,first})=>({h,first:first()}));
  if(crashMission!==undefined){
   expect(first?.grounded,`model ${model} frozen above the street`).toBe(false);
   expect(first?.altitude).toBeGreaterThan(10);
  }
  const setup=await page.evaluate(({h,protectedNow,protection})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(h),win=window as any;
   if(!v.car.body.isEnabled())throw new Error(`Collision disabled for model ${v.modelId}`);
   if(g.sim.player.health<=0)throw new Error(`CJ died before model ${v.modelId}`);
   win.__immunityTrace=[];g.weapons().explode(v.car.body.translation(),2,undefined,true);
   const armed=v.bombTimerMs,creator=v.bombDetonatedByPlayer;
   if(protection==='individual')m.runtime.world.setVehicleCanBeDamaged(h,false);else win.__immunityToggle(false);
   if(!protectedNow)win.__immunityToggle(true);
   return{armed,creator,health:v.health,canBeDamaged:v.canBeDamaged};
  },{h,protectedNow,protection});
  expect(setup.creator).toBe(true);
  expect(setup.armed).toBeGreaterThanOrEqual(1000);expect(setup.health).toBe(protection==='individual'?0:300);expect(setup.canBeDamaged).toBe(!protectedNow);
  await expect.poll(()=>page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).bombTimerMs,h),{timeout:12000}).toBe(0);
  const expiry=await fixture.evaluate(({read})=>read());
  expect(expiry.trace[0].byPlayer).toBe(true);
  if(!protectedNow)expect(expiry.creator).toBe(true);
  if(crashMission!==undefined){
   // A refused timer never schedules a crash. A restored NPC starts mission
   // 58 for the Maverick or 57 for the Rustler and stays alive until impact.
   expect(expiry).toMatchObject({armed:0,mission:protectedNow?0:crashMission,crashing:!protectedNow,dead:false,wrecked:false,
    health:protection==='global'?300:0});
   expect(expiry.trace).toHaveLength(1);
   if(!protectedNow){
    await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.freezeVehiclePosition(h,false),h);
    await page.waitForFunction(({read})=>read().wrecked,fixture,{timeout:15000});
   }
  }
  const result=await fixture.evaluate(({read})=>read());
  if(crashMission!==undefined&&!protectedNow){
   expect(result).toMatchObject({crashing:false,dead:true,wrecked:true});
   expect(result.height).toBeLessThan(expiry.height-10);
  }
  expect(result.health).toBe(protection==='global'?300:0);expect(result.wrecked).toBe(!protectedNow);
  if(protectedNow)expect(result.trace.length).toBe(1);
  else{
   // Bikes and boats explode on expiry. A later aircraft fire has its own creator at +0xb58.
   const finalCreator=crashMission===undefined;
   expect(result.creator).toBe(finalCreator);
   expect(result.trace.length).toBeGreaterThanOrEqual(2);
   expect(result.trace.slice(1).every((e:any)=>e.byPlayer===finalCreator)).toBe(true);
  }
  await page.evaluate(()=>(window as any).__immunityToggle(true));
  if(protectedNow){
   await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>=start+400,await page.evaluate(()=>(window as any).__game.gameTimeMs()));
   const restored=await fixture.evaluate(({read})=>read());
   expect(restored.trace).toHaveLength(1);
   expect(restored).toMatchObject({armed:0,dead:false,wrecked:false,crashing:false,mission:0});
  }
  results.push({model,protection,protectedNow,first,setup,expiry,...result});await page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.delete(h),h);
  await fixture.dispose();
 }
 await page.evaluate(()=>{const g=(window as any).__game;g.weapons().onExplosion=(window as any).__immunityPrior;g.missionForProfiling().runtime.world.freezePedPosition(1,false);});writeFileSync('artifacts/vehicle-destruction-immunity.json',JSON.stringify(results,null,2));expect(errors).toEqual([]);
});
