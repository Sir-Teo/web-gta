import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const post={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};
const command=(name:string,...args:number[])=>{
 const op=scmOpcode(name);
 return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
};

async function prepareGuard(page:Page,mode:'cover'|'sidestep'){
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
  w.setPedCoordinates(1,x+8,y,z);w.givePedWeapon(1,22,34);w.setPedCurrentWeapon(1,22);
 },post);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,cj=g.sim.player;
  return Math.hypot(cj.position.x-x-8,cj.position.z+y)<.2&&cj.grounded&&!g.state().terrainHold&&g.pedestrians().playerHasNonMeleeWeapon();
 },post);
 const guard=await page.evaluate(at=>(window as any).__game.missionForProfiling().peds.create(25,287,at) as number,post);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(({h,mode})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  if(mode==='sidestep')w.setPedWeaponSkill(h,2); // The M4 skill-2 row permits movement while firing.
  w.setCharHeading(h,270);w.givePedWeapon(h,31,300);w.setPedAccuracy(h,100);w.setPedShootRate(h,100);
 },{h:guard,mode});
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return g.gameTimeMs()>3200&&!g.state().terrainHold&&g.sim.player.grounded&&p.weapon?.info.type===31&&p.actor.player.grounded;
 },guard);
 const orders=[...command('SET_CHAR_KINDA_STAY_IN_SAME_PLACE',guard,1),
  ...command('TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING',guard,1,4,1200,0),78,0];
 return {guard,orders,errors};
}

test('a soft-stay M4 guard crouch-walks to cover, fires after arrival and releases the point on interruption',async({page},info)=>{
 const {guard,orders,errors}=await prepareGuard(page,'cover');
 const result=await page.evaluate(async({guard,orders})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard),crowd=g.pedestrians();
  w.setPedDecisionMaker(guard,r.game.decisionMakers.load(0,false));
  const {buildingCover,armedMoveRandom}=crowd,step=m.step;
  // The carrier hangar has no effect 9 marker. Supply one, facing east,
  // and force the low bit of the initial cover draw only (0x61ca40).
  const a=p.actor.player.position,point={key:'cover',x:a.x+2.5,y:-a.z,z:a.y,dir:192,type:1};
  let draws=0,start=g.gameTimeMs();
  crowd.buildingCover=()=>[point];
  crowd.armedMoveRandom=()=>draws++===0?1/65536:0;
  const sample=()=>{
   const at=p.actor.player.position,body=p.collider.translation(),v=p.view.snapshot(),attack=p.order?.postAttack;
   return {time:g.gameTimeMs()-start,remaining:Math.hypot(at.x-point.x,at.z+point.y),bodyError:Math.hypot(body.x-at.x,body.z-at.z),
    key:attack?.cover?.key,type:attack?.cover?.type,travel:!!attack?.cover?.travel,started:attack?.startedMs,
    side:attack?.side,reverse:attack?.reverse,until:attack?.attackUntilMs,
    task:p.order?.kind,retaliate:p.retaliate,shot:w.pedIsShooting(guard),duck:w.pedIsDucking(guard),armedDuck:!!p.armedDuck,
    ammo:w.pedWeaponAmmo(guard,31),action:v.action,seconds:v.seconds,clip:v.reaction};
  };
  const frames:ReturnType<typeof sample>[]=[],frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  try{
   const deadline=performance.now()+5000;
   while(!crowd.guardCover.points.some((q:any)=>q.key===point.key)){
    if(performance.now()>deadline)throw new Error('The injected cover point was not registered');
    await frame();
   }
   start=g.gameTimeMs();
   const slot=r.start(0,[],{space:new Uint8Array(orders)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(start,20,1);
   m.step=function(...args:unknown[]){frames.push(sample());return step.apply(this,args);};
   while(g.gameTimeMs()<start+7000&&!frames.some(s=>s.shot))await frame();
   const interrupt=g.gameTimeMs()-start,ammo=w.pedWeaponAmmo(guard,31);
   w.clearPedTasksImmediately(guard);
   while(g.gameTimeMs()<start+interrupt+500)await frame();
   return {draws,interrupt,ammo,frames};
  }finally{m.step=step;Object.assign(crowd,{buildingCover,armedMoveRandom});}
 },{guard,orders});
 await info.attach('guard-cover.json',{body:JSON.stringify(result),contentType:'application/json'});
 const during=result.frames.filter(s=>s.time<=result.interrupt),travel=during.filter(s=>s.travel);
 expect(travel.length).toBeGreaterThan(10);
 expect(travel.every(s=>s.key==='cover'&&s.type===1&&!s.shot&&s.ammo===300&&s.bodyError<.03)).toBe(true);
 const walking=travel.filter(s=>s.duck&&s.action==='crouchWalk');
 expect(walking.length).toBeGreaterThan(8);
 // The 4/s base blend settles before GUNCROUCHFWD can take a step.
 const settling=travel.filter(s=>s.time-travel[0].time<210);
 expect(settling.length).toBeGreaterThan(3);
 expect(settling.every(s=>s.action!=='crouchWalk'&&Math.abs(s.remaining-travel[0].remaining)<.02)).toBe(true);
 expect(walking[0].remaining-walking.at(-1)!.remaining).toBeGreaterThan(1);
 const arrival=during.find(s=>!s.travel&&s.key==='cover')!;
 expect(arrival.remaining).toBeLessThan(.55);
 const firstShot=during.find(s=>s.shot)!;
 expect(firstShot).toMatchObject({travel:false,key:'cover',type:1,ammo:299});
 expect(firstShot.time).toBeGreaterThan(arrival.time);
 // Losing sight between arrival and the first round permits a type-1 left
 // peek (0x61d954). This is the only standing shot possible with these draws.
 if(firstShot.duck){
  expect(firstShot.clip).toBe('police_crouch_fire');
 }else{
  expect(firstShot).toMatchObject({action:'gunMove',clip:'police_fire',side:-1,reverse:true,armedDuck:false});
  expect(firstShot.until-firstShot.started).toBe(5000);
 }
 const stopped=result.frames.filter(s=>s.time>result.interrupt);
 expect(stopped.length).toBeGreaterThan(5);
 expect(stopped.every(s=>!s.travel&&!s.armedDuck&&!s.duck&&s.key===undefined&&s.task!=='killPed')).toBe(true);
 expect(stopped.every(s=>s.retaliate===0&&!s.shot&&s.ammo===result.ammo)).toBe(true);
 expect(errors).toEqual([]);
});

