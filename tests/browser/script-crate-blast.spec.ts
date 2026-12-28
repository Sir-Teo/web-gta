import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a grenade damages both RYDER3 props but only launches the loose gun crate',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handles=await page.evaluate(()=>{
  const g=(window as any).__game,objects=g.missionForProfiling().runtime.game.objects;
  // Move RYDER3's 3014 and 3035 into open air to isolate the first impulse from floor contacts.
  const create=(model:string,x:number,y=-1669):number=>objects.create(model,{x,y,z:15},{external:false,missionCleanup:false}).handle;
  const crate=create('cr_guncrate',2511),bin=create('tmp_bin',2509);
  const proofed=create('cr_guncrate',2510,-1670),indoors=create('cr_guncrate',2510,-1668);
  objects.setProofs(proofed,{...objects.at(proofed).proofs,explosion:true});
  objects.setAreaVisible(indoors,1);
  return {crate,bin,proofed,indoors};
 });
 await page.waitForFunction(({crate,bin,proofed,indoors})=>{
  const views=(window as any).__game.scriptObjectViews();
  return [crate,bin,proofed].every(h=>views.bodyOf(h)?.isEnabled()&&views.boundsRadius(h)>0)
   &&views.bodyOf(indoors)?.isEnabled()===false;
 },handles);
 const result=await page.evaluate(async({crate,bin,proofed,indoors})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects,views=g.scriptObjectViews();
  const sample=(h:number)=>{
   const o=objects.at(h),body=views.bodyOf(h);
   return {health:o.health,static:o.isStatic,dynamic:body.isDynamic(),position:{...o.position},body:{...body.translation()},
    velocity:{...body.linvel()},spin:{...body.angvel()},speed:objects.getVelocity(h),turn:objects.getTurnSpeed(h)};
  };
  const all=()=>({crate:sample(crate),bin:sample(bin),proofed:sample(proofed),indoors:sample(indoors)});
  const radius=views.boundsRadius(crate),before=all();
  r.world.addExplosion(2510,-1669,15,0);
  const hit=all(),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<100)await new Promise(requestAnimationFrame);
  return {radius,before,hit,later:all()};
 },handles);
 const {radius,before,hit,later}=result;
 for(const prop of Object.values(before))expect(prop).toMatchObject({static:true,dynamic:false,health:1000});
 // All four bodies are one metre from the centre. Only two are eligible.
 for(const key of ['proofed','indoors'] as const){
  expect.soft(hit[key]).toEqual(before[key]);
  expect.soft(later[key]).toEqual(before[key]);
 }
 // Both objects have a damage multiplier of 2. Only the crate's uproot limit
 // (10, compared to 1000 for the bin) is exceeded by the grenade's force of 300.
 expect.soft(hit.bin).toEqual({...before.bin,health:400});
 expect.soft(later.bin).toEqual({...before.bin,health:400});
 expect(hit.crate).toMatchObject({static:false,dynamic:true,health:400});
 const vx=300*50/1400;
 expect(hit.crate.velocity.x).toBeCloseTo(vx,4);
 expect(hit.crate.velocity.y).toBeCloseTo(.2*vx,4);
 expect(hit.crate.velocity.z).toBeCloseTo(0,4);
 // The turn force acts half a bounding radius above the centre.
 expect(hit.crate.spin.z).toBeCloseTo(-vx*radius/2,4);
 expect(hit.crate.speed.x).toBeCloseTo(vx,4);
 expect(hit.crate.turn.y).toBeCloseTo(-hit.crate.spin.z,4);
 expect(later.crate.position.x-before.crate.position.x).toBeGreaterThan(.7);
 expect(later.crate.position.z).toBeGreaterThan(before.crate.position.z);
 expect(later.crate.body.x).toBeCloseTo(later.crate.position.x,3);
 expect(later.crate.body.y).toBeCloseTo(later.crate.position.z,3);
});
