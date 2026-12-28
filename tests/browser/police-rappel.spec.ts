import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function dispatch(page:Page,level:3|4){
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.police()?.snapshot().ready);
 await stageGroveStreet(page);
 // Let the shared speech startup timer expire before the four-star officer descends.
 if(level===4)await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>=7000&&g.state().audio.native?.banks?.slots?.length>0;
 },undefined,{timeout:45000});
 await page.evaluate(stars=>{
  const g=(window as any).__game,p=g.police();
  g.sim.playerCanBeDamaged=false;
  p.nextCheck=Infinity;p.random=()=>.5;
  g.missionForProfiling().runtime.game.setMaximumWantedLevel(6);
  p.law.setLevel(stars);
 },level);
 await page.waitForFunction(stars=>{
  const p=(window as any).__game.police();
  return (stars===3||p.responseResident('swat'))&&p.helis.some((h:any)=>h.modelId===497);
 },level,{timeout:60000});
 return errors;
}

async function attemptDrop(page:Page){
 return page.evaluateHandle(async()=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,police=g.police(),h=police.helis.find((v:any)=>v.modelId===497);
  const p=g.sim.player.position,at={x:p.x+4,y:p.y+14,z:p.z},rot={x:0,y:0,z:0,w:1},zero={x:0,y:0,z:0};
  // Hold the dispatched airframe steady. Force exactly one successful draw on a fresh control frame.
  h.body.setLinvel(zero,true);h.body.setAngvel(zero,true);
  h.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  h.body.setTranslation(at,true);h.body.setRotation(rot,true);
  h.body.setNextKinematicTranslation(at);h.body.setNextKinematicRotation(rot);
  const roll=police.random;
  police.random=()=>0;police.heliFrameMs=police.gameTimeMs-40;
  try{police.stepResponseHelis();}finally{police.random=roll;}
  return {g,police,h,at,rider:()=>g.pedestrians().people.find((ped:any)=>ped.order?.line?.drop.heli===h)};
 });
}

test('a three-star POLMAV can deploy SWAT once a script streams model 285',async({page})=>{
 const errors=await dispatch(page,3);
 const initial=await attemptDrop(page);
 const residency=await initial.evaluate(async({g,police,h,rider})=>{
  const {world,game}=g.missionForProfiling().runtime;
  const before=world.hasModelLoaded(285);
  world.requestModel(285);
  await game.modelRequests.flushRequested();
  return {before,loaded:world.hasModelLoaded(285),response:police.responseResident('swat'),
   stars:police.law.level,remaining:police.rappel.remaining(h),riding:!!rider()};
 });
 expect(residency).toEqual({before:false,loaded:true,response:false,stars:3,remaining:4,riding:false});
 const control=await attemptDrop(page);
 await page.waitForFunction(q=>q.rider()?.view.reactionName==='abseil',control,{timeout:20000});
 expect(await control.evaluate(({police,h,rider})=>({
  model:rider().modelRef,remaining:police.rappel.remaining(h),response:police.responseResident('swat'),stars:police.law.level,
 }))).toEqual({model:'swat',remaining:3,response:false,stars:3});
 expect(errors).toEqual([]);
});

test('four-star POLMAV deploys one SWAT officer who speaks on the moving rope and lands on Grove Street',async({page})=>{
 const errors=await dispatch(page,4);
 const control=await attemptDrop(page);
 await page.waitForFunction(q=>q.rider()?.view.reactionName==='abseil',control,{timeout:20000});
 const rider=await control.evaluateHandle(q=>q.rider());
 const start=await control.evaluate(q=>{
  const ped=q.rider(),line=ped.order.line;
  const result={slot:line.drop.slot,shared:q.g.missionForProfiling().ropes.find(line.rope.id)===line.rope,
   model:ped.modelRef,armour:ped.armour,remaining:q.police.rappel.remaining(q.h),
   top:line.rope.segments[0].x,ground:line.drop.ground,height:ped.actor.player.position.y};
  q.h.body.setNextKinematicTranslation({...q.at,x:q.at.x+.5});
  return result;
 });
 expect(start).toMatchObject({slot:3,shared:true,model:'swat',armour:50,remaining:3});
 expect(start.height).toBeGreaterThan(start.ground+6);
 await page.waitForFunction(p=>p.order?.kind==='abseil'&&p.order.share>.32,rider);
 const descent=await rider.evaluate(p=>({top:p.order.line.rope.segments[0].x,height:p.actor.player.position.y}));
 expect(descent.top).toBeCloseTo(start.top+.5,3);
 expect(descent.height).toBeLessThan(start.height-2);
 const speech=await control.evaluate(({g})=>{
  const {swatComments,banks}=g.state().audio.native;
  const swatBank=banks.slots.some(([slot,id]:number[])=>slot>=20&&slot<25&&id>=407&&id<=410);
  return {swatComments,swatBank};
 });
 expect(speech).toEqual({swatComments:1,swatBank:true});
 await page.waitForFunction(p=>p.order?.kind!=='abseil'&&p.groundContactDue&&!p.air,rider,{timeout:30000});
 expect(Math.abs(await rider.evaluate(p=>p.actor.player.position.y)-start.ground)).toBeLessThan(.6);
 expect(await control.evaluate(q=>q.police.rappel.remaining(q.h))).toBe(3);
 expect(errors).toEqual([]);
});
