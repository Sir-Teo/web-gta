import {expect,test} from '@playwright/test';

// HEIST5 asks for a walk within 1.3 m of CJ. RIOT2 uses a point 1.5 m forward.
// impound.scm +10955 seeks CJ while aiming. +11967 aims at a waypoint.
// VCRASH1 +6423 sends a gunman to a waypoint while shooting.
for(const [task,diagonal,weapon,radius] of [
 ['CJ',false,0,1.3],['a point ahead of CJ',false,0,.5],['CJ',true,0,1.3],['a waypoint',true,0,.5],
 ['CJ',false,22,5],
 ['a waypoint',false,22,.5],['a waypoint',false,28,.5],['a waypoint',true,28,.5],['a waypoint',false,30,1],
] as const){
const how=(diagonal?' diagonally':'')+(weapon===22?' while aiming':weapon===28?' while shooting':weapon===30?' with a rifle':'');
test('a guard approaches '+task+how+' behind a wall',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async ({task,diagonal,weapon})=>{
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
  const crowd=new WorldPedestrians(sim,scene,new URL('/play/world/',location.href).href,()=>undefined,weapon?new WantedSystem():undefined);
  try{
   const x=2490,z=1680,feet=12.55,side=diagonal?10:0;
   const offset=task==='a point ahead of CJ',waypoint=task==='a waypoint',aiming=task==='CJ'&&weapon===22;
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(32,.5,15).setTranslation(x+20,12,z));
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,1.5,3.2).setTranslation(x+3,14,z+side*.3));
   sim.respawn=waypoint?{x:x+17,y:feet,z}:{x:x+10,y:feet,z:z+side};sim.resetPlayer();sim.player.heading=-Math.PI/2;sim.world.step();
   const walker=await crowd.spawnScripted('MALE01',{x,y:feet,z},Math.atan2(10,side));
   if(!walker)throw new Error('Could not spawn walker');
   if(weapon){
    crowd.giveWeapon(walker,weapon,100);
    for(let i=0;i<150&&!walker.weapon;i++)await new Promise(r=>setTimeout(r,20));
    if(!walker.weapon)throw new Error('Could not load guard weapon');
   }
   const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();};
   for(let i=0;i<20;i++)tick();
   crowd.resolveScriptPed=h=>h===1?'player':undefined;
   const goal={x:x+10,y:-z-side,z:feet+1};
   const order=scriptedPedOrder(aiming?{kind:'gotoPedAiming',target:1,seekRadius:5,aimRadius:10}:
    weapon===28?{kind:'goToCoordWhileShooting',...goal,speed:6,turnRadius:1,stopRadius:.5,target:1}:
    weapon?{kind:'goToCoordWhileAiming',...goal,speed:6,targetRadius:1,slowDownDistance:5,aimPed:-1,aimX:goal.x,aimY:goal.y,aimZ:goal.z}:
    waypoint?{kind:'goStraightToCoord',...goal,speed:4,time:-1}:
    offset?{kind:'gotoPedOffset',target:1,offsetX:1.5,offsetY:0,time:-1}:
    {kind:'gotoPed',target:1,radius:1.3,time:-1},{self:()=>({x,y:-z,z:feet}),ped:()=>waypoint?{x:x+17,y:-z,z:feet+1}:goal});
   if(!order)throw new Error('Could not create seek task');
   // After the opening burst, grant one single-shot command beyond
   // the wall. The diagonal walk always lands in the next bucket.
   let fired=false,atContact:number|undefined;
   if(weapon===28)crowd.armedMoveRandom=()=>{
    if(!diagonal&&!fired&&walker.actor.player.position.x>x+4){fired=true;return 0;}
    return 1/64;
   };
   crowd.giveOrder(walker,order);
   const branch=walker.order?.kind==='goToPointShooting'?walker.order.aimBranch:undefined;
   const seeking=()=>aiming?walker.order?.kind==='seekAiming'&&walker.order.phase==='seek':
    walker.order?.kind===(weapon?'goToPointShooting':waypoint?'goToPoint':'gotoPed');
   let headOn:boolean|undefined,maxSide=0,contact=false;
   for(let i=0;i<1200&&seeking();i++){
    tick();
    if(walker.highestEvent?.type===6){contact=true;atContact??=walker.totalAmmo;}
    if(walker.walkRound){
     if(walker.walkRound.target!==(waypoint?undefined:'player'))throw new Error('Unexpected detour target');
     headOn??=walker.walkRound.route.headOn;
    }
    maxSide=Math.max(maxSide,Math.abs(walker.actor.player.position.z-z));
   }
   const end=walker.actor.player.position;
   return {headOn,maxSide,contact,atContact,distance:Math.hypot(end.x-(x+10-(offset?1.5:0)),end.z-z-side),branch,ammo:walker.totalAmmo,
    done:aiming?walker.order?.kind==='seekAiming'&&walker.order.phase==='stand':!seeking()};
  }finally{crowd.dispose();sim.dispose();}
 },{task,diagonal,weapon});
 expect(result.contact).toBe(true);
 if(weapon===30){
  // CTaskSimpleGunControl is not a go-to, even while moving.
  expect(result.branch).toBe('gunControl');
  expect(result.headOn).toBeUndefined();
  expect(result.ammo).toBe(100);
  return;
 }
 if(weapon&&task==='a waypoint')expect(result.branch).toBe('arm');
 if(weapon===28){
  expect(result.ammo).toBe(diagonal?97:96);
  expect(result.atContact).toBe(97);
 }else if(weapon)expect(result.ammo).toBe(100);
 expect(result.headOn).toBe(!diagonal);
 if(!diagonal)expect(result.maxSide).toBeGreaterThan(3.2);
 expect(result.distance).toBeLessThan(radius+.1);
 expect(result.done).toBe(true);
});
}
