import {expect,test} from '@playwright/test';

test('quad tyres brake independently, regain grip after repair and cannot drive in midair',async({page})=>{
 test.setTimeout(90000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldBike},{WorldBike},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldBike.ts','/src/simulation/WorldBike.ts',
   '/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href;
  const catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const asset=await loadFixedWorldBike(catalog,{modelId:471,primaryColor:-1,secondaryColor:-1}),road=await loadWorldRoadMaterials(base);
  const run=(burst:number[],repair=false,air=false,driving=false)=>{
   const sim=new Simulation(),scene=new THREE.Scene();
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(160,.5,160).setTranslation(0,-.5,0));
   sim.respawn={x:3,y:.05,z:0};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
   const bike=new WorldBike(sim,scene,asset,{x:0,y:1,z:0},0,road),body=bike.body;
   const step=(throttle:number,steer=0)=>{bike.beforeStep(1/60,{throttle,steer,brake:false});sim.world.step();bike.afterStep();};
   for(let i=0;i<100;i++)step(0);
   bike.finishEnter();
   for(const wheel of burst)bike.burstTyre(wheel,false);
   if(repair)bike.repairBike();
   if(air)body.setTranslation({x:0,y:25,z:0},true);
   body.setLinvel({x:0,y:0,z:driving?0:-16},true);body.setAngvel({x:0,y:0,z:0},true);
   const ratios=bike.wheelSuspensionRatios,origin=body.translation();
   const record=()=>({speed:-body.linvel().z,yaw:body.angvel().y,travel:origin.z-body.translation().z,x:body.translation().x-origin.x,states:[...bike.quadWheels.states],count:bike.audio.contactWheels});
   step(driving?1:-1);
   const first=record();
   for(let i=1;i<(air?15:driving?120:30);i++)step(driving?1:-1,driving&&i>90?-.5:0);
   const last=record();bike.dispose();sim.dispose();
   return {ratios,first,last};
  };
  return {intact:run([]),left:run([0]),right:run([2]),flat:run([0,1,2,3]),fixed:run([0,1,2,3],true),drive:run([],false,false,true),air:run([],false,true,true)};
 });
 console.log('quad',JSON.stringify(result));
 expect(result.intact.first.count).toBe(4);
 expect(result.flat.first.speed).toBeGreaterThan(result.intact.first.speed);
 expect(result.left.first.yaw*result.right.first.yaw).toBeLessThan(0);
 expect(result.fixed.first.speed).toBeCloseTo(result.intact.first.speed,4);
 expect(result.fixed.last.travel).toBeCloseTo(result.intact.last.travel,4);
 expect(result.flat.last.travel).toBeGreaterThan(result.intact.last.travel);
 expect(result.drive.last.speed).toBeGreaterThan(3);
 expect(Math.abs(result.drive.last.x)).toBeGreaterThan(.1);
 expect(result.air.last.count).toBe(0);
 expect(Math.abs(result.air.last.speed)).toBeLessThan(.01);
});
