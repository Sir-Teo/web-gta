import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({screenshot:'off'});
test('0321 obeys player-only protection on foot and in a car, and 09A8 reads only the live handle',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(492,{x:p.x+10,y:-p.z,z:p.y+1},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const handles=await page.evaluate(car=>{
  const g=(window as any).__game,p=g.sim.player.position,m=g.missionForProfiling();
  m.runtime.world.freezeVehiclePosition(car,true);
  return [m.peds.create(4,'MALE01',{x:p.x+6,y:-p.z,z:p.y}),m.peds.createInCar(4,'MALE01',car,'driver')];
 },car);
 await page.waitForFunction(handles=>handles.every(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)),handles);
 const rows=await page.evaluate(async handles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{world,game}=m.runtime;
  const path='/src/engine/ScmThread.ts',{ScmThread}=await import(/* @vite-ignore */ path);
  function execute(op:number,handle:number){
   const bytes=Uint8Array.of(op&255,op>>8,1,0,0,0,0,0x4e,0);
   new DataView(bytes.buffer).setInt32(3,handle,true);
   const thread=new ScmThread(bytes,0,0,undefined,{startScript(){},world,game});
   thread.run(0,4);return thread.condition;
  }
  return handles.map(handle=>{
   const ped=m.peds.entity(handle),before=ped.health;
   world.setPedInvulnerable(handle,true);
   execute(0x321,handle);
   const protectedHit=before===ped.health&&!execute(0x9a8,handle);
   world.setPedInvulnerable(handle,false);
   execute(0x321,handle);
   const dead=ped.health===0,missing=execute(0x9a8,handle);
   world.deletePed(handle);
   return {protectedHit,dead,missing,deleted:execute(0x9a8,handle),negated:execute(0x89a8,handle)};
  });
 },handles);
 const expected={protectedHit:true,dead:true,missing:true,deleted:false,negated:true};
 expect(rows).toEqual([expected,expected]);
 expect(errors).toEqual([]);
});
