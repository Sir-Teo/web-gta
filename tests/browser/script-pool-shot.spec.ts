import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a pistol wakes a script cue ball with a reduced impulse in the plane of the table',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const setup=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects;
  g.turnPlayer(Math.PI);
  r.world.givePedWeapon(1,22,2);r.world.setPedCurrentWeapon(1,22);
  // Use the table limits and cue height from POOL2.
  const x=2510,y=-1676,z=g.sim.player.position.y,flags={external:false,missionCleanup:false};
  const table=objects.create('k_pooltablesm',{x,y,z},flags);
  objects.setPoolTableCoords(x-.91,y-.459,z+.7,x+.924,y+.481,z+.7);
  const cue=objects.create('k_poolballcue',{x:x-.3,y:y-.2,z:z+.93},flags);
  return {table:table.handle,cue:cue.handle};
 });
 await page.waitForFunction(({table,cue})=>{
  const g=(window as any).__game,v=g.scriptObjectViews(),b=v.bodyOf(cue);
  return g.weapons().ready&&g.weapons().inventory.selected===22&&v.bodyOf(table)&&b?.isDynamic()&&b.isSleeping()&&b.collider(0).translation().x>2509;
 },setup);
 // The lowered muzzle hits the near rail even when the sight line is clear.
 await page.mouse.down({button:'right'});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return w.aiming&&w.muzzle(false)?.y>g.sim.player.position.y+1.1;
 });
 const result=await page.evaluate(async handle=>{
  const g=(window as any).__game,w=g.weapons(),ball=g.missionForProfiling().runtime.game.objects.at(handle);
  const body=g.scriptObjectViews().bodyOf(handle),surface=body.collider(0),impact=w.onObjectShot;
  const sample=()=>({position:{...ball.position},speed:{...body.linvel()},sleeping:body.isSleeping(),gravity:ball.poolBall.applyGravity});
  const before=sample(),center=surface.translation();
  const contacts:{weapon:number;radius:number;normal:{x:number;y:number;z:number}}[]=[];
  let fired=false;
  try{
   w.onObjectShot=function(...args:any[]){
    const [hit,point]=args;
    if(hit.collider.handle===surface.handle)contacts.push({weapon:args[4],normal:{...hit.normal},
     radius:Math.hypot(point.x-center.x,point.y-center.y,point.z-center.z)});
    return impact.apply(this,args);
   };
   fired=g.fireAt(center.x,center.y+.008,center.z);
  }finally{w.onObjectShot=impact;}
  const hit=sample(),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<100)await new Promise(requestAnimationFrame);
  return {fired,before,contacts,hit,health:ball.health,later:sample(),radius:surface.radius(),mass:body.mass()};
 },setup.cue);
 await page.mouse.up({button:'right'});
 expect(result.fired).toBe(true);
 expect(result.contacts).toHaveLength(1);
 const [{weapon,radius,normal}]=result.contacts;
 expect(weapon).toBe(22);
 expect(result.health).toBe(950);
 expect(radius).toBeCloseTo(result.radius,3);
 expect(normal.y).toBeGreaterThan(.1);
 expect(normal.z).toBeGreaterThan(.7);
 expect(result.before).toMatchObject({sleeping:true,gravity:false,speed:{x:0,y:0,z:0}});
 expect(result.hit.sleeping).toBe(false);
 // Response 9 receives -10 times the surface normal, but the vertical axis is disabled.
 expect(result.mass).toBeCloseTo(10,4);
 expect(result.hit.speed.x).toBeCloseTo(-normal.x,4);
 expect(result.hit.speed.z).toBeCloseTo(-normal.z,4);
 expect(result.hit.speed.y).toBe(0);
 expect(result.later.position.y-result.before.position.y).toBeGreaterThan(.03);
 expect(result.later.position.z).toBeCloseTo(result.before.position.z,4);
 expect(result.later.gravity).toBe(false);
});
