import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('FINALEC creates the pursuing police cars and Tornados with their original health',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 // Original CREATE_CAR, SET_CAR_HEADING and SET_CAR_HEALTH sequences. These must also
 // work when the following instruction has to wait for a freshly requested model.
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const ranges=[[2693427,2693468],[2693550,2693591],[2693982,2694023],[2694111,2694144],[2698600,2698608],
   [2694524,2694557],[2694647,2694655],[2694655,2694688],[2694778,2694786]];
  const code=new Uint8Array(ranges.flatMap(([a,b])=>[...bytes.slice(a,b)]).concat(0x4e,0));
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;
  g.__pursuit=t;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return !r.active.some(({thread}:any)=>thread===g.__pursuit);
 },undefined,{timeout:35000});
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),t=g.__pursuit;
  const cars=[217,218,211,212,208,209].map(n=>{
   const h=t.locals.getInt32(n*4,true),car=m.vehicles.entity(h);
   if(!car)return null;
   return [car.modelId,m.runtime.world.vehicleHealth(h),car.modelId===576?car.modelFlags:null];
  });
  return {cars,skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
 });
 expect(result).toEqual({cars:[[596,400,null],[596,600,null],[576,275,0x220000],[576,250,0x220000],[576,300,0x220000],[576,800,0x220000]],skipped:[],gaveUp:[]});
 expect(errors).toEqual([]);
});
