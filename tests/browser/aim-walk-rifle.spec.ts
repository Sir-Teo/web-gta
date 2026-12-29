import {expect,test} from '@playwright/test';

// impound.scm +11967 and the rifle branch of TASK_GO_TO_COORD_WHILE_AIMING.
for(const [label,dx,dz] of [['forward',6,0],['back',-6,0],['right',0,6],['left',0,-6]] as const)
test('a rifle guard keeps aiming while moving '+label,async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async ({dx,dz})=>{
  const crowdPath='/src/simulation/WorldPedestrians.ts',simPath='/src/simulation/Simulation.ts',
   lawPath='/src/simulation/WantedSystem.ts',taskPath='/src/simulation/nativeScriptedPedTasks.ts',renderPath='/tests/fixtures/native-render-dependencies.ts';
  const [{WorldPedestrians},{Simulation},{scriptedPedOrder},{WantedSystem},{THREE,RAPIER}]=await Promise.all([
   import(/* @vite-ignore */crowdPath) as Promise<typeof import('../../src/simulation/WorldPedestrians')>,
   import(/* @vite-ignore */simPath) as Promise<typeof import('../../src/simulation/Simulation')>,
   import(/* @vite-ignore */taskPath) as Promise<typeof import('../../src/simulation/nativeScriptedPedTasks')>,
   import(/* @vite-ignore */lawPath) as Promise<typeof import('../../src/simulation/WantedSystem')>,
   import(/* @vite-ignore */renderPath) as Promise<typeof import('../fixtures/native-render-dependencies')>,
  ]);
  await RAPIER.init();
  const sim=new Simulation(),scene=new THREE.Scene();
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined,new WantedSystem());
  try{
   const x=2490,z=1680,feet=12.55;
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(24,.5,20).setTranslation(x,12,z));
   sim.respawn={x:x+14,y:feet,z};sim.resetPlayer();sim.world.step();
   const walker=await crowd.spawnScripted('MALE01',{x,y:feet,z},Math.PI/2);
   if(!walker)throw new Error('Could not spawn guard');
   crowd.giveWeapon(walker,30,100);
   for(let i=0;i<150&&!walker.weapon;i++)await new Promise(r=>setTimeout(r,20));
   if(!walker.weapon)throw new Error('Could not load rifle');
   const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();crowd.render(1);};
   for(let i=0;i<20;i++)tick();
   crowd.resolveScriptPed=h=>h===1?'player':undefined;
   const target={x:x+14,y:-z,z:feet+1};
   const order=scriptedPedOrder({kind:'goToCoordWhileAiming',x:x+dx,y:-z-dz,z:feet+1,speed:6,
    targetRadius:1,slowDownDistance:5,aimPed:dx>0?-1:1,aimX:target.x,aimY:target.y,aimZ:target.z},{self:()=>({x,y:-z,z:feet}),ped:()=>target});
   if(!order)throw new Error('Could not create aiming walk');
   crowd.giveOrder(walker,order);
   const toward=new THREE.Vector3(target.x,target.z,-target.y);
   const end=()=>{const p=walker.actor.player.position;return Math.hypot(p.x-x-dx,p.z-z-dz);};
   let samples=0,worst=0,angle=0,drift=0;
   let firstSecond=0;
   for(let i=0;i<480;i++){
    tick();
    const hand=walker.view.boneMatrix(24);
    if(!hand)throw new Error('Missing hand pose');
    const barrel=new THREE.Vector3(1,0,0).transformDirection(hand);
    const to=toward.clone().sub(new THREE.Vector3().setFromMatrixPosition(hand));
    angle=barrel.angleTo(to)*180/Math.PI;
    if(i>=40&&end()>1.5){samples++;worst=Math.max(worst,angle);}
    if(i>=360)drift=Math.max(drift,end());
    if(i===59)firstSecond=6-end();
   }
   return {samples,worst,angle,drift,firstSecond,ammo:walker.totalAmmo,order:walker.order?.kind};
  }finally{crowd.dispose();sim.dispose();}
 },{dx,dz});
 // Gun-move root motion supplies a single stride while the hand's +X
 // barrel follows the aim point. Allow the initial pose to blend in.
 expect(result.firstSecond).toBeGreaterThan(1);
 expect(result.firstSecond).toBeLessThan(2);
 expect(result.samples).toBeGreaterThan(20);
 expect(result.worst).toBeLessThan(18);
 expect(result.angle).toBeLessThan(15);
 expect(result.drift).toBeLessThan(1.1);
 expect(result.ammo).toBe(100);
 expect(result.order).toBe('goToPointShooting');
});
