import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('bullets puncture only the exposed motorcycle or quad wheel and respect a protected tyre',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await page.waitForFunction(()=>(window as any).__game?.state().player.grounded);
 await endStoryMission(page);
 const base=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,p=w.pedPosition(1);
  const base={x:p.x,y:p.y,z:p.z+20};
  w.setPedCoordinates(1,base.x,base.y,base.z);w.freezePedPosition(1,true);
  w.givePedWeapon(1,31,1000);w.setPedCurrentWeapon(1,31);
  return base;
 });
 await page.waitForFunction(()=>(window as any).__game.weapons().ready);
 for(const model of [461,471,481]){
  const id=await page.evaluate(async({base,model})=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
   const id=m.vehicles.create(model,{x:base.x+7,y:base.y,z:base.z+1},0);
   await m.vehicles.whenSettled(id);w.freezeVehiclePosition(id,true);
   return id;
  },{base,model});
  await page.waitForFunction(id=>(window as any).__game.missionForProfiling().vehicles.entity(id)?.body.isEnabled(),id);
  const shoot=async(index:number,protectedTyre=false)=>{
   await page.waitForTimeout(300);
   const result=await page.evaluate(({id,index,protectedTyre})=>{
    const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(id);
    const wheel=v.wheelSupports[index],p=v.worldPoint(wheel.center);
    w.setVehicleCanBurstTyres(id,!protectedTyre);
    const fired=g.fireAt(p.x,p.y,p.z);
    return {fired,model:v.modelId,index,tyres:[0,1,2,3,4].map(i=>w.vehicleTyreIsBurst(id,i)),health:v.health,point:p};
   },{id,index,protectedTyre});
   console.log('round',JSON.stringify(result));
   expect(result.fired).toBe(true);
   return result;
  };
  if(model===461){
   expect((await shoot(0,true)).tyres).toEqual([false,false,false,false,false]);
   const wall=await page.evaluate(async base=>{
    const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
    const world=(window as any).__game.sim.world;
    return world.createCollider(RAPIER.ColliderDesc.cuboid(.1,3,3).setTranslation(base.x+3,base.z,-base.y)).handle;
   },base);
   expect((await shoot(0)).tyres).toEqual([false,false,false,false,false]);
   await page.evaluate(handle=>{
    const world=(window as any).__game.sim.world;world.removeCollider(world.getCollider(handle),true);
   },wall);
   expect((await shoot(0)).tyres).toEqual([true,false,true,false,true]);
   expect((await shoot(1)).tyres).toEqual([true,true,true,true,true]);
  }else if(model===471){
   expect((await shoot(0)).tyres).toEqual([true,false,false,false,true]);
   expect((await shoot(2)).tyres).toEqual([true,true,false,false,true]);
  }else expect((await shoot(0)).tyres).toEqual([false,false,false,false,false]);
  await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(id),id);
 }
 expect(errors).toEqual([]);
});
