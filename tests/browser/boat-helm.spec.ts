import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const [id,name,clip,driving] of [[453,'Reefer','drive_boat','drive_boat'],[446,'Squalo','car_sit','car_sit_weak']] as const)
test('Enter walks CJ across the '+name+' deck before he takes the helm',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const boat=await page.evaluateHandle(async id=>{
  const g=(window as any).__game;
  g.placePlayer(2600,3,2600);
  const b=await g.fleet().spawnBoat(id,2600,2601,0);
  b.finishEnter();
  return b;
 },id);
 const spawnMs=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(({b,spawnMs})=>b.inWater&&!!b.seat()&&(window as any).__game.gameTimeMs()-spawnMs>3500,{b:boat,spawnMs},{timeout:20000});
 const put=(speed=0)=>page.evaluate(async({b,speed})=>{
  const path='/tests/fixtures/native-render-dependencies.ts';
  const {RAPIER,THREE}=await import(/* @vite-ignore */path);
  const g=(window as any).__game,p=b.body.translation(),q=b.body.rotation(),s=b.seat();
  const deck=new THREE.Vector3(s.x,s.z,2-s.y).applyQuaternion(q).add(p);
  const ray=new RAPIER.Ray({x:deck.x,y:p.y+9,z:deck.z},{x:0,y:-1,z:0});
  const hit=g.sim.world.castRay(ray,20,true,undefined,undefined,g.sim.playerCollider,undefined,(c:any)=>c.parent()===b.body);
  if(!hit)throw Error('No deck behind the helm');
  if(b.occupied)b.finishExit({x:deck.x,y:p.y+9-hit.timeOfImpact+.025,z:deck.z});
  else g.placePlayer(deck.x,p.y+9-hit.timeOfImpact+.025,deck.z);
  g.sim.player.heading=b.heading();
  if(speed)b.body.setLinvel({x:speed*Math.sin(b.heading()),y:0,z:speed*Math.cos(b.heading())},true);
  return b.enterCheck();
 },{b:boat,speed});
 const state=()=>page.evaluate(b=>{
  const g=(window as any).__game,p=g.sim.player;
  return {hull:b.body.translation(),yaw:p.heading,approach:g.boatApproach(),occupied:b.occupied,check:b.enterCheck(),p:p.position,ground:p.grounded,swim:p.swimming,
   clip:g.state().nativeCharacter?.vehicleClip};
 },boat);
 expect(await put()).toBe('');
 await page.keyboard.press('KeyF');
 await expect.poll(state,{timeout:4000,intervals:[50,90]}).toMatchObject({occupied:false,approach:{clip,seconds:null}});
 await page.keyboard.press('KeyF');
 await expect.poll(state,{timeout:2000}).toMatchObject({occupied:false,approach:null});
 expect(await put(6)).toBe('');
 const start=await state();
 await page.keyboard.press('KeyF');
 await expect.poll(state,{timeout:6000,intervals:[80,120]}).toMatchObject({occupied:true,approach:null,clip:driving});
 const end=await state();
 expect(Math.hypot(end.hull.x-start.hull.x,end.hull.z-start.hull.z)).toBeGreaterThan(2);
 expect(await page.evaluate(b=>!!b.helmExit()?.foot,boat)).toBe(true);
 await page.keyboard.press('KeyF');
 await expect.poll(state,{timeout:3000}).toMatchObject({occupied:false,ground:true,swim:false,check:''});
 const then=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>1200,then);
 expect(await state()).toMatchObject({occupied:false,swim:false,check:''});
 expect(errors).toEqual([]);
});

test('a blocked exit under a capsized Squalo lowers CJ into a swim',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const boat=await page.evaluateHandle(async()=>{
  const g=(window as any).__game;
  g.placePlayer(2600,3,2600);
  const b=await g.fleet().spawnBoat(446,2600,2601,0);
  b.finishEnter();
  return b;
 });
 await page.waitForFunction(b=>b.inWater&&b.body.isEnabled(),boat);
 const result=await page.evaluate(async b=>{
  const path='/tests/fixtures/native-render-dependencies.ts';
  const {RAPIER}=await import(/* @vite-ignore */path);
  const g=(window as any).__game,sim=g.sim;
  b.body.setRotation({x:1,y:0,z:0,w:0},true);
  b.body.setLinvel({x:0,y:0,z:0},true);
  b.body.setAngvel({x:0,y:0,z:0},true);
  b.body.setTranslation({x:2600,y:-1,z:2601},true);
  sim.refreshCollisionQueries();
  b.beforeStep(1/60);
  const at=b.helmExit().foot;
  const c=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.05,.2).setTranslation(at.x,at.y+1.75,at.z));
  sim.refreshCollisionQueries();
  const response=b.interact(),p=sim.player.position;
  sim.world.removeCollider(c,true);
  return {response,dy:p.y-at.y,dx:p.x-at.x,dz:p.z-at.z,under:b.occupantsUnderwater,standing:sim.player.grounded};
 },boat);
 expect(result).toMatchObject({response:'Swimming',dx:0,dz:0,under:true,standing:false});
 expect(result.dy).toBeCloseTo(-.3);
 await page.waitForFunction(b=>!b.occupied&&(window as any).__game.sim.player.swimming,boat,{timeout:6000});
 expect(errors).toEqual([]);
});
