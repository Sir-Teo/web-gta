import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const post={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};
async function carrierGuard(page:Page,cj={...post,x:post.x+6}){
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),cj);
 await page.waitForFunction(x=>{
  const g=(window as any).__game;
  return Math.abs(g.sim.player.position.x-x)<1&&g.sim.player.grounded&&!g.state().terrainHold;
 },cj.x);
 const guard=await page.evaluate(post=>(window as any).__game.missionForProfiling().peds.create(25,287,post) as number,post);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 return {guard,errors};
}

for(const chance of [100,0]){
 test(`the carrier guard fires at close range with duck chance ${chance}%`,async({page},info)=>{
  const {guard,errors}=await carrierGuard(page);
  await page.evaluate(h=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(h,270.27249);w.givePedWeapon(h,31,300);w.setPedAccuracy(h,100);
  },guard);
  // Android 0x61e2bc uses a global clock. Let the first delay + 2000 ms elapse before ordering the attack.
  const delay=1200;
  await page.waitForFunction(({guard,delay})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(guard);
   return g.gameTimeMs()>delay+2000&&p.weapon?.info.type===31&&p.actor.player.grounded&&m.runtime.world.pedWeaponAmmo(guard,31)===300;
  },{guard,delay});
  // Guard 135 at PC 2503551 and 2503673. Vary only the duration and roll threshold for deterministic branches.
  const command=(name:string,...args:number[])=>{
   const op=scmOpcode(name);
   return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
  };
  const commands=[...command('SET_CHAR_KINDA_STAY_IN_SAME_PLACE',guard,1),
   ...command('TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING',guard,1,4,delay,chance),78,0];
  const samples=await page.evaluate(async({guard,commands,delay})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
   const slot=r.start(0,[],{space:new Uint8Array(commands)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),20,1);
   const start=g.gameTimeMs(),step=m.step;
   // Read at SCM cadence. Either of the two physics ticks can have fired a round.
   const sample=()=>{
    const v=p.view,aim=v.weaponAimPoint,cj=g.sim.player.position;
    const muzzle=v.nodePosition(p.gun.root.getObjectByName('gunflash'));
    return {time:g.gameTimeMs()-start,duck:w.pedIsDucking(guard),action:v.action,pose:v.weaponPose,clip:v.reactionName,
     aimed:!!aim&&Math.hypot(aim.x-cj.x,aim.z-cj.z)<.1&&v.aimBlend>.95&&!v.armAim,height:muzzle.y-p.actor.player.position.y,
     shooting:w.pedIsShooting(guard),ammo:w.pedWeaponAmmo(guard,31),health:g.sim.player.health,
     shooter:w.pedLastDamagedBy(1)?.ped,weapon:w.pedLastWeaponDamage(1)};
   };
   const rows:ReturnType<typeof sample>[]=[];
   m.step=function(...args:unknown[]){rows.push(sample());return step.apply(this,args);};
   try{
    while(g.gameTimeMs()<start+delay+600)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   }finally{m.step=step;}
   return rows;
  },{guard,commands,delay});
  await info.attach('guard-stance.json',{body:JSON.stringify(samples),contentType:'application/json'});
  const duck=chance===100,pose=duck?'police_crouch_fire':'police_fire',action=duck?'crouchIdle':'gunMove';
  const shot=samples.find(s=>s.ammo<300)!;
  expect(shot).toMatchObject({shooter:guard,weapon:31,duck,action,pose,clip:pose,aimed:true,shooting:true});
  expect(shot.health).toBeLessThan(100);
  // UseGun::StartAnim (0x615c24) waits for the 250 ms duck blend before starting
  // the M4 clip. The fire marker is frame 7 at 30 fps. Allow for the next SCM frame.
  const fireTime=(duck?250:0)+7000/30;
  expect(shot.time).toBeGreaterThanOrEqual(Math.floor(fireTime));
  expect(shot.time).toBeLessThan(fireTime+70);
  const held=samples.filter(s=>s.time>delay-400&&s.time<delay-50);
  expect(held.length).toBeGreaterThan(0);
  expect(held.every(s=>s.duck===duck&&s.action===action&&s.pose===pose&&s.aimed)).toBe(true);
  const standing=samples.at(-1)!;
  expect(standing).toMatchObject({duck:false,action:'gunMove',pose:'police_fire',aimed:true});
  if(duck){
   expect(standing.height-held.at(-1)!.height).toBeGreaterThan(.25);
   const up=samples.find(s=>s.time>delay&&!s.duck)!;
   expect(up.time).toBeGreaterThanOrEqual(delay+250);
   expect(up.time).toBeLessThan(delay+330);
   expect(samples.some(s=>s.time>delay&&s.time<up.time&&s.shooting)).toBe(false);
  }else expect(samples.some(s=>s.duck)).toBe(false);
  // IS_CHAR_SHOOTING reads the fire bit, including the last shot when the burst goes idle.
  expect(samples.map(s=>s.shooting)).toEqual(samples.map((s,i)=>s.ammo<(samples[i-1]?.ammo??300)));
  expect(errors).toEqual([]);
 });
}

