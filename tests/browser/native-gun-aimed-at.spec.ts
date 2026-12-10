import {test,expect} from '@playwright/test';

test('a civilian with a gun aimed at it turns, raises its hands, then walks away',async({page})=>{
 test.setTimeout(120000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldPedestrians},{WantedSystem},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/WantedSystem.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene(),law=new WantedSystem();sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(2490,12,1680));sim.respawn={x:2490,y:12.55,z:1680};sim.resetPlayer();sim.world.step();
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined,law);
  try{
   for(let i=0;i<200&&!crowd.snapshot().people.some((p:any)=>!p.officer&&p.decisionMaker!==3&&!p.gang);i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,20));}
   const tick=()=>{crowd.beforeStep(1/50,[]);sim.world.step();crowd.afterStep();};
   const ped=crowd.snapshot().people.find((p:any)=>!p.officer&&p.decisionMaker!==3&&!p.gang);
   const handle=ped.handle;
   // Six units in front of the ped, as CPedIntelligence::IsInSeeingRange needs.
   const aimer={x:ped.position.x+Math.sin(ped.heading)*6,y:ped.position.y,z:ped.position.z+Math.cos(ped.heading)*6};
   const behind={x:ped.position.x-Math.sin(ped.heading)*6,y:ped.position.y,z:ped.position.z-Math.cos(ped.heading)*6};
   const unseen=crowd.gunAimedAt(handle,behind);
   const affected=crowd.gunAimedAt(handle,aimer);
   const phases:string[]=[];let handsUp:number|null=null,walkedTo:any=null;
   for(let i=0;i<50*18;i++){
    tick();crowd.gunAimedAt(handle,aimer);
    const s=crowd.snapshot().people.find((p:any)=>p.id===ped.id);const phase=s?.gunReact??'none';
    if(phases.at(-1)==='wander'&&phase!=='wander')walkedTo={...s.position};
    if(phases.at(-1)!==phase)phases.push(phase);
    if(phase==='handsUp'&&handsUp===null)handsUp=i;
   }
   return {unseen,affected,phases,start:ped.position,end:walkedTo,aimer};
  }finally{crowd.dispose();sim.dispose();}
 });
 expect(result.unseen).toBe(false);expect(result.affected).toBe(true);
 // CTaskComplexReactToGunAimedAt: face the aimer (instant when already facing it), hands up, walk off for 10 s.
 // A ped that wanders back into view of the still-aiming player reacts again, as the event is raised every frame.
 expect(result.phases.filter((p:string)=>p!=='heading').slice(0,3)).toEqual(['handsUp','wander','none']);
 const away=Math.hypot(result.end.x-result.aimer.x,result.end.z-result.aimer.z)-Math.hypot(result.start.x-result.aimer.x,result.start.z-result.aimer.z);
 expect(away).toBeGreaterThan(3);
});

test('a shot is heard within 45 units, a silenced one only by peds facing it with a clear view',async({page})=>{
 test.setTimeout(120000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldPedestrians},{WantedSystem},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/WantedSystem.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene(),law=new WantedSystem();sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(2490,12,1680));sim.respawn={x:2490,y:12.55,z:1680};sim.resetPlayer();sim.world.step();
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined,law);
  try{
   for(let i=0;i<200&&!crowd.snapshot().people.some((p:any)=>!p.officer);i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,20));}
   const flee=(id:number)=>crowd.snapshot().people.find((p:any)=>p.id===id).state==='flee';
   const ped=crowd.snapshot().people.find((p:any)=>!p.officer);
   const at=(d:number,sign:number)=>({x:ped.position.x+sign*Math.sin(ped.heading)*d,y:ped.position.y+1,z:ped.position.z+sign*Math.cos(ped.heading)*d});
   // CEventGunShot measures range from its firing entity, so move CJ as well as the muzzle.
   const fire=(d:number,sign:number,silent:boolean)=>{const muzzle=at(d,sign);Object.assign(sim.player.position,{x:muzzle.x,y:muzzle.y-1,z:muzzle.z});crowd.gunShot(muzzle,silent);};
   fire(50,1,false);const far=flee(ped.id);
   fire(6,-1,true);const silentBehind=flee(ped.id);
   fire(6,1,true);const silentAhead=flee(ped.id);
   return {far,silentBehind,silentAhead};
  }finally{crowd.dispose();sim.dispose();}
 });
 expect(result).toEqual({far:false,silentBehind:false,silentAhead:true});
});

