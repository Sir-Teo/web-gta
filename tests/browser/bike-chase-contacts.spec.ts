import {expect,test} from '@playwright/test';
import {Quaternion,Vector3} from 'three';
import {endStoryMission} from './freeRoam';

// Approximate the last samples before two exits on the return leg of the
// December 16 touch run. The bike approaches the original street geometry.
// Repeat the same traffic light contact at the lower scripted threshold.
const light={object:'trafficlight1',x:2350.04,y:13.0,z:1663.76,yaw:-1.621,spin:0,vx:19.91,vz:1};
for(const approach of [
 {object:'newstandnew1',x:1782.83,y:23.38,z:1180.77,yaw:2.507,spin:-2.27,vx:.66,vz:15.4,easy:false},
 {...light,easy:false},{...light,easy:true},
])test('BMX street impact at '+approach.object+(approach.easy?' (easy knock-off)':''),async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x-5,-z,y+.5),approach);
 await page.waitForFunction(({x})=>{
  const g=(window as any).__game;
  return Math.abs(g.sim.player.position.x-(x-5))<2&&g.sim.player.grounded;
 },approach);
 const bike=await page.evaluate(({x,z})=>(window as any).__game.missionForProfiling().vehicles.create(481,{x:x-3,y:-z,z:-100},270),approach);
 await page.waitForFunction(b=>(window as any).__game.missionForProfiling().vehicles.entity(b)?.body.isEnabled(),bike);
 await page.evaluate(b=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,b),bike);
 await page.waitForFunction(b=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===b,bike);
 const result=await page.evaluate(async a=>{
  const g=(window as any).__game,b=g.fleet().occupiedBike,body=b.body,world=g.sim.world;
  const m=g.missionForProfiling(),healthBefore=g.sim.player.health;
  if(a.easy)m.runtime.world.setPedCanBeKnockedOffBike(1,3);
  const start=g.gameTimeMs(),hits:{name:string;time:number;intensity:number;solver:number;wheel:boolean;lamp:boolean}[]=[],original=b.strongestCollision;
  const source=(o:any)=>g.terrainForProfiling()?.sources?.get(o.handle)?.modelName;
  // The damage check runs on the next native control pass. Use its
  // orientation, since the bike is rotating away from the collision.
  const apply=b.applyBikeImpact,contacts:{normal:number[];rotation:number[];intensity:number}[]=[];
  b.applyBikeImpact=function(hit:any){
   if(hit.other&&source(hit.other)===a.object){
    const n=hit.normal,q=body.rotation();
    contacts.push({normal:[n.x,n.y,n.z],rotation:[q.x,q.y,q.z,q.w],intensity:hit.intensity});
   }
   return apply.call(this,hit);
  };
  b.strongestCollision=function(overrides:any,before:any){
   const hit=original.call(this,overrides,before);
   if(!hit||hit.intensity<1)return hit;
   const c=hit.collider,o=hit.other;
   let solver=0;
   if(c&&o)world.contactPair(c,o,(m:any)=>{
    let impulse=0;
    for(let i=0;i<m.numContacts();i++)impulse+=m.contactImpulse(i);
    solver=Math.max(solver,impulse/50);
   });
   hits.push({time:g.gameTimeMs()-start,name:o&&source(o),wheel:c&&b.isTyreCollider(c.handle),intensity:hit.intensity,solver,lamp:!!(o&&b.propFor(o)?.lampPost)});
   return hit;
  };
  const view=g.render(),draw=view.renderer.render;
  const recovery:{ms:number;distance:number;offset:number}[]=[];
  view.renderer.render=function(scene:unknown,camera:unknown){
   if(scene===view.scene&&camera===view.camera&&!b.occupied&&g.sim.knockdown>0)
    recovery.push({ms:g.gameTimeMs()-start,distance:view.followDistance,offset:view.viewYaw-view.yaw});
   return draw.call(this,scene,camera);
  };
  body.setTranslation({x:a.x,y:a.y,z:a.z},true);
  body.setRotation({x:0,y:Math.sin(a.yaw/2),z:0,w:Math.cos(a.yaw/2)},true);
  body.setLinvel({x:a.vx,y:0,z:a.vz},true);body.setAngvel({x:0,y:a.spin,z:0},true);
  while(g.gameTimeMs()<start+400)await new Promise(requestAnimationFrame);
  view.renderer.render=draw;
  b.strongestCollision=original;
  b.applyBikeImpact=apply;
  return {hits,recovery,contact:contacts[0],healthBefore,health:g.sim.player.health,
   skill:m.runtime.game.stats.get(229)/1000,occupied:b.occupied,end:body.translation(),loose:b.propsUprooted,smashed:b.propsSmashed};
 },approach);
 console.log('Street impact',approach.object,JSON.stringify(result));
 await page.screenshot({path:info.outputPath('street.png')});
 const impact=result.hits.find(hit=>hit.name===approach.object);
 expect(impact).toBeDefined();
 expect(impact!.wheel).toBe(false);
 expect(result).toMatchObject({occupied:!approach.easy,loose:0,smashed:0});
 expect(impact!.intensity).toBeGreaterThan(10);
 expect(Math.abs(impact!.intensity-impact!.solver)).toBeGreaterThan(.1);
 expect(result.contact).toBeDefined();
 const {normal,rotation,intensity}=result.contact;
 const local=new Vector3().fromArray(normal).applyQuaternion(new Quaternion().fromArray(rotation).invert());
 const f=-local.z,r=local.x,u=local.y;
 const weight=Math.abs(f)*.6*(f>0?1-.6*result.skill:1)+Math.abs(r)*.45+u*(u>0?.05:-1.5);
 const score=intensity*800/100*.42*(1-.5*result.skill)*weight;
 console.log('BMX impact direction',{f,r,u,weight,score});
 expect(score).toBeLessThan(75);
 if(approach.easy){
  expect(score).toBeGreaterThan(20);
  expect(result.health).toBeCloseTo(result.healthBefore-score*.05*.33,3);
  expect(result.recovery.length).toBeGreaterThan(2);
  expect(Math.min(...result.recovery.map(r=>r.distance))).toBeGreaterThan(1.5);
  expect(Math.max(...result.recovery.map(r=>Math.abs(r.offset)))).toBe(0);
 }else{
  expect(result.health).toBe(result.healthBefore);
  expect(result.recovery).toHaveLength(0);
 }
});
