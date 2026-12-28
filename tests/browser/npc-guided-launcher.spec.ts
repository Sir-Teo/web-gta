import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

// The carrier hangar provides a clear level firing lane, with CJ safely off to one side.
const post={x:-1409.154,y:506.464,z:10.195};
for(const entity of [true,false]){
 const command=entity?'TASK_SHOOT_AT_CHAR':'TASK_SHOOT_AT_COORD';
 test(`NPC heat-seeker uses ${command} to ${entity?'track a moving actor':'coast without tracking the actor'}`,async({page},info)=>{
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1352,501,10.203));
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return Math.abs(g.sim.player.position.x+1352)<1&&g.sim.player.grounded&&!g.state().terrainHold;
  });
  const pair=await page.evaluate(post=>{
   const m=(window as any).__game.missionForProfiling();
   return {guard:m.peds.create(25,287,post),target:m.peds.create(4,7,{...post,x:post.x+40})};
  },post);
  await page.waitForFunction(({guard,target})=>{
   const {peds}=(window as any).__game.missionForProfiling();
   return peds.entity(guard)?.actor&&!!peds.entity(target)?.actor;
  },pair);
  await page.evaluate(({guard})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCharHeading(guard,270);w.givePedWeapon(guard,36,3);
  },pair);
  await page.waitForFunction(({guard,target})=>{
   const {peds}=(window as any).__game.missionForProfiling(),p=peds.entity(guard);
   return p.weapon?.info.type===36&&p.actor.player.grounded&&peds.entity(target).actor.player.grounded;
  },pair);
  const result=await page.evaluate(async({guard,target,entity,opcode})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),weapons=g.weapons();
   const shooter=m.peds.entity(guard),victim=m.peds.entity(target),body=victim.body.handle;
   const a=victim.actor.player.position,point={x:a.x,y:-a.z,z:a.y+1};
   const old=crowd.onProjectileShot,start=g.gameTimeMs();
   const sample=(p:any)=>({id:p.id,kind:p.kind,target:p.target,pedTarget:p.pedTarget,owner:p.owner,byPlayer:p.byPlayer,
    position:{...p.position},velocity:{...p.velocity},fuse:p.fuse});
   let fired:ReturnType<typeof sample>|undefined,assigned:number|undefined;
   // Observe the live task at handoff and immediately after AddProjectile, before a physics tick.
   crowd.onProjectileShot=function(...args:any[]){
    const ok=old.apply(this,args);
    if(args[0]===36&&args[3]===shooter.body.handle){
     assigned=args[5]?.target;
     const rocket=weapons.projectiles.find((p:any)=>p.weapon===36&&p.owner===shooter.body.handle);
     if(rocket)fired=sample(rocket);
    }
    return ok;
   };
   const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   try{
    const task=entity?{kind:'shootAtPed',target,time:850}:{kind:'shootAtCoord',...point,time:850};
    w.givePedScriptedTask(guard,task,opcode);
    while(!fired&&g.gameTimeMs()<start+2000)await frame();
   }finally{crowd.onProjectileShot=old;}
   if(!fired)throw new Error(`No NPC missile launched, ammo ${w.pedWeaponAmmo(guard,36)}`);
   const initial:ReturnType<typeof sample>=fired;
   // Shift the same actor across the flight path in both trials.
   w.setPedCoordinates(target,point.x,point.y+5,point.z);
   const moved=g.gameTimeMs();
   while(g.gameTimeMs()<moved+350)await frame();
   const live=weapons.projectiles.find((p:any)=>p.id===initial.id);
   return {assigned,body,owner:shooter.body.handle,ammo:w.pedWeaponAmmo(guard,36),initial,
    later:live&&sample(live),shift:-victim.actor.player.position.z-point.y};
  },{...pair,entity,opcode:scmOpcode(command)});
  await info.attach('npc-heat-seeker.json',{body:JSON.stringify(result),contentType:'application/json'});
  const {initial,later,body,owner}=result;
  expect(result.ammo).toBe(2);
  expect(result.assigned).toBe(entity?body:undefined);
  expect(initial).toMatchObject({kind:'guided',fuse:10,owner,byPlayer:false,pedTarget:entity});
  expect(initial.position.x).toBeCloseTo(post.x,1);
  expect(initial.target).toBe(entity?body:undefined);
  expect(initial.velocity.x).toBeCloseTo(10,1);
  expect(result.shift).toBeGreaterThan(4);
  expect(later).toBeDefined();
  expect(later.target).toBe(entity?body:undefined);
  expect(later.position.x).toBeGreaterThan(initial.position.x+3);
  if(entity){
   expect(later.velocity.z).toBeLessThan(initial.velocity.z-1);
   expect(later.velocity.x).toBeGreaterThan(initial.velocity.x+1);
  }else{
   expect(later.velocity.z).toBeCloseTo(initial.velocity.z,2);
   expect(later.velocity.x).toBeCloseTo(initial.velocity.x,2);
  }
  expect(errors).toEqual([]);
 });
}
