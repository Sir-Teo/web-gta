import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function fillRopes(page:Page,source:'script'|'helicopter'){
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.police()?.snapshot().ready);
 await page.evaluate(async helicopter=>{
  const g=(window as any).__game,{world,game}=g.missionForProfiling().runtime;
  world.requestModel(285);await game.modelRequests.flushRequested();
  if(!world.hasModelLoaded(285))throw Error('SWAT model did not load');
  if(!helicopter)return;
  const police=g.police();
  g.sim.playerCanBeDamaged=false;
  police.nextCheck=Infinity;police.random=()=>.5;
  game.setMaximumWantedLevel(6);police.law.setLevel(3);
 },source==='helicopter');
 if(source==='helicopter')await page.waitForFunction(()=>(window as any).__game.police().helis.some((h:any)=>h.modelId===497),undefined,{timeout:60000});
 const state=await page.evaluateHandle(async helicopter=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),police=g.police();
  // INITIAL's distant cranes compete with the motel and police for the same eight slots.
  const objects=m.runtime.game.objects;
  const cranes=m.ropes.ropes.filter((r:any)=>r?.type&&r.holder?.kind==='object')
   .map((r:any)=>({rope:r,holder:r.holder.handle,hook:r.hook.handle}));
  if(!cranes.length||cranes.length>=8)throw Error('Expected a partly occupied rope pool');
  const cranesIntact=()=>cranes.every(({rope,holder,hook}:any)=>m.ropes.find(rope.id)===rope&&
   rope.holder?.handle===holder&&objects.exists(holder)&&rope.hook?.handle===hook&&objects.exists(hook));
  // Observe the actual Say(177) requests. Global speech timing can suppress a perfectly valid request.
  const asked=new Set(),say=crowd.onRappelSpeech;
  crowd.onRappelSpeech=(ped:any)=>{asked.add(ped);say?.(ped);};
  const spawn=(i:number)=>{
   const x=2500+3*(i%3),z=1678+2*Math.floor(i/3),ground=g.groundAt(x,z,20);
   if(ground===null||Math.abs(ground-g.sim.player.position.y)>1)throw Error('Missing level support on Grove Street');
   // DRUGS4 gives CREATE_SWAT_ROPE ped type 27 and model 285.
   const handle=w.createSwatRope(27,285,x,-z,ground+10);
   return {handle,ground,ped:()=>m.peds.entity(handle),status:()=>w.scriptTaskStatus(handle,0x0503)};
  };
  const first=Array.from({length:8-cranes.length},(_,i)=>spawn(i));
  const ids=()=>m.ropes.ropes.filter((r:any)=>r?.type===8).map((r:any)=>r.id);
  const h=police.helis.find((v:any)=>v.modelId===497);
  const extra=helicopter?undefined:spawn(first.length);
  if(helicopter){
   // Hold the actual POLMAV still and let exactly one control frame win the deployment draw.
   const p=g.sim.player.position,at={x:p.x+4,y:p.y+14,z:p.z},rot={x:0,y:0,z:0,w:1},zero={x:0,y:0,z:0};
   h.body.setLinvel(zero,true);h.body.setAngvel(zero,true);
   h.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
   h.body.setTranslation(at,true);h.body.setRotation(rot,true);
   h.body.setNextKinematicTranslation(at);h.body.setNextKinematicRotation(rot);
   const roll=police.random;
   police.random=()=>0;police.heliFrameMs=police.gameTimeMs-40;
   try{police.stepResponseHelis();}finally{police.random=roll;}
  }
  const deployed=()=>crowd.people.filter((p:any)=>!p.mission&&p.officer&&p.modelRef==='swat');
  return {m,first,ids,spawn,extra,asked,h,police,deployed,cranesIntact};
 },source==='helicopter');
 const count=await state.evaluate(({first})=>first.length);
 const full=Array.from({length:count},(_,i)=>100+i);
 return {state,errors,full};
}

test('an extra scripted SWAT falls when cranes and officers fill the pool, then a freed slot can be reused',async({page})=>{
 const {state,errors,full}=await fillRopes(page,'script');
 const during=await page.waitForFunction(({extra,first,asked,ids,cranesIntact})=>{
  const ped=extra!.ped();
  if(!ped?.air||extra!.status()!==7||!first.every(r=>r.ped()?.order?.line?.active&&asked.has(r.ped())))return;
  return {ids:ids(),cranes:cranesIntact(),height:ped.actor.player.position.y-extra!.ground,collision:ped.collider.isEnabled(),
   attached:ped.order?.kind==='abseil',speaking:asked.has(ped),active:first.every(r=>r.status()!==7)};
 },state,{timeout:15000});
 const snapshot=await during.jsonValue();
 expect(snapshot).toMatchObject({ids:full,cranes:true,collision:true,attached:false,speaking:false,active:true});
 expect(snapshot?.height).toBeGreaterThan(2);
 await page.waitForFunction(({extra})=>Math.abs(extra!.ped().actor.player.position.y-extra!.ground)<.5,state);
 // The 4 s deadline unpins the tops. Wait for them to fall below the removal height without clearing the pool.
 await page.waitForFunction(({ids})=>!ids().length,state,{timeout:45000});
 const replacement=await state.evaluateHandle(({spawn,first})=>spawn(first.length+1));
 await page.waitForFunction(r=>r.ped()?.order?.line?.active&&r.status()!==7,replacement);
 expect(await state.evaluate(({ids,extra,asked,cranesIntact})=>({ids:ids(),status:extra!.status(),speaking:asked.has(extra!.ped()),cranes:cranesIntact()})))
  .toEqual({ids:[101+full.length],status:7,speaking:false,cranes:true});
 expect(errors).toEqual([]);
});

test('a POLMAV spends one seat on a full pool and a late rope cannot reclaim the falling officer',async({page})=>{
 const {state,errors,full}=await fillRopes(page,'helicopter');
 await page.waitForFunction(({deployed,police,h})=>police.rappel.remaining(h)===3&&deployed()[0]?.air,state,{timeout:15000});
 const officer=await state.evaluateHandle(({deployed})=>deployed()[0]);
 const drop=await state.evaluate(({m,ids,deployed,asked})=>{
  const ped=deployed()[0],snapshot={ids:ids(),count:deployed().length,collision:ped.collider.isEnabled(),
   attached:ped.order?.kind==='abseil',speaking:asked.has(ped)};
  // Free one slot while the helicopter's 170-frame timer is still registering this seat.
  m.ropes.remove(m.ropes.findSwatRope(100));
  return snapshot;
 });
 expect(drop).toEqual({ids:full,count:1,collision:true,attached:false,speaking:false});
 await page.waitForFunction(({ids,first})=>ids()[0]<0&&first[0].status()===7,state);
 await page.waitForFunction(p=>!p.air&&p.groundContactDue,officer,{timeout:20000});
 expect(await state.evaluate(({police,h,deployed,asked,cranesIntact})=>({cranes:cranesIntact(),remaining:police.rappel.remaining(h),count:deployed().length,
  attached:deployed()[0].order?.kind==='abseil',speaking:asked.has(deployed()[0])})))
  .toEqual({cranes:true,remaining:3,count:1,attached:false,speaking:false});
 expect(errors).toEqual([]);
});
