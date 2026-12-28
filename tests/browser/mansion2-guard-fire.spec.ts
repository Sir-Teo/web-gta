import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const post={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};
const far={x:-1333.23,y:510,z:10.203};

async function prepareGuard(page:Page,player:typeof post){
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),player);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game;
  return Math.hypot(g.sim.player.position.x-x,g.sim.player.position.z+y)<2&&g.sim.player.grounded&&!g.state().terrainHold;
 },player);
 const guard=await page.evaluate(post=>(window as any).__game.missionForProfiling().peds.create(25,287,post) as number,post);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270.27249);w.givePedWeapon(h,31,300);
 },guard);
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(h);
  return p.weapon?.info.type===31&&p.actor.player.grounded&&m.runtime.world.pedWeaponAmmo(h,31)===300;
 },guard,{timeout:10000});
 // PC 2503551, 2503673, 2503759. Execute both commands through the interpreter
 // with real handles in place of the mission's indexed local and player global.
 const command=(name:string,...args:number[])=>{
  const op=scmOpcode(name);
  return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
 };
 const stay=(state:number)=>command('SET_CHAR_KINDA_STAY_IN_SAME_PLACE',guard,state);
 const attack=command('TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING',guard,1,4,3000,60);
 return {guard,errors,commands:{guard,post,start:[...stay(1),...attack],release:stay(0)}};
}

test('the MANSIO2 guard holds his post, turns to fire and pursues only after release',async({page},info)=>{
 const {guard,errors,commands}=await prepareGuard(page,far);
 const scene=await page.evaluateHandle(({guard,post,start,release})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const issue=(commands:number[])=>{
   const slot=r.start(0,[],{space:new Uint8Array([...commands,78,0])});
   slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),20,1);
  };
  const read=()=>{
   const p=m.peds.entity(guard),a=p.actor.player.position,b=g.sim.player.position;
   const range=Math.hypot(b.x-a.x,b.z-a.z);
   // Start beyond the guard's own capsule, from the same eye height as spotTarget.
   const hit=g.rayBetween({x:a.x+.7*(b.x-a.x)/range,y:a.y+1.3,z:a.z+.7*(b.z-a.z)/range},{...b,y:b.y+1});
   return {time:g.gameTimeMs(),range,blocked:hit?hit.model??'body':null,order:p.order?.kind,soft:p.flags?.kindaStayInSamePlace,
    hard:!!p.flags?.stayInSamePlace,frozen:!!p.frozen,heading:w.pedHeading(guard),ammo:w.pedWeaponAmmo(guard,31),
    offset:Math.hypot(a.x-post.x,-a.z-post.y),x:a.x,y:-a.z,z:a.y,player:b,health:g.sim.player.health,
    shooter:w.pedLastDamagedBy(1)?.ped,weapon:w.pedLastWeaponDamage(1)};
  };
  issue(start);
  return {read,release:()=>issue(release),place:({x,y,z}:{x:number;y:number;z:number})=>w.setPedCoordinates(1,x,y,z)};
 },commands);
 const read=()=>scene.evaluate(({read})=>read());
 const move=async(point:typeof post)=>{
  await scene.evaluate(({place},point)=>place(point),point);
  await page.waitForFunction(({x,y})=>{
   const g=(window as any).__game,p=g.sim.player;
   return Math.hypot(p.position.x-x,p.position.z+y)<1&&p.grounded&&!g.state().terrainHold;
  },point);
 };
 const samples=[];
 for(const blocked of [false,true]){
  // Same horizontal range. Moving CJ up onto the flight deck puts the hangar roof in the way.
  if(blocked)await move({x:-1333.23,y:507.63,z:19.03});
  const start=await read();
  await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t+2200,start.time);
  const end=await read();
  samples.push(start,end);
  for(const sample of [start,end]){
   expect(sample).toMatchObject({soft:true,hard:false,frozen:false,order:'killPed',ammo:300,blocked:blocked?'carrier_hangar_sfs':null});
   expect(sample.range).toBeGreaterThan(74);
   expect(sample.offset).toBeLessThan(.5);
  }
 }
 // The guard faces east. Bring CJ to the west and let the guard acquire him.
 const before=await read();
 expect(Math.abs(before.heading-270)).toBeLessThan(20);
 await move({...post,x:post.x-5});
 const close=(await (await page.waitForFunction(({read})=>{
  const state=read();
  if(state.ammo<300&&Math.abs(state.heading-90)<20&&state.weapon===31)return state;
 },scene,{timeout:8000})).jsonValue())!;
 samples.push(close);
 expect(close).toMatchObject({order:'killPed',soft:true,hard:false,frozen:false,blocked:null,shooter:guard,weapon:31});
 expect(close.health).toBeLessThan(before.health);
 expect(close.offset).toBeLessThan(.5);
 expect(Math.abs(close.heading-90)).toBeLessThan(20);
 await move(far);
 await scene.evaluate(({release})=>release());
 await expect.poll(async()=>(await read()).x,{timeout:8000}).toBeGreaterThan(post.x+3);
 const released=await read();samples.push(released);
 expect(released).toMatchObject({soft:false,order:'killPed'});
 await info.attach('carrier-guard.json',{body:JSON.stringify(samples),contentType:'application/json'});
 expect(errors).toEqual([]);
});

