import {expect,test} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const post={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};
const command=(name:string,...args:number[])=>{
 const op=scmOpcode(name);
 return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
};

for(const mode of ['strafe','roll','hard stay'] as const){
 test(`carrier guard movement during an armed attack — ${mode}`,async({page},info)=>{
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.evaluate(({x,y,z})=>{
   const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
   // Keep the restricted-area police response out of this two-actor sweep.
   game.setMaximumWantedLevel(0);
   w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
   w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x+8,y,z);
  },post);
  await page.waitForFunction(({x,y})=>{
   const g=(window as any).__game,cj=g.sim.player;
   return Math.hypot(cj.position.x-x-8,cj.position.z+y)<.2&&cj.grounded&&!g.state().terrainHold;
  },post);
  const roll=mode==='roll',hard=mode==='hard stay';
  const pair=await page.evaluate(({post,roll})=>{
   const m=(window as any).__game.missionForProfiling();
   // A bystander is ignored by the side probe but blocks the subsequent character sweep.
   return {guard:m.peds.create(25,287,post) as number,
    blocker:roll?m.peds.create(4,7,{...post,y:post.y+1.65}) as number:undefined};
  },{post,roll});
  await page.waitForFunction(({guard,blocker})=>{
   const {peds}=(window as any).__game.missionForProfiling();
   return !!peds.entity(guard)?.actor&&(!blocker||peds.entity(blocker)?.actor.player.grounded);
  },pair);
  await page.evaluate(({guard,blocker})=>{
   const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
   // Keep the restricted-area police response out of this two-actor sweep.
   game.setMaximumWantedLevel(0);
   if(blocker)w.freezePedPosition(blocker,true);
   w.setCharHeading(guard,270);
   // The M4 skill-2 row allows motion during fire. A sustained burst makes a paused shot observable.
   w.setPedWeaponSkill(guard,2);w.givePedWeapon(guard,31,300);w.setPedAccuracy(guard,100);w.setPedShootRate(guard,100);
  },pair);
  const delay=roll?6500:1200;
  await page.waitForFunction(({guard,delay})=>{
   const g=(window as any).__game,p=g.missionForProfiling().peds.entity(guard);
   return g.gameTimeMs()>delay+2000&&p.weapon?.info.type===31&&(p.weapon.info.flags&32)&&p.actor.player.grounded;
  },{guard:pair.guard,delay});
  const orders=[...command(hard?'SET_CHAR_STAY_IN_SAME_PLACE':'SET_CHAR_KINDA_STAY_IN_SAME_PLACE',pair.guard,1),
   ...command('TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING',pair.guard,1,4,delay,roll?100:0),78,0];
  const rows=await page.evaluate(async({guard,blocker,orders,post})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
   const crowd=g.pedestrians(),prior=crowd.armedMoveRandom,step=m.step;
   const obstacle=blocker?m.peds.entity(blocker).collider:undefined;
   // The first gun-control period lasts 4000 ms. At eight metres 0 selects a left step
   // (Android 0x61dd74–dea0) on renewal and leaves the script in control of ducking.
   crowd.armedMoveRandom=()=>0;
   const start=g.gameTimeMs();
   const sample=()=>{
    const state=p.actor.player,a=state.position,b=g.sim.player.position,shape=p.collider.translation(),v=p.view.snapshot();
    const block=obstacle?.translation();
    let contact=false;
    if(obstacle)for(let i=0;i<p.controller.numComputedCollisions();i++)
     if(p.controller.computedCollision(i)?.collider?.handle===obstacle.handle)contact=true;
    return {time:g.gameTimeMs()-start,dx:a.x-post.x,left:-a.z-post.y,contact,
     blockLeft:block&&-block.z-post.y,blockX:block&&block.x-post.x,
     gunBlocked:p.order?.postAttack?.gunBlocked,pause:p.gunState?.pause,wanted:r.game.wanted.level,
     separation:block&&Math.hypot(block.x-a.x,block.z-a.z),radii:obstacle&&obstacle.radius()+p.collider.radius(),
     bodyError:Math.hypot(shape.x-a.x,shape.z-a.z),facing:Math.cos(state.heading-Math.atan2(b.x-a.x,b.z-a.z)),
     action:v.action,seconds:v.seconds,strafe:v.gun?.poses.some((s:any)=>s.clip==='left'&&s.playing&&s.blend>.5),
     duck:w.pedIsDucking(guard),shot:w.pedIsShooting(guard),ammo:w.pedWeaponAmmo(guard,31),clip:v.reaction,
     task:p.order?.kind,hard:!!p.flags?.stayInSamePlace,soft:!!p.flags?.kindaStayInSamePlace};
   };
   const frames:ReturnType<typeof sample>[]=[];
   try{
    const slot=r.start(0,[],{space:new Uint8Array(orders)});
    slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),20,1);
    let rolled=false,landed:number|undefined,cleared=false;
    m.step=function(...args:unknown[]){
     const row=sample();frames.push(row);
     // A glancing roll can finish on either side of the gun contact threshold.
     // After the sweep, put the bystander in front of the crouched muzzle
     // (piece 8), clear of the locomotion capsule, then move him away.
     if(blocker&&!cleared){
      if(row.action==='crouchRollL')rolled=true;
      else if(rolled){
       if(landed===undefined){
        landed=row.time;
        w.setPedCoordinates(blocker,post.x+row.dx+.72,post.y+row.left+.1,post.z);
       }else if(row.time-landed>=300){
        w.setPedCoordinates(blocker,post.x-2,post.y+1.65,post.z);
        cleared=true;
       }
      }
     }
     return step.apply(this,args);
    };
    while(g.gameTimeMs()<start+6300)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   }finally{m.step=step;crowd.armedMoveRandom=prior;}
   return frames;
  },{...pair,orders,post});
  const trace=info.outputPath('guard-movement.json');
  writeFileSync(trace,JSON.stringify(rows));
  await info.attach('guard-movement.json',{path:trace,contentType:'application/json'});
  const before=rows.filter(s=>s.time>1000&&s.time<4000),after=rows.filter(s=>s.time>4000);
  expect(rows.every(s=>s.wanted===0)).toBe(true);
  expect(before.some(s=>s.shot)).toBe(true);
  expect(before.every(s=>Math.hypot(s.dx,s.left)<.1&&s.duck===roll)).toBe(true);
  expect(after.length).toBeGreaterThan(50);
  expect(after.every(s=>s.task==='killPed'&&s.hard===hard&&s.soft===!hard&&s.bodyError<.02)).toBe(true);
  if(roll){
   const rolling=after.filter(s=>s.action==='crouchRollL');
   expect(rolling.length).toBeGreaterThan(10);
   expect(rolling[0].time).toBeLessThan(4200);
   expect(rolling.every(s=>s.duck&&!s.shot&&s.ammo===rolling[0].ammo)).toBe(true);
   expect(rolling.some(s=>s.contact)).toBe(true);
   expect(Math.max(...rolling.map(s=>s.left))).toBeGreaterThan(.8);
   // A glancing roll can slide along the other capsule. Check both bodies
   // in the ground plane and ensure the guard stays on the approach side.
   expect(rolling.some(s=>s.contact&&s.separation<s.radii+.05)).toBe(true);
   expect(after.every(s=>s.left<s.blockLeft&&s.separation>=s.radii-.005)).toBe(true);
   const landed=after.filter(s=>s.time>rolling.at(-1)!.time&&s.blockX-s.dx>.7);
   expect(landed.length).toBeGreaterThan(4);
   expect(landed.some(s=>s.gunBlocked&&s.pause>0)).toBe(true);
   expect(landed.every(s=>!s.shot&&s.ammo===rolling[0].ammo)).toBe(true);
   expect(after.some(s=>s.blockX< -1.9&&s.shot&&s.clip==='police_crouch_fire'&&s.ammo<rolling[0].ammo)).toBe(true);
  }else if(hard){
   expect(after.every(s=>!s.strafe&&Math.hypot(s.dx,s.left)<.1)).toBe(true);
   expect(after.some(s=>s.shot)).toBe(true);
  }else{
   const moving=after.filter(s=>s.action==='gunMove'&&s.strafe);
   expect(moving.length).toBeGreaterThan(20);
   expect(moving[0].time).toBeLessThan(4300);
   expect(moving.at(-1)!.left).toBeGreaterThan(1);
   expect(moving.every(s=>s.facing>.98)).toBe(true);
   expect(moving.some(s=>s.shot&&s.clip==='police_fire')).toBe(true);
  }
  expect(errors).toEqual([]);
 });
}
