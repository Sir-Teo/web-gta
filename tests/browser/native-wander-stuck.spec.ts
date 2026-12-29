import {test,expect} from '@playwright/test';

// XPRESSscratch also starts WalkRoundBuildingAttempt, before any static-counter timeout.
for(const fixed of [true,false])
test(fixed?'a wanderer starts a detour along a fixed wall without losing its node':
 'a wandering ped stuck against a kinematic barrier scratches its head and re-paths',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/models.html');
 const result=await page.evaluate(async fixed=>{
  const [{WorldPedestrians},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldPedestrians.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(/* @vite-ignore */p)));
  await RAPIER.init();
  const sim=new Simulation(),scene=new THREE.Scene();
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(150,.5,150).setTranslation(2490,12,1680));
  sim.respawn={x:2600,y:12.55,z:1600};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined);
  try{
   // Hidden spots take peds 15-25 units out and spots in view 42.5-50.5 (CPopulation::Update): near counts as
   // hidden and far as in view so both bands fill, then everything is hidden again.
   {const c=sim.player.position;(crowd as any).canSpawn=(pt:any)=>Math.hypot(pt.x-c.x,pt.z-c.z)<30;}
   for(let i=0;i<300&&!crowd.snapshot().people.length;i++){crowd.update(i*1600);await new Promise(r=>setTimeout(r,25));}
   (crowd as any).canSpawn=()=>true;
   const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();crowd.render(1);};
   for(let i=0;i<30;i++)tick();
   const internal=crowd as any,p=internal.people.find((q:any)=>!q.officer&&q.health>0&&!q.loiter);
   const q=p.actor.player.position,to=internal.wanderPoint(p),dx=to.x-q.x,dz=to.z-q.z,d=Math.hypot(dx,dz)||1;
   // Kinematic contact isolates CTaskComplexWander's static counter from the
   // building event that a fixed wall generates at the same location.
   const body=fixed?undefined:sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
   const wall=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(12,2,.2).setTranslation(q.x+dx/d*.9,q.y+1,q.z+dz/d*.9).setRotation({x:0,y:Math.sin(Math.atan2(dx,dz)/2),z:0,w:Math.cos(Math.atan2(dx,dz)/2)}),body);
   const target=p.target;let scratched=-1,detour=false,touched=false,contacts=0,staticScratch=false;
   const controller=p.controller,move=controller.computeColliderMovement.bind(controller);
   controller.computeColliderMovement=(...args:unknown[])=>{
    move(...args);
    for(let i=0;i<controller.numComputedCollisions();i++)
     if(controller.computedCollision(i)?.collider?.handle===wall.handle)touched=true;
   };
   for(let i=0;i<240;i++){
    touched=false;tick();
    if(touched&&scratched<0)contacts++;
    if(p.view.reactionName==='xpressscratch'&&scratched<0){scratched=i;staticScratch=p.scratch>0;}
    if(p.walkRound?.phase==='follow')detour=true;
   }
   sim.world.removeCollider(wall,true);
   const at=p.actor.player.position,side=Math.abs((at.x-q.x)*dz-(at.z-q.z)*dx)/d;
   return {scratched,retargeted:p.target!==target,detour,side,contacts,staticScratch};
  }finally{crowd.dispose();}
 },fixed);
 expect(result.contacts).toBeGreaterThan(0);
 if(fixed){
  expect(result.staticScratch).toBe(false);
  expect(result.detour).toBe(true);
  expect(result.side).toBeGreaterThan(1);
  expect(result.retargeted).toBe(false);
 }else{
  expect(result.contacts).toBeGreaterThan(30);
  expect(result.staticScratch).toBe(true);
  expect(result.detour).toBe(false);
  expect(result.scratched).toBeGreaterThan(30);expect(result.scratched).toBeLessThan(200);
  expect(result.retargeted).toBe(true);
 }
 expect(errors).toEqual([]);
});
