import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function prepare(page:Page){
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
}

for(const across of [true,false])test('shotgun pellets '+(across?'hit a second shape of the same cardboard box':'miss beyond the edge of the cardboard box'),async({page})=>{
 await prepare(page);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.turnPlayer(Math.PI);
  r.world.givePedWeapon(1,25,2);r.world.setPedCurrentWeapon(1,25);
  r.game.stats.set(72,0);
  return r.game.objects.create('cardboardbox',{x:2510,y:-1674,z:14},{external:false,missionCleanup:false}).handle;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,b=g.scriptObjectViews().bodyOf(h);
  return g.weapons().ready&&g.weapons().fx?.ready&&g.weapons().inventory.selected===25&&b&&Math.abs(b.collider(0).translation().x-2510)<1;
 },handle);
 const shot=await page.evaluate(({handle,across})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=g.weapons(),box=r.game.objects.at(handle);
  // Model 1230 has nine spheres and a cuboid. The same rightward pattern
  // crosses onto the cuboid from sphere 1 and clears the box from sphere 2.
  const body=g.scriptObjectViews().bodyOf(handle),target=body.collider(across?1:2),at=target.translation();
  const draw=Math.random,impact=w.onObjectShot;
  const fx=Object.getPrototypeOf(w.fx.effects),bulletImpact=fx.bulletImpact,materials:[string,number][]=[];
  const proto=Object.getPrototypeOf(body),apply=proto.applyImpulseAtPoint,origin={...box.position};
  const vec=(p:any)=>[p.x,p.y,p.z],contacts:{normal:number[];point:number[]}[]=[],impulses:{force:number[];point:number[]}[]=[];
  let pellets=0,onCuboid=0;
  try{
   proto.applyImpulseAtPoint=function(force:any,point:any,wake:boolean){
    if(this.handle===body.handle)impulses.push({force:vec(force),point:vec(point)});
    return apply.call(this,force,point,wake);
   };
   fx.bulletImpact=function(...args:any[]){
    materials.push([args[2],args[3]]);
    return bulletImpact.apply(this,args);
   };
   w.onObjectShot=function(...args:any[]){
    if(args[0].collider.handle===target.handle){
     pellets=args[6].length;
     onCuboid=args[6].filter((hit:any)=>hit.collider===body.collider(9).handle).length;
     for(const c of args[6])contacts.push({normal:vec(c.normal),point:vec(c.point)});
     contacts.push({normal:vec(args[0].normal),point:vec(args[1])});
    }
    return impact.apply(this,args);
   };
   Math.random=()=>.5;
   const fired=g.fireAt(at.x,at.y,at.z);
   const velocity=r.game.objects.getVelocity(handle);
   const enabled=Array.from({length:body.numColliders()},(_,i)=>body.collider(i).isEnabled());
   return {fired,pellets,onCuboid,materials,contacts,impulses,enabled,velocity,origin,skill:r.game.stats.get(72),health:box.health,weapon:box.lastWeaponDamage,
    visible:box.visible,collision:box.usesCollision};
  }finally{proto.applyImpulseAtPoint=apply;fx.bulletImpact=bulletImpact;w.onObjectShot=impact;Math.random=draw;}
 },{handle,across});
 // Each 50 × 2.5 contact costs 125 HP. Stop training at destruction. A
 // surviving object receives the final centre impact in addition to pellets.
 expect(shot).toMatchObject({fired:true,weapon:25,pellets:across?15:1,health:across?0:750,visible:!across,collision:!across});
 expect(shot.onCuboid).toBe(across?14:0);
 expect(shot.skill).toBeCloseTo(.6*(across?8:2),4);
 // CARDBOARDBOX maps to WOOD for each pellet and the final centre impact.
 expect(shot.materials).toEqual([...Array(shot.pellets).fill(['WOOD',2]),['WOOD',8]]);
 expect(shot.enabled).toEqual(Array(10).fill(!across));
 expect(shot.impulses).toHaveLength(across?8:2);
 for(const [i,impulse] of shot.impulses.entries()){
  const contact=shot.contacts[i],scale=i<shot.pellets?-20:-100;
  expect(impulse.point).toEqual(contact.point);
  for(let axis=0;axis<3;axis++)expect(impulse.force[axis]).toBeCloseTo(scale*contact.normal[axis],5);
 }
 if(across)expect(shot.velocity).toEqual({x:0,y:0,z:0});
 else{
  // OBJECT.DAT mass 10 kg. SCM reports native axes immediately, before gravity or drag.
  const {velocity:v,origin:p}=shot;
  for(const [axis,speed] of [v.x,v.z,-v.y].entries())
   expect(speed).toBeCloseTo((shot.impulses[0].force[axis]+shot.impulses[1].force[axis])/10,4);
  await page.waitForFunction(({handle,p,v})=>{
   const q=(window as any).__game.missionForProfiling().runtime.game.objects.at(handle).position;
   return (q.x-p.x)*v.x+(q.y-p.y)*v.y>.2*Math.hypot(v.x,v.y);
  },{handle,p,v},{timeout:5000});
 }
});