test('the MANSIO2 guard fires at 30 metres after the soft-stay pause without leaving his post',async({page},info)=>{
 const {guard,errors,commands}=await prepareGuard(page,{...post,x:post.x+30});
 const samples=await page.evaluate(async({guard,post,start})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
  w.setPedAccuracy(guard,100); // Remove bullet spread while retaining the mission's attack and stay flags.
  const slot=r.start(0,[],{space:new Uint8Array([...start,78,0])});
  slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),20,1);
  const begin=g.gameTimeMs(),step=m.step;
  const sample=()=>{
   const a=p.actor.player.position,b=g.sim.player.position;
   return {time:g.gameTimeMs()-begin,distance:Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),range:p.weapon.info.targetRange,
    offset:Math.hypot(a.x-post.x,-a.z-post.y),order:p.order?.kind,soft:p.flags?.kindaStayInSamePlace,
    hard:!!p.flags?.stayInSamePlace,frozen:!!p.frozen,active:p.gunState.active,shot:w.pedIsShooting(guard),
    ammo:w.pedWeaponAmmo(guard,31),health:g.sim.player.health,shooter:w.pedLastDamagedBy(1)?.ped,weapon:w.pedLastWeaponDamage(1)};
  };
  const rows:ReturnType<typeof sample>[]=[];
  // Record in game time so slow or batched rendering cannot hide the initial wait or the first shot.
  m.step=function(...args:unknown[]){rows.push(sample());return step.apply(this,args);};
  try{
   while(g.gameTimeMs()<begin+1200&&w.pedWeaponAmmo(guard,31)===300)
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   rows.push(sample());
  }finally{m.step=step;}
  return rows;
 },commands);
 await info.attach('outer-range-guard.json',{body:JSON.stringify(samples),contentType:'application/json'});
 const first=samples.find(row=>row.ammo<300)!;
 expect(first).toMatchObject({order:'killPed',soft:true,hard:false,frozen:false,shot:true,shooter:guard,weapon:31});
 expect(first.health).toBeLessThan(100);
 expect(samples.every(row=>row.distance>row.range/2&&row.distance<row.range&&row.offset<.5)).toBe(true);
 // Android 0x61d200–58 pauses for 100 ms before retrying at full range. The M4 fires on frame 7.
 expect(samples.some(row=>row.time<100&&!row.active)).toBe(true);
 expect(first.time).toBeGreaterThanOrEqual(100+Math.floor(7000/30));
 expect(errors).toEqual([]);
});