test('only a launched rocket signals a shot, and a blocked one stays in the clip',async({page},info)=>{
 const {guard,errors}=await carrierGuard(page,{x:-1352,y:501,z:10.203});
 const attempt=async(type:number,dx:number,dz:number,equip=true)=>{
  if(equip)await page.evaluate(({guard,type})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(guard,270);w.givePedWeapon(guard,type,10);w.setPedCurrentWeapon(guard,type);
  },{guard,type});
  await page.waitForFunction(({guard,type})=>{
   const p=(window as any).__game.missionForProfiling().peds.entity(guard);
   return p.weapon?.info.type===type&&p.actor.player.grounded&&!p.gunState.pause;
  },{guard,type});
  return page.evaluate(async({guard,type,target})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(guard),crowd=g.pedestrians();
   const {onCameraFlash,onProjectileShot,gunShot}=crowd,step=m.step,start=g.gameTimeMs();
   let photos=0,events=0;
   const launches:boolean[]=[],frames:{shot:boolean;ammo:number;rounds:number;reload:number;flash:number}[]=[];
   crowd.onCameraFlash=function(...args:unknown[]){photos++;return onCameraFlash.apply(this,args);};
   crowd.onProjectileShot=function(...args:unknown[]){
    const ok=onProjectileShot.apply(this,args);
    if(args[3]===p.body.handle)launches.push(ok);
    return ok;
   };
   crowd.gunShot=function(...args:unknown[]){if(args[2]===p.id)events++;return gunShot.apply(this,args);};
   m.step=function(...args:unknown[]){
    frames.push({shot:w.pedIsShooting(guard),ammo:w.pedWeaponAmmo(guard,type),rounds:p.gunState.rounds,reload:p.gunState.reload,flash:p.flash});
    return step.apply(this,args);
   };
   try{
    w.givePedScriptedTask(guard,{kind:'shootAtCoord',...target,time:850},0x0668);
    while(g.gameTimeMs()<start+1100)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   }finally{Object.assign(crowd,{onCameraFlash,onProjectileShot,gunShot});m.step=step;}
   return {photos,events,launches,frames};
  },{guard,type,target:{x:post.x+dx,y:post.y,z:post.z+dz}});
 };
 // Try a nearby target in clear space, then a distant one through the deck and a clear one down the hangar.
 const camera=await attempt(43,15,2),near=await attempt(35,5,1.5),blocked=await attempt(35,1,-10,false),clear=await attempt(35,32,1.5,false);
 await info.attach('npc-shot-flags.json',{body:JSON.stringify({camera,near,blocked,clear}),contentType:'application/json'});
 expect(camera).toMatchObject({photos:1,events:0,launches:[]});
 expect(near).toMatchObject({photos:0,events:0,launches:[]});
 expect(near.frames.every(f=>f.rounds===1)).toBe(true);
 expect(blocked).toMatchObject({photos:0,events:0,launches:[false]});
 for(const result of [camera,near,blocked]){
  expect(result.frames.length).toBeGreaterThan(0);
  expect(result.frames.every(f=>!f.shot&&f.ammo===10&&!f.reload&&!f.flash)).toBe(true);
 }
 expect(blocked.frames.every(f=>f.rounds===1)).toBe(true);
 expect(clear).toMatchObject({photos:0,events:1,launches:[true]});
 expect(clear.frames.filter(f=>f.shot)).toMatchObject([{ammo:9,rounds:0}]);
 expect(clear.frames.at(-1)?.shot).toBe(false);
 expect(errors).toEqual([]);
});
