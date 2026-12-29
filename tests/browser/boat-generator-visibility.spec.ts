import {test,expect} from '@playwright/test';

test('only boats visible past IPL occluders get the long parking range',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER},{NativeOcclusion}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts','/src/world/nativeOcclusion.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.respawn={x:429,y:16,z:-2536};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  const spot=(id:string,x:number,y:number)=>({id,source:'script',sourceIndex:0,position:[429+x,2536+y,16],angle:0,modelId:473,
   primaryColor:-1,secondaryColor:-1,flags:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:10000});
  const wall={centerX:429,centerY:2586,bottomZ:11,width:40,length:4,height:20,rotZ:0,rotY:0,rotX:0,flags:0,interior:false};
  const view=(p:number[])=>({x:p[0]-429,y:p[2]-16,z:p[1]-2536});
  const camera={position:[429,2536,16],view,tanHalfWidth:.7,tanHalfHeight:.525,width:640,height:480,fov:70};
  const occlusion=new NativeOcclusion();
  const walls=(on:boolean)=>{occlusion.setOccluders(on?[wall]:[]);occlusion.processBeforeRendering(camera);};
  fleet.occlusion=occlusion;
  fleet.sphereVisible=(x:number,y:number,z:number)=>Math.abs(x-429)<(-z-2536)*.7;
  const hidden=spot('hidden',0,200),near=spot('near',0,150),visible=spot('visible',105,180),behind=spot('behind',0,-200);
  const pending=()=>[...fleet.pendingGenerators.keys()].sort();
  const tick=async(t:number,hide=false)=>{
   fleet.update(t);
   const requested=pending();
   if(hide)walls(true);
   while(fleet.busy)await new Promise(r=>setTimeout(r,5));
   return {requested,spawned:[...fleet.generated.values()].sort()};
  };
  try{
   await fleet.catalogReady;
   fleet.setGenerators([near,hidden,visible,behind]);
   walls(true);
   const blocked=await tick(200);
   walls(false);
   const late=await tick(400,true);
   walls(false);
   const open=await tick(600);
   return {blocked,late,open,faults:[...fleet.failures.entries()]};
  }finally{fleet.dispose();sim.dispose();}
 });
 console.log('visibility',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.blocked).toEqual({requested:['near','visible'],spawned:['near','visible']});
 expect(result.late.requested).toContain('hidden');
 expect(result.late.spawned).not.toContain('hidden');
 expect(result.open.spawned).toContain('hidden');
});
