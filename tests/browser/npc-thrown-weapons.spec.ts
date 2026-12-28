import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const hangar={x:-1409.154,y:506.464,z:10.195};
const scripts=readFileSync('public/play/world/files/scripts/main.scm');
function command(name:string,...args:number[]){
 const op=scmOpcode(name);
 return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
}

async function damageRecord(page:Page,guard:number,other:number){
 return page.evaluate(({attacker,bystander,clearSource,clearWeapon})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  function run(code:number[]){
   const {thread}=r.start(0,[],{space:new Uint8Array([...code,78,0])});
   thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
   return thread.condition as boolean;
  }
  const read=()=>({guard:run(attacker),other:run(bystander),weapon:r.world.pedLastWeaponDamage(1)});
  const hit=read(),health=g.sim.player.health;
  run(clearSource);
  const sourceCleared=read();
  run(clearWeapon);
  return {health,hit,sourceCleared,bothCleared:read()};
 },{attacker:command('HAS_CHAR_BEEN_DAMAGED_BY_CHAR',1,guard),bystander:command('HAS_CHAR_BEEN_DAMAGED_BY_CHAR',1,other),
  clearSource:command('CLEAR_CHAR_LAST_DAMAGE_ENTITY',1),clearWeapon:command('CLEAR_CHAR_LAST_WEAPON_DAMAGE',1)});
}

// The SYN5 extra throws one canister after a scripted pause (Android 1732008).
// FINALEC arms the attackers with 99,999 Molotovs and sequences stay + kill
// (Android 2730228, 2784449–80). Bind the matching PC script locals below.
const scenarios=[
 {name:'grenade after CJ comes inside the 30 m target range',weapon:16,kind:'grenade',ammo:3,distance:14},
 {name:'two tear gas canisters as CJ moves during the windup',weapon:17,kind:'gas',ammo:3,distance:12},
 {name:'FINALEC stay and kill sequence with unlimited Molotovs',weapon:18,kind:'molotov',ammo:99999,distance:14},
 {name:'last satchel and switch to the detonator',weapon:39,kind:'satchel',ammo:1,distance:8},
 {name:'SYN5 tear gas at a coordinate with a 500 ms command',weapon:17,kind:'gas',ammo:1,distance:0,coord:true},
 {name:'a stay flag change during recovery keeps the coordinate throw single',weapon:17,kind:'gas',ammo:2,distance:0,coord:true,stay:true},
 {name:'grenade at a vehicle through TASK_DESTROY_CAR',weapon:16,kind:'grenade',ammo:1,distance:13,vehicle:true},
 {name:'immediate switch to standing still cancels the windup',weapon:17,kind:'gas',ammo:1,distance:9,cancel:true},
];

