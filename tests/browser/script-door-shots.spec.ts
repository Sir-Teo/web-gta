import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const mode of ['swing','unlocked','locked'] as const)
test(`a pistol round hits the panel of a script door (${mode})`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handle=await page.evaluate(mode=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects;
  g.turnPlayer(Math.PI);
  r.world.givePedWeapon(1,22,2);r.world.setPedCurrentWeapon(1,22);
  // Response 6 swings freely. Response 7 is locked until 0905 releases it.
  const door=objects.create(mode==='swing'?'GEN_DOOREXT10':'GEN_DOOREXT03',
   {x:2509,y:-1674,z:12.9},{external:false,missionCleanup:false});
  if(mode==='unlocked')objects.lockDoor(door.handle,false);
  return door.handle;
 },mode);
 const locked=mode==='locked';
 await page.waitForFunction(({handle,locked})=>{
  const g=(window as any).__game,b=g.scriptObjectViews().bodyOf(handle);
  return g.weapons().ready&&g.weapons().inventory.selected===22&&b&&b.isKinematic()===locked&&b.collider(2).translation().x>2509;
 },{handle,locked});
 const shot=await page.evaluate(async handle=>{
  const g=(window as any).__game,w=g.weapons(),door=g.missionForProfiling().runtime.game.objects.at(handle);
  const body=g.scriptObjectViews().bodyOf(handle),panel=body.collider(2),impact=w.onObjectShot;
  const sample=()=>({pivot:{...body.translation()},speed:{...body.linvel()},spin:body.angvel().y,
   heading:door.heading,locked:door.doorLocked,kinematic:body.isKinematic()});
  const before=sample(),contacts:{arm:number;nz:number}[]=[];
  let fired=false;
  try{
   w.onObjectShot=function(...args:any[]){
    const [hit,point]=args;
    if(hit.collider.handle===panel.handle)contacts.push({arm:point.x-before.pivot.x,nz:hit.normal.z});
    return impact.apply(this,args);
   };
   // Aim one metre from the pivot, between the two end spheres.
   const at=panel.translation();
   fired=g.fireAt(before.pivot.x+1,at.y,at.z);
  }finally{w.onObjectShot=impact;}
  const hit=sample(),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<100)await new Promise(requestAnimationFrame);
  return {fired,before,contacts,hit,health:door.health,later:sample()};
 },handle);
 expect(shot.fired).toBe(true);
 expect(shot.health).toBe(950);
 expect(shot.contacts).toHaveLength(1);
 const [{arm,nz}]=shot.contacts;
 expect(arm).toBeCloseTo(1,1);
 expect(nz).toBeCloseTo(1,5);
 expect(shot.before).toMatchObject({locked,kinematic:locked,spin:0});
 expect(shot.before.heading).toBeCloseTo(0,5);
 expect(shot.hit.speed).toEqual({x:0,y:0,z:0});
 expect(shot.hit.pivot).toEqual(shot.before.pivot);
 // The reduced impulse is -10 times the surface normal. Both doors have turn mass 5.
 expect(shot.hit.spin).toBeCloseTo(locked?0:arm*nz*10/5,3);
 expect(shot.later).toMatchObject({pivot:shot.before.pivot,locked,kinematic:locked});
 if(locked)expect(shot.later.heading).toBeCloseTo(0,5);
 else expect(shot.later.heading).toBeGreaterThan(.05);
});
