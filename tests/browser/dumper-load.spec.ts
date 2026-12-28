import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a quarry rock rides a turning dumper bed until it tips',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const fixture=await page.evaluate(async()=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1),objects=m.runtime.game.objects;
  const at={x:p.x+10,y:p.y+2,z:p.z+14};
  const deck=g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(35,.25,35).setTranslation(at.x,at.z-.25,-at.y));
  const car=m.vehicles.create(406,at);
  const rock=objects.create('dyn_quarryrock01',{...at,x:at.x+12,z:at.z+1},{external:false,missionCleanup:false}).handle;
  return {car,rock,deck:deck.handle};
 });
 await page.waitForFunction(({car,rock})=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car),u=v?.body.linvel();
  return v?.wheelsOnGround>=3&&Math.hypot(u.x,u.y,u.z)<.2&&g.scriptObjectViews().bodyOf(rock)&&g.scriptObjectViews().modelBounds('dyn_quarryrock01');
 },fixture,{timeout:30000});
 const result=await page.evaluate(async({car,rock,deck})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  const objects=m.runtime.game.objects,load=objects.at(rock),views=g.scriptObjectViews(),body=v.body;
  const mesh=v.assets.collision.mesh;
  // Ray through the center of the truck bed, intersecting only its real
  // material-65 triangles. The rock's collision sphere is off-center.
  const ray=new THREE.Ray(new THREE.Vector3(0,-1.75,5),new THREE.Vector3(0,0,-1));
  const vertex=(i:number)=>new THREE.Vector3().fromArray(mesh.positions,3*mesh.indices[i]);
  let bed,rear=Infinity;
  for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
   const a=vertex(3*t),b=vertex(3*t+1),c=vertex(3*t+2);
   rear=Math.min(rear,a.y,b.y,c.y);
   bed??=ray.intersectTriangle(a,b,c,false,new THREE.Vector3());
  }
  if(!bed)throw Error('No moving dumper bed under rock');
  const sphere=views.views.get(rock).col.spheres[0],b=views.bodyOf(rock);
  const center=sphere.center;
  const frame=()=>new Promise(requestAnimationFrame);
  const until=async(label:string,done:()=>boolean,ms=7000)=>{
   const end=g.gameTimeMs()+ms;
   while(!done()){
    if(g.gameTimeMs()>end)throw Error('Timed out waiting for '+label);
    await frame();
   }
  };
  const hold=async(ms:number)=>{
   const end=g.gameTimeMs()+ms;
   await until('settling',()=>g.gameTimeMs()>=end);
  };
  const key=(code:string,down:boolean)=>document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
  w.taskWarpCharIntoCarAsDriver(1,car);
  await until('driver',()=>v.occupied&&w.pedIsSittingInCar(1,car)&&w.scriptTaskStatus(1,0x72a)===7);
  const sample=()=>{
   const u=body.linvel(),t=body.translation(),q=body.rotation();
   const local=new THREE.Vector3().copy(b.translation()).sub(t).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w).invert());
   return {x:t.x,y:-t.z,speed:Math.hypot(u.x,u.z),heading:v.heading(),forward:-local.z,side:local.x,height:local.y,
    z:b.translation().y,offset:v.movingComponentOffset(),attached:w.objectIsAttached(rock),physical:v.carriesLoad(b.handle),dynamic:b.isDynamic(),gravity:b.gravityScale()};
  };
  const original=v.afterStep;
  let touched=false;
  // Check the actual contact geometry before the parent collision
  // exclusion takes effect. This step may have no solver contacts.
  const recordContact=()=>{
   for(const [c,other] of v.stepPairs){
    if(other.parent()?.handle!==b.handle)continue;
    const source=v.car.sources.get(c.handle);if(source?.kind!=='mesh')continue;
    g.sim.world.contactPair(c,other,
     (pair:import('@dimforge/rapier3d-compat').TempContactManifold,flipped:boolean)=>{
      if(!pair.numContacts())return;
      const face=flipped?pair.subshape2():pair.subshape1();
      if(source.mesh.materials[face]===65)touched=true;
     });
   }
  };
  let tip:{before:boolean;angle:number;attached:boolean;physical:boolean;gravity:number;up:number;right:number;forward:number}|undefined;
  let landed=false;
  v.afterStep=function(dt:number){
   const before=w.objectIsAttached(rock);
   original.call(this,dt);
   if(!touched&&this.movingComponentOffset()===0)recordContact();
   if(!tip&&this.movingComponentOffset()>0){
    const q=body.rotation();
    const kick=new THREE.Vector3().copy(b.linvel()).sub(body.linvel()).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w).invert());
    tip={before,angle:this.movingComponentOffset(),attached:w.objectIsAttached(rock),physical:this.carriesLoad(b.handle),
     gravity:b.gravityScale(),up:kick.y,right:kick.x,forward:-kick.z};
   }
   if(tip&&!landed)g.sim.world.contactPair(b.collider(0),g.sim.world.getCollider(deck),
    (pair:import('@dimforge/rapier3d-compat').TempContactManifold)=>{if(pair.numContacts())landed=true;});
  };
  key('Space',true);
  try{
   const p=new THREE.Vector3(bed.x,bed.z+sphere.radius+.04,-bed.y).applyQuaternion(body.rotation()).add(body.translation());
   objects.setPosition(rock,{x:p.x-center[0],y:-p.z-center[1],z:p.y-center[2]});
   objects.setDynamic(rock,true);
   await hold(1600);
   const start=sample();
   const turn=()=>Math.abs(Math.atan2(Math.sin(v.heading()-start.heading),Math.cos(v.heading()-start.heading)));
   let slip=0,held=true;
   const observe=()=>{
    const s=sample();held&&=s.attached&&s.physical&&s.offset===0;
    slip=Math.max(slip,Math.hypot(s.forward-start.forward,s.side-start.side,s.height-start.height));
   };
   key('Space',false);key('KeyW',true);key('KeyA',true);
   await until('loaded turn',()=>{observe();return turn()>.4;});
   key('KeyW',false);key('KeyA',false);key('Space',true);
   await until('truck stopped',()=>{observe();return sample().speed<.2;});
   await hold(500);observe();
   const stopped=sample(),travel=Math.hypot(stopped.x-start.x,stopped.y-start.y),angle=turn();
   // A forward kick can leave the rock supported again once the bed stops.
   // Exercise a rearward release on each contact, including any reattachments.
   // Restrict the draw to the synchronous load step so traffic stays independent.
   const loads=v.vehicleLoads,step=loads.step;
   loads.step=function(...args:unknown[]){
    const draw=Math.random;
    try{Math.random=()=>.125;return step.apply(this,args);}
    finally{Math.random=draw;}
   };
   try{
    key('Numpad2',true);
    await until('bed raised',()=>v.movingComponentOffset()>.49,10000);
    key('Numpad2',false);
    const raised=sample();
    await until('rock contacting ground behind the dumper',()=>landed&&sample().forward<rear);
    const released=sample();
    return {rear,model:v.modelId,mass:load.mass,touched,start,travel,angle,held,slip,stopped,tip,raised,landed,released};
   }finally{loads.step=step;}
  }finally{
   v.afterStep=original;
   for(const code of ['Numpad2','KeyW','KeyA','Space'])key(code,false);
  }
 },fixture);
 console.log('dumper',JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toFixed(4):v));
 expect(result).toMatchObject({model:406,mass:2000,touched:true,held:true});
 expect(result.start).toMatchObject({attached:true,physical:true,dynamic:true,gravity:0,offset:0});
 expect(result.angle).toBeGreaterThan(.3);
 expect(result.travel).toBeGreaterThan(1);
 expect(result.slip).toBeLessThan(.1);
 expect(result.stopped).toMatchObject({offset:0,attached:true});
 expect(result.tip).toMatchObject({before:true,attached:false,physical:false,gravity:1});
 expect(result.tip!.angle).toBeLessThan(.01);
 expect(result.tip!.up).toBeCloseTo(1,3);
 expect(result.tip!.right).toBeCloseTo(-.375,3);
 expect(result.tip!.forward).toBeCloseTo(-.375,3);
 expect(result.raised.offset).toBeGreaterThan(.49);
 expect(result.released).toMatchObject({attached:false,physical:false,gravity:1});
 expect(result.landed).toBe(true);
 expect(result.released.forward).toBeLessThan(result.rear);
 expect(result.released.z).toBeLessThan(result.stopped.z-1);
 expect(errors).toEqual([]);
});