test('gun aim honors scripted sight, creation type, weapon and decision response',async({page})=>{
 test.setTimeout(120000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldPedestrians},{Simulation},{THREE,RAPIER},{EVENT,TASK},{NativeAcquaintance}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts','/src/ped/nativeDecisionMaker.ts','/src/ped/nativeAcquaintance.ts'].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene();
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(2490,12,1680));
  sim.respawn={x:2490,y:12.55,z:1680};sim.resetPlayer();sim.world.step();
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined) as any;
  try{
   for(let i=0;i<200&&crowd.people.filter((p:any)=>!p.officer&&!p.gang).length<2;i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,20));}
   const [p,other]=crowd.people.filter((p:any)=>!p.officer&&!p.gang);if(!p||!other)throw new Error('not enough civilians');
   p.decisionMaker=999;p.actor.player.heading=0;let task=TASK.none;
   crowd.scriptDecisionMaker=()=>new Map([[EVENT.gunAimedAt,[{task,chances:[100,100,100,100],onFoot:true,inVehicle:true}]]]);
   const reset=()=>{p.mission=false;p.weapon=undefined;p.ranges=undefined;p.flee=0;p.fleePlayer=undefined;p.retaliate=0;p.event=undefined;p.highestEvent=undefined;p.gunReact=undefined;p.acquaintance=undefined;crowd.inPlayerGroup=undefined;crowd.sameScriptGroup=undefined;task=TASK.none;};
   const aim=(distance:number)=>{const q=p.actor.player.position;return crowd.gunAimedAt(p.collider.handle,{x:q.x,y:q.y,z:q.z+distance});};
   const state=()=>({fight:p.retaliate>0,flee:p.flee>0,event:p.event?.type??null});
   reset();p.ranges={sense:5};const shortRange=aim(6);
   reset();p.ranges={sense:30};task=TASK.reactToGunAimedAt;const extendedRange=aim(20);
   reset();p.weapon={info:{type:22}};aim(6);const armedAmbient=state();
   reset();p.mission=true;p.weapon={info:{type:22}};aim(6);const armedMission=state();
   reset();p.weapon={info:{type:5}};aim(6);const meleeAmbient=state();
   reset();p.mission=true;task=TASK.killPedOnFoot;aim(6);const missionDecision=state();
   reset();task=TASK.killPedOnFoot;aim(6);const civilianDecision=state();
   reset();p.weapon={info:{type:22}};p.acquaintance=new NativeAcquaintance();p.acquaintance.setAs(0,1);aim(6);const friendlyArmed=state();
   reset();crowd.inPlayerGroup=(member:any)=>member===p;task=TASK.reactToGunAimedAt;const groupedAim=aim(6);
   const q=p.actor.player.position;sim.player.position={x:q.x,y:q.y,z:q.z+6};crowd.gunShot({x:q.x,y:q.y+1,z:q.z+6},false);const groupedShot=p.highestEvent?.type??0;
   reset();crowd.gunShot({x:q.x,y:q.y+1,z:q.z+6},false);const ungroupedShot=p.highestEvent?.type??0;
   reset();p.party=undefined;other.party=undefined;crowd.sameScriptGroup=()=>true;other.actor.player.position={x:q.x,y:q.y,z:q.z+6};crowd.gunShot({x:q.x,y:q.y+1,z:q.z+6},false,other.id);const scriptGroupShot=p.highestEvent?.type??0;
   reset();crowd.sameScriptGroup=()=>false;crowd.gunShot({x:q.x,y:q.y+1,z:q.z+6},false,other.id);const unrelatedShot=p.highestEvent?.type??0;
   reset();
   return {shortRange,extendedRange,armedAmbient,armedMission,meleeAmbient,missionDecision,civilianDecision,friendlyArmed,groupedAim,groupedShot,ungroupedShot,scriptGroupShot,unrelatedShot};
  }finally{crowd.dispose();sim.dispose();}
 });
 expect(result).toEqual({
  shortRange:false,extendedRange:true,
  armedAmbient:{fight:true,flee:false,event:31},
  armedMission:{fight:false,flee:false,event:null},
  meleeAmbient:{fight:false,flee:false,event:null},
  missionDecision:{fight:true,flee:false,event:31},
  civilianDecision:{fight:false,flee:true,event:31},
  friendlyArmed:{fight:false,flee:false,event:null},groupedAim:false,groupedShot:0,ungroupedShot:15,scriptGroupShot:0,unrelatedShot:15,
 });
});
