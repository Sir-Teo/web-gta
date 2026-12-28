import {expect,test} from '@playwright/test';

test('a freight train on its rails hits CJ at 9 m/s and leaves him unharmed at rest',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{loadWorldRoadMaterials},{WorldFleet},{Simulation},{setTrainSpeed,setTrainCruiseSpeed},
   {carsStrikePlayer},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/worldRoadMaterials.ts','/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts',
   '/src/simulation/nativeTrain.ts','/src/simulation/playerCarHit.ts','/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(path)));
  await RAPIER.init();
  const sim=new Simulation(),scene=new THREE.Scene(),base=new URL('/play/world/',location.href).href;
  const fleet=new WorldFleet(sim,scene,await loadWorldRoadMaterials(base),undefined,base);
  try{
   // Type 10 is the freight engine and flat car. Use the straight
   // section of track east of Unity Station, past the initial stop timer.
   const engine=await fleet.spawnMissionTrain(10,{x:1880.06,y:-1953.67,z:12.44},true,30000);
   const {body,carriage,root,nativeBody}=engine,dt=1/60;
   let meshes=0;
   root.traverse((node:any)=>{if(node.isMesh)meshes++;});
   sim.world.propagateModifiedBodyPositionsToColliders();
   engine.update();
   // Place CJ on the rail at the nose with the standing capsule just
   // touching the train. Keep that position for both contact samples.
   const forward=new THREE.Vector3(0,0,-1).applyQuaternion(root.quaternion);
   const rail=root.position.y+nativeBody.boundsMin.z-carriage.model.suspensionLowerLimit;
   const foot=root.position.clone().addScaledVector(forward,nativeBody.boundsMax.y+.24);
   sim.placePlayerFeet(foot.x,rail,foot.z);
   sim.player.health=100;sim.player.armour=0;sim.player.grounded=true;
   const sample=()=>{
    const v=body.linvel(),along=(w:any)=>w.x*forward.x+w.z*forward.z;
    let depth=0;
    for(let i=0;i<body.numColliders();i++){
     const k=body.collider(i).contactCollider(sim.playerCollider,.5);
     if(k)depth=Math.max(depth,-k.distance);
    }
    const hits=carsStrikePlayer(sim,fleet.trains);
    return {speed:along(v),depth,hits:hits.length,hurt:hits.some((h:any)=>h.hurt),direct:hits[0]?.response.killWithCar,
     push:along(sim.collisionPush),health:sim.player.health,events:sim.damageEvents.length,
     source:sim.lastDamageSource?.car===engine,weapon:sim.lastWeaponDamage};
   };
   const stopped=sample();
   setTrainSpeed(carriage,9);setTrainCruiseSpeed(carriage,9);
   fleet.stepTrains(50*dt,30000+dt*1000,3);
   sim.world.step();engine.update();
   const moving=sample();
   return {model:engine.modelId,meshes,rail:body.isKinematic()&&!carriage.notOnARailRoad,stopped,moving};
  }finally{fleet.dispose();sim.dispose();}
 });
 console.log('Freight contact',JSON.stringify(result));
 expect(result.model).toBe(537);expect(result.rail).toBe(true);expect(result.meshes).toBeGreaterThan(0);
 expect(result.stopped.depth).toBeGreaterThan(0);
 expect(result.stopped).toMatchObject({speed:0,hits:0,health:100,events:0,push:0});
 expect(result.moving.speed).toBeCloseTo(9,1);
 expect(result.moving.depth).toBeGreaterThan(result.stopped.depth);
 expect(result.moving).toMatchObject({hits:1,hurt:true,events:1,source:true,weapon:49});
 expect(result.moving.direct).toBeUndefined();
 expect(result.moving.health).toBeCloseTo(50.5,4);
 expect(result.moving.push).toBeCloseTo(.3*result.moving.speed,2);
});
