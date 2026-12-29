import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('VCRASH1 clears the aimed-gun response but its target still records the event',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const handles=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  return [4,7].map(x=>m.peds.create(24,147,{x:p.x+x,y:-p.z,z:p.y}));
 });
 await page.waitForFunction(ids=>ids.every(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.view&&!p.collisionWait&&p.actor.player.grounded;
 }),handles);
 const result=await page.evaluate(async ([target,control])=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,crowd=g.pedestrians();
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start}=readScmHeader(bytes).missions[93];
  // VCRASH1 copies m_norm, clears event 31, then assigns the copy to local 80.
  const setup=new Uint8Array([...bytes.subarray(start+1551,start+1573),0x4e,0]);
  const {thread}=m.runtime.start(0,[],{space:setup,mission:true});
  thread.usesMissionCleanup=false;
  thread.locals.setInt32(80*4,target,true);
  thread.run(g.gameTimeMs(),100,1);
  world.setPedDecisionMaker(control,m.runtime.game.decisionMakers.load(1,false));
  const aim=(h:number,heading:number)=>{
   world.setCharHeading(h,heading);
   crowd.gunAimedAt(m.peds.entity(h).collider.handle,g.sim.player.position);
   return {highest:world.getCharHighestPriorityEvent(h),responding:world.pedIsRespondingToEvent(h,31)};
  };
  crowd.clearMissionEvents();
  const behind=aim(target,270),facing=aim(target,90),normal=aim(control,90);
  crowd.clearMissionEvents();
  const cleared=world.getCharHighestPriorityEvent(target);
  world.setPedRelationship(target,4,0);
  crowd.damageCollider(m.peds.entity(target).collider.handle,5,{x:1,z:0},'bullet',{weapon:22,byPlayer:true,piece:3});
  const injured=aim(target,90);
  // On the next script tick the target still retaliates for the hit, but hears a new shot.
  crowd.clearMissionEvents();
  const p=g.sim.player.position;
  crowd.gunShot({x:p.x,y:p.y+1,z:p.z},false);
  const retaliating={highest:world.getCharHighestPriorityEvent(target),
   hit:world.pedIsRespondingToEvent(target,9),shot:world.pedIsRespondingToEvent(target,15)};
  return {behind,facing,normal,cleared,injured,retaliating};
 },handles);
 expect(result).toEqual({
  behind:{highest:0,responding:false},facing:{highest:31,responding:false},
  normal:{highest:31,responding:true},cleared:0,injured:{highest:9,responding:false},
  retaliating:{highest:15,hit:true,shot:false},
 });
});

// GET_CHAR_HIGHEST_PRIORITY_EVENT (iOS 0x1001fb880) reads what CEventGroup::Add recorded (0x10035ca24): the received
// event of highest priority, a quiet sound (8) under a shot heard (35) under one whizzing by (36) under damage (65);
// the script loop clears a mission ped's once the scripts have run. impound.scm's guards wake on 15, 49 and 9, or on 62
// within five units.
test('a ped records the highest-priority event it receives until the scripts have looked',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldPedestrians},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene();
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(150,.5,150).setTranslation(2490,12,1680));
  sim.respawn={x:2490,y:12.55,z:1680};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined) as any;
  try{
   for(let i=0;i<300&&!crowd.people.length;i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,25));}
   const p=crowd.people[0];if(!p)throw new Error('no ped');
   p.mission=true;p.health=1000;
   const q=p.actor.player.position,seen=()=>p.highestEvent?.type??0,out:Record<string,number>={};
   // CJ's footsteps right beside him: a quiet sound.
   crowd.hearSoundQuiet({source:'player',level:55,position:{x:q.x+1,y:-q.z,z:q.y+1}});out.footsteps=seen();
   // The hearing check measures from the shooter entity. A mission ped's hearing range here is 30 units.
   sim.player.position={x:q.x+20,y:q.y,z:q.z};p.ranges={sense:30};
   // A shot passing one metre away registers even twenty metres out from the muzzle.
   crowd.gunShot({x:q.x+20,y:q.y+1,z:q.z},false,undefined,{x:q.x+20,y:q.y+1,z:q.z+40});out.heard=seen();
   crowd.gunShot({x:q.x+20,y:q.y+1,z:q.z+1},false,undefined,{x:q.x-20,y:q.y+1,z:q.z+1});out.farParallel=seen();
   crowd.gunShot({x:q.x+1,y:q.y+1,z:q.z+1},false,undefined,{x:q.x-39,y:q.y+1,z:q.z+1});out.whizzed=seen();
   // A quiet sound after it is lower and changes nothing.
   crowd.hearSoundQuiet({source:'player',level:55,position:{x:q.x+1,y:-q.z,z:q.y+1}});out.stillWhizzed=seen();
   crowd.damageCollider(p.collider.handle,1,{x:0,z:1},'bullet',{weapon:22});out.damaged=seen();
   crowd.clearMissionEvents();out.cleared=seen();
   return out;
  }finally{crowd.dispose();sim.dispose();}
 });
 expect(result).toEqual({footsteps:62,heard:15,farParallel:49,whizzed:49,stillWhizzed:49,damaged:9,cleared:0});
});