test('Grove cardboard box receives the first eight pellets at their actual surface normals and points',async({page})=>{
 await prepare(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.world.givePedWeapon(1,25,2);r.world.setPedCurrentWeapon(1,25);r.game.stats.set(72,0);
  g.placePlayer(2492.27,12.62,1659.5);g.turnPlayer(Math.PI);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;return g.sim.player.grounded&&g.weapons().ready&&g.weapons().inventory.selected===25;
 });
 const blast=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),s=g.terrainForProfiling();
  const [handle,source]=[...s.sources].find(([,q]:[number,any])=>q.modelName==='cardboardbox'&&Math.abs(q.placement.position[0]-2492.265625)<.01&&Math.abs(q.placement.position[1]+1653.9921875)<.01);
  const b=g.sim.world.getCollider(handle).parent(),target=b.collider(0).translation();
  const before=b.isFixed(),original=w.onObjectShot,draw=Math.random,proto=Object.getPrototypeOf(b),apply=proto.applyImpulseAtPoint;
  const vec=(p:any)=>[p.x,p.y,p.z],contacts:any[]=[],impulses:any[]=[];
  let fired=false;
  try{
   proto.applyImpulseAtPoint=function(force:any,point:any,wake:boolean){
    if(this.handle===b.handle)impulses.push({force:vec(force),point:vec(point),dynamic:this.isDynamic()});
    return apply.call(this,force,point,wake);
   };
   w.onObjectShot=function(...args:any[]){
    if(args[0].collider.parent()?.handle===b.handle){
     for(const c of args[6])contacts.push({normal:vec(c.normal),point:vec(c.point)});
    }
    return original.apply(this,args);
   };
   Math.random=()=>.97; // constant spread, no injected ray or hit
   fired=g.fireAt(target.x+.18,target.y-.16,target.z);
  }finally{Math.random=draw;w.onObjectShot=original;proto.applyImpulseAtPoint=apply;}
  return {before,fired,contacts,impulses,enabled:b.isEnabled(),skill:g.missionForProfiling().runtime.game.stats.get(72),
   smashed:g.smashedProps().some((q:any)=>q.model==='cardboardbox'&&q.position[0]===source.placement.position[0])};
 });
 expect(blast).toMatchObject({before:true,fired:true,enabled:false,smashed:true});
 expect(blast.contacts).toHaveLength(15);
 expect(blast.impulses).toHaveLength(8);
 expect(blast.skill).toBeCloseTo(4.8,4);
 for(const [i,impulse] of blast.impulses.entries()){
  const c=blast.contacts[i];
  expect(impulse.dynamic).toBe(true);
  expect(impulse.point).toEqual(c.point);
  for(let axis=0;axis<3;axis++)expect(impulse.force[axis]).toBeCloseTo(-20*c.normal[axis],5);
 }
 expect(blast.impulses[0].point).not.toEqual(blast.impulses[1].point);
 expect(blast.impulses[0].force).not.toEqual(blast.impulses[1].force);
});
