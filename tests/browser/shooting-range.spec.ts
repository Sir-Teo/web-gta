import {readFileSync} from 'node:fs';
import {readImgIndex} from '../../src/assets/img';
import type {StaticWorldManifest} from '../../src/assets/staticWorldArchive';
import {expect,test,type Page} from '@playwright/test';
import {hudPointer} from './hudPointer';
import {doorCheckpoint,resumeRecord} from './doorCheckpoint';
import {suspend} from './suspendCampaign';
import {aimAssistTurn} from '../../src/input/aimAssist';
import {endStoryMission,stopDrawing,resumeDrawing} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

const rangeState=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,s=g.state();
 const t=r.active.find((a:any)=>a.thread.name==='SHRANGE')?.thread;
 const int=(n:number)=>r.globals.getInt32(4*n,true);
 return {ip:t&&t.ip-t.base,area:s.lighting.area,ready:!s.fadeAlpha&&!s.terrainHold&&s.player.grounded&&!s.entryExits.loading,
  phase:int(8070),progress:r.game.stats.get(174),skills:[69,75,72,77].map(i=>r.game.stats.get(i)),money:r.game.money,
  hits:[int(8035),int(8036),int(8037)],attached:!g.sim.playerCollider.isEnabled(),
  control:m.playerControl,weapon:g.weapons().inventory.selected,
  inventory:[2,3,4,5].map(i=>r.world.pedWeaponInSlot(1,i)),
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

async function enterShop(page:Page,shop:string,unlock=false){
 await page.goto('/?campaign&touch=1');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 const state=()=>rangeState(page);
 await expect.poll(state,{timeout:30000}).toMatchObject({area:0,ready:true});
 await page.evaluate(({shop,unlock})=>{
  const g=(window as any).__game,door=g.entryExits().pool.find((e:any)=>e.name===shop&&e.area===0&&(shop!=='AMMUN1'||e.rect[1]< -1000));
  // Stat 181 selects the unlocked courses at +744..870.
  if(unlock)g.missionForProfiling().runtime.game.stats.set(181,2);
  const inv=g.weapons().inventory;
  for(const [id,ammo] of [[24,19],[25,31],[28,57],[30,89]])inv.give(id,ammo);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
 },{shop,unlock});
}

test('a missing worker reply for the shopkeeper cannot freeze the mission clock',async({page})=>{
 test.setTimeout(120000);
 // Find the clerk's chunk even if the archive is repacked. The directory
 // indexes a virtual IMG, so give the parser its full size without reading it.
 const base='public/play/world/';
 const manifest:StaticWorldManifest=JSON.parse(readFileSync(base+'manifest.json','utf8'));
 const directory=new Blob([new Uint8Array(readFileSync(base+manifest.archive.directory.file))]);
 const entries=await readImgIndex({size:manifest.archive.bytes,slice:directory.slice.bind(directory)} as Blob);
 const clerk=entries.find(e=>e.name.toLowerCase()==='wmyammo.dff')!;
 const range=manifest.ranges.find(r=>r.offset===clerk.offset)!;
 await page.addInitScript(file=>{
  const send=Worker.prototype.postMessage;
  Worker.prototype.postMessage=new Proxy(send,{
   apply(target,worker,args){
    const job=args[0];
    if(job?.chunk&&job.url.endsWith('/'+file)){
     Worker.prototype.postMessage=send;
     (window as any).droppedClerk=true;
     return;
    }
    return Reflect.apply(target,worker,args);
   },
  });
 },manifest.chunks[range.chunk].file);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await enterShop(page,'AMMUN5');
 const loading=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {dropped:(window as any).droppedClerk,held:g.sceneForProfiling().loadingModels,
   waiting:r.game.modelRequests.ready(179)===false,time:g.gameTimeMs(),
   clerk:m.peds.exists(r.globals.getInt32(38160,true))};
 });
 await expect.poll(loading,{timeout:20000}).toMatchObject({dropped:true,held:true,waiting:true});
 const frozen=await loading();
 await expect.poll(()=>rangeState(page),{timeout:45000}).toMatchObject({ready:true,ip:1302,faults:[]});
 const resumed=await loading();
 expect(resumed).toMatchObject({held:false,waiting:false,clerk:true});
 expect(resumed.time).toBeGreaterThan(frozen.time);
 expect(errors).toEqual([]);
});

