import {test,expect,type Page} from '@playwright/test';
import {campaign} from './countryside';
import {campaignControls} from './campaignControls';

function rescue(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),r=mission.runtime;
  const script=r.active.find(({thread}:any)=>thread.name==='DOC2')?.thread;
  if(!script)return null;
  const row=(i:number)=>script.locals.getInt32(i*4,true);
  const actor=mission.peds.entity(row(95)),truck=mission.vehicles.entity(row(34));
  return {stage:row(91),control:mission.playerControl,scene:r.game.cutscene.running,
   x:actor?r.world.pedPosition(row(95)).x as number:undefined,
   health:actor?.health as number|undefined,truck:truck?.modelId as number|undefined,
   offset:actor?.offset?.y,pose:actor?.clip?.animation&&actor.clip.name,
   riding:!!truck&&r.world.pedVehicle(1)===row(34),attached:!!actor&&r.world.isCharAttachedToAnyCar(row(95))};
 });
}

test('Madd Dogg can be caught and delivered to the hospital using the keyboard',async({page})=>{
 const slot=process.env.CAMPAIGN_FOUR_DRAGONS;
 test.skip(!slot,'Supply the Four Dragons save after Freefall with the Madd Dogg contact available');
 test.setTimeout(410000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const {walk,enter,exit,drive,press,pose,hold}=await campaignControls(page,slot!);
 const start=await campaign(page);
 expect(start).toMatchObject({pass:'CASINO9',busy:false,control:true});
 await walk([2038.4,993.8]);
 await enter();
 // The parked car faces south on the west side of the Strip.
 await drive([[2042,987],[2048,985],[2053,991],[2053,1008],[2048.5,1022],
  [2048.5,1170],[2048.5,1320],[2048.5,1453]],21);
 await exit();
 await walk([2050,1456]);
 await walk([2066,1451]);
 await walk([2084,1451]);
 await walk([2090,1451],.7);
 await expect.poll(()=>rescue(page),{timeout:15000}).toMatchObject({scene:true});
 await press('Enter');
 await expect.poll(()=>rescue(page),{timeout:115000}).toMatchObject({control:true,truck:478,scene:false});
 await walk([2148,1429]);
 await walk([2111,1416]);
 await walk([2108,1410],2.1);
 await enter();
 await expect.poll(()=>rescue(page)).toMatchObject({riding:true});
 await drive([[2107.19,1439]],8,{reverse:true,radius:1.8});
 await drive([[2106,1441]],5,{reverse:true,radius:1.65});
 await drive([[2131,1439],[2148,1438.5],[2155,1441],[2163.7,1443.8]],9,{radius:4.15});
 await expect.poll(()=>rescue(page),{timeout:25000}).toMatchObject({stage:3,riding:true});
 const deadline=Date.now()+45000;
 try{
  while(Date.now()<deadline){
   const current=await rescue(page);
   if(!current||current.stage>=5)break;
   const {point,car}=await pose();
   if(!car||current.x===undefined)throw Error('Lost sight of the pickup or the jumper');
   // Follow the pacing actor with the bed of the truck, allowing for braking distance.
   const offset=(current.x-point[0])*Math.sign(Math.cos(car.angle))+1.5-.28*car.speed;
   if(Math.abs(offset)>.13)await hold(offset>0?'KeyW':'KeyS');
   else if(Math.abs(car.speed)>.36)await hold('Space');
   else await hold();
   await page.waitForTimeout(40);
  }
 }finally{await hold();}
 await expect.poll(()=>rescue(page),{timeout:15000}).toMatchObject({
  stage:5,control:true,attached:true,riding:true,health:100,offset:-2.5,pose:'ko_shot_front',
 });
 expect(await campaign(page)).toMatchObject({busy:true,passes:start.passes,faults:[],errors:[],skips:[]});
 // Reverse past the flower beds, then drive through the two openings in
 // the south parking lot walls. The pickup can only lose 40 health.
 await drive([[2154,1440],[2146,1438.8],[2098,1438.8]],8,{reverse:true,radius:1.75});
 await drive([[2104,1436],[2106,1430],[2106,1416],[2107,1395],[2106,1386],
  [2106,1378],[2103,1374],[2094,1375],[2058,1375]],6.6,{radius:2});
 // Leave room for the vehicle parked on the approach to the contact.
 await drive([[2051,1376],[2048.6,1383],[2043,1425],[2043,1512],[2043,1650],[2043,1703],
  [2069,1744],[2112,1830],[2128.6,1864],[2128.6,1992],[2128.6,2024],[2108,2024],
  [1933,2024],[1929.3,2030],[1929.3,2090],[1929.3,2239],[1913,2240]],12);
 await drive([[1899,2240],[1878.55,2240.82]],7.5,{radius:2.9});
 await expect.poll(()=>campaign(page),{timeout:50000}).toMatchObject({
  pass:'DOC_2',busy:false,control:true,passes:start.passes+1,progress:start.progress+1,
  respect:start.respect+10,faults:[],errors:[],skips:[],
 });
 expect(errors).toEqual([]);
});
