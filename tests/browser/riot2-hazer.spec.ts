import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('RIOT2 disables blast damage to Hazer while he lies in the alley, then restores it',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(24,116,{x:p.x-20,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),handle,{timeout:60000});
 const result=await page.evaluate(async h=>{
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),ped=m.peds.entity(h);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const block=readScmHeader(bytes).missions[109];
  const sites=decodeScmInstructions(bytes,block.start,block.end).filter((i:any)=>i.name==='SET_CHAR_COLLISION');
  const rows=sites.map((site:any)=>{
   // Reuse both original instructions for mission local 36, with the same ped in both cases.
   const code=new Uint8Array(site.end-site.offset+2);
   code.set(bytes.subarray(site.offset,site.end));
   code.set([0x4e,0],site.end-site.offset);
   const {thread}=m.runtime.start(0,[],{space:code,mission:true});
   thread.usesMissionCleanup=false;
   thread.locals.setInt32(36*4,h,true);
   thread.run(g.gameTimeMs(),100,1);
   const before=ped.health,enabled=ped.collider.isEnabled(),bodyEnabled=ped.body.isEnabled();
   g.weapons().explode(ped.body.translation(),2,undefined,false);
   return {enabled,bodyEnabled,before,after:ped.health};
  });
  return {rows,skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
 },handle);
 expect(result.rows).toHaveLength(2);
 const [down,restored]=result.rows;
 expect(down).toMatchObject({enabled:false,bodyEnabled:true});
 expect(down.before).toBeGreaterThan(0);
 expect(down.after).toBe(down.before);
 expect(restored).toMatchObject({enabled:true,bodyEnabled:true});
 expect(restored.after).toBeLessThan(restored.before);
 expect(result.skipped).toEqual([]);
 expect(result.gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

test('a scripted alley rocket flies toward the assigned point without instant-hit spread',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(24,115,{x:p.x-8,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),handle,{timeout:60000});
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),ped=m.peds.entity(h),crew=g.pedestrians(),w=m.runtime.world;
  const q=m.peds.positionOf(h);
  // The relative offset of RIOT2's TASK_SHOOT_AT_COORD at 2603558.
  const target={x:q.x-46.6,y:q.y+9.5,z:q.z+3};
  w.setPedDecisionMaker(h,m.runtime.game.decisionMakers.load(0,false));
  w.givePedWeapon(h,35,1);
  w.setPedCurrentWeapon(h,35);
  const previous=crew.onProjectileShot;
  try{
   return await new Promise<{weapon:number;error:number;accepted:boolean;flightError:number}>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('No projectile fired')),15000);
    crew.onProjectileShot=(weapon:number,from:any,direction:any,owner:number,...rest:unknown[])=>{
     if(owner!==ped.body.handle)return previous.call(crew,weapon,from,direction,owner,...rest);
     // FireProjectile moves the muzzle forward in place. Check the requested aim first.
     const dx=target.x-from.x,dy=target.z-from.y,dz=-target.y-from.z;
     const distance=Math.hypot(dx,dy,dz);
     const miss=(d:{x:number;y:number;z:number})=>Math.hypot(dx-d.x*distance,dy-d.y*distance,dz-d.z*distance);
     const error=miss(direction);
     const accepted=previous.call(crew,weapon,from,direction,owner,...rest);
     const rocket=g.weapons().projectiles.find((p:any)=>p.owner===owner&&p.weapon===weapon&&p.kind==='rocket'&&!p.byPlayer);
     clearTimeout(timeout);
     resolve({weapon,error,accepted,flightError:rocket?.forward?miss(rocket.forward):Infinity});
     return accepted;
    };
    w.givePedScriptedTask(h,{kind:'shootAtCoord',...target,time:3000},0x0668);
   });
  }finally{crew.onProjectileShot=previous;}
 },handle);
 expect(result.weapon).toBe(35);
 expect(result.error).toBeLessThan(.001);
 expect(result.accepted).toBe(true);
 expect(result.flightError).toBeLessThan(.001);
});