for(const {name,weapon,kind,ammo,distance,coord=false,vehicle=false,cancel=false,stay=false} of scenarios){
 test('NPC throw — '+name,async({page},info)=>{
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  const repeat=weapon===17&&!coord&&!cancel,waitOutside=weapon===16&&!vehicle;
  // Nearby street fights at the SYN5 pier can give the guard a separate
  // gunshot retaliation target as soon as the scripted attack finishes.
  if(coord)await page.evaluate(()=>{
   const g=(window as any).__game;
   g.missionForProfiling().runtime.game.pedDensityMultiplier=0;
   g.pedestrians().removeAllRandomPeds();
  });
  // Keep the satchel beyond the explosive prop at (-1404.83,499.88), whose
  // secondary blast would immediately replace the thrower as CJ's last damager.
  const post=coord?{x:-1634.9,y:1408.3,z:6.2}:weapon===39?{...hangar,x:hangar.x+15}:hangar;
  const target={...post,x:post.x+(waitOutside?31:coord?4:vehicle?-5:distance)};
  await page.evaluate(({x,y,z,weapon})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setPedProofs(1,{bullet:true,explosion:weapon!==39,fire:true,collision:false,melee:false});
   w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x,y,z);
  },{...target,weapon});
  await page.waitForFunction(x=>{
   const g=(window as any).__game;
   return Math.abs(g.sim.player.position.x-x)<.2&&g.sim.player.grounded&&!g.state().terrainHold;
  },target.x);
  const guard=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,post);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
  // A second live guard of the same model distinguishes the thrower's identity from his type.
  const other=weapon===39?await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,
   {...post,x:post.x+15}):undefined;
  if(other!==undefined)await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,other);
  await page.evaluate(({guard,weapon,ammo,coord})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(guard,coord?150:270);w.givePedWeapon(guard,weapon,ammo);
  },{guard,weapon,ammo,coord});
  await page.waitForFunction(({guard,weapon,ammo})=>{
   const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(guard);
   return p.weapon?.info.type===weapon&&p.actor.player.grounded&&m.runtime.world.pedWeaponAmmo(guard,weapon)===ammo;
  },{guard,weapon,ammo});
  const car=vehicle?await page.evaluate(at=>(window as any).__game.missionForProfiling().vehicles.create(596,at,0) as number,
   {...post,x:post.x+distance}):undefined;
  if(vehicle)await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
  const ops=vehicle?command('TASK_DESTROY_CAR',guard,car!):
   coord?scripts.subarray(1673267,1673290):weapon===18?scripts.subarray(2732696,2732732):
   [...command('SET_CHAR_STAY_IN_SAME_PLACE',guard,1),...command('TASK_KILL_CHAR_ON_FOOT',guard,1)];
  const interrupt=cancel?[...command('CLEAR_CHAR_TASKS_IMMEDIATELY',guard),...command('TASK_STAND_STILL',guard,2000),78,0]:undefined;
  const stayCommand=stay?[...command('SET_CHAR_STAY_IN_SAME_PLACE',guard,1),78,0]:undefined;
  const before=other===undefined?undefined:await damageRecord(page,guard,other);
  const result=await page.evaluate(async({guard,weapon,script,distance,post,coord,car,repeat,waitOutside,interrupt,stayCommand})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard),weapons=g.weapons();
   const start=g.gameTimeMs(),step=m.step,add=weapons.addProjectile;
   const read=()=>({at:g.gameTimeMs()-start,order:p.order?.kind,clip:p.view.reactionName,pose:p.view.weaponPose,
    ammo:w.pedWeaponAmmo(guard,weapon),current:w.pedActiveWeapon(guard).type,detonator:w.pedWeaponAmmo(guard,40),
    held:!!p.gun?.root.visible,shooting:w.pedIsShooting(guard),rounds:p.gunState?.rounds,reload:p.gunState?.reload,
    carHealth:car!==undefined?m.vehicles.entity(car)?.health:undefined,melee:p.order?.melee,stay:!!p.flags?.stayInSamePlace});
   const rows:ReturnType<typeof read>[]=[];
   type Point={x:number;y:number;z:number};
   const launches:{at:number;id:number;owner:number;byPlayer:boolean;kind:string;velocity:Point;origin:Point;fuse:number}[]=[];
   let carRange=0;
   // Preserve the actual release velocity before the first physics step applies gravity.
   weapons.addProjectile=function(q:any){
    const ret=add.call(this,q);
    if(car!==undefined){
     const body=m.vehicles.entity(car).car.body.translation(),a=p.actor.player.position;
     carRange=Math.hypot(body.x-a.x,body.y-a.y-1,body.z-a.z);
    }
    if(q.weapon===weapon)launches.push({at:g.gameTimeMs()-start,id:q.id,owner:q.owner,byPlayer:q.byPlayer,
     kind:q.kind,velocity:{...q.velocity},origin:{...q.position},fuse:q.fuse});
    return ret;
   };
   let advance=0,movedAt=0,stoppedAt=0,stayAt=0;
   m.step=function(...args:unknown[]){
    const row=read();rows.push(row);
    if(interrupt&&!stoppedAt&&row.clip==='weapon_start_throw'){
     stoppedAt=row.at;
     const {thread}=r.start(0,[],{space:new Uint8Array(interrupt)});
     thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
    }
    if(repeat&&!movedAt&&row.clip==='weapon_throw'){
     movedAt=row.at;
     w.setPedCoordinates(1,post.x+14,post.y,post.z);
    }
    const launch=launches[0];
    if(launch){
     if(stayCommand&&!stayAt&&row.at>=launch.at+100){
      stayAt=row.at;
      const {thread}=r.start(0,[],{space:new Uint8Array(stayCommand)});
      thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
     }
     const live=weapons.projectiles.find((q:any)=>q.id===launch.id);
     if(live)advance=Math.max(advance,Math.hypot(live.position.x-launch.origin.x,live.position.z-launch.origin.z));
    }
    return step.apply(this,args);
   };
   let approach=0;
   try{
    const {thread}=r.start(0,[],{space:new Uint8Array(script),mission:coord||weapon===18});
    thread.usesMissionCleanup=false;
    if(coord)thread.locals.setInt32(39*4,guard,true);
    if(weapon===18){thread.locals.setInt32(102*4,guard,true);thread.locals.setInt32(107*4,1,true);}
    thread.run(start,20,1);
    const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    if(waitOutside){
     while(g.gameTimeMs()<start+900)await frame();
     approach=g.gameTimeMs()-start;
     w.setPedCoordinates(1,post.x+distance,post.y,post.z);
    }
    const observe=car!==undefined?2250:repeat||stayCommand?1600:800;
    while(g.gameTimeMs()<start+approach+(interrupt?1300:3500)&&(!launches.length||g.gameTimeMs()<start+launches[0].at+observe))await frame();
   }finally{m.step=step;weapons.addProjectile=add;}
   return {rows,launches,owner:p.body.handle,advance,approach,movedAt,stoppedAt,stayAt,carRange,
    inFlight:weapons.projectiles.some((q:any)=>q.id===launches[0]?.id)};
  },{guard,weapon,script:[...ops,78,0],distance,post,coord,car,repeat,waitOutside,interrupt,stayCommand});
  await info.attach('npc-throw.json',{body:JSON.stringify(result),contentType:'application/json'});
  const {rows,launches,approach}=result;
  expect(errors).toEqual([]);
  if(cancel){
   expect(result.stoppedAt).toBeGreaterThan(0);
   expect(rows.at(-1)).toMatchObject({order:'standStill',current:weapon,ammo,held:true});
   expect(rows.every(s=>s.ammo===ammo&&!s.shooting&&s.clip!=='weapon_throw')).toBe(true);
   expect(launches).toHaveLength(0);
   return;
  }
  expect(launches).toHaveLength(repeat?2:1);
  const shot=launches[0];
  expect(shot).toMatchObject({kind,byPlayer:false,owner:result.owner,fuse:weapon===17?20:2});
  if(approach){
   const outside=rows.filter(s=>s.at<approach);
   expect(outside.length).toBeGreaterThan(10);
   expect(outside.every(s=>s.ammo===ammo&&!s.shooting&&!s.clip)).toBe(true);
  }
  const wind=rows.find(s=>s.clip==='weapon_start_throw');
  const release=rows.find(s=>s.clip===(weapon===39?'weapon_throwu':'weapon_throw'));
  expect(wind).toMatchObject({held:true,ammo,current:weapon});
  expect(release).toMatchObject({held:true,ammo,current:weapon});
  expect(release!.at-wind!.at).toBeGreaterThanOrEqual(150);
  // The second clip uses weapon.dat loop2.fire, except for the underarm satchel.
  const marker=(weapon===39?6:weapon===17?10:8)*1000/30;
  expect(shot.at-release!.at).toBeGreaterThanOrEqual(marker-35);
  expect(shot.at-release!.at).toBeLessThan(marker+50);
  expect(rows.filter(s=>s.current===weapon).every(s=>s.clip!=='police_fire'&&s.pose!=='police_fire')).toBe(true);
  const pulse=rows.filter(s=>s.shooting);
  expect(pulse.length).toBeGreaterThan(0);
  const remaining=ammo>=25000?ammo:ammo-1;
  expect(pulse[0].ammo).toBe(remaining);
  expect(rows.at(-1)?.ammo).toBe(repeat?remaining-1:remaining);
  if(weapon===39){
   expect(pulse).toHaveLength(2);
   expect(pulse[0]).toMatchObject({current:40,detonator:1});
   expect(pulse[1].detonator).toBe(0);
   expect(pulse[1].at-shot.at).toBeGreaterThan(100);
   expect(rows.at(-1)?.current).toBe(0);
   expect(result.inFlight).toBe(false);
   const after=await damageRecord(page,guard,other!);
   await info.attach('satchel-damage.json',{body:JSON.stringify({before,after}),contentType:'application/json'});
   expect(before!.hit).toMatchObject({guard:false,other:false});
   expect(after.health).toBeLessThan(before!.health);
   expect(after.health).toBeGreaterThan(0);
   expect(after.hit).toEqual({guard:true,other:false,weapon:51});
   expect(after.sourceCleared).toEqual({guard:false,other:false,weapon:51});
   expect(after.bothCleared).toEqual({guard:false,other:false,weapon:-1});
  }else expect(pulse).toHaveLength(launches.length);
  if(coord){
   expect(shot.at).toBeGreaterThan(500);
   expect(pulse[0].order).toBe('gunAt');
   expect(rows.at(-1)?.order).toBe('standStill');
   if(stay){
    expect(result.stayAt).toBeGreaterThan(shot.at);
    expect(rows.find(s=>s.at===result.stayAt)).toMatchObject({clip:'weapon_throw',order:'gunAt',stay:false,ammo:1});
    expect(rows.find(s=>s.at>result.stayAt)).toMatchObject({clip:'weapon_throw',order:'gunAt',stay:true,ammo:1});
    expect(rows.some(s=>s.at>shot.at&&s.clip==='weapon_start_throw')).toBe(false);
    // The original windup and release last 12/60 + 52/60 seconds.
    // Allow for sampling and handing the completed task back to the script.
    const finished=rows.find(s=>s.order==='standStill')!;
    expect(finished.at).toBeGreaterThanOrEqual(1060);
    expect(finished.at).toBeLessThan(1200);
    expect(rows.at(-1)).toMatchObject({stay:true,ammo:1,current:17});
   }
  }
  if(vehicle){
   expect(pulse[0]).toMatchObject({order:'destroyCar',carHealth:1000});
   expect(rows.some(s=>s.at>shot.at&&s.current===0&&s.order==='destroyCar'&&s.melee)).toBe(true);
   expect(rows.at(-1)!.carHealth).toBeLessThan(1000);
  }
  if(repeat){
   expect(result.movedAt).toBeGreaterThan(wind!.at);
   expect(result.movedAt).toBeLessThan(shot.at);
   expect(pulse.map(s=>s.ammo)).toEqual([2,1]);
   expect(pulse[0].rounds).toBe(0);
   const loaded=rows.find(s=>s.at>shot.at&&s.rounds===1);
   expect(loaded!.at-shot.at).toBeGreaterThanOrEqual(390);
   expect(loaded!.at-shot.at).toBeLessThan(450);
   expect(loaded!.at).toBeLessThan(launches[1].at);
   expect(launches[1].velocity.x).toBeCloseTo(11.9,1);
  }
  // Fire (0x6f9f6c) clamps (distance-10)/10 to [.2,1]. The static
  // SYN5 point is over 20 m away, on the opposite side of the thrower from CJ.
  const range=vehicle?result.carRange:repeat?14:distance;
  const force=coord?1:Math.max(.2,(range-10)/10);
  const speed=(.15+.22*force)*50*(weapon===39?.5:1);
  const {x,y,z}=shot.velocity;
  expect(Math.hypot(x,z)).toBeCloseTo(speed,1);
  expect(y).toBeCloseTo(speed*(.4+force*(weapon===18?.2:.4)),1);
  expect(coord?-x:x).toBeGreaterThan(speed*.8);
  // A detonator fires before the satchel has travelled half a metre.
  expect(result.advance).toBeGreaterThan(weapon===39?.2:1);
 });
}
