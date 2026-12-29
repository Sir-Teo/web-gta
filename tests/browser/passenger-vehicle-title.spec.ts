import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('passenger seats show the vehicle name without taking the radio',async({page})=>{
 test.setTimeout(75000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,game=m.runtime.game;
  const name=document.querySelector<HTMLElement>('.vehicle-name')!,radio=document.querySelector<HTMLElement>('.radio-name')!;
  const wait=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
  };
  const read=()=>({name:name.hidden?'':name.textContent,radio:!radio.hidden});
  const cases=[];
  for(const model of [420,521,487]){
   const h:number=m.vehicles.create(model,{x:2505-cases.length*12,y:-1680,z:15},0);
   const vehicle=await m.vehicles.whenSettled(h);
   if(!vehicle)throw Error('Missing model '+model);
   w.freezeVehiclePosition(h,true);
   game.displayVehicleName=false;
   w.warpPedIntoCarAsPassenger(1,h,0);
   await wait(200);
   const off=read();
   game.displayVehicleName=true;
   await wait(500);
   const on=read(),seat=w.pedInPassengerSeat(h,0),driver=vehicle.occupied;
   w.warpPedFromCarToCoord(1,2510,-1680,14);
   await wait(250);
   cases.push({model,seat,driver,off,on,left:read()});
  }
  return {cases,faults:g.state().subsystemFaults};
 });
 console.log('passenger',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 for(const [i,c] of result.cases.entries()){
  expect(c).toMatchObject({seat:1,driver:false,off:{name:'',radio:false},on:{radio:false},left:{name:'',radio:false}});
  expect(c.on.name?.toLowerCase()).toEqual(['taxi','fcr-900','maverick'][i]);
 }
});
