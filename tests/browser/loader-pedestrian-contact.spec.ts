import {expect,test} from '@playwright/test';

test('a stationary Packer pushes a pedestrian once at the ramp speed limit, but not above it',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/models.html');
 const results=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},
   {WorldCar},{WorldPedestrians},{Simulation},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts',
   '/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts','/src/simulation/WorldPedestrians.ts',
   '/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts',
  ].map(p=>import(/* @vite-ignore */ p)));
  await RAPIER.init();
  const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const assets=await loadFixedWorldCar(catalog,{modelId:443,primaryColor:53,secondaryColor:0}),road=await loadWorldRoadMaterials(base);
  const trial=async(step:number)=>{
   const sim=new Simulation(),scene=new THREE.Scene(),dt=1/60;
   sim.respawn={x:2490,y:12.55,z:1702};sim.resetPlayer();
   const crowd=new WorldPedestrians(sim,scene,base,()=>undefined);
   const car=new WorldCar(sim,scene,assets,{x:2490,y:14,z:1680},road);
   try{
    car.missionCar=true;car.frozen=true;
    car.controlMovingComponent(0);
    car.beforeStep(dt,{x:0,y:0},false);sim.world.step();car.afterStep(dt);
    const body=car.body,start=body.translation(),probe=new RAPIER.Capsule(.6,.42);
    const [handle,source]=[...car.car.sources].find(([,s])=>s.kind==='mesh'&&s.component!=='fixed')!;
    const ramp=sim.world.getCollider(handle);
    // Place the bottom hemisphere just above a real material-65 triangle.
    const ray=new RAPIER.Ray({x:start.x,y:start.y+5,z:start.z+5.5},{x:0,y:-1,z:0});
    const hit=ramp.castRayAndGetNormal(ray,10,false);
    // Rapier numbers back faces after all the front faces.
    const face=hit.featureId%source.mesh.materials.length;
    const center=new THREE.Vector3().copy(ray.pointAt(hit.timeOfImpact)).addScaledVector(hit.normal,.428);
    center.y+=.6;
    const p=await crowd.spawnScripted('MALE01',{x:center.x,y:center.y-.9,z:center.z},0);
    p.collisionWait=undefined;
    const gap=()=>ramp.contactShape(probe,p.body.translation(),p.body.rotation(),.04)?.distance;
    const initial=gap(),origin=p.body.translation();
    let count=0;
    crowd.onCarPedCollision=(striker:unknown,id:number)=>{if(striker===car&&id===p.collider.handle)count++;};
    // Preserve main.ts order so the next pedestrian tick sees a resting ramp.
    const tick=()=>{
     crowd.beforeStep(dt,[car]);
     car.beforeStep(dt,{x:0,y:0},false);
     sim.world.step();crowd.afterStep();car.afterStep(dt);
     const at=p.body.translation();
     return {count,push:p.impulse.z,displacement:at.z-origin.z,lift:at.y-origin.y,health:p.health,down:p.down};
    };
    // 08A4 truncates after rounding to float32.
    car.controlMovingComponent((step+.5)/2500);
    const contact=gap(),velocity=body.linvel(),first=tick(),rest=gap(),next=tick();
    return {step:car.movingComponent.angle,face,material:source.mesh.materials[face],
     initial,contact,rest,first,next,velocity,drift:body.translation().z-start.z};
   }finally{crowd.dispose();car.dispose();sim.dispose();}
  };
  return [await trial(100),await trial(101)];
 });
 console.log('Packer vs pedestrian',JSON.stringify(results));
 const [raised,jump]=results;
 expect(results.map(s=>s.step)).toEqual([100,101]);
 for(const s of results){
  expect(s.material).toBe(65);
  expect(s.initial).toBeCloseTo(.008,3);
  expect(s.contact).toBeLessThan(-.06);
  expect(s.rest).toBeLessThan(0);
  expect(s.velocity).toEqual({x:0,y:0,z:0});
  expect(s.drift).toBe(0);
  expect(s.next).toMatchObject({health:100,down:0});
 }
 expect(jump.first).toMatchObject({count:0,push:0,displacement:0});
 expect(jump.next.count).toBe(0);
 expect(raised.first.count).toBe(1);
 expect(raised.next.count).toBe(1);
 expect(raised.first.push).toBeGreaterThan(.1);
 expect(raised.first.displacement).toBeGreaterThan(0);
 expect(raised.first.lift).toBeGreaterThan(0);
});
