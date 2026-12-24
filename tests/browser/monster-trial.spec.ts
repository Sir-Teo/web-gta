import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_MONSTER_FROM;
for(const abandon of [false,true])test(abandon?'Monster times out after leaving the truck and allows a retry':'Monster engages rear steering on touch, runs the timed course and saves at the ranch',async({page},info)=>{
 test.skip(!resume,'Supply the ranch save after call 41');
 test.setTimeout(290000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'arrows',steeringChosen:true})));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'SYND_7',passes:56,saves:17});
 const ranch=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,{radar,pickups,stats}=r.game;
  const at=(n:number)=>r.globals.getInt32(n,true);
  return {marker:radar.traces[radar.index(at(2320))]?.position,disc:pickups.at(at(3524)).position,stage:at(2372),stat:stats.get(320)};
 });
 const before=await ranch();
 expect(before.stage).toBe(0);
 await visit(page,'TORENO1',before.marker,75,'From the ranch save. Assisted entry, alignment, stop and travel between checkpoints. Damage staged for the repair check.');
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.active.find(({thread}:any)=>thread.name==='TORENO1')?.thread;
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const id=i(80),exists=id>1&&m.vehicles.exists(id),s=g.state();
  if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
  return {now:g.gameTimeMs(),active:!!t,ip:t&&t.ip-t.base,ready:m.playerControl&&!s.terrainHold&&!s.entryExits.active&&s.fadeAlpha===0,
   id,car:w.pedVehicle(1),pos:exists?w.vehiclePosition(id):null,hp:exists?w.vehicleHealth(id):0,
   rings:r.game.checkpoints.count,inside:i(86),left:i(50),remaining:i(49),stage:i(83),index:i(88),last:i(195),start:i(43),timer:i(44),elapsed:i(46),rank:i(205),reward:i(42),cash:g.sim.money,
   cue:r.game.messages.briefs[0]?.key,faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
 let next=0;
 await expect.poll(async()=>{
  const s=await read();
  if(s.now>=next){console.log('brief',JSON.stringify(s));next=s.now+3000;}
  expect(s.faults).toEqual([]);
  return s.ready&&s.pos&&s.ip>=5200;
 },{timeout:135000,intervals:[180]}).toBe(true);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.world.warpPedIntoCar(1,r.missionLocals.getInt32(80*4,true));
 });
 await expect.poll(read).toMatchObject({stage:1,last:33});
 const touch=async(name:string,id:number,down:boolean)=>{
  const button=page.getByRole('button',{name,exact:true});
  await expect(button).toBeVisible();
  await button.evaluate((el,{id,down})=>{
   const b=el.getBoundingClientRect();
   el.dispatchEvent(new PointerEvent(down?'pointerdown':'pointerup',{pointerId:id,pointerType:'touch',clientX:b.x+b.width/2,clientY:b.y+b.height/2,bubbles:true,cancelable:true}));
  },{id,down});
 };
 const angles=()=>page.evaluate(()=>{
  const g=(window as any).__game,c=[...g.fleet().cars].find((v:any)=>v.occupied&&v.modelId===444);
  const wheels=c.car.wheelSnapshot();
  return {now:g.gameTimeMs(),front:wheels.frontLeft.steering,rear:wheels.rearLeft.steering,other:wheels.rearRight.steering,handbrake:c.audio.handbrake};
 });
 await touch('Steer left',21,true);
 await expect.poll(async()=>(await angles()).front).toBeGreaterThan(.56);
 const straight=await angles();console.log('front only',straight);expect(straight.rear).toBe(0);
 await touch('H-brake',22,true);
 await expect.poll(async()=>(await angles()).rear).toBeLessThan(-.4);
 const held=await angles();console.log('both axles',held);expect(held.rear).toBe(held.other);
 await touch('H-brake',22,false);await touch('Steer left',21,false);
 await expect.poll(async()=>Math.abs((await angles()).rear)).toBeLessThan(.01);
 console.log('released',await angles());
 // Aim at the start marker, then cross it under power.
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,id=r.missionLocals.getInt32(80*4,true),w=r.world,p=w.vehiclePosition(id);
  w.setVehicleHeading(id,Math.atan2(p.x+719.5559,980.5707-p.y)*180/Math.PI);
 });
 await touch('Gas',23,true);
 await expect.poll(async()=>{
  const s=await read();console.log('drive',JSON.stringify(s));return s.stage;
 },{timeout:13000,intervals:[250]}).toBe(2);
 await touch('Gas',23,false);
 const race=await read();expect(race.start).toBeGreaterThan(0);
 // Stop close to the first marker so Exit opens the door instead of bailing at speed.
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.setVehicleForwardSpeed(id,0),race.id);
 await page.getByRole('button',{name:'Exit',exact:true}).tap();
 await expect.poll(read,{timeout:8000}).toMatchObject({inside:0,stage:2,rings:0,cue:'DES1_25'});
 const out=await read();console.log('outside',JSON.stringify(out));
 expect(out.left).toBeGreaterThan(race.start);
 if(abandon){
  await expect.poll(read,{timeout:22000,intervals:[150]}).toMatchObject({cue:'DES1_26',remaining:1});
  await expect.poll(read,{timeout:5000,intervals:[80]}).toMatchObject({active:false,cue:'DES1_27'});
  const failed=await read();console.log('expired',JSON.stringify(failed));
  expect(failed.timer-out.left).toBeGreaterThan(9000);
  expect(failed.timer-out.left).toBeLessThan(10000);
  await finishScenario(page);
  expect(await campaign(page)).toMatchObject({passes:start.passes,cash:start.cash,progress:start.progress,errors:[],skips:[],faults:[]});
  expect(await ranch()).toEqual(before);
  await visit(page,'TORENO1',before.marker,75,'Return to the same ranch marker after the re-entry timeout.');
  expect(errors).toEqual([]);
  return;
 }
 await page.getByRole('button',{name:'Enter',exact:true}).tap({timeout:6000});
 await expect.poll(read,{timeout:8500}).toMatchObject({inside:1,index:0,rings:1,car:race.id,start:race.start,stage:2});
 console.log('recovered',JSON.stringify(await read()));
 // The script adds 200 health at intermediate points, up to the truck's 1,000.
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.setVehicleHealth(id,650),race.id);
 let nextRing;
 for(let j=0;j<=race.last;j++){
  const s=await read();
  console.log('point',JSON.stringify(s));
  expect(s).toMatchObject({active:true,stage:2,index:j,car:race.id,faults:[]});
  if(j<3)expect(s.hp).toBe([650,850,1000][j]);
  // Follow only the ring the game actually placed. Check its direction before moving.
  const ring=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.game.checkpoints.at(r.missionLocals.getInt32(199*4,true));
  });
  expect(ring).toMatchObject({radius:6,type:j===race.last?1:0});
  if(j>0)expect(ring.position).toEqual(nextRing);
  nextRing=ring.pointAt;
  await page.evaluate(({x,y,z})=>{
   const r=(window as any).__game.missionForProfiling().runtime,w=r.world,id=r.missionLocals.getInt32(80*4,true);
   w.setVehicleForwardSpeed(id,0);w.setCarCoordinatesNoOffset(id,x,y,z+.5);
  },ring.position);
  await expect.poll(async()=>{
   const p=await read();
   return j===race.last?!p.ready||!p.active:p.index===j+1&&p.ready;
  },{timeout:14000,intervals:[120]}).toBe(true);
 }
 let result:Awaited<ReturnType<typeof read>>|undefined;
 next=0;
 await expect.poll(async()=>{
  const s=await read();
  if(s.now>next||!s.active){console.log('finish',JSON.stringify(s));next=s.now+2000;}
  expect(s.faults).toEqual([]);
  if(s.active&&s.reward===5000)result=s;
  return !s.active;
 },{timeout:80000,intervals:[200]}).toBe(true);
 await finishScenario(page);
 const after=await campaign(page);console.log('after',JSON.stringify(after));
 expect(result).toMatchObject({rank:0,reward:5000});
 expect(result!.elapsed).toBeGreaterThan(0);
 expect(result!.elapsed).toBeLessThan(260);
 expect(after.cash).toBe(result!.cash+5000);
 expect(after).toMatchObject({pass:'DESERT1',passes:57,progress:start.progress+1,respect:start.respect,errors:[],faults:[],skips:[]});
 expect(await ranch()).toMatchObject({stage:1,stat:1});
 await checkpoint(page,info,'monster',before.disc);
 expect(await ranch()).toMatchObject({stage:1,stat:1});
 expect(errors).toEqual([]);
});
