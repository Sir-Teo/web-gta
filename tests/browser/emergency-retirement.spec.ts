import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const model of [416,407])test(`removing service vehicle ${model} retires its crew before the next simulation tick`,async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.emergency()?.snapshot().ready);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,e=g.emergency(),fleet=g.fleet(),x=2480,z=1668,y=g.groundAt(x,z,50)+.55;
  const place=e.emergencyPlacement;
  const list=model===407?e.trucks:e.units;
  const before=new Set(list);
  try{
   e.emergencyPlacement=()=>({position:{x,y,z},heading:0});
   e.scriptGenerate(model,{x:x+100,y:-z,z:y});
   const start=g.gameTimeMs();
   while(list.every((u:any)=>before.has(u))&&g.gameTimeMs()-start<8000)await new Promise(requestAnimationFrame);
   const unit=list.find((u:any)=>!before.has(u));
   if(!unit)throw Error(e.error??'Emergency dispatch failed');
   const car=unit.car,body=car.car.body;
   const seats=[...e.scanSeats()].filter(s=>s.car===car);
   const driving=e.driving.driving(car);
   // A script clear or population cull can run after emergency.update but before state().
   fleet.removeTrafficCar(car);
   const snapshot=e.snapshot();
   return {seats:seats.length,driving,removed:car.disposed&&!body.isValid(),owned:e.covers(car),
    stillSeated:seats.some(s=>s.exists()),stillDriving:e.driving.driving(car),
    visible:[...snapshot.units,...snapshot.trucks].some(u=>u.handle===body.handle)};
  }finally{e.emergencyPlacement=place;}
 },model);
 expect(result).toEqual({seats:2,driving:true,removed:true,owned:false,stillSeated:false,stillDriving:false,visible:false});
});
