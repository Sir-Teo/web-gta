import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const {slope,action} of [
 {slope:0,action:'drive'},{slope:.07,action:'drive'},{slope:0,action:'remove'},{slope:0,action:'detach'},
 {slope:0,action:'script'},{slope:0,action:'transfer'},
 {slope:0,action:'siblings'},
])
test(action==='remove'?'deleting a raised Ryder2 crate frees the forklift':
 action==='detach'?'DETACH_OBJECT pushes a Ryder2 crate clear of the raised forks':
 action==='script'?'script lowering from full height releases the physical crate at zero':
 action==='transfer'?'ATTACH_OBJECT_TO_CAR transfers the crate off the forks to another vehicle':
 action==='siblings'?'IS_OBJECT_INTERSECTING_WORLD skips the parent and siblings of a raised forklift load':
 `Ryder2 crate follows a turn and stays after lowering on ${slope?'a four-degree slope':'level ground'}`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const fixture=await page.evaluate(async({slope,action})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1),objects=m.runtime.game.objects;
  // Give the real handling model room to turn clear of curbs and traffic.
  const at={x:p.x+10,y:p.y+2,z:p.z+8};
  const deck=g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(18,.25,18).setTranslation(at.x,at.z-.25,-at.y)
   .setRotation({x:0,y:0,z:Math.sin(slope/2),w:Math.cos(slope/2)}));
  const car=m.vehicles.create(530,at);
  const destination=action==='transfer'?m.vehicles.create(492,{...at,x:at.x-7}):undefined;
  const box=objects.create('CJ_CARDBRD_PICKUP',{...at,x:at.x+4},{external:false,missionCleanup:false}).handle;
  objects.setMass(box,1000);objects.setTurnMass(box,1000);
  objects.freezePosition(box,false);objects.setDynamic(box,false);
  return {car,box,at,slope,action,deck:deck.handle,destination};
 },{slope,action});
 await page.waitForFunction(({car,box})=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car),u=v?.body.linvel();
  return v?.wheelsOnGround>=3&&Math.hypot(u.x,u.y,u.z)<.1&&g.scriptObjectViews().bodyOf(box)&&g.scriptObjectViews().modelBounds('CJ_CARDBRD_PICKUP');
 },fixture,{timeout:30000});
 const result=await page.evaluate(async({car,box,at,action,slope,deck,destination})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  const objects=m.runtime.game.objects,load=objects.at(box),views=g.scriptObjectViews(),body=v.body;
  // Place the stationary cargo over the lowered surface-65 triangles. From
  // here on all motion comes from the driver's controls and SCM commands.
  const mesh=v.assets.collision.mesh,points:number[][]=[];
  for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
   for(let j=0;j<3;j++){const i=mesh.indices[3*t+j]*3;points.push([...mesh.positions.slice(i,i+3)]);}
  }
  if(!points.length)throw Error('No material-65 tines');
  const front=Math.max(...points.map(p=>p[1])),top=Math.max(...points.filter(p=>p[1]>front-.5).map(p=>p[2]));
  const center=new THREE.Vector3(0,top,-(front-.54)).applyQuaternion(body.rotation()).add(body.translation());
  const bottom=views.modelBounds('CJ_CARDBRD_PICKUP').min.z;
  objects.setPosition(box,{x:center.x,y:-center.z,z:center.y-.05-bottom});
  w.taskWarpCharIntoCarAsDriver(1,car);
  const frame=()=>new Promise(requestAnimationFrame);
  const until=async(label:string,done:()=>boolean,ms=6000)=>{
   const end=g.gameTimeMs()+ms;
   while(!done()){
    if(g.gameTimeMs()>end)throw Error('Timed out waiting for '+label);
    await frame();
   }
  };
  await until('driver',()=>v.occupied&&w.pedIsSittingInCar(1,car)&&w.scriptTaskStatus(1,0x72a)===7);
  const key=(code:string,down:boolean)=>document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
  const sample=()=>{
   const p=body.translation(),q=body.rotation(),u=body.linvel(),b=views.bodyOf(box);
   const {x,y,z}=load.position;
   const local=new THREE.Vector3(x,z,-y).sub(p).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w).invert());
   const floor=at.z+(x-at.x)*Math.tan(slope)+.25*(1/Math.cos(slope)-1);
   return {x,y,z,truckX:p.x,truckY:-p.z,localX:local.x,localY:-local.z,localZ:local.y,heading:v.heading(),speed:Math.hypot(u.x,u.z),
    offset:v.movingComponentOffset(),floorGap:z+bottom-floor,carried:v.carriesLoad(b.handle),
    attached:w.objectIsAttached(box),dynamic:b.isDynamic()&&!load.isStatic};
  };
  const initial=sample();
  key('Space',true);
  try{
   key('Numpad2',true);
   await until('lift',()=>v.movingComponentOffset()>.96);
   key('Numpad2',false);
   const settle=g.gameTimeMs()+400;
   await until('load settling on tines',()=>g.gameTimeMs()>=settle);
   const raised=sample(),handle=views.bodyOf(box).handle;
   if(action==='siblings'){
    // Probe each direction in one script turn, before physical motion can
    // separate overlapping shapes. Barrel2 has native collision spheres.
    const barrel=objects.create('barrel2',{...at,x:at.x+6,z:at.z+4},{external:false,missionCleanup:false}).handle;
    await until('barrel collision model',()=>!!views.bodyOf(barrel));
    await frame();
    const query=(id:number,point:{x:number;y:number;z:number})=>{
     const before=objects.at(id).position;
     objects.setPosition(id,point);
     try{return w.isObjectIntersectingWorld(id);}
     finally{objects.setPosition(id,before);}
    };
    const parent=m.world.scriptVehicleMatrix(v).position;
    const overlap=()=>({parent:query(barrel,parent),child:query(barrel,load.position),
     load:query(box,objects.at(barrel).position)});
    const before=overlap(),zero={x:0,y:0,z:0};
    w.attachObjectToVehicle(barrel,car,{x:raised.localX,y:raised.localY,z:raised.localZ},zero);
    const siblings=overlap();
    w.detachObject(barrel,0,0,0,false);
    const after=overlap();
    return {initial,raised,intersection:{before,siblings,after,carried:v.carriesLoad(handle)}};
   }
   const touchesDeck=()=>{
    const b=views.bodyOf(box),world=g.sim.world;
    let touch=false;
    for(let i=0;i<b.numColliders();i++)world.contactPair(b.collider(i),world.getCollider(deck),
     (pair:import('@dimforge/rapier3d-compat').TempContactManifold)=>{if(pair.numSolverContacts()>0)touch=true;});
    return touch;
   };
   if(action==='script'){
    w.controlMovableVehiclePart(car,1);
    await until('crate at full height',()=>sample().localZ>raised.localZ+.45);
    const high=sample();
    w.controlMovableVehiclePart(car,0);
    await until('scripted release',()=>!v.carriesLoad(handle));
    const down=sample();
    await until('released crate meeting deck',touchesDeck);
    return {initial,raised,script:{high,down,landed:sample()}};
   }
   if(action==='transfer'){
    await m.vehicles.whenSettled(destination);
    w.freezeVehiclePosition(destination,true);
    const receiver=m.vehicles.entity(destination);
    const separation=()=>{
     const {position,up}=m.world.scriptVehicleMatrix(receiver),p=load.position;
     return Math.hypot(p.x-position.x-2*up.x,p.y-position.y-2*up.y,p.z-position.z-2*up.z);
    };
    w.attachObjectToVehicle(box,destination,{x:0,y:0,z:2},{x:0,y:0,z:0});
    const direct=!v.carriesLoad(handle)&&w.objectIsAttached(box);
    await until('crate on second vehicle',()=>separation()<.02);
    w.controlMovableVehiclePart(car,0);
    const end=g.gameTimeMs()+500;
    await until('former carrier lowered',()=>g.gameTimeMs()>=end);
    return {initial,raised,transfer:{direct,stale:v.carriesLoad(handle),attached:w.objectIsAttached(box),
     offset:v.movingComponentOffset(),error:separation()}};
   }
   if(action==='detach'){
    // A zero-angle DETACH_OBJECT pushes along the parent's forward axis
    // at .08 native units, in addition to the truck's current velocity.
    const q=body.rotation(),u=body.linvel();
    const push=new THREE.Vector3(0,0,-4).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w));
    w.detachObject(box,0,0,.08,false);
    const immediate=sample(),gravity=views.bodyOf(box).gravityScale(),velocity=load.velocity;
    const error=Math.hypot(50*velocity.x-u.x-push.x,50*velocity.z-u.y-push.y,-50*velocity.y-u.z-push.z);
    // The propelled load may tumble, so use real deck contact instead of
    // assuming the bottom of the upright model still faces the ground.
    let free=true,landed=false;
    const end=g.gameTimeMs()+1400;
    await until('released crate landing',()=>{
     const s=sample();
     free&&=!s.attached&&!s.carried;
     landed||=touchesDeck();
     return landed&&g.gameTimeMs()>=end;
    });
    return {initial,raised,detached:{immediate,gravity,error,free,landed:sample()}};
   }
   if(action==='remove'){
    objects.remove(box);
    await until('removed cargo',()=>!views.bodyOf(box)&&!g.sim.world.getRigidBody(handle));
    // Check before lowering. Resetting the lift also releases a valid load,
    // which could hide a stale attachment after removal.
    const deleted={stillHeld:v.carriesLoad(handle),raisedOffset:v.movingComponentOffset()};
    key('Numpad8',true);
    await until('unloaded forks lowered',()=>v.movingComponentOffset()===0);
    return {initial,raised,deleted:{...deleted,offset:v.movingComponentOffset()}};
   }
   const turn=()=>Math.abs(Math.atan2(Math.sin(v.heading()-raised.heading),Math.cos(v.heading()-raised.heading)));
   const distance=(a:typeof raised,b:typeof raised)=>Math.hypot(a.truckX-b.truckX,a.truckY-b.truckY);
   let maxSlip=0,minHeight=Infinity,held=true;
   const observe=()=>{
    const s=sample();
    held&&=s.carried&&s.attached;
    minHeight=Math.min(minHeight,s.floorGap);
    maxSlip=Math.max(maxSlip,Math.hypot(s.localX-raised.localX,s.localY-raised.localY));
   };
   key('Space',false);key('KeyW',true);key('KeyA',true);
   await until('turn',()=>{observe();return turn()>.72;});
   key('KeyW',false);key('KeyA',false);key('Space',true);
   await until('braking',()=>{observe();return sample().speed<.1;});
   const hold=g.gameTimeMs()+750;
   await until('stationary hold',()=>{observe();return g.gameTimeMs()>=hold;});
   const stopped=sample(),travel=distance(raised,stopped),angle=turn();
   key('Numpad8',true);
   await until('partial lowering',()=>v.movingComponentOffset()<.56);
   key('Numpad8',false);
   const pause=g.gameTimeMs()+500;
   await until('hold above the ground',()=>g.gameTimeMs()>=pause);
   const partial=sample();
   key('Numpad8',true);
   await until('lowering',()=>v.movingComponentOffset()===0);
   key('Numpad8',false);
   const down=sample();
   const rest=g.gameTimeMs()+800;
   await until('crate on ground',()=>g.gameTimeMs()>=rest);
   const dropped=sample();
   key('Space',false);key('KeyS',true);
   await until('reverse clear of cargo',()=>distance(sample(),dropped)>2);
   key('KeyS',false);key('Space',true);
   const clear=sample();
   return {initial,raised,drive:{travel,angle,maxSlip,minHeight,held,stopped,partial,down,dropped,clear}};
  }finally{
   for(const code of ['Numpad2','Numpad8','KeyW','KeyA','KeyS','Space'])key(code,false);
  }
 },fixture);
 console.log('fork carry',JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toFixed(4):v));
 expect(result.initial).toMatchObject({offset:0,carried:false,attached:false,dynamic:false});
 expect(result.raised.z-result.initial.z).toBeGreaterThan(.65);
 expect(result.raised).toMatchObject({carried:true,attached:true});
 if(action==='siblings'){
  const detected={parent:true,child:true,load:true};
  expect(result.intersection).toEqual({before:detected,siblings:{parent:false,child:false,load:false},after:detected,carried:true});
 }else if(action==='script'){
  const {high,down,landed}=result.script!;
  expect(high).toMatchObject({attached:true,carried:true});
  expect(high.offset).toBeCloseTo(1.5,6);
  expect(high.localZ-result.raised.localZ).toBeCloseTo(high.offset-result.raised.offset,2);
  expect(down).toMatchObject({offset:0,attached:false,carried:false,dynamic:true});
  expect(landed.z).toBeLessThan(high.z-1);
  expect(landed).toMatchObject({carried:false,attached:false});
 }else if(action==='transfer'){
  expect(result.transfer).toMatchObject({direct:true,stale:false,attached:true,offset:0});
  expect(result.transfer!.error).toBeLessThan(.02);
 }else if(action==='detach'){
  const {immediate,gravity,error,free,landed}=result.detached!;
  expect(immediate).toMatchObject({carried:false,attached:false,dynamic:true,offset:result.raised.offset});
  expect(gravity).toBeGreaterThan(0);
  expect(error).toBeLessThan(.01);
  expect(free).toBe(true);
  expect(landed.offset).toBe(result.raised.offset);
  expect(landed.localY-result.raised.localY).toBeGreaterThan(1);
  expect(landed.z).toBeLessThan(result.raised.z-.5);
 }else if(action==='remove'){
  expect(result.deleted).toEqual({stillHeld:false,raisedOffset:result.raised.offset,offset:0});
 }else{
  const {travel,angle,maxSlip,minHeight,held,stopped,partial,down,dropped,clear}=result.drive!;
  expect(angle).toBeGreaterThan(.6);
  expect(travel).toBeGreaterThan(1);
  expect(stopped.speed).toBeLessThan(.15);
  expect(minHeight).toBeGreaterThan(.65);
  expect(maxSlip).toBeLessThan(.15);
  expect(held).toBe(true);
  expect(partial.offset).toBeGreaterThan(.2);
  expect(partial).toMatchObject({carried:true,attached:true});
  expect(partial.localZ-stopped.localZ).toBeCloseTo(partial.offset-stopped.offset,2);
  expect(down).toMatchObject({carried:false,attached:false,dynamic:true,offset:0});
  expect(Math.abs(dropped.floorGap)).toBeLessThan(.12);
  expect(clear).toMatchObject({carried:false,attached:false});
  expect(Math.hypot(clear.x-dropped.x,clear.y-dropped.y)).toBeLessThan(.25);
  expect(Math.abs(clear.floorGap)).toBeLessThan(.12);
 }
 expect(errors).toEqual([]);
});
