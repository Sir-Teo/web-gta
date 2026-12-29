import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {CLIMB_CLIPS,type ClimbClip} from '../src/ped/nativeClimb';
import {rapierClimbWorld} from '../src/simulation/climbProbe';
import {scriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';

beforeAll(async()=>{
 await RAPIER.init();
 vi.stubGlobal('fetch',async(url:URL)=>new Response(new Uint8Array(await readFile(url))));
 return ()=>vi.unstubAllGlobals();
});

async function actor(){
 const sim=new Simulation(),crowd=new WorldPedestrians(sim,new Scene(),pathToFileURL('public/play/world/').href,()=>undefined);
 onTestFinished(()=>{crowd.dispose();sim.dispose();});
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(5,.5,5).setTranslation(0,-.5,0));
 sim.placePlayerFeet(-3,.025,0);
 const ped=(await crowd.spawnScripted('MALE01',{x:0,y:.025,z:0},0))!;
 sim.world.step();
 const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
 tick();
 return {sim,crowd,ped,tick};
}

test.each([
 {command:'jump',high:false,indoors:false,late:false},
 {command:'jump',high:true,indoors:false,late:false},
 {command:'climb',high:true,indoors:true,late:false},
 {command:'climb',high:true,indoors:false,late:true},
 {command:'climb',high:false,indoors:false,late:false},
] as const)('a scripted $command at a ledge (high=$high, indoors=$indoors, late=$late)',async({command,high,indoors,late})=>{
 const {sim,crowd,ped,tick}=await actor();
 // The moving launch leaves a reachable 2.5 m ledge ahead. Toggle only its climbable surface for the late case.
 const wall=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.25,3.2));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(3,1.25,1.5),wall);
 sim.indoors=()=>indoors;
 const climbable=new Map([[58,!late]]);
 sim.climbWorld=rapierClimbWorld(sim.world,{
  kind:c=>c.parent()===wall?'building':undefined,
  source:()=>({kind:'box',index:0,surface:{material:58,flags:0,light:0,brightness:0}}),climbable:()=>climbable,
 });
 sim.climbDurations=Object.fromEntries(CLIMB_CLIPS.map(clip=>[clip,.6])) as Record<ClimbClip,number>;
 const order=scriptedPedOrder(command==='jump'?{kind:'jump',state:high}:{kind:'climb',flag:high},{self:()=>ped.actor.player.position,ped:()=>undefined})!;
 crowd.giveOrder(ped,order);
 for(let i=0;i<50&&!ped.air&&!ped.climb;i++)tick();
 const landing=ped.climb?.hold.position.z??0;
 if(command==='climb'&&!indoors&&!late){
  expect(ped.climb?.force).toBe(true);expect(ped.air).toBeUndefined();
 }else{
  expect(ped.climb).toBeUndefined();expect(ped.air!.vz).toBeCloseTo(high?5.73:2.88,1);
  climbable.set(58,true);
  for(let i=0;i<8;i++)tick();
  expect(ped.climb).toBeUndefined();
 }
 for(let i=0;i<220&&ped.order?.kind==='jumping';i++)tick();
 expect(ped.actor.player.position.y).toBeCloseTo(landing,1);
 expect(ped.order?.kind).not.toBe('jumping');
});

test.each(['ceiling','cancel','wall','pedAhead','sensor','clear'])('scripted jump clearance (%s)',async obstacle=>{
 const {sim,crowd,ped,tick}=await actor();
 // His launch animation moves him just over a metre. A low ceiling overlaps
 // the raised ped spheres. The small lip ahead only touches the forward probe.
 if(obstacle==='ceiling'||obstacle==='cancel'||obstacle==='sensor'){
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2,.1,2).setTranslation(0,2.5,1).setSensor(obstacle==='sensor'));
 }else if(obstacle!=='clear'){
  const lip=RAPIER.ColliderDesc.cuboid(.1,.08,.04).setTranslation(0,1.875,1.49);
  if(obstacle==='pedAhead')lip.setSolverGroups(PED_SOLVER_GROUPS);
  sim.world.createCollider(lip);
 }
 sim.world.step();
 expect(ped.view.hasReaction('hit_wall')).toBe(true);
 crowd.giveSequence(ped,[{kind:'jump',highJump:true,forceClimb:obstacle==='cancel'},{kind:'standStill',seconds:2}],false);
 for(let i=0;i<50&&!ped.air&&ped.view.reactionName!=='hit_wall';i++)tick();
 if(obstacle==='ceiling'||obstacle==='cancel'){
  expect(ped.air).toBeUndefined();
  expect(ped.view.reactionName).toBe('hit_wall');
  tick();expect(ped.order?.kind).toBe('jumping');
  if(obstacle==='cancel')crowd.giveOrder(ped,{kind:'standStill',seconds:1});
  else for(let i=0;i<100&&ped.order?.kind==='jumping';i++)tick();
  expect(ped.view.reactionName).toBeUndefined();
  expect(ped.order?.kind).toBe('standStill');
 }else{
  expect(ped.air!.vz).toBeGreaterThan(5);
  expect(ped.air!.h!.z).toBeCloseTo(obstacle==='wall'?0:5);
  if(obstacle==='wall'){
   expect(ped.view.reactionName).toBe('climb_jump');
   const speed=ped.air!.vz;
   tick();expect(speed-ped.air!.vz).toBeCloseTo(.65*20/60,2);
   for(let i=0;i<50&&ped.view.reactionName==='climb_jump';i++)tick();
   expect(ped.view.reactionName).toBe('fall_glide');
  }else expect(ped.view.reactionName).toBe('fall_glide');
 }
});
