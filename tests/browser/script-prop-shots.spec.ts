import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [weapon,mode] of [[22,'stationary'],[22,'moving'],[34,'stationary'],[22,'bulletproof'],[22,'frozen']] as const)
test(`a ${weapon===34?'sniper round':'pistol shot'} hits a ${mode} script box`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handle=await page.evaluate(weapon=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.turnPlayer(Math.PI);
  r.world.givePedWeapon(1,weapon,2);r.world.setPedCurrentWeapon(1,weapon);
  return r.game.objects.create('cardboardbox',{x:2510,y:-1674,z:14},{external:false,missionCleanup:false}).handle;
 },weapon);
 await page.waitForFunction(({handle,weapon})=>{
  const g=(window as any).__game,b=g.scriptObjectViews().bodyOf(handle);
  return g.weapons().ready&&g.weapons().inventory.selected===weapon&&b&&Math.abs(b.collider(0).translation().x-2510)<1;
 },{handle,weapon});
 if(weapon===34){
  await page.mouse.down({button:'right'});
  await page.waitForFunction(()=>(window as any).__game.weapons().firstPerson==='sniper');
 }
 const result=await page.evaluate(async({handle,mode})=>{
  const g=(window as any).__game,w=g.weapons(),objects=g.missionForProfiling().runtime.game.objects;
  const body=g.scriptObjectViews().bodyOf(handle),box=objects.at(handle);
  const tick=()=>new Promise(requestAnimationFrame);
  if(mode==='bulletproof')objects.setProofs(handle,{...box.proofs,bullet:true}); // 09CA
  if(mode==='frozen')objects.freezePosition(handle,true); // 0550
  if(mode==='moving'){
   objects.setDynamic(handle,true);objects.setVelocity(handle,{x:1,y:0,z:0});
   for(let i=0;i<120&&(!body.isDynamic()||body.translation().x===2510);i++)await tick();
   if(!body.isDynamic()||body.translation().x===2510)throw Error('Script box failed to start moving before the shot');
  }
  // Aim off-centre on the cuboid's front face. A pistol applies torque
  // here, whereas CBulletInfo uses only the linear impulse for a sniper.
  const sample=()=>({dynamic:body.isDynamic(),kinematic:body.isKinematic(),z:body.translation().z,vz:body.linvel().z,
   vx:body.linvel().x,spin:body.angvel().y,scriptY:box.position.y,scriptSpeed:objects.getVelocity(handle).y});
  const p=body.translation(),before=sample(),start=g.gameTimeMs();
  // A proofed object has no damage attribution. Observe the real bullet contact instead.
  const impact=w.onObjectShot,contacts:{weapon:number;arm:number;hit:ReturnType<typeof sample>}[]=[];
  try{
   w.onObjectShot=function(...args:any[]){
    const cuboid=args[0].collider.handle===body.collider(9).handle;
    const value=impact.apply(this,args);
    // Sample the impulse before this frame's damping.
    if(cuboid)contacts.push({weapon:args[4],arm:args[1].x-p.x,hit:sample()});
    return value;
   };
   // Near the middle, the large COL sphere protrudes through the cuboid.
   const fired=g.fireAt(p.x+.30,p.y-.07,p.z+.32),bullets=w.snapshot().bullets;
   while(!contacts.length&&g.gameTimeMs()-start<500)await tick();
   if(!contacts.length)throw Error('Missed the front cuboid of the script box');
   const at=g.gameTimeMs();
   while(g.gameTimeMs()-at<100)await tick();
   const {hit,arm}=contacts[0];
   return {fired,bullets,contacts:contacts.map(c=>c.weapon),before,hit,arm,later:sample(),health:box.health,weapon:box.lastWeaponDamage,static:box.isStatic};
  }finally{w.onObjectShot=impact;}
 },{handle,mode});
 if(weapon===34)await page.mouse.up({button:'right'});
 const proof=mode==='bulletproof';
 expect(result).toMatchObject({fired:true,bullets:weapon===34?1:0,contacts:[weapon],
  weapon:proof?-1:weapon,health:proof?1000:875,before:{dynamic:mode==='moving'}});
 if(mode==='frozen'){
  expect(result.static).toBe(true);
  expect(result.hit.kinematic).toBe(true);
  expect(result.hit).toEqual(result.before);
  expect(result.later).toEqual(result.before);
  return;
 }
 if(mode==='moving')expect(result.before.vx).toBeGreaterThan(.8);
 expect(result.hit.dynamic).toBe(true);
 expect(result.static).toBe(false);
 if(weapon===34){
  expect(result.hit.vz).toBeCloseTo(-37.5,3);
  expect(result.hit.spin).toBeCloseTo(0,4);
 }else{
  expect(result.hit.vz-result.before.vz).toBeCloseTo(-10,3);
  expect(result.hit.vx).toBeCloseTo(result.before.vx,3);
  expect(result.arm).toBeGreaterThan(.2);
  // OBJECT.DAT gives cardboardbox a mass and turn mass of 10.
  expect(result.hit.spin).toBeCloseTo(result.arm*100/10,2);
 }
 expect(result.hit.z-result.later.z).toBeGreaterThan(.5);
 expect(result.later.scriptY).toBeCloseTo(-result.later.z,3);
 expect(result.later.scriptSpeed).toBeCloseTo(-result.later.vz,3);
});
