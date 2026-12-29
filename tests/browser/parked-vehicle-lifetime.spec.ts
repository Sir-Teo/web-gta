import {expect,test} from '@playwright/test';

test('real parked motorcycles, aircraft and boats use separate retirement ranges',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{THREE,RAPIER},{loadWorldRoadMaterials}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/tests/fixtures/native-render-dependencies.ts','/src/assets/worldRoadMaterials.ts',
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(310,15,-2502));
  sim.respawn={x:310,y:16,z:-2502};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  const records=[521,520,487,473,417,447].map((modelId,i)=>({id:'test:'+modelId,source:'test.ipl',sourceIndex:i,
   position:[310,2402+i*40,16],angle:Math.PI,modelId,primaryColor:-1,secondaryColor:-1,flags:3,
   alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0}));
  try{
   await fleet.catalogReady;
   fleet.setGenerators(records);
   fleet.generateEvenIfClose();fleet.update(200);
   while(fleet.busy)await new Promise(r=>setTimeout(r,5));
   const live=()=>Array.from(fleet.generated.keys(),(v:any)=>v.modelId).sort();
   const all=live();
   fleet.setGenerators([]);
   let time=200;
   const sample=(distance:number,height=0)=>{
    for(const v of fleet.generated.keys())v.car.body.setTranslation({x:310+distance,y:16+height,z:-2502},false);
    fleet.update(time+=200);
    return live();
   };
   fleet.canChangePopulation=()=>false;
   const protectedFromView=sample(400);
   fleet.canChangePopulation=()=>true;
   fleet.vehicleOnScreen=(v:any)=>v.modelId===520;
   const high=sample(170,400),withdrawn=sample(171);
   fleet.vehicleOnScreen=()=>false;
   const edge=sample(255),past=sample(256);
   return {all,protectedFromView,high,withdrawn,edge,past,faults:[...fleet.failures.entries()]};
  }finally{fleet.dispose();sim.dispose();}
 });
 console.log('lifetime',JSON.stringify(result));
 const all=[417,447,473,487,520,521];
 expect(result).toEqual({all,protectedFromView:all,high:all,withdrawn:[417,447,473,520],edge:[417,447,473],past:[],faults:[]});
});
