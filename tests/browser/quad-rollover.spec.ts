import {expect,test} from '@playwright/test';

test('a quad can rotate through vertical in flight, while excessive spin ejects each unprotected rider',async({page})=>{
 test.setTimeout(90000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldBike},{WorldBike},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldBike.ts','/src/simulation/WorldBike.ts',
   '/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href;
  const catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const asset=await loadFixedWorldBike(catalog,{modelId:471,primaryColor:-1,secondaryColor:-1}),road=await loadWorldRoadMaterials(base);
  const run=(rate:number,skill=0,protectedSeat='')=>{
   const sim=new Simulation(),scene=new THREE.Scene();
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(160,.5,160).setTranslation(0,-.5,0));
   sim.respawn={x:3,y:.05,z:0};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
   const bike=new WorldBike(sim,scene,asset,{x:0,y:1,z:0},0,road),body=bike.body;
   const step=()=>{bike.beforeStep(1/60);sim.world.step();bike.afterStep();};
   for(let i=0;i<100;i++)step();
   bike.finishEnter();
   const events:string[]=[];
   WorldBike.ridingSkill=()=>skill;
   WorldBike.playerKnockOffMode=()=>protectedSeat==='driver'?1:0;
   WorldBike.scriptPassengerStaysOn=()=>protectedSeat==='passenger';
   WorldBike.onKnockedOff=(clip:string)=>events.push('driver '+clip);
   WorldBike.onScriptRiderKnockedOff=(_:unknown,seat:number,clip:string)=>events.push((seat===0?'passenger ':'driver ')+clip);
   body.setTranslation({x:0,y:1.5,z:0},true);
   body.setRotation({x:Math.sin(.78),y:0,z:0,w:Math.cos(.78)},true);
   body.setLinvel({x:3,y:0,z:-10},true);
   body.setAngvel({x:rate,y:0,z:0},true);
   step();
   const q=body.rotation(),v=body.linvel();
   const out={up:1-2*(q.x*q.x+q.z*q.z),rate:body.angvel().x,occupied:bike.occupied,events,
    vertical:sim.player.verticalSpeed-v.y,push:{...sim.collisionPush},momentum:{...sim.player.jumpMomentum},velocity:{x:v.x,z:v.z}};
   bike.dispose();sim.dispose();return out;
  };
  return {slow:run(5),fast:run(22),skilled:run(22,1),driver:run(22,0,'driver'),passenger:run(22,0,'passenger')};
 });
 expect(result.slow.up).toBeLessThan(0);
 expect(result.slow).toMatchObject({occupied:true,events:[]});
 expect(result.fast.rate).toBeGreaterThan(15);
 expect(result.fast).toMatchObject({occupied:false,events:['driver bike_fallr','passenger bike_fallr']});
 expect(result.fast.vertical).toBeGreaterThanOrEqual(3*50/70);
 expect(result.fast.vertical).toBeLessThanOrEqual(5*50/70);
 for(const ejection of [result.fast,result.passenger]){
  expect(ejection.momentum.x).toBeCloseTo(ejection.velocity.x,5);
  expect(ejection.momentum.z).toBeCloseTo(ejection.velocity.z,5);
  expect(ejection.push).toEqual({x:0,z:0});
 }
 expect(result.skilled).toMatchObject({occupied:true,events:[]});
 expect(result.driver).toMatchObject({occupied:true,events:['passenger bike_fallr']});
 expect(result.passenger).toMatchObject({occupied:false,events:['driver bike_fallr']});
});
