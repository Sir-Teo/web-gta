import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const hangar={x:-1409.154,y:506.464,z:10.195};
function command(name:string,...args:number[]){
 const op=scmOpcode(name);
 return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255]),78,0];
}

async function guardAtHangar(page:Page){
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.evaluate(({x,y,z})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setPedProofs(1,{bullet:true,explosion:true,fire:true,collision:false,melee:false});
   w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x+14,y,z);
  },hangar);
  await page.waitForFunction(x=>{
   const g=(window as any).__game;
   return Math.abs(g.sim.player.position.x-x)<.2&&g.sim.player.grounded&&!g.state().terrainHold;
  },hangar.x+14);
  const guard=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,hangar);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
  return {guard,errors};
}

for(const [order,backup] of [['killPed',true],['killPed',false],['destroyCar',true]] as const){
 test(order+' switches after the last grenade to '+(backup?'the holstered M4 with its partial clip':'fists when no other weapon is loaded'),async({page},info)=>{
  const {guard,errors}=await guardAtHangar(page);
  await page.evaluate(({guard,backup})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(guard,270);w.setPedStayInSamePlace(guard,true);
   if(backup){
    w.givePedWeapon(guard,22,0); // The empty earlier slot must be skipped.
    w.givePedWeapon(guard,31,96);
   }
  },{guard,backup});
  if(backup){
   await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h).weapon?.info.type===31,guard);
   // Use the actual firing task to partially empty the clip before holstering.
   await page.evaluate(code=>{
    const g=(window as any).__game,m=g.missionForProfiling();
    const {thread}=m.runtime.start(0,[],{space:new Uint8Array(code)});
    thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
   },command('TASK_SHOOT_AT_CHAR',guard,1,600));
   await page.waitForFunction(h=>{
    const m=(window as any).__game.missionForProfiling();
    return m.runtime.world.pedWeaponAmmo(h,31)<96&&m.peds.entity(h).order?.kind!=='gunAt';
   },guard,{timeout:10000});
  }
  const saved=await page.evaluate(h=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(h);
   const ammo=w.pedWeaponAmmo(h,31),rounds=p.gunState?.rounds,capacity=p.weapon?.info.clip;
   w.setPedCurrentWeapon(h,0);
   const holstered=w.pedActiveWeapon(h).type;
   w.givePedWeapon(h,16,1);
   return {ammo,rounds,capacity,holstered};
  },guard);
  expect(saved.holstered).toBe(0);
  if(backup){
   expect(saved.rounds).toBeGreaterThan(0);
   expect(saved.rounds).toBeLessThan(saved.capacity);
   expect(saved.capacity-saved.rounds).toBe(96-saved.ammo);
  }
  await page.waitForFunction(h=>{
   const p=(window as any).__game.missionForProfiling().peds.entity(h);
   return p.weapon?.info.type===16&&p.actor.player.grounded;
  },guard);
  const car=order==='destroyCar'?await page.evaluate(post=>{
   const m=(window as any).__game.missionForProfiling();
   m.runtime.world.setPedCoordinates(1,post.x-5,post.y,post.z);
   return m.vehicles.create(596,{...post,x:post.x+13},0) as number;
  },hangar):undefined;
  if(car!==undefined)await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
  const code=car!==undefined?command('TASK_DESTROY_CAR',guard,car):command('TASK_KILL_CHAR_ON_FOOT',guard,1);
  const rows=await page.evaluate(async({h,code})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(h);
   const step=m.step,start=g.gameTimeMs();
   const read=()=>({at:g.gameTimeMs()-start,order:p.order?.kind,current:w.pedActiveWeapon(h).type,loaded:p.weapon?.info.type,
    grenade:w.pedWeaponAmmo(h,16),hasGrenade:w.pedHasWeapon(h,16),rifle:w.pedWeaponAmmo(h,31),
    shots:g.weapons().projectiles.filter((q:any)=>q.owner===p.body.handle&&q.weapon===16).length,
    rounds:p.gunState?.rounds,reload:p.gunState?.reload,clip:p.view.reactionName,shooting:w.pedIsShooting(h)});
   const rows:ReturnType<typeof read>[]=[];
   // Observe the first frame of the restored clip even if the next render
   // batches several game updates and the guard has already fired again.
   m.step=function(...args:unknown[]){rows.push(read());return step.apply(this,args);};
   try{
    const {thread}=m.runtime.start(0,[],{space:new Uint8Array(code)});
    thread.usesMissionCleanup=false;thread.run(start,20,1);
    while(g.gameTimeMs()-start<2000)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   }finally{m.step=step;}
   return rows;
  },{h:guard,code});
  await info.attach('depleted-weapon.json',{body:JSON.stringify({saved,rows}),contentType:'application/json'});
  const release=rows.findIndex(r=>r.shots===1);
  expect(release).toBeGreaterThan(0);
  const before=rows.slice(0,release),after=rows.slice(release);
  expect(before.some(r=>r.clip==='weapon_throw')).toBe(true);
  expect(before.every(r=>r.current===16&&r.grenade===1&&r.rifle===saved.ammo&&!r.shooting&&!r.reload)).toBe(true);
  expect(after[0]).toMatchObject({grenade:0,hasGrenade:true,shooting:true,rifle:saved.ammo});
  expect(after.every(r=>r.hasGrenade&&r.grenade===0&&r.shots===1)).toBe(true);
  if(backup){
   const restored=after.find(r=>r.loaded===31);
   expect(restored).toMatchObject({current:31,order,rounds:saved.rounds,reload:0,rifle:saved.ammo});
   const shot=after.find(r=>r.rifle<saved.ammo);
   expect(shot).toMatchObject({current:31,order,rounds:saved.rounds-1,rifle:saved.ammo-1,shooting:true});
   expect(shot!.at).toBeGreaterThan(restored!.at);
  }else{
   expect(after.at(-1)).toMatchObject({current:0,order:'killPed'});
   expect(after.slice(1).every(r=>!r.shooting&&!r.reload)).toBe(true);
  }
  expect(errors).toEqual([]);
 });
}