// One storefront per shooting direction. All three shop entrances face north.
for(const [shop,heading] of [['AMMUN1',0],['AMMUN2',270],['AMMUN5',90]] as const)
test(shop+' faces down the lane, scores by touch and releases the player on exit',async({page,browserName},info)=>{
 const course=shop==='AMMUN1'?process.env.RANGE_COURSE:undefined;
 const weapons=[22,28,25,30];
 const names=['pistol','micro-smg','shotgun','rifle'];
 if(course)expect(['pistol','early','full']).toContain(course);
 const courses=course==='full'?4:course==='early'?2:course==='pistol'?1:0;
 test.setTimeout(180000+courses*240000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await enterShop(page,shop,courses===4);
 const state=()=>rangeState(page);
 // +1302 is the first wait after all the range models and mission audio load.
 await expect.poll(state,{timeout:45000}).toMatchObject({ready:true,phase:0,ip:1302});
 const before=await state();
 expect(before.progress).toBe(0);
 const entrance=shop==='AMMUN1'?await doorCheckpoint(page,shop):undefined;
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 const quit=button('Quit shooting range');
 await expect(quit).toBeHidden();
 await stopDrawing(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const lane=r.globals.getInt32(1864*4,true);
  const x=r.globals.getFloat32((8017+lane)*4,true),z=-r.globals.getFloat32((8021+lane)*4,true);
  g.placePlayer(x,g.groundAt(x,z,g.sim.player.position.y+1.5)??g.sim.player.position.y,z);
  r.world.setTimeScale(3);
 });
 await expect.poll(state,{timeout:55000}).toMatchObject({phase:2,attached:true,weapon:22,control:true,faults:[]});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setTimeScale(1));
 await resumeDrawing(page);
 await expect(quit).toBeVisible();
 const pose=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.render(),p=g.sim.player,w=g.weapons();
  const delta=p.heading-r.yaw-Math.PI;
  return {aiming:w.aiming,scoped:!!r.firstPerson,distance:r.followDistance,yaw:r.yaw,
   off:Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))),feet:{...p.position}};
 });
 const start=await pose();
 expect(start.off).toBeLessThan(.005);
 expect(Math.cos(start.yaw-heading*Math.PI/180)).toBeGreaterThan(.999);
 await button('Aim').tap();
 await expect.poll(pose).toMatchObject({aiming:true,scoped:false});
 // Wait for the normal 2.4 m shoulder view. Starting the rear cast in
 // the partition snapped the camera to 0.45 m and hid the player.
 await expect.poll(async()=>Math.abs((await pose()).distance-2.4)).toBeLessThan(.04);
 // Use the same position offsets as the other two shooters (+12365..12546).
 // Only read the target. The camera, shots, damage and score must all respond
 // to the regular pointer events, including any misses and magazine reloads.
 const target=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,c=g.render().camera,o=r.game.objects;
  const int=(i:number)=>r.globals.getInt32(4*i,true),f=(i:number)=>r.globals.getFloat32(4*i,true);
  const lane={sub:int(8075),score:int(8126),kind:int(8026),step:int(8033),hits:int(8036),phase:int(8070)};
  for(let i=1;i<=7;i++){
   const h=int(8105+i);
   if(!o.exists(h)||o.hasBeenDamaged(h))continue;
   const {position:p,right}=o.matrix(h),x=f(8038+i);
   const point=c.position.clone().set(p.x+right.x*x,p.z+f(8046+i),-p.y-right.y*x);
   // The camera orbits the shoulder, so nearby targets require a larger drag.
   const depth=-point.clone().applyMatrix4(c.matrixWorldInverse).z,ndc=point.project(c);
   return {...lane,part:{i,x:ndc.x,y:ndc.y,fov:c.fov,aspect:c.aspect,orbit:depth/(depth-g.render().followDistance)}};
  }
  return {...lane,part:undefined};
 });
 const pointer=await hudPointer(page,browserName);
 const fire=button('Fire');
 const sweepDivider=async()=>{
  // A one-pixel drag turns the view .0048 radians, about 1.2 cm at the
  // camera. At eight degrees a coarse shoulder correction jumped 8 cm.
  const sample=()=>page.evaluate(async()=>{
   for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
   const r=(window as any).__game.render(),{x,z}=r.camera.position;
   return {x,z,yaw:r.yaw,distance:r.followDistance};
  });
  await pointer.down(430,175);
  try{
   await pointer.move(405,175);
   const first=await sample();
   let previous=first;
   for(let x=404;x>=395;x--){
    await pointer.move(x,175);
    const current=await sample();
    expect(current.distance).toBeGreaterThan(2.35);
    expect(Math.hypot(current.x-previous.x,current.z-previous.z)).toBeLessThan(.035);
    previous=current;
   }
   expect(previous.yaw-first.yaw).toBeCloseTo(.048,2);
   await pointer.move(430,175);
  }finally{await pointer.up();}
 };
 const sight=async()=>{
  const aimed=await pose();
  expect(aimed.feet).toEqual(start.feet);
  expect(aimed.distance).toBeGreaterThan(2.2);
  expect(aimed.off).toBeLessThan(.005);
 };
 const shoot=async(part:NonNullable<Awaited<ReturnType<typeof target>>['part']>,snapshot?:string)=>{
  const turn=aimAssistTurn(part,part.fov*Math.PI/180,part.aspect,part.orbit);
  // Default look speed multiplies the pointer delta by 1.6.
  await pointer.down(430,175);
  await pointer.move(430-turn.yaw/(1.6*.003),175+turn.pitch/(1.6*.002));
  await pointer.up();
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await sight();
  if(snapshot)await page.screenshot({path:info.outputPath(snapshot)});
  await fire.tap();
 };
 const aim=async()=>{
  if(!(await pose()).aiming)await button('Aim').tap();
  await expect.poll(pose).toMatchObject({aiming:true,scoped:false});
 };
 const stationary=async(count:number,name:string)=>{
  for(let kind=1;kind<=count;kind++){
   await expect.poll(target,{timeout:12000}).toMatchObject({phase:2,kind,step:2,hits:0,part:{i:1}});
   await expect.poll(async()=>{
    const lane=await target(),part=lane.part;
    if(lane.kind!==kind||lane.step!==2||!part)return lane.hits;
    await shoot(part,kind===1&&part.i===6?name+'-aim.png':undefined);
    return (await target()).hits;
   },{timeout:25000,intervals:[450]}).toBe(7);
   const scored=await state();
   expect(scored.faults).toEqual([]);
   expect(scored.hits[1]).toBe(7);
  }
  await expect.poll(async()=>{
   const {hits}=await state();return hits[0]+hits[2];
  },{timeout:15000}).toBeGreaterThan(0);
 };
 const moving=async(phase:4|5,name:string)=>{
  // Fast-forward only the demonstration. Each round has a fresh countdown.
  const scale=(n:number)=>page.evaluate(n=>(window as any).__game.missionForProfiling().runtime.world.setTimeScale(n),n);
  await scale(3);
  await expect.poll(target,{timeout:40000,intervals:[100]}).toMatchObject({phase,sub:5});
  await scale(1);
  await aim();
  await expect.poll(target,{timeout:10000}).toMatchObject({phase,sub:8});
  if(phase===5){
   const scores=page.locator('.mission-timers');
   await expect(scores.locator('.timer-row')).toHaveCount(3);
   const box=(await scores.boundingBox())!;
   expect(box.y+box.height).toBeLessThan(390*.4-20);
   await page.screenshot({path:info.outputPath(name+'-scores.png')});
  }
  await expect.poll(async()=>{
   const lane=await target();
   if(lane.phase===phase&&lane.step===2&&lane.part)await shoot(lane.part);
   return lane.phase;
  },{timeout:100000,intervals:[385]}).not.toBe(phase);
  if(phase===5)expect((await target()).score).toBeGreaterThanOrEqual(20);
 };
 try{
  if(shop!=='AMMUN1'){
   await stationary(1,names[0]);
   await expect.poll(target,{timeout:12000}).toMatchObject({kind:2,step:2,hits:0,part:{i:1}});
  }else{
   if(!courses)await test.step('Pan past the divider',sweepDivider);
   const skills=[...before.skills];
   for(let i=0;i<Math.max(1,courses);i++){
    if(i)await aim();
    await test.step('Stationary targets with '+names[i],()=>stationary(3,names[i]));
    skills[i]+=50;
    await expect.poll(state,{timeout:12000}).toMatchObject({phase:4,progress:i*3+1,skills});
    if(!courses)break;
    await test.step('Moving targets with '+names[i],()=>moving(4,names[i]));
    skills[i]+=50;
    await expect.poll(state).toMatchObject({phase:5,progress:i*3+2,skills});
    await test.step('Shared target with '+names[i],()=>moving(5,names[i]));
    skills[i]+=100;
    if(i===3)skills[0]=1000;
    await expect.poll(state).toMatchObject({progress:i*3+3,skills,money:before.money+(i===3?10000:0)});
    await info.attach(names[i]+' results',{contentType:'application/json',
     body:JSON.stringify({score:(await target()).score,...await state()})});
    if(i+1<courses||courses===1)
     await expect.poll(state,{timeout:15000}).toMatchObject({weapon:weapons[i+1],control:true,attached:true});
   }
  }
 }finally{await pointer.detach();}
 if(courses<2)await quit.tap();
 await expect.poll(state,{timeout:15000}).toMatchObject({phase:0,ready:true,control:true,attached:false,weapon:0,
  inventory:before.inventory,faults:[]});
 await expect(quit).toBeHidden();
 await expect.poll(pose).toMatchObject({aiming:false,scoped:false});
 await expect(button('Aim')).not.toHaveClass(/\bon\b/);
 if(entrance){
  // The mounted challenge cannot be resumed in place. The entrance record
  // must survive until a new checkpoint can capture the earned progress.
  expect(await resumeRecord(page)===entrance).toBe(true);
  await page.evaluate(()=>{
   const g=(window as any).__game,door=g.entryExits().pool.find((e:any)=>e.name==='AMMUN1'&&e.area!==0);
   g.placePlayer((door.rect[0]+door.rect[2])/2,door.entranceZ-.95,-(door.rect[1]+door.rect[3])/2);
  });
  await expect.poll(state,{timeout:45000}).toMatchObject({area:0,ready:true,ip:undefined,control:true,progress:courses*3||1,faults:[]});
  const earned=await state();
  const saved=await suspend(page);
  expect(saved&&JSON.parse(saved).quick).toMatchObject({kind:2,script:'SUSPEND',silent:true});
  await page.reload();
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').tap({timeout:45000})]);
  await page.waitForFunction(()=>(window as any).__game?.missionForProfiling()?.runtime?.headName,undefined,{timeout:60000});
  await expect.poll(state,{timeout:45000}).toMatchObject({area:0,ready:true,ip:undefined,attached:false,control:true,
   progress:earned.progress,skills:earned.skills,money:earned.money,inventory:before.inventory,faults:[]});
 }
 expect(errors).toEqual([]);
});
