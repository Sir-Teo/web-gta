import {test,expect} from '@playwright/test';

test('CJ boards a boat only standing on it or touching its hull, not from a dock beside it',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{WorldBoat},{Simulation},{THREE,RAPIER}]=await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/simulation/WorldBoat.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const sim=new Simulation(),scene=new THREE.Scene(),boat=new WorldBoat(sim,scene,await catalog.load(473),{x:0,y:0,z:0});
  try{
   boat.body.setEnabled(true);sim.world.step();
   const put=(x:number,y:number,z:number)=>{sim.player.position={x,y,z};sim.playerBody.setTranslation({x,y:y+.9,z},true);sim.playerCollider.setTranslation({x,y:y+.9,z});sim.world.step();};
   // A dock 3.5 units off the hull's side, CJ on it.
   const b=boat.assets.collision.bounds,side=b.max[0]+3.5;
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1.5,.25,6).setTranslation(side,-.25,0));
   put(side,0,0);const dock=boat.enterCheck();
   // On the deck: the ray under his feet meets the boat.
   const c=boat.body.translation(),hit=sim.world.castRay(new RAPIER.Ray({x:c.x,y:c.y+10,z:c.z},{x:0,y:-1,z:0}),20,true,undefined,undefined,sim.playerCollider,sim.playerBody);
   if(!hit||hit.collider.parent()?.handle!==boat.body.handle)throw new Error('no deck');
   put(c.x,c.y+10-hit.timeOfImpact+.02,c.z);const deck=boat.enterCheck();
   return {dock,deck};
  }finally{boat.dispose?.();sim.dispose();}
 });
 expect(result.dock).toMatch(/Get onto/);
 expect(result.deck).toBe('');
});

for(const speed of [1,16])test(`a swimmer can pull onto the moving Speeder in Vertical Bird before taking the wheel (${speed} m/s)`,async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async speed=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{WorldBoat},{Simulation},{THREE,RAPIER},{rapierClimbWorld},{CLIMB_CLIPS}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/simulation/WorldBoat.ts','/src/simulation/Simulation.ts',
   '/tests/fixtures/native-render-dependencies.ts','/src/simulation/climbProbe.ts','/src/ped/nativeClimb.ts',
  ].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();
  const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const sim=new Simulation(),boat=new WorldBoat(sim,new THREE.Scene(),await catalog.load(446),{x:0,y:-.694,z:0});
  try{
   // Dock approach, relative to the boat. Its collision spheres extend past the deck mesh.
   const body=boat.body;
   body.setEnabled(true);
   body.setGravityScale(0,true);
   body.setRotation({x:.007,y:.87,z:-.016,w:.492},true);
   sim.climbWorld=rapierClimbWorld(sim.world,{
    kind:(c:any)=>c.parent()?.handle===body.handle?'boat':undefined,
    source:()=>undefined,climbable:()=>undefined,
   });
   sim.climbDurations=Object.fromEntries(CLIMB_CLIPS.map((name:string)=>[name,.55]));
   const p={x:.142,y:-1.553,z:2.765};
   Object.assign(sim.player,{position:p,heading:9.51,swimming:true,swimState:5,grounded:false});
   sim.playerBody.setTranslation({...p,y:p.y+.9},true);
   sim.refreshCollisionQueries();
   body.setLinvel({x:speed,y:0,z:0},true);
   const step=()=>sim.step(1/60,{x:0,y:0,cameraYaw:0,jump:false,jumpHeld:true,sprint:false,swimWater:0});
   step();
   const grab=sim.climb?.entity.kind;
   for(let i=0;i<220&&sim.climbing;i++)step();
   const standing=sim.player.grounded,offset=sim.player.position.x-body.translation().x;
   const {x,y,z}=body.angvel();
   if(standing)boat.interact();
   return {grab,standing,offset,spin:Math.hypot(x,y,z),occupied:boat.occupied,swimming:sim.player.swimming,ignored:sim.ignoredBodyPairs.size};
  }finally{boat.dispose();sim.dispose();}
 },speed);
 expect(result).toMatchObject({grab:'boat',standing:true,occupied:true,swimming:false,ignored:0});
 expect(Math.abs(result.offset)).toBeLessThan(.65);
 expect(result.spin).toBeLessThan(.01);
});