for(const released of [false,true]){
 test('a fall '+(released?'after':'before')+' release ends a single coordinate throw through recovery',async({page},info)=>{
  const {guard,errors}=await guardAtHangar(page);
  await page.evaluate(h=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(h,270);w.givePedWeapon(h,17,3);
  },guard);
  await page.waitForFunction(h=>{
   const p=(window as any).__game.missionForProfiling().peds.entity(h);
   return p.weapon?.info.type===17&&p.actor.player.grounded;
  },guard);
  const rows=await page.evaluate(async({h,released,point})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(h);
   const step=m.step,start=g.gameTimeMs();
   const read=()=>({at:g.gameTimeMs()-start,order:p.order?.kind,clip:p.view.reactionName,down:p.down,
    ammo:w.pedWeaponAmmo(h,17),shots:g.weapons().projectiles.filter((q:any)=>q.owner===p.body.handle&&q.weapon===17).length,
    fired:!!p.throwTask?.fired,throwing:!!p.order?.throwing});
   const rows:ReturnType<typeof read>[]=[];
   let fell=false,stood=0;
   // Use the game's actual knockdown, collider swap and get-up animation.
   // Intervene on a simulation step so a slow render cannot miss the marker.
   m.step=function(...args:unknown[]){
    const row=read();rows.push(row);
    if(!fell&&row.clip==='weapon_throw'&&row.fired===released){
     g.pedestrians().hit(p,0,1,0,'ko_skid_front',100);
     fell=true;
    }else if(fell&&!row.down&&!stood)stood=row.at;
    return step.apply(this,args);
   };
   try{
    w.givePedScriptedTask(h,{kind:'shootAtCoord',...point,time:500},0x668);
    while(g.gameTimeMs()-start<8000&&(!stood||g.gameTimeMs()-start<stood+1350)){
     await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }
   }finally{m.step=step;}
   return rows;
  },{h:guard,released,point:{...hangar,x:hangar.x+14}});
  await info.attach('interrupted-throw.json',{body:JSON.stringify(rows),contentType:'application/json'});
  const fall=rows.findIndex(r=>r.down>0);
  expect(fall).toBeGreaterThan(0);
  expect(rows[fall-1]).toMatchObject({order:'gunAt',throwing:true,clip:'weapon_throw',fired:released});
  expect(rows.some(r=>r.clip==='ko_skid_front')).toBe(true);
  const recovered=rows.slice(fall).filter(r=>!r.down);
  expect(recovered.length).toBeGreaterThan(15);
  const remaining=released?2:3;
  expect(recovered.at(-1)).toMatchObject({order:'standStill',down:0,ammo:remaining,shots:Number(released)});
  expect(recovered.every(r=>!r.clip?.startsWith('weapon_'))).toBe(true);
  expect(rows.slice(fall).every(r=>r.shots===Number(released)&&r.ammo===remaining)).toBe(true);
  expect(errors).toEqual([]);
 });
}
