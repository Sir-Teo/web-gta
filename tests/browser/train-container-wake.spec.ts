import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a stopped Freight activates only closed crane containers in its end sectors',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.disableRandomTrains=true;
  g.placePlayer(1725,24,1946);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&Math.abs(g.sim.player.position.x-1725)<3;
 });
 const h=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.createMissionTrain(10,1725.55,-1953.278,12.5,true));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h);
 const cases=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),t=m.vehicles.entity(h),c=t.carriage;
  const {position:p,forward:f}=c,nose=t.nativeBody.boundsMax.y;
  const center=(i:number)=>Math.floor((p[i]+f[i]*nose)/50)*50+25;
  const x=center(0),y=center(1),objects=m.runtime.game.objects;
  const rows=[2932,'kmb_container_red',2935,3043,1225,2932].map((model,i)=>{
   // Well clear of the train and one another in Z. The final blue box
   // is sixteen sectors away and must not match a wrapped repeat list.
   const pos={x:x+(i===5?800:0),y,z:48+10*i};
   const o=objects.create(model,pos,{external:false,missionCleanup:false});
   return {id:o.handle,model,z:pos.z,initial:o.isStatic};
  });
  return {speed:c.speed,rows};
 },h);
 expect(Math.abs(cases.speed)).toBeLessThan(.001);
 expect(cases.rows.every((r:{initial:boolean})=>r.initial)).toBe(true);
 const sample=()=>page.evaluate(({h,rows})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),views=g.scriptObjectViews();
  return {speed:m.vehicles.entity(h).carriage.speed,states:rows.map(({id,z}:{id:number;z:number})=>{
   const o=m.runtime.game.objects.at(id),body=views.bodyOf(id);
   return {moving:!o.isStatic,dynamic:body?.isDynamic(),fell:o.position.z<z-.05};
  })};
 },{h,rows:cases.rows});
 const active={moving:true,dynamic:true,fell:true},still={moving:false,dynamic:false,fell:false};
 await expect.poll(sample,{timeout:20000}).toMatchObject({states:[active,active,active,still,still,still]});
 const result=await sample();
 console.log('Freight cargo',JSON.stringify(result));
 expect(Math.abs(result.speed)).toBeLessThan(.001);
 expect(errors).toEqual([]);
});