test('a script object in the 2.5 m left probe sends the guard right while firing',async({page},info)=>{
 const {guard,orders,errors}=await prepareGuard(page,'sidestep');
 const box=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),a=m.peds.entity(h).actor.player.position;
  const at={x:a.x,y:-a.z+2.45,z:a.y+1};
  return m.runtime.game.objects.create('cardboardbox',at,{external:false,missionCleanup:false}).handle as number;
 },guard);
 await page.waitForFunction(h=>(window as any).__game.scriptObjectViews()?.bodyOf(h)?.isKinematic(),box);
 const result=await page.evaluate(async({guard,orders,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,p=m.peds.entity(guard);
  const crowd=g.pedestrians(),{armedSideClear,armedMoveRandom}=crowd,step=m.step;
  const collider=g.scriptObjectViews().bodyOf(box).collider(0);
  const obstacle={withObjects:crowd.armedMoveObstacle(collider,true),withoutObjects:crowd.armedMoveObstacle(collider,false)};
  const probes:{side:number;metres:number;clear:boolean;short:boolean;opposite:boolean}[]=[];
  const start=g.gameTimeMs(),startZ=p.actor.player.position.z;
  const sample=()=>{
   const state=p.actor.player,v=p.view.snapshot(),attack=p.order?.postAttack;
   return {time:g.gameTimeMs()-start,right:state.position.z-startZ,side:attack?.side,action:v.action,
    movingRight:v.gun?.poses.some((s:any)=>s.clip==='right'&&s.playing&&s.blend>.5),
    shot:r.world.pedIsShooting(guard),clip:v.reaction};
  };
  const frames:ReturnType<typeof sample>[]=[];
  // At eight metres zero skips initial cover, selects 4000 ms of gun
  // control, skips cover again, permits a strafe and picks left. Two suppresses redraws if
  // sight is interrupted (0x61deb8) and keeps the guard standing.
  let draws=0;
  crowd.armedMoveRandom=()=>draws++<5?0:2/65536;
  crowd.armedSideClear=function(ped:any,side:number,metres:number){
   const clear=armedSideClear.call(this,ped,side,metres);
   if(ped===p)probes.push({side,metres,clear,short:armedSideClear.call(this,ped,side,1.75),
    opposite:armedSideClear.call(this,ped,-side,metres)});
   return clear;
  };
  try{
   const slot=r.start(0,[],{space:new Uint8Array(orders)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(start,20,1);
   m.step=function(...args:unknown[]){frames.push(sample());return step.apply(this,args);};
   while(g.gameTimeMs()<start+6200)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   return {obstacle,probes,frames};
  }finally{m.step=step;Object.assign(crowd,{armedMoveRandom,armedSideClear});}
 },{guard,orders,box});
 await info.attach('guard-sidestep.json',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.obstacle).toEqual({withObjects:true,withoutObjects:false});
 expect(result.probes).toEqual([{side:-1,metres:2.5,clear:false,short:true,opposite:true}]);
 const moving=result.frames.filter(s=>s.action==='gunMove'&&s.movingRight);
 expect(moving.length).toBeGreaterThan(20);
 expect(moving.every(s=>s.side===1)).toBe(true);
 expect(moving.at(-1)!.right).toBeGreaterThan(1);
 expect(moving.some(s=>s.shot&&s.clip==='police_fire')).toBe(true);
 expect(errors).toEqual([]);
});
