import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const packer={model:443,part:'Packer ramp',x:0,y:-5.5};
for(const {model,part,x,y,increment} of [
 {model:486,part:'dozer blade',x:.6,y:3.04,increment:100},
 {...packer,increment:100},
 {...packer,increment:101},
])test(increment===101?'a 101-unit Packer ramp jump makes contact without adding speed':
 `a moving ${part} kicks a loose object upward without attaching it`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handles=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const at={x:p.x+10,y:p.y,z:p.z+14};
  const car=m.vehicles.create(model,at);
  const ball=m.runtime.game.objects.create('beachball',{...at,x:at.x+6},{external:false,missionCleanup:false}).handle;
  await m.vehicles.whenSettled(car);
  w.freezeVehiclePosition(car,true);
  return {car,ball};
 },model);
 await page.waitForFunction(({car,ball})=>{
  const g=(window as any).__game;
  return g.missionForProfiling().vehicles.entity(car)?.body.isEnabled()&&g.scriptObjectViews().bodyOf(ball);
 },handles,{timeout:30000});
 const result=await page.evaluate(async({car,ball,x,y,increment})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,vehicle=m.vehicles.entity(car);
  const objects=m.runtime.game.objects,views=g.scriptObjectViews(),body=views.bodyOf(ball),base=vehicle.body;
  // Drop onto the lower blade lip or the rear of the ramp. Probe the
  // actual material-65 triangle in native COL axes, away from the chassis.
  const mesh=vehicle.assets.collision.mesh;
  const vertex=(i:number)=>new THREE.Vector3().fromArray(mesh.positions,3*mesh.indices[i]);
  const ray=new THREE.Ray(new THREE.Vector3(x,y,5),new THREE.Vector3(0,0,-1));
  let hit;
  for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
   const a=vertex(3*t),b=vertex(3*t+1),c=vertex(3*t+2);
   const p=ray.intersectTriangle(a,b,c,false,new THREE.Vector3());
   if(!p)continue;
   const normal=new THREE.Triangle(a,b,c).getNormal(new THREE.Vector3());
   if(normal.z<0)normal.negate();
   hit={p,normal,t};
   break;
  }
  if(!hit)throw Error('No moving triangle at the selected point');
  const sphere=views.views.get(ball).col.spheres[0];
  const local=hit.p.clone().addScaledVector(hit.normal,sphere.radius+.008);
  const start=base.translation();
  const center=new THREE.Vector3(local.x,local.z,-local.y).applyQuaternion(base.rotation()).add(start);
  const at={x:center.x-sphere.center[0],y:-center.z-sphere.center[1],z:center.y-sphere.center[2]};
  const before=vehicle.beforeStep,after=vehicle.afterStep,count=increment===101?1:10;
  const steps:{angle:number;contacts:number;before:number;after:number;rise:number}[]=[];
  let attached=false,drift=0;
  vehicle.beforeStep=function(...args:unknown[]){
   const out=before.apply(this,args);
   // 08A4 truncates after float32 conversion. 101 / 2500 alone rounds
   // down to 100, so request the middle of each integer's interval.
   if(body.isDynamic()&&steps.length<count)w.controlMovableVehiclePart(car,((steps.length+1)*increment+.5)/2500);
   return out;
  };
  vehicle.afterStep=function(dt:number){
   const active=body.isDynamic()&&steps.length<count;
   const incoming=body.linvel().y;
   after.call(this,dt);
   if(!active)return;
   const p=base.translation();
   drift=Math.max(drift,Math.hypot(p.x-start.x,p.y-start.y,p.z-start.z));
   attached||=w.objectIsAttached(ball)||vehicle.carriesLoad(body.handle);
   let contacts=0;
   for(const [c,other] of vehicle.stepPairs){
    if(other.parent()?.handle!==body.handle)continue;
    const source=vehicle.car.sources.get(c.handle);
    if(source?.kind!=='mesh')continue;
    g.sim.world.contactPair(c,other,(pair:import('@dimforge/rapier3d-compat').TempContactManifold,flipped:boolean)=>{
     const face=flipped?pair.subshape2():pair.subshape1();
     if(source.mesh.materials[face]===65)contacts+=pair.numContacts();
    });
   }
   steps.push({angle:vehicle.movingComponent.angle,contacts,before:incoming,after:body.linvel().y,rise:body.translation().y-at.z});
  };
  try{
   objects.setPosition(ball,at);
   objects.setDynamic(ball,true);
   const until=g.gameTimeMs()+3000;
   while(steps.length<count&&g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   return {face:hit.t,steps,attached,drift};
  }finally{
   vehicle.beforeStep=before;vehicle.afterStep=after;
  }
 },{...handles,x,y,increment});
 console.log('loader contact',model,increment,JSON.stringify(result));
 expect(result.steps.map(s=>s.angle)).toEqual(increment===101?[101]:[100,200,300,400,500,600,700,800,900,1000]);
 expect(result.drift).toBeLessThan(.001);
 expect(result.attached).toBe(false);
 const touching=result.steps.filter(s=>s.contacts>0);
 expect(touching.length).toBeGreaterThan(0);
 if(increment===101){
  expect(touching[0].after).toBeCloseTo(touching[0].before,6);
 }else{
  expect(Math.max(...touching.map(s=>s.after-s.before))).toBeGreaterThan(.3);
  expect(Math.max(...result.steps.map(s=>s.rise))).toBeGreaterThan(.05);
 }
 expect(errors).toEqual([]);
});
