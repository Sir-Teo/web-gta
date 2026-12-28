import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function stage(page:Page,models:number[]){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 return page.evaluate(async models=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const ids=models.map((model,i)=>m.vehicles.create(model,{x:2472+14*i,y:-1675,z:34},0));
  if(!(await Promise.all(ids.map(h=>m.vehicles.whenSettled(h)))).every(Boolean))throw Error('Vehicles did not stream');
  if(ids.length)w.freezeVehiclePosition(ids[0],true);
  return ids;
 },models);
}

test.setTimeout(90000);

for(const remove of ['parent','child'])test(`DELETE_CAR of the ${remove} releases the attachment pair`,async({page})=>{
 const ids=await stage(page,[443,560]);
 const result=await page.evaluate(async({ids,remove})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const [parent,child]=ids,[a,b]=ids.map(h=>m.vehicles.entity(h).body);
  const read=()=>({pair:g.sim.ignoresPair(a,b),parent:a.isValid(),child:b.isValid(),
   attached:b.isValid()&&w.isVehicleAttached(child),dynamic:b.isValid()&&b.isDynamic()});
  w.attachVehicleToVehicle(child,parent,{x:0,y:-4.6,z:2},{x:15,y:0,z:0});
  const attached=read();
  w.deleteVehicle(remove==='parent'?parent:child);
  const immediate=read(),frame=g.gameFrame();
  while(g.gameFrame()-frame<2)await new Promise(requestAnimationFrame);
  return {attached,immediate,next:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{ids,remove});
 console.log('Attachment delete',remove,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.attached).toEqual({pair:true,parent:true,child:true,attached:true,dynamic:false});
 const cleared={pair:false,parent:remove==='child',child:remove==='parent',attached:false,dynamic:remove==='parent'};
 expect(result.next).toEqual(cleared);
 expect(result.immediate).toEqual(cleared);
});

test('a forklift moved between decks retains its original lowered-fork contact filters',async({page})=>{
 const ids=await stage(page,[443,530,443]);
 const result=await page.evaluate(([first,child,second])=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const [a,b,c]=[first,child,second].map(h=>m.vehicles.entity(h).body);
  const read=()=>({first:g.sim.ignoresPair(a,b),second:g.sim.ignoresPair(b,c),
   filtered:Array.from({length:b.numColliders()},(_,i)=>!!(b.collider(i).activeHooks()&g.RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS))});
  const attach=(h:number)=>w.attachVehicleToVehicle(child,h,{x:0,y:0,z:6},{x:0,y:0,z:0});
  const original=read();
  attach(first);const onFirst=read();
  attach(second);const onSecond=read();
  w.deleteVehicle(first);
  const survived=w.isVehicleAttached(child)&&g.sim.ignoresPair(b,c);
  w.detachVehicle(child,0,0,0,false);
  return {original,onFirst,onSecond,survived,released:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Attachment hooks',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.original.filtered).toContain(true);
 expect(result.original.filtered).toContain(false);
 expect(result.onFirst).toMatchObject({first:true,second:false});
 expect(result.onSecond).toMatchObject({first:false,second:true});
 expect(result.survived).toBe(true);
 expect(result.onSecond.filtered.every(Boolean)).toBe(true);
 expect(result.released).toEqual(result.original);
});

test('0684 keeps an overlapping pair until COL sphere separation, then allows contact on return',async({page})=>{
 const ids=await stage(page,[560,560]);
 const result=await page.evaluate(async([parent,child])=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const [a,b]=[parent,child].map(h=>m.vehicles.entity(h).body);
  const read=()=>({ignored:g.sim.ignoresPair(a,b),attached:w.isVehicleAttached(child),dynamic:b.isDynamic(),
   filtered:Array.from({length:b.numColliders()},(_,i)=>b.collider(i).activeHooks()).some(Boolean)});
  const wait=async()=>{
   const frame=g.gameFrame();
   while(g.gameFrame()-frame<2)await new Promise(requestAnimationFrame);
   return read();
  };
  const attach=(x:number)=>w.attachVehicleToVehicle(child,parent,{x,y:0,z:0},{x:0,y:0,z:0});
  // Identical COLs. A lateral 3 m gap clears the bodies but still overlaps
  // their bound spheres. Only an initial primitive hit retains the pair.
  attach(3);
  w.detachVehicle(child,0,0,0,false);
  const clear=read();
  attach(.25);
  w.detachVehicle(child,0,0,0,false);
  const immediate=read(),overlap=await wait();
  const p=a.translation();
  const move=async(dx:number)=>{
   w.setCarCoordinatesNoOffset(child,p.x+dx,-p.z,p.y);
   return wait();
  };
  const nearby=await move(3),apart=await move(12),back=await move(3);
  return {clear,immediate,overlap,nearby,apart,back,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Attachment suppression',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 const clear={ignored:false,attached:false,dynamic:true,filtered:false};
 for(const state of [result.clear,result.apart,result.back])expect(state).toEqual(clear);
 for(const state of [result.immediate,result.overlap,result.nearby])expect(state).toEqual({...clear,ignored:true,filtered:true});
});

test('01C3 and mission cleanup release vehicle ownership without dropping a live attachment',async({page})=>{
 const ids=await stage(page,[443,560]);
 const result=await page.evaluate(async([parent,child])=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const [a,b]=[parent,child].map(h=>m.vehicles.entity(h));
  const run=(op:number,h:number)=>{
   const {thread}=r.start(0,[],{space:Uint8Array.of(op&255,op>>8,3,0,0,0x4e,0)});
   thread.locals.setInt32(0,h,true);
   thread.usesMissionCleanup=true;
   try{
    if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Vehicle command did not complete');
   }finally{thread.usesMissionCleanup=false;}
  };
  // The fixture created these outside a mission thread. Claim both for the
  // cleanup list via 0763, then release the load explicitly and the carrier
  // at mission end.
  for(const h of [parent,child]){run(0x1c3,h);run(0x763,h);}
  w.freezeVehiclePosition(parent,true);
  w.freezeVehiclePosition(child,true);
  w.attachVehicleToVehicle(child,parent,{x:0,y:0,z:4},{x:0,y:0,z:0});
  const read=()=>({parent:a.missionCar,child:b.missionCar,frozen:[a.frozen,b.frozen],attached:w.isVehicleAttached(child),
   pair:g.sim.ignoresPair(a.body,b.body),held:b.body.isKinematic()});
  const claimed=read();
  run(0x1c3,child);
  const released=read();
  w.missionCleanUp();
  const frame=g.gameFrame();
  while(g.gameFrame()-frame<3)await new Promise(requestAnimationFrame);
  const cleanup=read(),height=b.body.translation().y-a.body.translation().y;
  return {claimed,released,cleanup,height,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Attachment mission release',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 const attached={attached:true,pair:true,held:true};
 expect(result.claimed).toEqual({...attached,parent:true,child:true,frozen:[true,true]});
 expect(result.released).toEqual({...attached,parent:true,child:false,frozen:[true,false]});
 expect(result.cleanup).toEqual({...attached,parent:false,child:false,frozen:[false,false]});
 expect(result.height).toBeCloseTo(4,2);
});

for(const remove of ['vehicle deletion','object deletion','object pool restore'])test(`0939 and SORT_OUT share an ignored pair through ${remove}`,async({page})=>{
 const ids=await stage(page,[560,443]);
 const result=await page.evaluate(async({ids,remove})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,objects=m.runtime.game.objects;
  const [ride,deck]=ids,[car,carrier]=ids.map(h=>m.vehicles.entity(h).body);
  const object=objects.create('cardboardbox',w.vehiclePosition(ride),{external:false,missionCleanup:false});
  const deadline=performance.now()+20000;
  while(!g.scriptObjectViews()?.bodyOf(object.handle)){
   if(performance.now()>deadline)throw Error('Missing cardboardbox collision');
   await new Promise(requestAnimationFrame);
  }
  const box=g.scriptObjectViews().bodyOf(object.handle);
  const filtered=(body:any)=>body.isValid()&&Array.from({length:body.numColliders()},(_,i)=>
   !!(body.collider(i).activeHooks()&g.RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS)).some(Boolean);
  const read=()=>({ignored:g.sim.ignoresPair(car,box),sorted:g.sortedOutCollisions().includes(object.handle),
   carFilter:filtered(car),boxFilter:filtered(box),deck:g.sim.ignoresPair(car,carrier)});
  const before=read();
  w.attachCarToObject(ride,object.handle,0,0,0,0,0,0);
  w.sortOutObjectCollisionWithVehicle(object.handle,ride);
  const shared=read();
  // Reattachment drops only the 0939 claim. SORT_OUT still belongs to
  // the box until one of the two bodies is deleted in the same script tick.
  if(remove==='object deletion')w.attachVehicleToVehicle(ride,deck,{x:0,y:0,z:5},{x:0,y:0,z:0});
  const pending=read();
  if(remove==='object deletion')objects.remove(object.handle);
  else if(remove==='object pool restore'){
   // The model, handle and even Rapier body may survive a restore. The
   // entirely new object record must not inherit old collision exceptions.
   objects.prepareRestore(objects.checkpoint())();
   if(objects.at(object.handle)===object||w.isVehicleAttached(ride))throw Error('The old parent survived pool restore');
  }
  else w.deleteVehicle(ride);
  const immediate=read(),frame=g.gameFrame();
  while(g.gameFrame()-frame<2)await new Promise(requestAnimationFrame);
  return {before,shared,pending,immediate,next:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{ids,remove});
 console.log('Attachment combined',remove,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.before).toEqual({ignored:false,sorted:false,carFilter:false,boxFilter:false,deck:false});
 expect(result.shared).toEqual({ignored:true,sorted:true,carFilter:true,boxFilter:true,deck:false});
 const deck=remove==='object deletion';
 expect(result.pending).toEqual({...result.shared,deck});
 const after={...result.before,deck,carFilter:deck};
 expect(result.next).toEqual(after);
 expect(result.immediate).toEqual(after);
});

test('deleting an object parent clears the DETACH_OBJECT ignore held by its former child',async({page})=>{
 await stage(page,[]);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,objects=m.runtime.game.objects;
  const make=()=>objects.create('cardboardbox',{x:2482,y:-1675,z:34},{external:false,missionCleanup:false}).handle;
  const parent=make(),child=make(),body=(h:number)=>g.scriptObjectViews()?.bodyOf(h);
  const deadline=performance.now()+20000;
  const wait=async(done:()=>boolean)=>{
   while(!done()){
    if(performance.now()>deadline)throw Error('Missing object-pair collision setup');
    await new Promise(requestAnimationFrame);
   }
  };
  await wait(()=>body(parent)&&body(child));
  const a=body(parent),b=body(child);
  const read=()=>({ignored:g.sim.ignoresPair(a,b),sorted:g.sortedOutCollisions().includes(child),
   filtered:!!(b.collider(0).activeHooks()&g.RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS),
   parent:objects.at(child).ignoredAttachment?.handle});
  w.attachObjectToObject(child,parent,{x:0,y:0,z:0},{x:0,y:0,z:0});
  w.detachObject(child,0,0,0,false);
  await wait(()=>g.sim.ignoresPair(a,b));
  const held=read();
  objects.remove(parent);
  return {held,immediate:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 });
 console.log('Attachment former object parent',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.held).toEqual({ignored:true,sorted:true,filtered:true,parent:expect.any(Number)});
 expect(result.immediate).toEqual({ignored:false,sorted:false,filtered:false,parent:undefined});
});

for(const release of ['0684','DELETE_CAR'])test(`parked loads resume falling after ${release} without an immediate rest-counter reset`,async({page})=>{
 const [deck]=await stage(page,[443]);
 const result=await page.evaluate(async({deck,release})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const parent=m.vehicles.entity(deck).body;
  const ids=[w.createCar(560,2482,-1675,-100),w.createCar(523,2492,-1675,-100)];
  const loads=await Promise.all(ids.map(h=>m.vehicles.whenSettled(h)));
  const read=()=>loads.map(({modelId,body,fakeFrames},i)=>({
   modelId,rest:fakeFrames,attached:w.isVehicleAttached(ids[i]),height:body.translation().y,
   vertical:body.linvel().y,dynamic:body.isDynamic(),sleep:body.isSleeping(),enabled:body.isEnabled(),
  }));
  const deadline=g.gameTimeMs()+8000;
  while(!loads.every(({body})=>body.isEnabled()&&body.isSleeping())){
   if(g.gameTimeMs()>deadline)throw Error('Vehicles did not park '+JSON.stringify(read()));
   await new Promise(requestAnimationFrame);
  }
  // A 523 can sleep on its tyres before the counter saturates. Stage
  // the full +e8 value on both already parked vehicles before pickup.
  for(const load of loads)load.fakeFrames=10;
  const parked=read(),height=parent.translation().y+12;
  ids.forEach((id,i)=>w.attachVehicleToVehicle(id,deck,{x:i?2:-2,y:0,z:12},{x:0,y:0,z:0}));
  const attached=read();
  if(release==='0684')ids.forEach(id=>w.detachVehicle(id,0,0,0,false));
  else w.deleteVehicle(deck);
  const immediate=read(),frame=g.gameFrame();
  while(g.gameFrame()-frame<6)await new Promise(requestAnimationFrame);
  return {height,parked,attached,immediate,later:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{deck,release});
 console.log('Attachment parked',release,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.parked.map(p=>p.modelId)).toEqual([560,523]);
 for(const p of result.parked)expect(p).toMatchObject({rest:10,attached:false,dynamic:true,sleep:true});
 for(const p of [...result.attached,...result.immediate]){
  expect(p).toMatchObject({rest:10,sleep:false,vertical:0});
  expect(p.height).toBeCloseTo(result.height,3);
 }
 for(const p of result.attached)expect(p).toMatchObject({attached:true,dynamic:false});
 for(const p of result.immediate)expect(p).toMatchObject({attached:false,dynamic:true});
 for(const p of result.later){
  expect(p).toMatchObject({rest:0,attached:false,dynamic:true,sleep:false,enabled:true});
  expect(p.vertical).toBeLessThan(-.5);
  expect(p.height).toBeLessThan(result.height-.05);
 }
});

test('0683 places nested loads once per step from higher to lower vehicle pool slots',async({page})=>{
 const ids=await stage(page,[443,560,560]);
 const result=await page.evaluate(async([deck,...cars])=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,truck=m.vehicles.entity(deck);
  const slot=(id:number)=>g.fleet().vehicleSlot(m.vehicles.entity(id));
  const [low,high]=cars.sort((a,b)=>slot(a)-slot(b));
  const attach=(child:number,parent:number)=>w.attachVehicleToVehicle(child,parent,{x:0,y:0,z:4},{x:0,y:0,z:0});
  const sample=async(middle:number,leaf:number)=>{
   const read=()=>[deck,middle,leaf].map(h=>m.vehicles.entity(h).body.translation().x);
   const initial=read(),at=w.vehiclePosition(deck);
   w.setCarCoordinatesNoOffset(deck,at.x+7,at.y,at.z);
   // The car pass immediately follows PositionAttachedEntity. A render
   // frame may contain multiple physics steps, so capture each separately.
   const after=truck.afterStep,steps:number[][]=[];
   truck.afterStep=function(...args:unknown[]){
    if(steps.length<2)steps.push(read());
    return after.apply(this,args);
   };
   try{
    while(steps.length<2)await new Promise(requestAnimationFrame);
   }finally{truck.afterStep=after;}
   return {initial,steps};
  };
  // Register low first both times. Only a higher-slot parent transmits
  // the truck's new position to its child during this same pass.
  attach(low,high);attach(high,deck);
  const frame=g.gameFrame();
  while(g.gameFrame()-frame<2)await new Promise(requestAnimationFrame);
  const highParent=await sample(high,low);
  w.detachVehicle(low,0,0,0,false);w.detachVehicle(high,0,0,0,false);
  attach(low,deck);attach(high,low);
  const lowParent=await sample(low,high);
  return {slots:[slot(low),slot(high)],highParent,lowParent,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Attachment slots',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.slots[0]).toBeLessThan(result.slots[1]);
 for(const [state,lag] of [[result.highParent,0],[result.lowParent,7]] as const){
  const x=state.initial[0];
  expect(state.initial).toEqual([x,x,x]);
  expect(state.steps).toEqual([[x+7,x+7,x+7-lag],[x+7,x+7,x+7]]);
 }
});
