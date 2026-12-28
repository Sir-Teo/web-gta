import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function start(page:Page){
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
}

async function throwCharge(page:Page,heading:number){
 await page.evaluate(heading=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.givePedWeapon(1,39,1);w.setPedCurrentWeapon(1,39);
  w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
 },heading);
 await page.waitForFunction(()=>(window as any).__game.weapons().inventory.selected===39);
 await page.keyboard.press('ControlLeft',{delay:125});
 await page.waitForFunction(()=>(window as any).__game.weapons().projectiles.some((p:any)=>p.weapon===39&&p.stuck),undefined,{timeout:5000});
}

test('a charge drops when 0382 disables its moving container and detonates on the dock',async({page})=>{
 await start(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return !g.state().terrainHold&&p.grounded&&Math.abs(p.position.x+1624)<1;
 });
 const id=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=g.sim.player.position;
  return r.game.objects.create(2932,{x:p.x-3.5,y:-p.z,z:p.y+1.2},{external:false,missionCleanup:false}).handle as number;
 });
 await page.waitForFunction(id=>(window as any).__game.scriptObjectViews().bodyOf(id)?.numColliders(),id);
 await throwCharge(page,90);
 const result=await page.evaluate(async id=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,o=r.game.objects,b=g.scriptObjectViews().bodyOf(id);
  const p=g.weapons().projectiles.find((p:any)=>p.weapon===39);
  const advance=async(ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  const sample=()=>({stuck:p.stuck,attached:!!p.attachment,onContainer:p.attachment?.handle===b.handle,
   x:p.position.x,y:-p.position.z,z:p.position.y,v:{...p.velocity}});
  const planted=sample(),from=o.at(id).position;
  // Lift the actual carrier, then let it come to rest before removing support.
  o.setPosition(id,{x:from.x-10,y:from.y,z:from.z+5});
  await advance(200);
  const lifted=sample();
  // 0382 SET_OBJECT_COLLISION local0 false. The script object and its body both survive.
  const run=r.start(0,[id],{space:new Uint8Array([0x82,3,3,0,0,4,0,0x4e,0])}).thread.run(0,5,.5);
  await advance(200);
  const falling=sample(),floor=g.groundAt(lifted.x,-lifted.y,lifted.z);
  await advance(1000);
  return {planted,lifted,falling,floor,landed:sample(),run,enabled:b.isEnabled(),collision:o.at(id).usesCollision};
 },id);
 const {planted,lifted,falling,landed,floor}=result;
 expect(result).toMatchObject({run:'terminated',enabled:true,collision:false});
 expect(planted.onContainer).toBe(true);
 expect(lifted.onContainer).toBe(true);
 expect(lifted.x).toBeCloseTo(planted.x-10,3);
 expect(lifted.z).toBeCloseTo(planted.z+5,3);
 expect(lifted.v).toEqual({x:0,y:0,z:0});
 expect(falling).toMatchObject({stuck:false,attached:false,v:{x:0,z:0}});
 expect(falling.v.y).toBeLessThan(0);
 expect(falling.z).toBeLessThan(lifted.z);
 expect(falling.z).toBeGreaterThan(floor+3);
 // The COL sphere has radius .201 and sits .05452 m below the model origin.
 expect(landed.z-floor).toBeCloseTo(.25552,2);
 expect(landed.x).toBeCloseTo(lifted.x,3);
 expect(landed.y).toBeCloseTo(lifted.y,3);
 await page.waitForFunction(()=>(window as any).__game.weapons().inventory.selected===40);
 await page.keyboard.press('ControlLeft',{delay:125});
 await expect.poll(()=>page.evaluate(({planted,lifted,landed,floor})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const blast=({x,y,z}:typeof landed)=>w.explosionInArea(0,{x:x-.4,y:y-.4,z:z-.4},{x:x+.4,y:y+.4,z:z+.4});
  return [blast(planted),blast(lifted),blast({...landed,z:floor}),g.weapons().snapshot().satchels];
 },result)).toEqual([false,false,true,0]);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});

test('a satchel drops from a broken Grove Street lamppost and sticks to the kerb',async({page})=>{
 await start(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().objectKinds.includes('dummy')&&g.sim.player.grounded;});
 // The two lower COL spheres are at (2489.9453, -1653.53125), offset from the IPL origin.
 // Stand south of the post with the throwing hand in line with those spheres.
 await page.evaluate(()=>{
  const g=(window as any).__game,x=2489.5053,y=-1655.38125;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,g.groundAt(x,-y,17)+.25);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return p.grounded&&!g.state().terrainHold&&Math.abs(p.position.x-2489.5053)<.1;
 });
 await throwCharge(page,0);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,world=g.sim.world;
  const p=g.weapons().projectiles.find((p:any)=>p.weapon===39);
  const body=world.getRigidBody(p.attachment.handle),handle=body.collider(0).handle;
  const target=g.colliderModel(handle),initial=p.position.y;
  if(target?.model!=='lamppost3')throw Error('Unexpected satchel target '+target?.model);
  // The same final removal as ObjectDamage. The body is disabled, not deleted.
  const removed=!!g.terrainForProfiling().removePlacement(handle);
  const t=g.gameTimeMs();
  while(g.gameTimeMs()<t+100)await new Promise(requestAnimationFrame);
  const falling={stuck:p.stuck,attached:!!p.attachment,vy:p.velocity.y};
  while(g.gameTimeMs()<t+700)await new Promise(requestAnimationFrame);
  // At the kerb the sphere touches an edge above the road under its centre.
  // Measure the closest point on the new support instead of a vertical ray.
  const support=world.getRigidBody(p.attachment.handle),center={...p.position,y:p.position.y-.05451876};
  let distance=Infinity;
  for(let i=0;i<support.numColliders();i++){
   const q=support.collider(i).projectPoint(center,false)?.point;
   if(q)distance=Math.min(distance,Math.hypot(q.x-center.x,q.y-center.y,q.z-center.z));
  }
  return {removed,present:body.isEnabled(),initial,distance,falling,landed:p.position.y,stuck:p.stuck,
   newParent:!!p.attachment&&p.attachment.handle!==body.handle};
 });
 expect(result).toMatchObject({removed:true,present:false,falling:{stuck:false,attached:false},stuck:true,newParent:true});
 expect(result.falling.vy).toBeLessThan(0);
 expect(result.initial-result.landed).toBeGreaterThan(.5);
 expect(result.distance).toBeCloseTo(.201,2);
});
