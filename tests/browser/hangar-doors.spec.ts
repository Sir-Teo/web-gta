import {expect,test} from '@playwright/test';
import {endStoryMission,stopDrawing} from './freeRoam';

for(const [garage,x,y,z] of [['dhangar',405,2484,17],['vgshngr',1586,1226,11]] as const){
 test(garage+' opens the original airfield doors on approach',async({page})=>{
  test.setTimeout(100000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  await page.evaluate(({garage,x,y,z})=>{
   const g=(window as any).__game;
   g.traffic().noSpawn=()=>true;g.police().canSpawn=()=>false;
   g.missionForProfiling().runtime.game.garages.activate(garage);
   g.placePlayer(x,z,-y);
  },{garage,x,y,z});
  await stopDrawing(page);
  const sample=()=>page.evaluate(garage=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   const {doorPosition}=m.runtime.game.garages.garages.find((d:any)=>d.name===garage);
   return {doorPosition,doors:m.garageDoorsSnapshot().filter((d:any)=>d.garage===garage)};
  },garage);
  if(garage==='dhangar'){
   // Eight metres north of the box, outside the on-foot opening radius.
   await expect.poll(async()=>(await sample()).doors.length,{timeout:20000}).toBe(2);
   expect((await sample()).doorPosition).toBe(0);
   await page.evaluate(async({x,y})=>{
    const m=(window as any).__game.missionForProfiling(),world=m.runtime.world;
    const heli=m.vehicles.create(487,{x,y,z:19},0);
    await m.vehicles.whenSettled(heli);world.freezeVehiclePosition(heli,true);world.warpPedIntoCar(1,heli);
   },{x,y});
  }
  const checkTravel=async()=>{
   const {doors,doorPosition}=await sample();
   expect(doors).toHaveLength(garage==='dhangar'?2:1);
   for(const door of doors){
    expect(door).toMatchObject({taken:true,collides:true,up:{x:0,y:0,z:1}});
    const p=door.position;
    if(garage==='vgshngr'){
     expect(door.model).toBe('vgsbighngrdoor');
     expect(door.height).toBeCloseTo(19.34162,4);
     expect(p.x).toBeCloseTo(1586.257813,3);
     expect(p.y).toBeCloseTo(1222.703125,3);
     expect(p.z).toBeCloseTo(19.75-doorPosition*door.height,4);
    }else{
     // countn2_stream2.ipl records 76 and 77 face opposite directions.
     const left=door.model==='door_savhangr1';
     expect(p.x).toBeCloseTo(left?397.4765625-14*doorPosition:412.1171875+14*doorPosition,4);
     expect(p.y).toBeCloseTo(2476.6328125,4);
     expect(p.z).toBeCloseTo(19.515625,4);
    }
   }
   if(garage==='dhangar')expect(doors.map((d:any)=>d.model).sort()).toEqual(['door_savhangr1','door_savhangr2']);
  };
  await expect.poll(async()=>(await sample()).doorPosition,{timeout:35000}).toBeGreaterThan(.16);
  await checkTravel();
  await expect.poll(async()=>(await sample()).doorPosition,{timeout:35000}).toBe(1);
  await checkTravel();
 });
}