test('the carrier guard retains clear sight for five seconds and rechecks a blocked ray when CJ changes decks',async({page},info)=>{
 const {errors,commands}=await prepareGuard(page,{...post,x:post.x+8});
 await page.waitForFunction(()=>(window as any).__game.gameTimeMs()>5500);
 const rows=await page.evaluate(async({guard,post,start})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
  const crowd=g.pedestrians(),prior=crowd.armedMoveRandom,step=m.step,begin=g.gameTimeMs();
  w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
  const sample=()=>{
   const a=p.actor.player.position,b=g.sim.player.position,sight=p.order?.postAttack?.sight;
   // Cast independently of the task cache. Start beyond the guard's capsule.
   const d=Math.hypot(b.x-a.x,b.z-a.z),from={x:a.x+.7*(b.x-a.x)/d,y:a.y+1.5,z:a.z+.7*(b.z-a.z)/d};
   const hit=g.rayBetween(from,{x:b.x,y:b.y+1.5,z:b.z});
   return {time:g.gameTimeMs(),height:b.y,grounded:g.sim.player.grounded,blocked:hit?hit.model??'body':null,
    distance:Math.hypot(d,b.y-a.y),range:p.weapon.info.targetRange,clear:sight?.clearMs,blockedAt:sight?.blockedMs,
    order:p.order?.kind,shot:w.pedIsShooting(guard),ammo:w.pedWeaponAmmo(guard,31)};
  };
  const rows:ReturnType<typeof sample>[]=[];
  const until=async(done:()=>boolean)=>{
   while(g.gameTimeMs()<begin+10500&&!done())await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  };
  try{
   crowd.armedMoveRandom=()=>.9;
   m.step=function(...args:unknown[]){rows.push(sample());return step.apply(this,args);};
   const slot=r.start(0,[],{space:new Uint8Array([...start,78,0])});
   slot.thread.usesMissionCleanup=false;slot.thread.run(begin,20,1);
   await until(()=>rows.some(s=>s.shot&&s.clear));
   w.setPedCoordinates(1,post.x+8,post.y,19.03);
   await until(()=>rows.some(s=>s.blockedAt&&s.grounded&&s.time+650<g.gameTimeMs()));
   const ammo=w.pedWeaponAmmo(guard,31);
   w.setPedCoordinates(1,post.x+8,post.y,post.z);
   await until(()=>rows.some(s=>s.shot&&s.ammo<ammo&&s.clear&&s.grounded));
  }finally{m.step=step;crowd.armedMoveRandom=prior;}
  return rows;
 },commands);
 await info.attach('carrier-sight.json',{body:JSON.stringify(rows),contentType:'application/json'});
 const first=rows.find(s=>s.shot)!;
 expect(first).toMatchObject({blocked:null,blockedAt:0,order:'killPed'});
 expect(first.clear).toBeGreaterThan(5000);
 const roof=rows.filter(s=>s.height>16&&s.grounded);
 expect(roof.length).toBeGreaterThan(30);
 expect(roof.every(s=>s.blocked==='carrier_hangar_sfs'&&s.distance<s.range)).toBe(true);
 expect(roof.some(s=>s.clear===first.clear&&s.shot)).toBe(true);
 const blocked=roof.find(s=>s.blockedAt)!;
 expect(blocked.clear).toBe(0);
 expect(blocked.blockedAt-first.clear).toBeGreaterThanOrEqual(5000);
 expect(blocked.blockedAt-first.clear).toBeLessThan(5200);
 const held=roof.filter(s=>s.time>=blocked.time+200);
 expect(held.length).toBeGreaterThan(5);
 expect(held.every(s=>!s.shot&&s.ammo===held[0].ammo&&s.blockedAt===blocked.blockedAt)).toBe(true);
 const below=rows.filter(s=>s.time>blocked.time&&s.height<12);
 const recheck=below.find(s=>s.clear)!;
 expect(recheck).toMatchObject({blocked:null,blockedAt:0,order:'killPed'});
 expect(recheck.time-below[0].time).toBeLessThan(200);
 expect(recheck.clear-blocked.blockedAt).toBeLessThan(1500);
 expect(below.some(s=>s.shot&&s.ammo<held[0].ammo&&s.grounded)).toBe(true);
 expect(errors).toEqual([]);
});
